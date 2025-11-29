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
  type KrakenAccount, type InsertKrakenAccount,
  type KrakenTrade, type InsertKrakenTrade,
  users, mt5Accounts, trades, detectedPatterns, tradeSignals, dailyLossTracking, dailyProfitTracking, withdrawalRequests, krakenAccounts, krakenTrades
} from "@shared/schema";
import { eq, desc, and } from "drizzle-orm";

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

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

  // Kraken Accounts
  getKrakenAccount(id: string): Promise<KrakenAccount | undefined>;
  getKrakenAccountsByUserId(userId: string): Promise<KrakenAccount[]>;
  createKrakenAccount(account: InsertKrakenAccount): Promise<KrakenAccount>;
  updateKrakenAccountConnection(id: string, isConnected: boolean, lastBalance?: number): Promise<void>;
  updateKrakenAccountBalance(id: string, balance: number): Promise<void>;
  deleteKrakenAccount(id: string): Promise<void>;

  // Kraken Trades
  getKrakenTrade(id: string): Promise<KrakenTrade | undefined>;
  getKrakenTradesByAccountId(krakenAccountId: string): Promise<KrakenTrade[]>;
  createKrakenTrade(trade: InsertKrakenTrade): Promise<KrakenTrade>;
  updateKrakenTradeStatus(id: string, status: string): Promise<void>;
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

  // Kraken Accounts
  async getKrakenAccount(id: string): Promise<KrakenAccount | undefined> {
    const result = await db.select().from(krakenAccounts).where(eq(krakenAccounts.id, id));
    return result[0];
  }

  async getKrakenAccountsByUserId(userId: string): Promise<KrakenAccount[]> {
    return await db.select().from(krakenAccounts).where(eq(krakenAccounts.userId, userId));
  }

  async createKrakenAccount(account: InsertKrakenAccount): Promise<KrakenAccount> {
    const result = await db.insert(krakenAccounts).values(account).returning();
    return result[0];
  }

  async updateKrakenAccountConnection(id: string, isConnected: boolean, lastBalance?: number): Promise<void> {
    await db.update(krakenAccounts)
      .set({ 
        isConnected, 
        ...(lastBalance !== undefined && { lastBalance: lastBalance.toFixed(4) }),
        updatedAt: new Date()
      })
      .where(eq(krakenAccounts.id, id));
  }

  async updateKrakenAccountBalance(id: string, balance: number): Promise<void> {
    await db.update(krakenAccounts)
      .set({ 
        lastBalance: balance.toFixed(4),
        updatedAt: new Date()
      })
      .where(eq(krakenAccounts.id, id));
  }

  async deleteKrakenAccount(id: string): Promise<void> {
    await db.delete(krakenTrades).where(eq(krakenTrades.krakenAccountId, id));
    await db.delete(krakenAccounts).where(eq(krakenAccounts.id, id));
  }

  // Kraken Trades
  async getKrakenTrade(id: string): Promise<KrakenTrade | undefined> {
    const result = await db.select().from(krakenTrades).where(eq(krakenTrades.id, id));
    return result[0];
  }

  async getKrakenTradesByAccountId(krakenAccountId: string): Promise<KrakenTrade[]> {
    return await db.select().from(krakenTrades)
      .where(eq(krakenTrades.krakenAccountId, krakenAccountId))
      .orderBy(desc(krakenTrades.executedAt));
  }

  async createKrakenTrade(trade: InsertKrakenTrade): Promise<KrakenTrade> {
    const result = await db.insert(krakenTrades).values(trade).returning();
    return result[0];
  }

  async updateKrakenTradeStatus(id: string, status: string): Promise<void> {
    await db.update(krakenTrades)
      .set({ status })
      .where(eq(krakenTrades.id, id));
  }
}

export const storage = new DbStorage();
