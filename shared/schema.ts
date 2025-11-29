import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, decimal, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const mt5Accounts = pgTable("mt5_accounts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  accountId: text("account_id").notNull(),
  broker: text("broker").notNull(),
  login: text("login").notNull(),
  password: text("password").notNull(), // Encrypted
  server: text("server").notNull(),
  metaApiAccountId: text("meta_api_account_id"),
  isConnected: boolean("is_connected").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const krakenAccounts = pgTable("kraken_accounts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  nickname: text("nickname").notNull().default("Kraken Account"),
  apiKey: text("api_key").notNull(), // Stored securely
  apiSecret: text("api_secret").notNull(), // Encrypted
  isEnabled: boolean("is_enabled").default(true),
  isConnected: boolean("is_connected").default(false),
  lastBalance: decimal("last_balance", { precision: 20, scale: 4 }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const trades = pgTable("trades", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  mt5AccountId: varchar("mt5_account_id").notNull().references(() => mt5Accounts.id),
  symbol: text("symbol").notNull(),
  type: text("type").notNull(), // BUY or SELL
  volume: decimal("volume", { precision: 10, scale: 2 }).notNull(),
  openPrice: decimal("open_price", { precision: 20, scale: 5 }).notNull(),
  closePrice: decimal("close_price", { precision: 20, scale: 5 }),
  stopLoss: decimal("stop_loss", { precision: 20, scale: 5 }),
  takeProfit: decimal("take_profit", { precision: 20, scale: 5 }),
  profit: decimal("profit", { precision: 20, scale: 2 }),
  status: text("status").notNull(), // OPEN, CLOSED, PENDING
  orderId: text("order_id"),
  exchange: text("exchange").default("mt5"), // mt5 or kraken
  openedAt: timestamp("opened_at").defaultNow(),
  closedAt: timestamp("closed_at"),
});

export const krakenTrades = pgTable("kraken_trades", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  krakenAccountId: varchar("kraken_account_id").notNull().references(() => krakenAccounts.id),
  txid: text("txid").notNull(), // Kraken transaction ID
  symbol: text("symbol").notNull(),
  type: text("type").notNull(), // buy or sell
  orderType: text("order_type").notNull(), // market, limit, stop-loss, take-profit
  volume: decimal("volume", { precision: 18, scale: 8 }).notNull(),
  price: decimal("price", { precision: 20, scale: 5 }).notNull(),
  cost: decimal("cost", { precision: 20, scale: 5 }).notNull(),
  fee: decimal("fee", { precision: 20, scale: 5 }).notNull(),
  status: text("status").notNull(), // open, closed, canceled
  executedAt: timestamp("executed_at").defaultNow(),
});

export const detectedPatterns = pgTable("detected_patterns", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  mt5AccountId: varchar("mt5_account_id").notNull().references(() => mt5Accounts.id),
  symbol: text("symbol").notNull(),
  pattern: text("pattern").notNull(),
  type: text("type").notNull(), // BULLISH, BEARISH, NEUTRAL
  confidence: decimal("confidence", { precision: 5, scale: 2 }).notNull(),
  timeframe: text("timeframe").notNull(),
  price: decimal("price", { precision: 20, scale: 5 }).notNull(),
  detectedAt: timestamp("detected_at").defaultNow(),
});

