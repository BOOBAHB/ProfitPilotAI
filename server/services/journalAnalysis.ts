import { storage } from "../storage";
import type { TradeJournalEntry, InsertTradeJournalEntry, InsertTradeJournalInsight } from "@shared/schema";
import { createLearningEngine } from "./learningEngine";

export interface TradeData {
  positionId: string;
  symbol: string;
  tradeType: 'BUY' | 'SELL';
  volume: number;
  entryPrice: number;
  exitPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
  profit?: number;
  entryTime: Date;
  exitTime?: Date;
  confidenceScore?: number;
  patternName?: string;
  marketCondition?: string;
}

export interface JournalStats {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  totalProfit: number;
  avgProfit: number;
  avgHoldingTime: number;
  bestTrade: number;
  worstTrade: number;
  avgRiskReward: number;
  profitFactor: number;
  byCategory: Record<string, { count: number; winRate: number; profit: number }>;
  bySymbol: Record<string, { count: number; winRate: number; profit: number }>;
  bySession: Record<string, { count: number; winRate: number; profit: number }>;
}

class JournalAnalysisService {
  
  determineCategory(tradeData: TradeData): string {
    const holdingMinutes = tradeData.exitTime 
      ? (tradeData.exitTime.getTime() - tradeData.entryTime.getTime()) / 60000
      : 0;
    
    if (holdingMinutes < 5) return 'SCALP';
    if (holdingMinutes < 60) return 'INTRADAY';
    if (holdingMinutes < 1440) return 'SWING';
    return 'POSITION';
  }

  determineTradingSession(entryTime: Date): string {
    const hour = entryTime.getUTCHours();
    
    if (hour >= 0 && hour < 8) return 'ASIAN';
    if (hour >= 8 && hour < 13) return 'LONDON';
    if (hour >= 13 && hour < 17) return 'OVERLAP';
    if (hour >= 17 && hour < 22) return 'NEWYORK';
    return 'OVERNIGHT';
  }

  calculatePips(symbol: string, entryPrice: number, exitPrice: number, tradeType: string): number {
    const isJPY = symbol.includes('JPY');
    const isGold = symbol.includes('XAU');
    const isSilver = symbol.includes('XAG');
    
    let pipMultiplier = isJPY ? 100 : (isGold || isSilver) ? 10 : 10000;
    let priceDiff = tradeType === 'BUY' ? exitPrice - entryPrice : entryPrice - exitPrice;
    
    return Math.round(priceDiff * pipMultiplier * 10) / 10;
  }

  calculateRiskReward(entryPrice: number, exitPrice: number, stopLoss: number | undefined, tradeType: string): number | null {
    if (!stopLoss) return null;
    
    const risk = Math.abs(entryPrice - stopLoss);
    const reward = tradeType === 'BUY' 
      ? exitPrice - entryPrice 
      : entryPrice - exitPrice;
    
    if (risk === 0) return null;
    return Math.round((reward / risk) * 100) / 100;
  }

  gradeScore(trade: Partial<TradeJournalEntry>): string {
    let score = 50;
    
    const profit = parseFloat(trade.profit as string || '0');
    if (profit > 0) score += 20;
    if (profit > 50) score += 10;
    if (profit < 0) score -= 15;
    if (profit < -50) score -= 15;
    
    const rr = parseFloat(trade.riskRewardRatio as string || '0');
    if (rr >= 2) score += 15;
    else if (rr >= 1.5) score += 10;
    else if (rr >= 1) score += 5;
    else if (rr < 0) score -= 10;
    
    const confidence = parseFloat(trade.confidenceScore as string || '0');
    if (confidence >= 0.95) score += 10;
    else if (confidence >= 0.8) score += 5;
    else if (confidence < 0.6) score -= 5;
    
    if (trade.tradingSession === 'OVERLAP') score += 5;
    else if (trade.tradingSession === 'LONDON' || trade.tradingSession === 'NEWYORK') score += 3;
    
    if (score >= 85) return 'A';
    if (score >= 70) return 'B';
    if (score >= 55) return 'C';
    if (score >= 40) return 'D';
    return 'F';
  }

