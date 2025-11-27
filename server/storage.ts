import { db } from "./db";
import { 
  type User, type InsertUser,
  type Mt5Account, type InsertMt5Account,
  type Trade, type InsertTrade,
  type DetectedPattern, type InsertDetectedPattern,
  type TradeSignal, type InsertTradeSignal,
  users, mt5Accounts, trades, detectedPatterns, tradeSignals
} from "@shared/schema";
import { eq, desc } from "drizzle-orm";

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
}

export const storage = new DbStorage();