export const tradeSignals = pgTable("trade_signals", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  symbol: text("symbol").notNull(),
  type: text("type").notNull(), // BUY or SELL
  confidence: decimal("confidence", { precision: 5, scale: 2 }).notNull(),
  source: text("source").notNull(),
  price: decimal("price", { precision: 20, scale: 5 }).notNull(),
  isExecuted: boolean("is_executed").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const dailyLossTracking = pgTable("daily_loss_tracking", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  mt5AccountId: varchar("mt5_account_id").notNull().references(() => mt5Accounts.id),
  date: text("date").notNull(),
  totalLoss: decimal("total_loss", { precision: 20, scale: 4 }).notNull().default("0"),
  tradeCount: integer("trade_count").notNull().default(0),
  maxLossPercent: decimal("max_loss_percent", { precision: 5, scale: 2 }).notNull().default("5"),
  isLocked: boolean("is_locked").default(false),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const dailyProfitTracking = pgTable("daily_profit_tracking", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  mt5AccountId: varchar("mt5_account_id").notNull().references(() => mt5Accounts.id),
  date: text("date").notNull(),
  totalProfit: decimal("total_profit", { precision: 20, scale: 4 }).notNull().default("0"),
  winningTrades: integer("winning_trades").notNull().default(0),
  losingTrades: integer("losing_trades").notNull().default(0),
  netPnL: decimal("net_pnl", { precision: 20, scale: 4 }).notNull().default("0"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const withdrawalRequests = pgTable("withdrawal_requests", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  mt5AccountId: varchar("mt5_account_id").notNull().references(() => mt5Accounts.id),
  amount: decimal("amount", { precision: 20, scale: 2 }).notNull(),
  recipientEmail: text("recipient_email").notNull(),
  recipientName: text("recipient_name").notNull(),
  status: text("status").notNull().default("pending"), // pending, processing, completed, rejected
  notes: text("notes"),
  rejectionReason: text("rejection_reason"),
  requestedAt: timestamp("requested_at").defaultNow(),
  processedAt: timestamp("processed_at"),
});

// Insert schemas
export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertMt5AccountSchema = createInsertSchema(mt5Accounts).omit({
  id: true,
  isConnected: true,
  createdAt: true,
});

export const insertKrakenAccountSchema = createInsertSchema(krakenAccounts).omit({
  id: true,
  isEnabled: true,
  isConnected: true,
  lastBalance: true,
  createdAt: true,
  updatedAt: true,
});

export const insertKrakenTradeSchema = createInsertSchema(krakenTrades).omit({
  id: true,
  executedAt: true,
});

export const insertTradeSchema = createInsertSchema(trades).omit({
  id: true,
  openedAt: true,
  closedAt: true,
});

export const insertDetectedPatternSchema = createInsertSchema(detectedPatterns).omit({
  id: true,
  detectedAt: true,
});

export const insertTradeSignalSchema = createInsertSchema(tradeSignals).omit({
  id: true,
  isExecuted: true,
  createdAt: true,
});

export const insertDailyLossTrackingSchema = createInsertSchema(dailyLossTracking).omit({
  id: true,
  updatedAt: true,
});

export const insertDailyProfitTrackingSchema = createInsertSchema(dailyProfitTracking).omit({
  id: true,
  updatedAt: true,
});

export const insertWithdrawalRequestSchema = createInsertSchema(withdrawalRequests).omit({
  id: true,
  status: true,
  rejectionReason: true,
  requestedAt: true,
  processedAt: true,
});

// Types
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export type InsertMt5Account = z.infer<typeof insertMt5AccountSchema>;
export type Mt5Account = typeof mt5Accounts.$inferSelect;

export type InsertTrade = z.infer<typeof insertTradeSchema>;
export type Trade = typeof trades.$inferSelect;

export type InsertDetectedPattern = z.infer<typeof insertDetectedPatternSchema>;
export type DetectedPattern = typeof detectedPatterns.$inferSelect;

export type InsertTradeSignal = z.infer<typeof insertTradeSignalSchema>;
export type TradeSignal = typeof tradeSignals.$inferSelect;

export type InsertDailyLossTracking = z.infer<typeof insertDailyLossTrackingSchema>;
export type DailyLossTracking = typeof dailyLossTracking.$inferSelect;

export type InsertDailyProfitTracking = z.infer<typeof insertDailyProfitTrackingSchema>;
export type DailyProfitTracking = typeof dailyProfitTracking.$inferSelect;

export type InsertWithdrawalRequest = z.infer<typeof insertWithdrawalRequestSchema>;
export type WithdrawalRequest = typeof withdrawalRequests.$inferSelect;

export type InsertKrakenAccount = z.infer<typeof insertKrakenAccountSchema>;
export type KrakenAccount = typeof krakenAccounts.$inferSelect;

export type InsertKrakenTrade = z.infer<typeof insertKrakenTradeSchema>;
export type KrakenTrade = typeof krakenTrades.$inferSelect;