  generateAIAnalysis(trade: Partial<TradeJournalEntry>): { 
    aiCategory: string;
    aiStrengths: string;
    aiWeaknesses: string;
    aiSuggestion: string;
    aiSentiment: string;
  } {
    const profit = parseFloat(trade.profit as string || '0');
    const rr = parseFloat(trade.riskRewardRatio as string || '0');
    const confidence = parseFloat(trade.confidenceScore as string || '0');
    const holdingTime = trade.holdingTimeMinutes || 0;
    
    const strengths: string[] = [];
    const weaknesses: string[] = [];
    const suggestions: string[] = [];
    
    if (profit > 0) {
      strengths.push('Profitable trade execution');
      if (profit > 100) strengths.push('High profit capture');
    } else {
      weaknesses.push('Loss-making trade');
      if (profit < -100) weaknesses.push('Significant drawdown');
    }
    
    if (rr >= 2) {
      strengths.push('Excellent risk-to-reward ratio');
    } else if (rr < 1 && rr > 0) {
      weaknesses.push('Risk outweighs potential reward');
      suggestions.push('Wait for setups with R:R of at least 1.5:1');
    }
    
    if (confidence >= 0.95) {
      strengths.push('High-confidence signal');
    } else if (confidence < 0.7) {
      weaknesses.push('Low confidence entry');
      suggestions.push('Consider waiting for stronger confirmation signals');
    }
    
    if (trade.tradingSession === 'OVERLAP') {
      strengths.push('Traded during optimal liquidity window');
    } else if (trade.tradingSession === 'ASIAN' || trade.tradingSession === 'OVERNIGHT') {
      weaknesses.push('Lower liquidity session');
      suggestions.push('Focus on London/NY overlap for better fills');
    }
    
    if (holdingTime > 0 && holdingTime < 2) {
      weaknesses.push('Very short holding time');
      suggestions.push('Allow trades more time to develop');
    }
    
    if (trade.category === 'SCALP' && holdingTime > 15) {
      weaknesses.push('Scalp trade held too long');
      suggestions.push('Set tighter exits for scalp trades');
    }
    
    if (trade.marketCondition === 'RANGING' && trade.category !== 'RANGE') {
      suggestions.push('Consider range-bound strategies during sideways markets');
    }
    
    if (trade.marketCondition === 'VOLATILE') {
      if (profit > 0) {
        strengths.push('Navigated volatility successfully');
      } else {
        suggestions.push('Reduce position size in volatile conditions');
      }
    }
    
    let aiCategory = trade.category || 'UNKNOWN';
    if (holdingTime < 5 && profit > 0) aiCategory = 'SCALP';
    else if (trade.marketCondition === 'TRENDING' && profit > 0) aiCategory = 'TREND_FOLLOW';
    else if (trade.setupType?.includes('Reversal')) aiCategory = 'REVERSAL';
    
    const aiSentiment = profit > 50 ? 'POSITIVE' : profit > 0 ? 'NEUTRAL' : 'NEGATIVE';
    
    return {
      aiCategory,
      aiStrengths: strengths.length > 0 ? strengths.join('. ') : 'Standard trade execution',
      aiWeaknesses: weaknesses.length > 0 ? weaknesses.join('. ') : 'No major issues identified',
      aiSuggestion: suggestions.length > 0 ? suggestions[0] : 'Continue following your trading plan',
      aiSentiment
    };
  }

  async createJournalEntry(mt5AccountId: string, tradeData: TradeData): Promise<TradeJournalEntry> {
    const existing = await storage.getJournalEntryByPositionId(tradeData.positionId);
    if (existing) {
      return existing;
    }
    
    const holdingMinutes = tradeData.exitTime 
      ? Math.round((tradeData.exitTime.getTime() - tradeData.entryTime.getTime()) / 60000)
      : undefined;
    
    const category = this.determineCategory(tradeData);
    const tradingSession = this.determineTradingSession(tradeData.entryTime);
    const pips = tradeData.exitPrice 
      ? this.calculatePips(tradeData.symbol, tradeData.entryPrice, tradeData.exitPrice, tradeData.tradeType)
      : undefined;
    const rr = tradeData.exitPrice 
      ? this.calculateRiskReward(tradeData.entryPrice, tradeData.exitPrice, tradeData.stopLoss, tradeData.tradeType)
      : undefined;
    
    const entryData: InsertTradeJournalEntry = {
      mt5AccountId,
      positionId: tradeData.positionId,
      symbol: tradeData.symbol,
      tradeType: tradeData.tradeType,
      volume: tradeData.volume.toString(),
      entryPrice: tradeData.entryPrice.toString(),
      exitPrice: tradeData.exitPrice?.toString(),
      stopLoss: tradeData.stopLoss?.toString(),
      takeProfit: tradeData.takeProfit?.toString(),
      profit: tradeData.profit?.toString(),
      pips: pips?.toString(),
      holdingTimeMinutes: holdingMinutes,
      category,
      setupType: tradeData.patternName,
      marketCondition: tradeData.marketCondition,
      tradingSession,
      riskRewardRatio: rr?.toString(),
      confidenceScore: tradeData.confidenceScore?.toString(),
      entryTime: tradeData.entryTime,
      exitTime: tradeData.exitTime,
    };
    
    const gradeScore = this.gradeScore(entryData as Partial<TradeJournalEntry>);
    const aiAnalysis = this.generateAIAnalysis(entryData as Partial<TradeJournalEntry>);
    
    const entry = await storage.createJournalEntry({
      ...entryData,
      gradeScore,
      ...aiAnalysis,
    });
    
    await storage.updateJournalEntry(entry.id, { analyzedAt: new Date() });
    
    await this.updateInsights(mt5AccountId, entry);
    
    return entry;
  }

