import { db } from "../db";
import { tradeLearningSignatures, type TradeLearningSignature, type InsertTradeLearningSignature } from "@shared/schema";
import { eq, and } from "drizzle-orm";

interface TradeSignature {
  symbol: string;
  tradeDirection: "BUY" | "SELL";
  marketRegime?: string;
  tradingSession?: string;
  setupType?: string;
}

interface TradeOutcome {
  profit: number;
  isWin: boolean;
}

interface LearningCheck {
  canTrade: boolean;
  confidenceAdjustment: number;
  tpMultiplierAdjustment: number;
  reason?: string;
}

const BLACKLIST_THRESHOLDS = {
  MIN_TRADES_FOR_BLACKLIST: 5,
  MAX_LOSS_STREAK: 4,
  MIN_WIN_RATE_FOR_BLACKLIST: 25,
};

const ADJUSTMENT_LIMITS = {
  MAX_CONFIDENCE_BOOST: 0.02,
  MAX_CONFIDENCE_PENALTY: -0.02,
  MAX_TP_BOOST: 0.5,
  MAX_TP_PENALTY: -0.3,
};

export class LearningEngine {
  private mt5AccountId: string;

  constructor(mt5AccountId: string) {
    this.mt5AccountId = mt5AccountId;
  }

  private generateSignatureKey(sig: TradeSignature): string {
    return `${sig.symbol}:${sig.tradeDirection}:${sig.marketRegime || 'ANY'}:${sig.tradingSession || 'ANY'}:${sig.setupType || 'ANY'}`;
  }

  async findSignature(sig: TradeSignature): Promise<TradeLearningSignature | null> {
    const conditions = [
      eq(tradeLearningSignatures.mt5AccountId, this.mt5AccountId),
      eq(tradeLearningSignatures.symbol, sig.symbol),
      eq(tradeLearningSignatures.tradeDirection, sig.tradeDirection),
    ];

    const results = await db.select().from(tradeLearningSignatures).where(and(...conditions));
    
    const sigHasAnyContext = Boolean(sig.marketRegime || sig.tradingSession || sig.setupType);
    
    for (const result of results) {
      const resultHasAnyContext = Boolean(result.marketRegime || result.tradingSession || result.setupType);
      
      if (sigHasAnyContext && !resultHasAnyContext) {
        continue;
      }
      
      const matchesRegime = !sig.marketRegime || result.marketRegime === sig.marketRegime;
      const matchesSession = !sig.tradingSession || result.tradingSession === sig.tradingSession;
      const matchesSetup = !sig.setupType || result.setupType === sig.setupType;
      
      if (matchesRegime && matchesSession && matchesSetup) {
        return result;
      }
    }
    
    return null;
  }

  async getOrCreateSignature(sig: TradeSignature): Promise<TradeLearningSignature> {
    let existing = await this.findSignature(sig);
    
    if (!existing) {
      const insert: InsertTradeLearningSignature = {
        mt5AccountId: this.mt5AccountId,
        symbol: sig.symbol,
        tradeDirection: sig.tradeDirection,
        marketRegime: sig.marketRegime || null,
        tradingSession: sig.tradingSession || null,
        setupType: sig.setupType || null,
      };
      
      const [created] = await db.insert(tradeLearningSignatures).values(insert).returning();
      return created;
    }
    
    return existing;
  }

  private toNumber(value: string | number | null | undefined): number {
    if (value === null || value === undefined) return 0;
    const num = typeof value === 'string' ? parseFloat(value) : value;
    return isNaN(num) ? 0 : num;
  }
  
  private toDecimalString(value: number, precision: number = 4): string {
    return value.toFixed(precision);
  }

