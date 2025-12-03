import { db } from "./db";
import { 
  type User, type InsertUser,
  type Mt5Account, type InsertMt5Account,
  type Trade, type InsertTrade,
  type DetectedPattern, type InsertDetectedPattern,
  type TradeSignal, type InsertTradeSignal,
  type DailyLossTracking, type InsertDailyLossTracking,
  type DailyProfitTracking, type InsertDailyProfitTracking,
  type WithdrawalRequest, type InsertWithdrawalRequest,
  type TradeJournalEntry, type InsertTradeJournalEntry,
  type TradeJournalInsight, type InsertTradeJournalInsight,
  type MetaapiToken, type InsertMetaapiToken,
  users, mt5Accounts, trades, detectedPatterns, tradeSignals, dailyLossTracking, dailyProfitTracking, withdrawalRequests, tradeJournalEntries, tradeJournalInsights, metaapiTokens
} from "@shared/schema";
import { eq, desc, and, gte, lte, sql } from "drizzle-orm";

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  // MetaAPI Tokens
  getMetaapiToken(id: string): Promise<MetaapiToken | undefined>;
  getMetaapiTokensByUserId(userId: string): Promise<MetaapiToken[]>;
  getActiveMetaapiToken(userId: string): Promise<MetaapiToken | undefined>;
  createMetaapiToken(token: InsertMetaapiToken): Promise<MetaapiToken>;
  activateMetaapiToken(id: string, userId: string): Promise<MetaapiToken>;
  deactivateAllTokens(userId: string): Promise<void>;
  deleteMetaapiToken(id: string): Promise<void>;

  // MT5 Accounts
  getMt5Account(id: string): Promise<Mt5Account | undefined>;
  getMt5AccountsByUserId(userId: string): Promise<Mt5Account[]>;
  createMt5Account(account: InsertMt5Account): Promise<Mt5Account>;
  updateMt5AccountConnection(id: string, isConnected: boolean, metaApiAccountId?: string): Promise<void>;
  deleteMt5Account(id: string): Promise<void>;

  // Trades
  getTrade(id: string): Promise<Trade | undefined>;
  getTradesByAccountId(mt5AccountId: string): Promise<Trade[]>;
  getOpenTrades(mt5AccountId: string): Promise<Trade[]>;
  createTrade(trade: InsertTrade): Promise<Trade>;
  updateTrade(id: string, updates: Partial<Trade>): Promise<void>;

  // Detected Patterns
  getRecentPatterns(mt5AccountId: string, limit?: number): Promise<DetectedPattern[]>;
  createDetectedPattern(pattern: InsertDetectedPattern): Promise<DetectedPattern>;

  // Trade Signals
  getRecentSignals(limit?: number): Promise<TradeSignal[]>;
  createTradeSignal(signal: InsertTradeSignal): Promise<TradeSignal>;
  markSignalExecuted(id: string): Promise<void>;

  // Daily Loss Tracking
  getDailyLoss(mt5AccountId: string, date: string): Promise<DailyLossTracking | undefined>;
  updateDailyLoss(mt5AccountId: string, date: string, lossAmount: number, maxLossPercent: number): Promise<DailyLossTracking>;
  checkDailyLossLimit(mt5AccountId: string, date: string, accountBalance: number, maxLossPercent: number): Promise<{ isLocked: boolean; currentLoss: number; maxLoss: number }>;

  // Daily Profit Tracking
  getDailyProfit(mt5AccountId: string, date: string): Promise<DailyProfitTracking | undefined>;
  updateDailyProfit(mt5AccountId: string, date: string, profitAmount: number, isWin: boolean): Promise<DailyProfitTracking>;
  getDailyPnLSummary(mt5AccountId: string, date: string): Promise<{ totalProfit: number; totalLoss: number; netPnL: number; winningTrades: number; losingTrades: number; winRate: number }>;

  // Withdrawal Requests
  createWithdrawalRequest(request: InsertWithdrawalRequest): Promise<WithdrawalRequest>;
  getWithdrawalRequests(mt5AccountId: string): Promise<WithdrawalRequest[]>;
  getWithdrawalRequest(id: string): Promise<WithdrawalRequest | undefined>;
  updateWithdrawalStatus(id: string, status: string, rejectionReason?: string): Promise<void>;

  // Trade Journal
  createJournalEntry(entry: InsertTradeJournalEntry): Promise<TradeJournalEntry>;
  getJournalEntry(id: string): Promise<TradeJournalEntry | undefined>;
  getJournalEntryByPositionId(positionId: string): Promise<TradeJournalEntry | undefined>;
  getJournalEntries(mt5AccountId: string, limit?: number): Promise<TradeJournalEntry[]>;
  getJournalEntriesByCategory(mt5AccountId: string, category: string): Promise<TradeJournalEntry[]>;
  getJournalEntriesByDateRange(mt5AccountId: string, startDate: Date, endDate: Date): Promise<TradeJournalEntry[]>;
  updateJournalEntry(id: string, updates: Partial<TradeJournalEntry>): Promise<void>;
  
  // Trade Journal Insights
  getJournalInsight(mt5AccountId: string, type: string, key: string): Promise<TradeJournalInsight | undefined>;
  upsertJournalInsight(insight: InsertTradeJournalInsight): Promise<TradeJournalInsight>;
  getJournalInsightsByType(mt5AccountId: string, type: string): Promise<TradeJournalInsight[]>;
}