  async updateEntryOnClose(
    positionId: string, 
    exitPrice: number, 
    profit: number, 
    exitTime: Date
  ): Promise<TradeJournalEntry | undefined> {
    const entry = await storage.getJournalEntryByPositionId(positionId);
    if (!entry) return undefined;
    
    const holdingMinutes = Math.round((exitTime.getTime() - entry.entryTime.getTime()) / 60000);
    const pips = this.calculatePips(entry.symbol, parseFloat(entry.entryPrice), exitPrice, entry.tradeType);
    const rr = this.calculateRiskReward(
      parseFloat(entry.entryPrice), 
      exitPrice, 
      entry.stopLoss ? parseFloat(entry.stopLoss) : undefined, 
      entry.tradeType
    );
    
    const category = holdingMinutes < 5 ? 'SCALP' : 
                     holdingMinutes < 60 ? 'INTRADAY' : 
                     holdingMinutes < 1440 ? 'SWING' : 'POSITION';
    
    const updates: Partial<TradeJournalEntry> = {
      exitPrice: exitPrice.toString(),
      profit: profit.toString(),
      pips: pips.toString(),
      holdingTimeMinutes: holdingMinutes,
      riskRewardRatio: rr?.toString(),
      category,
      exitTime,
    };
    
    const gradeScore = this.gradeScore({ ...entry, ...updates });
    const aiAnalysis = this.generateAIAnalysis({ ...entry, ...updates });
    
    await storage.updateJournalEntry(entry.id, {
      ...updates,
      gradeScore,
      ...aiAnalysis,
      analyzedAt: new Date(),
    });
    
    const updatedEntry = await storage.getJournalEntry(entry.id);
    if (updatedEntry) {
      await this.updateInsights(entry.mt5AccountId, updatedEntry);
      
      await this.recordToLearningEngine(entry.mt5AccountId, updatedEntry);
    }
    
    return updatedEntry;
  }

  private async recordToLearningEngine(mt5AccountId: string, entry: TradeJournalEntry): Promise<void> {
    try {
      const hasRequiredContext = entry.marketCondition && entry.tradingSession && entry.setupType;
      if (!hasRequiredContext) {
        console.log('[JournalAnalysis] Skipping learning update - missing required context (regime/session/setup)');
        return;
      }
      
      const learningEngine = createLearningEngine(mt5AccountId);
      const profit = parseFloat(entry.profit || '0');
      const isWin = profit > 0;
      
      await learningEngine.recordTradeOutcome(
        {
          symbol: entry.symbol,
          tradeDirection: entry.tradeType as 'BUY' | 'SELL',
          marketRegime: entry.marketCondition || undefined,
          tradingSession: entry.tradingSession || undefined,
          setupType: entry.setupType || undefined,
        },
        {
          profit,
          isWin,
        }
      );
    } catch (error) {
      console.error('[JournalAnalysis] Failed to record to learning engine:', error);
    }
  }

  async updateInsights(mt5AccountId: string, entry: TradeJournalEntry): Promise<void> {
    if (!entry.exitTime || entry.profit === null) return;
    
    const profit = parseFloat(entry.profit);
    const isWin = profit > 0;
    
    const dateKey = entry.entryTime.toISOString().split('T')[0];
    await this.upsertInsight(mt5AccountId, 'DAILY', dateKey, entry);
    
    if (entry.category) {
      await this.upsertInsight(mt5AccountId, 'CATEGORY', entry.category, entry);
    }
    
    await this.upsertInsight(mt5AccountId, 'SYMBOL', entry.symbol, entry);
    
    if (entry.tradingSession) {
      await this.upsertInsight(mt5AccountId, 'SESSION', entry.tradingSession, entry);
    }
  }

