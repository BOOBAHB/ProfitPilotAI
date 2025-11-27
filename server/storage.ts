import { db } from "./db";
import { 
  type User, type InsertUser,
  type Mt5Account, type InsertMt5Account,
  type Trade, type InsertTrade,
  type DetectedPattern, type InsertDetectedPattern,
  type TradeSignal, type InsertTradeSignal,
  type DailyLossTracking, type InsertDailyLossTracking,
  users, mt5Accounts, trades, detectedPatterns, tradeSignals, dailyLossTracking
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
}

export const storage = new DbStorage();