  async recordTradeOutcome(sig: TradeSignature, outcome: TradeOutcome): Promise<void> {
    const signature = await this.getOrCreateSignature(sig);
    
    const profit = this.toNumber(signature.totalProfit);
    const loss = this.toNumber(signature.totalLoss);
    const totalTrades = (signature.totalTrades || 0) + 1;
    const winningTrades = outcome.isWin ? (signature.winningTrades || 0) + 1 : signature.winningTrades || 0;
    const losingTrades = outcome.isWin ? signature.losingTrades || 0 : (signature.losingTrades || 0) + 1;
    
    const newProfit = outcome.isWin ? profit + outcome.profit : profit;
    const newLoss = !outcome.isWin ? loss + Math.abs(outcome.profit) : loss;
    
    const avgWin = winningTrades > 0 ? newProfit / winningTrades : 0;
    const avgLoss = losingTrades > 0 ? newLoss / losingTrades : 0;
    const winRate = totalTrades > 0 ? (winningTrades / totalTrades) * 100 : 0;
    const netLoss = newLoss - newProfit;
    
    let currentStreak = signature.currentStreak || 0;
    if (outcome.isWin) {
      currentStreak = currentStreak > 0 ? currentStreak + 1 : 1;
    } else {
      currentStreak = currentStreak < 0 ? currentStreak - 1 : -1;
    }
    
    const maxWinStreak = Math.max(signature.maxWinStreak || 0, currentStreak > 0 ? currentStreak : 0);
    const maxLossStreak = Math.min(signature.maxLossStreak || 0, currentStreak < 0 ? currentStreak : 0);
    
    const { confidenceOffset, tpOffset } = this.calculateAdaptiveOffsets(
      winRate,
      avgWin,
      avgLoss,
      currentStreak,
      totalTrades
    );
    
    const shouldBlacklist = this.shouldBlacklist(
      totalTrades,
      winRate,
      currentStreak,
      netLoss
    );
    
    await db.update(tradeLearningSignatures)
      .set({
        totalTrades,
        winningTrades,
        losingTrades,
        totalProfit: this.toDecimalString(newProfit),
        totalLoss: this.toDecimalString(newLoss),
        avgWin: this.toDecimalString(avgWin),
        avgLoss: this.toDecimalString(avgLoss),
        winRate: this.toDecimalString(winRate, 2),
        currentStreak,
        maxWinStreak,
        maxLossStreak: Math.abs(maxLossStreak),
        confidenceOffset: this.toDecimalString(confidenceOffset),
        tpMultiplierOffset: this.toDecimalString(tpOffset),
        isBlacklisted: shouldBlacklist.blacklist,
        blacklistReason: shouldBlacklist.reason || null,
        blacklistedAt: shouldBlacklist.blacklist ? new Date() : null,
        lastTradeAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(tradeLearningSignatures.id, signature.id));
  }

  private calculateAdaptiveOffsets(
    winRate: number,
    avgWin: number,
    avgLoss: number,
    currentStreak: number,
    totalTrades: number
  ): { confidenceOffset: number; tpOffset: number } {
    let confidenceOffset = 0;
    let tpOffset = 0;
    
    if (totalTrades < 3) {
      return { confidenceOffset: 0, tpOffset: 0 };
    }
    
    if (winRate >= 70) {
      confidenceOffset = ADJUSTMENT_LIMITS.MAX_CONFIDENCE_BOOST;
      tpOffset = ADJUSTMENT_LIMITS.MAX_TP_BOOST;
    } else if (winRate >= 55) {
      confidenceOffset = 0.01;
      tpOffset = 0.2;
    } else if (winRate <= 35) {
      confidenceOffset = ADJUSTMENT_LIMITS.MAX_CONFIDENCE_PENALTY;
      tpOffset = ADJUSTMENT_LIMITS.MAX_TP_PENALTY;
    } else if (winRate <= 45) {
      confidenceOffset = -0.01;
      tpOffset = -0.15;
    }
    
    if (currentStreak >= 3) {
      confidenceOffset = Math.min(confidenceOffset + 0.005, ADJUSTMENT_LIMITS.MAX_CONFIDENCE_BOOST);
      tpOffset = Math.min(tpOffset + 0.1, ADJUSTMENT_LIMITS.MAX_TP_BOOST);
    } else if (currentStreak <= -2) {
      confidenceOffset = Math.max(confidenceOffset - 0.01, ADJUSTMENT_LIMITS.MAX_CONFIDENCE_PENALTY);
      tpOffset = Math.max(tpOffset - 0.2, ADJUSTMENT_LIMITS.MAX_TP_PENALTY);
    }
    
    return { confidenceOffset, tpOffset };
  }

  private shouldBlacklist(
    totalTrades: number,
    winRate: number,
    currentStreak: number,
    netLoss: number
  ): { blacklist: boolean; reason?: string } {
    if (totalTrades < BLACKLIST_THRESHOLDS.MIN_TRADES_FOR_BLACKLIST) {
      return { blacklist: false };
    }
    
    if (currentStreak <= -BLACKLIST_THRESHOLDS.MAX_LOSS_STREAK) {
      return { 
        blacklist: true, 
        reason: `${Math.abs(currentStreak)} consecutive losses - pattern temporarily disabled` 
      };
    }
    
    if (winRate < BLACKLIST_THRESHOLDS.MIN_WIN_RATE_FOR_BLACKLIST && totalTrades >= 8) {
      return { 
        blacklist: true, 
        reason: `Win rate ${winRate.toFixed(1)}% too low after ${totalTrades} trades` 
      };
    }
    
    if (netLoss > 50 && totalTrades >= 6) {
      return {
        blacklist: true,
        reason: `Net loss $${netLoss.toFixed(2)} exceeded threshold`
      };
    }
    
    return { blacklist: false };
  }

  async checkBeforeTrade(sig: TradeSignature, requiredConfidence: number = 0.98): Promise<LearningCheck> {
    const signature = await this.findSignature(sig);
    
    if (!signature) {
      return {
        canTrade: true,
        confidenceAdjustment: 0,
        tpMultiplierAdjustment: 0,
      };
    }
    
    if (signature.isBlacklisted) {
      const blacklistedAt = signature.blacklistedAt;
      if (blacklistedAt) {
        const hoursSinceBlacklist = (Date.now() - new Date(blacklistedAt).getTime()) / (1000 * 60 * 60);
        if (hoursSinceBlacklist < 24) {
          return {
            canTrade: false,
            confidenceAdjustment: 0,
            tpMultiplierAdjustment: 0,
            reason: signature.blacklistReason || "Pattern is blacklisted",
          };
        }
        await db.update(tradeLearningSignatures)
          .set({
            isBlacklisted: false,
            blacklistReason: null,
            blacklistedAt: null,
            currentStreak: 0,
            maxWinStreak: 0,
            maxLossStreak: 0,
            totalProfit: "0.0000",
            totalLoss: "0.0000",
            avgWin: "0.0000",
            avgLoss: "0.0000",
            winningTrades: 0,
            losingTrades: 0,
            totalTrades: 0,
            winRate: "0.00",
            confidenceOffset: "0.0000",
            tpMultiplierOffset: "0.0000",
            updatedAt: new Date(),
          })
          .where(eq(tradeLearningSignatures.id, signature.id));
        
        return {
          canTrade: true,
          confidenceAdjustment: 0,
          tpMultiplierAdjustment: 0,
          reason: "Pattern reset after 24h cooldown - starting fresh",
        };
      }
    }
    
    const confidenceOffset = parseFloat(String(signature.confidenceOffset || 0));
    const tpOffset = parseFloat(String(signature.tpMultiplierOffset || 0));
    
    if (confidenceOffset < 0) {
      return {
        canTrade: false,
        confidenceAdjustment: 0,
        tpMultiplierAdjustment: 0,
        reason: `Pattern has negative performance history (${(confidenceOffset * 100).toFixed(1)}% penalty)`,
      };
    }
    
    return {
      canTrade: true,
      confidenceAdjustment: confidenceOffset,
      tpMultiplierAdjustment: tpOffset,
      reason: undefined,
    };
  }

  async getSignatureStats(symbol?: string): Promise<TradeLearningSignature[]> {
    const conditions = [eq(tradeLearningSignatures.mt5AccountId, this.mt5AccountId)];
    
    if (symbol) {
      conditions.push(eq(tradeLearningSignatures.symbol, symbol));
    }
    
    return db.select().from(tradeLearningSignatures).where(and(...conditions));
  }

  async resetBlacklist(signatureId: string): Promise<void> {
    await db.update(tradeLearningSignatures)
      .set({
        isBlacklisted: false,
        blacklistReason: null,
        blacklistedAt: null,
        currentStreak: 0,
        updatedAt: new Date(),
      })
      .where(eq(tradeLearningSignatures.id, signatureId));
  }
}

export function createLearningEngine(mt5AccountId: string): LearningEngine {
  return new LearningEngine(mt5AccountId);
}