  private async upsertInsight(
    mt5AccountId: string, 
    type: string, 
    key: string, 
    entry: TradeJournalEntry
  ): Promise<void> {
    const existing = await storage.getJournalInsight(mt5AccountId, type, key);
    const profit = parseFloat(entry.profit || '0');
    const holdingTime = entry.holdingTimeMinutes || 0;
    const rr = parseFloat(entry.riskRewardRatio || '0');
    const isWin = profit > 0;
    
    if (existing) {
      const totalTrades = (existing.totalTrades || 0) + 1;
      const winningTrades = (existing.winningTrades || 0) + (isWin ? 1 : 0);
      const losingTrades = (existing.losingTrades || 0) + (isWin ? 0 : 1);
      const totalProfit = parseFloat(existing.totalProfit || '0') + profit;
      const avgProfit = totalProfit / totalTrades;
      const existingHoldingTime = existing.avgHoldingTime || 0;
      const avgHoldingTime = Math.round((existingHoldingTime * (totalTrades - 1) + holdingTime) / totalTrades);
      const existingRR = parseFloat(existing.avgRiskReward || '0');
      const avgRR = ((existingRR * (totalTrades - 1)) + rr) / totalTrades;
      
      const bestTrade = Math.max(parseFloat(existing.bestTrade || '0'), profit);
      const worstTrade = Math.min(parseFloat(existing.worstTrade || '0'), profit);
      
      const winRate = totalTrades > 0 ? (winningTrades / totalTrades) * 100 : 0;
      
      const aiInsight = this.generateInsightText(type, key, winRate, avgProfit, totalTrades);
      const aiRecommendation = this.generateRecommendation(type, key, winRate, avgProfit, avgRR);
      
      await storage.upsertJournalInsight({
        mt5AccountId,
        insightType: type,
        insightKey: key,
        totalTrades,
        winningTrades,
        losingTrades,
        winRate: winRate.toFixed(2),
        totalProfit: totalProfit.toFixed(2),
        avgProfit: avgProfit.toFixed(2),
        avgHoldingTime,
        bestTrade: bestTrade.toFixed(2),
        worstTrade: worstTrade.toFixed(2),
        avgRiskReward: avgRR.toFixed(2),
        aiInsight,
        aiRecommendation,
      });
    } else {
      const winRate = isWin ? 100 : 0;
      const aiInsight = `First ${type.toLowerCase()} entry for ${key}`;
      const aiRecommendation = 'Collect more data for meaningful insights';
      
      await storage.upsertJournalInsight({
        mt5AccountId,
        insightType: type,
        insightKey: key,
        totalTrades: 1,
        winningTrades: isWin ? 1 : 0,
        losingTrades: isWin ? 0 : 1,
        winRate: winRate.toFixed(2),
        totalProfit: profit.toFixed(2),
        avgProfit: profit.toFixed(2),
        avgHoldingTime: holdingTime,
        bestTrade: profit.toFixed(2),
        worstTrade: profit.toFixed(2),
        avgRiskReward: rr.toFixed(2),
        aiInsight,
        aiRecommendation,
      });
    }
  }

  private generateInsightText(type: string, key: string, winRate: number, avgProfit: number, totalTrades: number): string {
    if (type === 'DAILY') {
      if (avgProfit > 0) {
        return `Profitable day with ${winRate.toFixed(1)}% win rate across ${totalTrades} trades`;
      }
      return `Challenging day with ${totalTrades} trades. Focus on quality over quantity`;
    }
    
    if (type === 'CATEGORY') {
      if (winRate >= 60) {
        return `Strong performance in ${key} trades with ${winRate.toFixed(1)}% win rate`;
      }
      return `${key} strategy showing ${winRate.toFixed(1)}% success rate. Review entry criteria`;
    }
    
    if (type === 'SYMBOL') {
      if (avgProfit > 0) {
        return `${key} is profitable with avg ${avgProfit.toFixed(2)} per trade`;
      }
      return `${key} performance needs review. Consider position sizing`;
    }
    
    if (type === 'SESSION') {
      if (winRate >= 55) {
        return `${key} session is performing well with ${winRate.toFixed(1)}% win rate`;
      }
      return `${key} session trades showing mixed results`;
    }
    
    return `${totalTrades} trades analyzed for ${key}`;
  }

  private generateRecommendation(type: string, key: string, winRate: number, avgProfit: number, avgRR: number): string {
    if (winRate < 40) {
      return 'Consider pausing this strategy and reviewing entry criteria';
    }
    
    if (avgRR < 1) {
      return 'Improve risk-reward ratio by setting tighter stops or wider targets';
    }
    
    if (avgProfit < 0) {
      return 'Reduce position size until strategy shows consistent profits';
    }
    
    if (winRate >= 60 && avgProfit > 0) {
      return 'Strong performance! Consider slightly increasing position size';
    }
    
    if (type === 'SESSION' && winRate < 50) {
      return `Consider avoiding trading during ${key} session`;
    }
    
    if (type === 'SYMBOL' && winRate < 45) {
      return `Focus on other pairs. ${key} may not suit your strategy`;
    }
    
    return 'Continue following your trading plan consistently';
  }