export class DbStorage implements IStorage {
  // Users
  async getUser(id: string): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.id, id));
    return result[0];
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.username, username));
    return result[0];
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const result = await db.insert(users).values(insertUser).returning();
    return result[0];
  }

  // MetaAPI Tokens
  async getMetaapiToken(id: string): Promise<MetaapiToken | undefined> {
    const result = await db.select().from(metaapiTokens).where(eq(metaapiTokens.id, id));
    return result[0];
  }

  async getMetaapiTokensByUserId(userId: string): Promise<MetaapiToken[]> {
    return await db.select().from(metaapiTokens)
      .where(eq(metaapiTokens.userId, userId))
      .orderBy(desc(metaapiTokens.createdAt));
  }

  async createMetaapiToken(token: InsertMetaapiToken): Promise<MetaapiToken> {
    const result = await db.insert(metaapiTokens).values(token).returning();
    return result[0];
  }

  async getActiveMetaapiToken(userId: string): Promise<MetaapiToken | undefined> {
    const result = await db.select().from(metaapiTokens)
      .where(and(eq(metaapiTokens.userId, userId), eq(metaapiTokens.isActive, true)));
    return result[0];
  }

  async activateMetaapiToken(id: string, userId: string): Promise<MetaapiToken> {
    // Verify token exists and belongs to user
    const token = await db.select().from(metaapiTokens)
      .where(and(eq(metaapiTokens.id, id), eq(metaapiTokens.userId, userId)));
    
    if (!token[0]) {
      throw new Error('Token not found or access denied');
    }
    
    // Deactivate all tokens for this user, then activate the selected one
    await db.update(metaapiTokens)
      .set({ isActive: false })
      .where(eq(metaapiTokens.userId, userId));
    
    const result = await db.update(metaapiTokens)
      .set({ isActive: true })
      .where(and(eq(metaapiTokens.id, id), eq(metaapiTokens.userId, userId)))
      .returning();
    
    return result[0];
  }

  async deactivateAllTokens(userId: string): Promise<void> {
    await db.update(metaapiTokens)
      .set({ isActive: false })
      .where(eq(metaapiTokens.userId, userId));
  }

  async deleteMetaapiToken(id: string): Promise<void> {
    await db.delete(metaapiTokens).where(eq(metaapiTokens.id, id));
  }

  // MT5 Accounts
  async getMt5Account(id: string): Promise<Mt5Account | undefined> {
    const result = await db.select().from(mt5Accounts).where(eq(mt5Accounts.id, id));
    return result[0];
  }

  async getMt5AccountsByUserId(userId: string): Promise<Mt5Account[]> {
    return await db.select().from(mt5Accounts).where(eq(mt5Accounts.userId, userId));
  }

  async createMt5Account(account: InsertMt5Account): Promise<Mt5Account> {
    const result = await db.insert(mt5Accounts).values(account).returning();
    return result[0];
  }

  async updateMt5AccountConnection(id: string, isConnected: boolean, metaApiAccountId?: string): Promise<void> {
    await db.update(mt5Accounts)
      .set({ isConnected, ...(metaApiAccountId && { metaApiAccountId }) })
      .where(eq(mt5Accounts.id, id));
  }

  async deleteMt5Account(id: string): Promise<void> {
    // Delete all related records first (cascade delete)
    await db.delete(detectedPatterns).where(eq(detectedPatterns.mt5AccountId, id));
    await db.delete(trades).where(eq(trades.mt5AccountId, id));
    await db.delete(dailyLossTracking).where(eq(dailyLossTracking.mt5AccountId, id));
    await db.delete(dailyProfitTracking).where(eq(dailyProfitTracking.mt5AccountId, id));
    await db.delete(withdrawalRequests).where(eq(withdrawalRequests.mt5AccountId, id));
    await db.delete(tradeJournalEntries).where(eq(tradeJournalEntries.mt5AccountId, id));
    await db.delete(tradeJournalInsights).where(eq(tradeJournalInsights.mt5AccountId, id));
    
    // Now delete the account
    await db.delete(mt5Accounts).where(eq(mt5Accounts.id, id));
  }

  // Trades
  async getTrade(id: string): Promise<Trade | undefined> {
    const result = await db.select().from(trades).where(eq(trades.id, id));
    return result[0];
  }

  async getTradesByAccountId(mt5AccountId: string): Promise<Trade[]> {
    return await db.select().from(trades)
      .where(eq(trades.mt5AccountId, mt5AccountId))
      .orderBy(desc(trades.openedAt));
  }

  async getOpenTrades(mt5AccountId: string): Promise<Trade[]> {
    return await db.select().from(trades)
      .where(eq(trades.mt5AccountId, mt5AccountId))
      .orderBy(desc(trades.openedAt));
  }

  async createTrade(trade: InsertTrade): Promise<Trade> {
    const result = await db.insert(trades).values(trade).returning();
    return result[0];
  }

  async updateTrade(id: string, updates: Partial<Trade>): Promise<void> {
    await db.update(trades).set(updates).where(eq(trades.id, id));
  }

  // Detected Patterns
  async getRecentPatterns(mt5AccountId: string, limit: number = 20): Promise<DetectedPattern[]> {
    return await db.select().from(detectedPatterns)
      .where(eq(detectedPatterns.mt5AccountId, mt5AccountId))
      .orderBy(desc(detectedPatterns.detectedAt))
      .limit(limit);
  }

  async createDetectedPattern(pattern: InsertDetectedPattern): Promise<DetectedPattern> {
    const result = await db.insert(detectedPatterns).values(pattern).returning();
    return result[0];
  }

  // Trade Signals
  async getRecentSignals(limit: number = 20): Promise<TradeSignal[]> {
    return await db.select().from(tradeSignals)
      .orderBy(desc(tradeSignals.createdAt))
      .limit(limit);
  }

  async createTradeSignal(signal: InsertTradeSignal): Promise<TradeSignal> {
    const result = await db.insert(tradeSignals).values(signal).returning();
    return result[0];
  }

  async markSignalExecuted(id: string): Promise<void> {
    await db.update(tradeSignals).set({ isExecuted: true }).where(eq(tradeSignals.id, id));
  }

  // Daily Loss Tracking
  async getDailyLoss(mt5AccountId: string, date: string): Promise<DailyLossTracking | undefined> {
    const result = await db.select().from(dailyLossTracking)
      .where(and(
        eq(dailyLossTracking.mt5AccountId, mt5AccountId),
        eq(dailyLossTracking.date, date)
      ));
    return result[0];
  }

  async updateDailyLoss(mt5AccountId: string, date: string, lossAmount: number, maxLossPercent: number): Promise<DailyLossTracking> {
    const existing = await this.getDailyLoss(mt5AccountId, date);
    
    if (existing) {
      const newTotalLoss = parseFloat(existing.totalLoss) + lossAmount;
      await db.update(dailyLossTracking)
        .set({ 
          totalLoss: newTotalLoss.toFixed(4),
          tradeCount: existing.tradeCount + 1,
          maxLossPercent: maxLossPercent.toFixed(2),
          updatedAt: new Date()
        })
        .where(eq(dailyLossTracking.id, existing.id));
      
      return { ...existing, totalLoss: newTotalLoss.toFixed(4), tradeCount: existing.tradeCount + 1 };
    } else {
      const result = await db.insert(dailyLossTracking)
        .values({
          mt5AccountId,
          date,
          totalLoss: lossAmount.toFixed(4),
          tradeCount: 1,
          maxLossPercent: maxLossPercent.toFixed(2),
          isLocked: false,
        })
        .returning();
      return result[0];
    }
  }

  async checkDailyLossLimit(mt5AccountId: string, date: string, accountBalance: number, maxLossPercent: number): Promise<{ isLocked: boolean; currentLoss: number; maxLoss: number }> {
    const existing = await this.getDailyLoss(mt5AccountId, date);
    const currentLoss = existing ? parseFloat(existing.totalLoss) : 0;
    const maxLoss = accountBalance * (maxLossPercent / 100);
    const isLocked = currentLoss >= maxLoss;
    
    if (isLocked && existing && !existing.isLocked) {
      await db.update(dailyLossTracking)
        .set({ isLocked: true })
        .where(eq(dailyLossTracking.id, existing.id));
    }
    
    return { isLocked, currentLoss, maxLoss };
  }

  // Daily Profit Tracking
  async getDailyProfit(mt5AccountId: string, date: string): Promise<DailyProfitTracking | undefined> {
    const result = await db.select().from(dailyProfitTracking)
      .where(and(
        eq(dailyProfitTracking.mt5AccountId, mt5AccountId),
        eq(dailyProfitTracking.date, date)
      ));
    return result[0];
  }

  async updateDailyProfit(mt5AccountId: string, date: string, profitAmount: number, isWin: boolean): Promise<DailyProfitTracking> {
    const existing = await this.getDailyProfit(mt5AccountId, date);
    const lossData = await this.getDailyLoss(mt5AccountId, date);
    const totalLoss = lossData ? parseFloat(lossData.totalLoss) : 0;
    
    if (existing) {
      const newTotalProfit = parseFloat(existing.totalProfit) + (isWin ? profitAmount : 0);
      const newWinningTrades = existing.winningTrades + (isWin ? 1 : 0);
      const newLosingTrades = existing.losingTrades + (isWin ? 0 : 1);
      const newNetPnL = newTotalProfit - totalLoss;
      
      await db.update(dailyProfitTracking)
        .set({ 
          totalProfit: newTotalProfit.toFixed(4),
          winningTrades: newWinningTrades,
          losingTrades: newLosingTrades,
          netPnL: newNetPnL.toFixed(4),
          updatedAt: new Date()
        })
        .where(eq(dailyProfitTracking.id, existing.id));
      
      return { 
        ...existing, 
        totalProfit: newTotalProfit.toFixed(4), 
        winningTrades: newWinningTrades,
        losingTrades: newLosingTrades,
        netPnL: newNetPnL.toFixed(4)
      };
    } else {
      const netPnL = (isWin ? profitAmount : 0) - totalLoss;
      const result = await db.insert(dailyProfitTracking)
        .values({
          mt5AccountId,
          date,
          totalProfit: (isWin ? profitAmount : 0).toFixed(4),
          winningTrades: isWin ? 1 : 0,
          losingTrades: isWin ? 0 : 1,
          netPnL: netPnL.toFixed(4),
        })
        .returning();
      return result[0];
    }
  }

  async getDailyPnLSummary(mt5AccountId: string, date: string): Promise<{ totalProfit: number; totalLoss: number; netPnL: number; winningTrades: number; losingTrades: number; winRate: number }> {
    const profitData = await this.getDailyProfit(mt5AccountId, date);
    const lossData = await this.getDailyLoss(mt5AccountId, date);
    
    const totalProfit = profitData ? parseFloat(profitData.totalProfit) : 0;
    const totalLoss = lossData ? parseFloat(lossData.totalLoss) : 0;
    const winningTrades = profitData ? profitData.winningTrades : 0;
    const losingTrades = profitData ? profitData.losingTrades : 0;
    const totalTrades = winningTrades + losingTrades;
    const winRate = totalTrades > 0 ? (winningTrades / totalTrades) * 100 : 0;
    
    return {
      totalProfit,
      totalLoss,
      netPnL: totalProfit - totalLoss,
      winningTrades,
      losingTrades,
      winRate
    };
  }

  // Withdrawal Requests
  async createWithdrawalRequest(request: InsertWithdrawalRequest): Promise<WithdrawalRequest> {
    const result = await db.insert(withdrawalRequests).values(request).returning();
    return result[0];
  }

  async getWithdrawalRequests(mt5AccountId: string): Promise<WithdrawalRequest[]> {
    return await db.select().from(withdrawalRequests)
      .where(eq(withdrawalRequests.mt5AccountId, mt5AccountId))
      .orderBy(desc(withdrawalRequests.requestedAt));
  }

  async getWithdrawalRequest(id: string): Promise<WithdrawalRequest | undefined> {
    const result = await db.select().from(withdrawalRequests).where(eq(withdrawalRequests.id, id));
    return result[0];
  }

  async updateWithdrawalStatus(id: string, status: string, rejectionReason?: string): Promise<void> {
    await db.update(withdrawalRequests)
      .set({ 
        status, 
        rejectionReason, 
        processedAt: status === 'completed' || status === 'rejected' ? new Date() : undefined 
      })
      .where(eq(withdrawalRequests.id, id));
  }

  // Trade Journal
  async createJournalEntry(entry: InsertTradeJournalEntry): Promise<TradeJournalEntry> {
    const result = await db.insert(tradeJournalEntries).values(entry).returning();
    return result[0];
  }

  async getJournalEntry(id: string): Promise<TradeJournalEntry | undefined> {
    const result = await db.select().from(tradeJournalEntries).where(eq(tradeJournalEntries.id, id));
    return result[0];
  }

  async getJournalEntryByPositionId(positionId: string): Promise<TradeJournalEntry | undefined> {
    const result = await db.select().from(tradeJournalEntries).where(eq(tradeJournalEntries.positionId, positionId));
    return result[0];
  }

  async getJournalEntries(mt5AccountId: string, limit: number = 50): Promise<TradeJournalEntry[]> {
    return await db.select().from(tradeJournalEntries)
      .where(eq(tradeJournalEntries.mt5AccountId, mt5AccountId))
      .orderBy(desc(tradeJournalEntries.entryTime))
      .limit(limit);
  }

  async getJournalEntriesByCategory(mt5AccountId: string, category: string): Promise<TradeJournalEntry[]> {
    return await db.select().from(tradeJournalEntries)
      .where(and(
        eq(tradeJournalEntries.mt5AccountId, mt5AccountId),
        eq(tradeJournalEntries.category, category)
      ))
      .orderBy(desc(tradeJournalEntries.entryTime));
  }

  async getJournalEntriesByDateRange(mt5AccountId: string, startDate: Date, endDate: Date): Promise<TradeJournalEntry[]> {
    return await db.select().from(tradeJournalEntries)
      .where(and(
        eq(tradeJournalEntries.mt5AccountId, mt5AccountId),
        gte(tradeJournalEntries.entryTime, startDate),
        lte(tradeJournalEntries.entryTime, endDate)
      ))
      .orderBy(desc(tradeJournalEntries.entryTime));
  }

  async updateJournalEntry(id: string, updates: Partial<TradeJournalEntry>): Promise<void> {
    await db.update(tradeJournalEntries).set(updates).where(eq(tradeJournalEntries.id, id));
  }

  // Trade Journal Insights
  async getJournalInsight(mt5AccountId: string, type: string, key: string): Promise<TradeJournalInsight | undefined> {
    const result = await db.select().from(tradeJournalInsights)
      .where(and(
        eq(tradeJournalInsights.mt5AccountId, mt5AccountId),
        eq(tradeJournalInsights.insightType, type),
        eq(tradeJournalInsights.insightKey, key)
      ));
    return result[0];
  }

  async upsertJournalInsight(insight: InsertTradeJournalInsight): Promise<TradeJournalInsight> {
    const existing = await this.getJournalInsight(insight.mt5AccountId, insight.insightType, insight.insightKey);
    
    if (existing) {
      await db.update(tradeJournalInsights)
        .set({ ...insight, updatedAt: new Date() })
        .where(eq(tradeJournalInsights.id, existing.id));
      return { ...existing, ...insight, updatedAt: new Date() };
    } else {
      const result = await db.insert(tradeJournalInsights).values(insight).returning();
      return result[0];
    }
  }

  async getJournalInsightsByType(mt5AccountId: string, type: string): Promise<TradeJournalInsight[]> {
    return await db.select().from(tradeJournalInsights)
      .where(and(
        eq(tradeJournalInsights.mt5AccountId, mt5AccountId),
        eq(tradeJournalInsights.insightType, type)
      ))
      .orderBy(desc(tradeJournalInsights.updatedAt));
  }
}

export const storage = new DbStorage();
