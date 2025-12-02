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
  openedAt: timestamp("opened_at").defaultNow(),
  closedAt: timestamp("closed_at"),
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

// Trade Journal for AI-powered trade analysis and improvement suggestions
export const tradeJournalEntries = pgTable("trade_journal_entries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  mt5AccountId: varchar("mt5_account_id").notNull().references(() => mt5Accounts.id),
  positionId: text("position_id").notNull(), // MT5 position ID
  symbol: text("symbol").notNull(),
  tradeType: text("trade_type").notNull(), // BUY or SELL
  volume: decimal("volume", { precision: 10, scale: 2 }).notNull(),
  entryPrice: decimal("entry_price", { precision: 20, scale: 5 }).notNull(),
  exitPrice: decimal("exit_price", { precision: 20, scale: 5 }),
  stopLoss: decimal("stop_loss", { precision: 20, scale: 5 }),
  takeProfit: decimal("take_profit", { precision: 20, scale: 5 }),
  profit: decimal("profit", { precision: 20, scale: 2 }),
  pips: decimal("pips", { precision: 10, scale: 1 }),
  holdingTimeMinutes: integer("holding_time_minutes"),
  // Trade categorization
  category: text("category"), // SCALP, SWING, TREND, REVERSAL, BREAKOUT, RANGE
  setupType: text("setup_type"), // Pattern name or strategy used
  marketCondition: text("market_condition"), // TRENDING, RANGING, VOLATILE, QUIET
  tradingSession: text("trading_session"), // ASIAN, LONDON, NEWYORK, OVERLAP
  // Performance metrics
  riskRewardRatio: decimal("risk_reward_ratio", { precision: 5, scale: 2 }),
  riskPercent: decimal("risk_percent", { precision: 5, scale: 2 }),
  confidenceScore: decimal("confidence_score", { precision: 5, scale: 2 }),
  gradeScore: text("grade_score"), // A, B, C, D, F
  // AI analysis
  aiCategory: text("ai_category"), // AI-determined category
  aiStrengths: text("ai_strengths"), // What went well
  aiWeaknesses: text("ai_weaknesses"), // What could improve
  aiSuggestion: text("ai_suggestion"), // Specific improvement tip
  aiSentiment: text("ai_sentiment"), // POSITIVE, NEUTRAL, NEGATIVE
  // User notes
  userNotes: text("user_notes"),
  tags: text("tags"), // Comma-separated tags
  // Timestamps
  entryTime: timestamp("entry_time").notNull(),
  exitTime: timestamp("exit_time"),
  analyzedAt: timestamp("analyzed_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Aggregated insights for performance tracking
export const tradeJournalInsights = pgTable("trade_journal_insights", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  mt5AccountId: varchar("mt5_account_id").notNull().references(() => mt5Accounts.id),
  insightType: text("insight_type").notNull(), // DAILY, WEEKLY, MONTHLY, CATEGORY, SYMBOL
  insightKey: text("insight_key").notNull(), // e.g., "2024-01-15", "SCALP", "EURUSD"
  totalTrades: integer("total_trades").default(0),
  winningTrades: integer("winning_trades").default(0),
  losingTrades: integer("losing_trades").default(0),
  winRate: decimal("win_rate", { precision: 5, scale: 2 }),
  totalProfit: decimal("total_profit", { precision: 20, scale: 2 }),
  avgProfit: decimal("avg_profit", { precision: 20, scale: 2 }),
  avgHoldingTime: integer("avg_holding_time_minutes"),
  bestTrade: decimal("best_trade", { precision: 20, scale: 2 }),
  worstTrade: decimal("worst_trade", { precision: 20, scale: 2 }),
  avgRiskReward: decimal("avg_risk_reward", { precision: 5, scale: 2 }),
  // AI-generated insights
  aiInsight: text("ai_insight"), // Summary insight text
  aiRecommendation: text("ai_recommendation"), // Action recommendation
  updatedAt: timestamp("updated_at").defaultNow(),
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

export const insertTradeJournalEntrySchema = createInsertSchema(tradeJournalEntries).omit({
  id: true,
  analyzedAt: true,
  createdAt: true,
});

export const insertTradeJournalInsightSchema = createInsertSchema(tradeJournalInsights).omit({
  id: true,
  updatedAt: true,
});

// Trade Learning Signatures - AI learns from past trade outcomes
export const tradeLearningSignatures = pgTable("trade_learning_signatures", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  mt5AccountId: varchar("mt5_account_id").notNull().references(() => mt5Accounts.id),
  // Signature components (unique combination)
  symbol: text("symbol").notNull(),
  tradeDirection: text("trade_direction").notNull(), // BUY or SELL
  marketRegime: text("market_regime"), // TRENDING, RANGING, VOLATILE, QUIET
  tradingSession: text("trading_session"), // ASIAN, LONDON, NEWYORK, OVERLAP
  setupType: text("setup_type"), // Pattern or strategy used
  // Performance metrics
  totalTrades: integer("total_trades").notNull().default(0),
  winningTrades: integer("winning_trades").notNull().default(0),
  losingTrades: integer("losing_trades").notNull().default(0),
  totalProfit: decimal("total_profit", { precision: 20, scale: 4 }).default("0"),
  totalLoss: decimal("total_loss", { precision: 20, scale: 4 }).default("0"),
  avgWin: decimal("avg_win", { precision: 20, scale: 4 }).default("0"),
  avgLoss: decimal("avg_loss", { precision: 20, scale: 4 }).default("0"),
  winRate: decimal("win_rate", { precision: 5, scale: 2 }).default("0"),
  currentStreak: integer("current_streak").default(0), // Positive for wins, negative for losses
  maxWinStreak: integer("max_win_streak").default(0),
  maxLossStreak: integer("max_loss_streak").default(0),
  // Adaptive parameters
  confidenceOffset: decimal("confidence_offset", { precision: 5, scale: 4 }).default("0"), // -0.02 to +0.02
  tpMultiplierOffset: decimal("tp_multiplier_offset", { precision: 5, scale: 4 }).default("0"),
  // Blacklist
  isBlacklisted: boolean("is_blacklisted").default(false),
  blacklistReason: text("blacklist_reason"),
  blacklistedAt: timestamp("blacklisted_at"),
  // Timestamps
  lastTradeAt: timestamp("last_trade_at"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertTradeLearningSignatureSchema = createInsertSchema(tradeLearningSignatures).omit({
  id: true,
  updatedAt: true,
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

export type InsertTradeJournalEntry = z.infer<typeof insertTradeJournalEntrySchema>;
export type TradeJournalEntry = typeof tradeJournalEntries.$inferSelect;

export type InsertTradeJournalInsight = z.infer<typeof insertTradeJournalInsightSchema>;
export type TradeJournalInsight = typeof tradeJournalInsights.$inferSelect;

export type InsertTradeLearningSignature = z.infer<typeof insertTradeLearningSignatureSchema>;
export type TradeLearningSignature = typeof tradeLearningSignatures.$inferSelect;