  async getJournalStats(mt5AccountId: string, days: number = 30): Promise<JournalStats> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    
    const entries = await storage.getJournalEntriesByDateRange(mt5AccountId, startDate, new Date());
    const closedEntries = entries.filter(e => e.exitTime && e.profit !== null);
    
    const stats: JournalStats = {
      totalTrades: closedEntries.length,
      winningTrades: 0,
      losingTrades: 0,
      winRate: 0,
      totalProfit: 0,
      avgProfit: 0,
      avgHoldingTime: 0,
      bestTrade: 0,
      worstTrade: 0,
      avgRiskReward: 0,
      profitFactor: 0,
      byCategory: {},
      bySymbol: {},
      bySession: {},
    };
    
    if (closedEntries.length === 0) return stats;
    
    let totalHoldingTime = 0;
    let totalRR = 0;
    let rrCount = 0;
    let totalWins = 0;
    let totalLosses = 0;
    
    closedEntries.forEach(entry => {
      const profit = parseFloat(entry.profit || '0');
      const holdingTime = entry.holdingTimeMinutes || 0;
      const rr = parseFloat(entry.riskRewardRatio || '0');
      
      stats.totalProfit += profit;
      totalHoldingTime += holdingTime;
      
      if (profit > 0) {
        stats.winningTrades++;
        totalWins += profit;
        stats.bestTrade = Math.max(stats.bestTrade, profit);
      } else {
        stats.losingTrades++;
        totalLosses += Math.abs(profit);
        stats.worstTrade = Math.min(stats.worstTrade, profit);
      }
      
      if (rr) {
        totalRR += rr;
        rrCount++;
      }
      
      if (entry.category) {
        if (!stats.byCategory[entry.category]) {
          stats.byCategory[entry.category] = { count: 0, winRate: 0, profit: 0 };
        }
        stats.byCategory[entry.category].count++;
        stats.byCategory[entry.category].profit += profit;
        if (profit > 0) {
          stats.byCategory[entry.category].winRate++;
        }
      }
      
      if (!stats.bySymbol[entry.symbol]) {
        stats.bySymbol[entry.symbol] = { count: 0, winRate: 0, profit: 0 };
      }
      stats.bySymbol[entry.symbol].count++;
      stats.bySymbol[entry.symbol].profit += profit;
      if (profit > 0) {
        stats.bySymbol[entry.symbol].winRate++;
      }
      
      if (entry.tradingSession) {
        if (!stats.bySession[entry.tradingSession]) {
          stats.bySession[entry.tradingSession] = { count: 0, winRate: 0, profit: 0 };
        }
        stats.bySession[entry.tradingSession].count++;
        stats.bySession[entry.tradingSession].profit += profit;
        if (profit > 0) {
          stats.bySession[entry.tradingSession].winRate++;
        }
      }
    });
    
    stats.winRate = closedEntries.length > 0 ? (stats.winningTrades / closedEntries.length) * 100 : 0;
    stats.avgProfit = closedEntries.length > 0 ? stats.totalProfit / closedEntries.length : 0;
    stats.avgHoldingTime = closedEntries.length > 0 ? Math.round(totalHoldingTime / closedEntries.length) : 0;
    stats.avgRiskReward = rrCount > 0 ? totalRR / rrCount : 0;
    stats.profitFactor = totalLosses > 0 ? totalWins / totalLosses : totalWins > 0 ? 999 : 0;
    
    Object.keys(stats.byCategory).forEach(cat => {
      stats.byCategory[cat].winRate = (stats.byCategory[cat].winRate / stats.byCategory[cat].count) * 100;
    });
    Object.keys(stats.bySymbol).forEach(sym => {
      stats.bySymbol[sym].winRate = (stats.bySymbol[sym].winRate / stats.bySymbol[sym].count) * 100;
    });
    Object.keys(stats.bySession).forEach(sess => {
      stats.bySession[sess].winRate = (stats.bySession[sess].winRate / stats.bySession[sess].count) * 100;
    });
    
    return stats;
  }

  async getTopInsights(mt5AccountId: string, limit: number = 5): Promise<{ 
    bestPerformers: { key: string; type: string; winRate: number; profit: number }[];
    needsImprovement: { key: string; type: string; winRate: number; suggestion: string }[];
  }> {
    const allInsights = await Promise.all([
      storage.getJournalInsightsByType(mt5AccountId, 'CATEGORY'),
      storage.getJournalInsightsByType(mt5AccountId, 'SYMBOL'),
      storage.getJournalInsightsByType(mt5AccountId, 'SESSION'),
    ]);
    
    const insights = allInsights.flat().filter(i => (i.totalTrades || 0) >= 3);
    
    const sorted = insights.sort((a, b) => {
      const profitA = parseFloat(a.totalProfit || '0');
      const profitB = parseFloat(b.totalProfit || '0');
      return profitB - profitA;
    });
    
    const bestPerformers = sorted
      .filter(i => parseFloat(i.totalProfit || '0') > 0)
      .slice(0, limit)
      .map(i => ({
        key: i.insightKey,
        type: i.insightType,
        winRate: parseFloat(i.winRate || '0'),
        profit: parseFloat(i.totalProfit || '0'),
      }));
    
    const needsImprovement = sorted
      .filter(i => parseFloat(i.winRate || '0') < 50)
      .slice(0, limit)
      .map(i => ({
        key: i.insightKey,
        type: i.insightType,
        winRate: parseFloat(i.winRate || '0'),
        suggestion: i.aiRecommendation || 'Review trading strategy',
      }));
    
    return { bestPerformers, needsImprovement };
  }

  // ═══════════════════════════════════════════════════════════════════════
  // AI IMPROVEMENT REPORT - Comprehensive analysis with actionable suggestions
  // ═══════════════════════════════════════════════════════════════════════
  async generateAIImprovementReport(mt5AccountId: string): Promise<{
    overallScore: number;
    overallGrade: string;
    tradingStyle: string;
    behavioralPatterns: Array<{
      pattern: string;
      type: 'strength' | 'weakness' | 'neutral';
      description: string;
      suggestion?: string;
    }>;
    topImprovements: Array<{
      area: string;
      priority: 'high' | 'medium' | 'low';
      currentValue: string;
      targetValue: string;
      actionSteps: string[];
    }>;
    weeklyGoals: string[];
    riskProfile: {
      type: string;
      assessment: string;
      recommendation: string;
    };
    tradingPatternAnalysis: {
      mostProfitableTime: string;
      leastProfitableTime: string;
      bestSymbols: string[];
      avoidSymbols: string[];
      optimalHoldTime: string;
    };
  }> {
    const entries = await storage.getJournalEntries(mt5AccountId, 100);
    const closedEntries = entries.filter(e => e.exitTime && e.profit !== null);
    
    if (closedEntries.length < 5) {
      return {
        overallScore: 0,
        overallGrade: 'N/A',
        tradingStyle: 'Insufficient Data',
        behavioralPatterns: [{
          pattern: 'New Trader',
          type: 'neutral',
          description: 'Complete at least 5 trades to receive personalized AI analysis',
        }],
        topImprovements: [],
        weeklyGoals: ['Complete 5 trades to unlock AI analysis'],
        riskProfile: {
          type: 'Unknown',
          assessment: 'Need more trade data',
          recommendation: 'Focus on consistent small trades to build history',
        },
        tradingPatternAnalysis: {
          mostProfitableTime: 'N/A',
          leastProfitableTime: 'N/A',
          bestSymbols: [],
          avoidSymbols: [],
          optimalHoldTime: 'N/A',
        },
      };
    }

    // Calculate overall metrics
    const stats = await this.getJournalStats(mt5AccountId, 90);
    const behavioralPatterns: Array<{ pattern: string; type: 'strength' | 'weakness' | 'neutral'; description: string; suggestion?: string }> = [];
    const topImprovements: Array<{ area: string; priority: 'high' | 'medium' | 'low'; currentValue: string; targetValue: string; actionSteps: string[] }> = [];

    // Determine trading style
    let tradingStyle = 'Mixed';
    const avgHoldTime = stats.avgHoldingTime;
    if (avgHoldTime < 10) tradingStyle = 'Scalper';
    else if (avgHoldTime < 60) tradingStyle = 'Day Trader';
    else if (avgHoldTime < 1440) tradingStyle = 'Swing Trader';
    else tradingStyle = 'Position Trader';

    // Analyze behavioral patterns
    // 1. Win rate pattern
    if (stats.winRate >= 60) {
      behavioralPatterns.push({
        pattern: 'High Win Rate',
        type: 'strength',
        description: `${stats.winRate.toFixed(1)}% win rate is excellent. You have good entry timing.`,
      });
    } else if (stats.winRate < 40) {
      behavioralPatterns.push({
        pattern: 'Low Win Rate',
        type: 'weakness',
        description: `${stats.winRate.toFixed(1)}% win rate needs improvement.`,
        suggestion: 'Wait for higher confluence signals before entering trades.',
      });
      topImprovements.push({
        area: 'Win Rate',
        priority: 'high',
        currentValue: `${stats.winRate.toFixed(1)}%`,
        targetValue: '55%+',
        actionSteps: [
          'Only take trades with 3+ indicator confluence',
          'Wait for price to confirm pattern before entry',
          'Avoid trading during low-liquidity sessions',
        ],
      });
    }

    // 2. Risk-reward pattern
    if (stats.avgRiskReward >= 2) {
      behavioralPatterns.push({
        pattern: 'Excellent Risk Management',
        type: 'strength',
        description: `Average R:R of ${stats.avgRiskReward.toFixed(2)}:1 is institutional-grade.`,
      });
    } else if (stats.avgRiskReward < 1) {
      behavioralPatterns.push({
        pattern: 'Poor Risk-Reward',
        type: 'weakness',
        description: 'You risk more than you stand to gain on average.',
        suggestion: 'Set take profit at least 1.5x your stop loss distance.',
      });
      topImprovements.push({
        area: 'Risk-Reward Ratio',
        priority: 'high',
        currentValue: `${stats.avgRiskReward.toFixed(2)}:1`,
        targetValue: '1.5:1 minimum',
        actionSteps: [
          'Calculate R:R before entering any trade',
          'Move stop to breakeven after 1R profit',
          'Use trailing stops to lock in profits',
        ],
      });
    }

    // 3. Overtrading analysis
    const recentEntries = closedEntries.slice(0, 20);
    const losingStreaks = this.findLosingStreaks(recentEntries);
    if (losingStreaks.maxStreak >= 4) {
      behavioralPatterns.push({
        pattern: 'Revenge Trading Risk',
        type: 'weakness',
        description: `Detected ${losingStreaks.maxStreak} consecutive losses. This may indicate emotional trading.`,
        suggestion: 'Take a break after 3 consecutive losses. Return after mental reset.',
      });
    }

    // 4. Session timing analysis
    const sessionProfits: Record<string, { profit: number; count: number }> = {};
    closedEntries.forEach(e => {
      const session = e.tradingSession || 'UNKNOWN';
      if (!sessionProfits[session]) sessionProfits[session] = { profit: 0, count: 0 };
      sessionProfits[session].profit += parseFloat(e.profit || '0');
      sessionProfits[session].count++;
    });

    let bestSession = { name: '', avgProfit: -Infinity };
    let worstSession = { name: '', avgProfit: Infinity };
    Object.entries(sessionProfits).forEach(([session, data]) => {
      const avg = data.profit / data.count;
      if (avg > bestSession.avgProfit) bestSession = { name: session, avgProfit: avg };
      if (avg < worstSession.avgProfit && data.count >= 3) worstSession = { name: session, avgProfit: avg };
    });

    if (worstSession.avgProfit < 0) {
      behavioralPatterns.push({
        pattern: 'Session Weakness',
        type: 'weakness',
        description: `${worstSession.name} session shows consistent losses.`,
        suggestion: `Consider avoiding trading during ${worstSession.name} or reduce position size.`,
      });
    }

    if (bestSession.avgProfit > 0) {
      behavioralPatterns.push({
        pattern: 'Optimal Trading Time',
        type: 'strength',
        description: `${bestSession.name} session is your most profitable.`,
      });
    }

    // 5. Symbol analysis
    const symbolProfits: Record<string, { profit: number; count: number; wins: number }> = {};
    closedEntries.forEach(e => {
      if (!symbolProfits[e.symbol]) symbolProfits[e.symbol] = { profit: 0, count: 0, wins: 0 };
      const profit = parseFloat(e.profit || '0');
      symbolProfits[e.symbol].profit += profit;
      symbolProfits[e.symbol].count++;
      if (profit > 0) symbolProfits[e.symbol].wins++;
    });

    const bestSymbols = Object.entries(symbolProfits)
      .filter(([_, data]) => data.count >= 3 && data.profit > 0)
      .sort((a, b) => b[1].profit - a[1].profit)
      .slice(0, 3)
      .map(([sym]) => sym);

    const avoidSymbols = Object.entries(symbolProfits)
      .filter(([_, data]) => data.count >= 3 && data.profit < 0)
      .sort((a, b) => a[1].profit - b[1].profit)
      .slice(0, 3)
      .map(([sym]) => sym);

    if (avoidSymbols.length > 0) {
      behavioralPatterns.push({
        pattern: 'Symbol Weakness',
        type: 'weakness',
        description: `Losing money on: ${avoidSymbols.join(', ')}`,
        suggestion: `Focus on your profitable symbols: ${bestSymbols.length > 0 ? bestSymbols.join(', ') : 'N/A'}`,
      });
    }

    // 6. Holding time analysis
    const holdTimeGroups = { quick: 0, optimal: 0, long: 0 };
    const holdTimeProfits = { quick: 0, optimal: 0, long: 0 };
    closedEntries.forEach(e => {
      const holdTime = e.holdingTimeMinutes || 0;
      const profit = parseFloat(e.profit || '0');
      if (holdTime < 5) {
        holdTimeGroups.quick++;
        holdTimeProfits.quick += profit;
      } else if (holdTime < 60) {
        holdTimeGroups.optimal++;
        holdTimeProfits.optimal += profit;
      } else {
        holdTimeGroups.long++;
        holdTimeProfits.long += profit;
      }
    });

    let optimalHoldTime = 'Medium (5-60 min)';
    if (holdTimeGroups.quick > 0 && holdTimeProfits.quick / holdTimeGroups.quick > holdTimeProfits.optimal / (holdTimeGroups.optimal || 1)) {
      optimalHoldTime = 'Quick Scalps (< 5 min)';
    } else if (holdTimeGroups.long > 0 && holdTimeProfits.long / holdTimeGroups.long > holdTimeProfits.optimal / (holdTimeGroups.optimal || 1)) {
      optimalHoldTime = 'Long Holds (60+ min)';
    }

    // Calculate overall score
    let overallScore = 50;
    if (stats.winRate >= 55) overallScore += 15;
    if (stats.avgRiskReward >= 1.5) overallScore += 15;
    if (stats.profitFactor >= 1.5) overallScore += 10;
    if (bestSession.avgProfit > 0) overallScore += 5;
    if (losingStreaks.maxStreak < 3) overallScore += 5;
    
    // Deductions
    if (stats.winRate < 40) overallScore -= 15;
    if (stats.avgRiskReward < 1) overallScore -= 10;
    if (avoidSymbols.length > 2) overallScore -= 5;
    if (losingStreaks.maxStreak >= 5) overallScore -= 10;

    overallScore = Math.max(0, Math.min(100, overallScore));
    
    let overallGrade = 'F';
    if (overallScore >= 90) overallGrade = 'A+';
    else if (overallScore >= 85) overallGrade = 'A';
    else if (overallScore >= 80) overallGrade = 'B+';
    else if (overallScore >= 70) overallGrade = 'B';
    else if (overallScore >= 60) overallGrade = 'C+';
    else if (overallScore >= 50) overallGrade = 'C';
    else if (overallScore >= 40) overallGrade = 'D';

    // Generate weekly goals
    const weeklyGoals: string[] = [];
    if (stats.winRate < 50) weeklyGoals.push('Achieve 50%+ win rate this week');
    if (stats.avgRiskReward < 1.5) weeklyGoals.push('Maintain minimum 1.5:1 R:R on all trades');
    if (bestSession.name) weeklyGoals.push(`Focus trading during ${bestSession.name} session`);
    if (bestSymbols.length > 0) weeklyGoals.push(`Prioritize trades on ${bestSymbols[0]}`);
    if (weeklyGoals.length === 0) weeklyGoals.push('Maintain current performance levels');

    // Risk profile assessment
    const avgVolume = closedEntries.reduce((sum, e) => sum + parseFloat(e.volume || '0'), 0) / closedEntries.length;
    let riskType = 'Moderate';
    let riskAssessment = 'Balanced approach to risk';
    let riskRecommendation = 'Current risk levels are appropriate';

    if (avgVolume > 0.5 || stats.worstTrade < -100) {
      riskType = 'Aggressive';
      riskAssessment = 'High position sizes detected';
      riskRecommendation = 'Consider reducing position sizes to 1-2% risk per trade';
    } else if (avgVolume < 0.02 && stats.avgProfit < 5) {
      riskType = 'Conservative';
      riskAssessment = 'Small position sizes limit profit potential';
      riskRecommendation = 'Gradually increase position size as confidence grows';
    }

    return {
      overallScore,
      overallGrade,
      tradingStyle,
      behavioralPatterns,
      topImprovements,
      weeklyGoals,
      riskProfile: {
        type: riskType,
        assessment: riskAssessment,
        recommendation: riskRecommendation,
      },
      tradingPatternAnalysis: {
        mostProfitableTime: bestSession.name || 'N/A',
        leastProfitableTime: worstSession.name || 'N/A',
        bestSymbols,
        avoidSymbols,
        optimalHoldTime,
      },
    };
  }

  private findLosingStreaks(entries: TradeJournalEntry[]): { maxStreak: number; currentStreak: number } {
    let maxStreak = 0;
    let currentStreak = 0;
    
    for (const entry of entries) {
      const profit = parseFloat(entry.profit || '0');
      if (profit < 0) {
        currentStreak++;
        maxStreak = Math.max(maxStreak, currentStreak);
      } else {
        currentStreak = 0;
      }
    }
    
    return { maxStreak, currentStreak };
  }
}

export const journalAnalysis = new JournalAnalysisService();
