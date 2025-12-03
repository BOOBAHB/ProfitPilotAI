import { patternRecognitionService, type Candle, type IndicatorConfluence, type MarketRegime, type DetectedPattern } from './patternRecognition';
import { getMetaApiService, hasMetaApiToken, type CandleData, type MetaApiService } from './metaapi';

// Helper to convert MetaAPI candles to pattern recognition format
function convertCandles(candles: CandleData[]): Candle[] {
  return candles.map(c => ({
    time: new Date(c.time),
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    volume: c.tickVolume || 0
  }));
}

export interface GoldSignal {
  id: string;
  action: 'BUY' | 'SELL';
  confidence: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  lotSize: number;
  reason: string;
  strategy: GoldStrategy;
  timeframe: string;
  atrValue: number;
  riskRewardRatio: number;
  sessionQuality: 'PRIME' | 'GOOD' | 'FAIR' | 'AVOID';
  smartMoneySignal: SmartMoneySignal | null;
  multiTimeframeAlignment: TimeframeAlignment;
  timestamp: Date;
  // Enhanced AI Intelligence Fields
  aiScore?: number;
  entryQuality?: 'PREMIUM' | 'STANDARD' | 'ACCEPTABLE';
  fibonacciZone?: string;
  marketStructureTrend?: string;
  volatilityRegime?: string;
  divergenceDetected?: string | null;
  patternWinRate?: number;
  // Bulk trading mode
  bulkMode?: boolean;
  bulkPositions?: number;
}

export type GoldStrategy = 
  | 'TREND_FOLLOWING'      // EMA/SMA crossover strategy
  | 'SMART_MONEY'          // Liquidity sweep, order blocks
  | 'BREAKOUT'             // Key level breakouts
  | 'REVERSAL'             // Price action reversals
  | 'MOMENTUM'             // Strong directional moves
  | 'STRUCTURE';           // Support/Resistance trading

export interface SmartMoneySignal {
  type: 'LIQUIDITY_SWEEP' | 'ORDER_BLOCK' | 'FAIR_VALUE_GAP' | 'BREAK_OF_STRUCTURE' | 'CHANGE_OF_CHARACTER';
  direction: 'BULLISH' | 'BEARISH';
  level: number;
  strength: number;
  description: string;
}

export interface TimeframeAlignment {
  m1Trend: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  m5Trend: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  m15Trend: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  h1Trend: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  h4Trend: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  alignmentScore: number; // 0-100
  recommendation: 'STRONG_BUY' | 'BUY' | 'NEUTRAL' | 'SELL' | 'STRONG_SELL';
}

interface TradingSession {
  name: string;
  quality: 'PRIME' | 'GOOD' | 'FAIR' | 'AVOID';
  volatilityMultiplier: number;
}

interface KeyLevel {
  price: number;
  type: 'SUPPORT' | 'RESISTANCE';
  strength: number;
  touches: number;
}

interface OrderBlock {
  high: number;
  low: number;
  type: 'BULLISH' | 'BEARISH';
  volume: number;
  timestamp: Date;
}

// ============================================
// ADVANCED AI INTELLIGENCE INTERFACES
// ============================================

interface FibonacciLevels {
  trend: 'UP' | 'DOWN';
  swingHigh: number;
  swingLow: number;
  level236: number;
  level382: number;
  level500: number;
  level618: number;
  level786: number;
  currentZone: 'GOLDEN_ZONE' | 'SHALLOW' | 'DEEP' | 'EXTENDED' | 'NONE';
  nearestLevel: number;
  distanceToLevel: number;
}

interface MarketStructure {
  trend: 'UPTREND' | 'DOWNTREND' | 'RANGING';
  pattern: 'HH_HL' | 'LH_LL' | 'CONSOLIDATION' | 'REVERSAL';
  swingPoints: SwingPoint[];
  structureBreak: boolean;
  lastBOS: number | null;
  changeOfCharacter: boolean;
}

interface SwingPoint {
  price: number;
  type: 'HH' | 'HL' | 'LH' | 'LL' | 'EQ';
  index: number;
  strength: number;
}

interface Divergence {
  type: 'REGULAR_BULLISH' | 'REGULAR_BEARISH' | 'HIDDEN_BULLISH' | 'HIDDEN_BEARISH';
  indicator: 'RSI' | 'MACD' | 'STOCHASTIC';
  strength: number;
  pricePoint1: number;
  pricePoint2: number;
  indicatorPoint1: number;
  indicatorPoint2: number;
}

interface VolatilityRegime {
  type: 'LOW' | 'NORMAL' | 'HIGH' | 'EXTREME';
  atr: number;
  atrPercentile: number;
  recommendation: 'TRADE_SMALLER' | 'NORMAL_SIZE' | 'TRADE_LARGER' | 'AVOID';
  dynamicMultiplier: number;
}

interface VolumeProfile {
  highVolumeZones: { price: number; volume: number; type: 'ACCUMULATION' | 'DISTRIBUTION' }[];
  pointOfControl: number;
  valueAreaHigh: number;
  valueAreaLow: number;
  currentRelativeVolume: number;
}

interface TradeMemory {
  pattern: string;
  direction: 'BUY' | 'SELL';
  result: 'WIN' | 'LOSS';
  profitPips: number;
  timestamp: Date;
  conditions: {
    session: string;
    volatility: string;
    mtfAlignment: number;
    confluence: number;
  };
}


class GoldExpertAdvisor {
  private readonly SYMBOL = 'XAUUSD';
  private metaApiAccountId: string | null = null;
  private balance: number = 0;
  private cachedCandles: Map<string, Candle[]> = new Map();
  private keyLevels: KeyLevel[] = [];
  private orderBlocks: OrderBlock[] = [];
  private lastSignal: GoldSignal | null = null;
  private metaApiService: MetaApiService | null = null; // User-injected MetaAPI service
  
  // Advanced AI Intelligence Properties
  private tradeMemory: TradeMemory[] = [];
  private atrHistory: number[] = [];
  private readonly MAX_MEMORY_SIZE = 100;
  private readonly ATR_HISTORY_SIZE = 50;
  private winningPatterns: Map<string, number> = new Map();
  private losingPatterns: Map<string, number> = new Map();
  
  // Professional EA Configuration - QUICK SCALP MODE
  private config = {
    // Risk Management - TIGHT FOR QUICK SCALPS
    maxRiskPercent: 0.02,           // 2% max risk per trade for scalping
    minRiskReward: 1.2,             // Lower RR for quick scalps (1.2:1)
    atrMultiplierSL: 1.5,           // 1.5x ATR for TIGHT stop loss
    atrMultiplierTP: 2.5,           // 2.5x ATR for quick take profit
    trailingAtrMultiplier: 0.8,     // Trail tight at 0.8x ATR
    
    // Volatility-Adjusted Stop Loss Multipliers - TIGHTER
    stopLossMultipliers: {
      LOW: 1.2,                     // Very tight stops in low volatility
      NORMAL: 1.5,                  // Tight stops for scalping
      HIGH: 2.0,                    // Moderate stops in high volatility
      EXTREME: 2.5,                 // Wider stops for extreme volatility - TRADE THROUGH ALL CONDITIONS
    },
    
    // Multi-Timeframe Settings
    primaryTimeframe: '5m',         // Primary analysis timeframe
    confirmationTimeframe: '15m',   // Confirmation timeframe
    trendTimeframe: '1h',           // Trend direction timeframe
    structureTimeframe: '4h',       // Structure/key levels timeframe
    
    // Trend Following (EMA 20 + SMA 9)
    fastEMA: 9,
    slowEMA: 20,
    trendEMA: 50,
    
    // Smart Money Concepts
    minLiquiditySweepPips: 5,       // Minimum sweep distance
    orderBlockLookback: 50,         // Candles to look back for OBs
    fairValueGapMinPips: 3,         // Minimum FVG size
    
    // Session Settings (UTC)
    sessions: {
      london: { start: 8, end: 17, quality: 'GOOD' as const },
      newYork: { start: 13, end: 22, quality: 'PRIME' as const },
      overlap: { start: 13, end: 17, quality: 'PRIME' as const },
      asian: { start: 0, end: 8, quality: 'FAIR' as const }
    },
    
    // Entry Requirements - RELAXED FOR MORE SIGNALS
    minConfidence: 0.80,            // 80% minimum confidence - more signals pass
    minAlignmentScore: 50,          // 50% multi-TF alignment - much easier to trigger
    requireTrendAlignment: false,   // Don't require trend alignment - scalp any direction
    avoidLowVolatility: false,      // Trade in quiet markets too
    blockExtremeVolatility: false,  // DISABLED - scalp in ALL conditions including extreme volatility
    minPatternWinRate: 0.25,        // 25% minimum pattern win rate - very relaxed
    patternMemoryThreshold: 3,      // Only need 3 trades to evaluate pattern
    allowAcceptableEntry: true,     // Allow ALL entry types including ACCEPTABLE
    
    // BULK TRADING MODE - AGGRESSIVE QUICK SCALPING
    bulkTrading: {
      enabled: true,                  // Enable bulk trading mode
      minAIScoreForBulk: 60,          // Minimum AI score 60+/100 - more bulk trades
      minConfidenceForBulk: 0.82,     // 82% confidence for bulk - capture more
      requirePremiumEntry: false,     // Allow ALL entry types for bulk
      requirePrimeSession: false,     // Allow all sessions
      
      // Position sizing for bulk - UNLIMITED QUICK SCALPING
      positionsPerBulk: 5,            // Open 5 positions at once
      lotSizeMultiplier: 1.5,         // 1.5x normal lot size per position
      maxBulkPositions: 999999,       // UNLIMITED bulk positions
      
      // Bulk close settings - QUICK SCALP PROFITS
      bulkTakeProfitMultiplier: 0.5,  // Close all at 50% of TP - quick scalps
      bulkStopLossMultiplier: 0.4,    // Close all if loss hits 40% of SL
      trailingProfitLock: 0.25,       // Lock in 25% of max profit
      
      // Auto profit-taking - ULTRA FAST SCALP MODE
      autoProfitClose: true,          // Auto-close when profit hits target
      minProfitToClose: 5.0,          // Close all when combined profit >= $5 (faster!)
      profitCheckInterval: 2000,      // Check profit every 2 seconds (faster!)
    }
  };
  
  // Track active bulk positions
  private activeBulkPositions: Array<{
    id: string;
    entryPrice: number;
    lotSize: number;
    stopLoss: number;
    takeProfit: number;
    openTime: Date;
  }> = [];

  setAccountId(accountId: string) {
    this.metaApiAccountId = accountId;
    console.log('[Gold EA] 🥇 Expert Advisor initialized for account:', accountId);
  }

  setBalance(balance: number) {
    this.balance = balance;
  }

  setMetaApiService(service: MetaApiService) {
    this.metaApiService = service;
    console.log('[Gold EA] Using injected MetaAPI service with user token');
  }

  private getMetaApi(): MetaApiService {
    if (this.metaApiService) {
      return this.metaApiService;
    }
    return getMetaApiService();
  }

  updateConfig(newConfig: Partial<typeof this.config>) {
    this.config = { ...this.config, ...newConfig };
    console.log('[Gold EA] Configuration updated:', this.config);
  }

  getConfig() {
    return this.config;
  }

  // ============================================
  // BULK TRADING MODE - Maximum profits on exceptional signals
  // ============================================
  
  private shouldUseBulkMode(
    aiScore: number, 
    confidence: number, 
    entryQuality: string, 
    sessionQuality: string
  ): boolean {
    if (!this.config.bulkTrading.enabled) return false;
    
    const bulk = this.config.bulkTrading;
    
    // Check all conditions for bulk mode - MORE AGGRESSIVE for winning signals
    const meetsAIScore = aiScore >= bulk.minAIScoreForBulk;
    const meetsConfidence = confidence >= bulk.minConfidenceForBulk;
    
    // Entry quality check - allow PREMIUM or STANDARD (not just PREMIUM)
    const meetsEntryQuality = !bulk.requirePremiumEntry || 
                               entryQuality === 'PREMIUM' || 
                               entryQuality === 'STANDARD';
    
    // Session check - allow PRIME or GOOD (more opportunities)
    const meetsSessionQuality = !bulk.requirePrimeSession || 
                                 sessionQuality === 'PRIME' || 
                                 sessionQuality === 'GOOD';
    
    const hasCapacity = this.activeBulkPositions.length < bulk.maxBulkPositions;
    
    // WINNING SIGNAL = trigger bulk mode
    const qualifies = meetsAIScore && meetsConfidence && meetsEntryQuality && meetsSessionQuality && hasCapacity;
    
    if (qualifies) {
      console.log(`[Gold EA] 💎 ═══════════════════════════════════════════════════`);
      console.log(`[Gold EA] 💎 BULK BUY MODE - WINNING SIGNAL DETECTED!`);
      console.log(`[Gold EA] 💎 ═══════════════════════════════════════════════════`);
      console.log(`[Gold EA] 💎 AI Score: ${aiScore.toFixed(0)}/100 ✓`);
      console.log(`[Gold EA] 💎 Confidence: ${(confidence * 100).toFixed(1)}% ✓`);
      console.log(`[Gold EA] 💎 Entry Quality: ${entryQuality} ✓`);
      console.log(`[Gold EA] 💎 Session: ${sessionQuality} ✓`);
      console.log(`[Gold EA] 💎 ═══════════════════════════════════════════════════`);
      console.log(`[Gold EA] 💎 EXECUTING ${bulk.positionsPerBulk} POSITIONS @ ${bulk.lotSizeMultiplier}x LOT SIZE`);
      console.log(`[Gold EA] 💎 TARGET: CLOSE ALL IN PROFIT FOR BEEFY GAINS!`);
      console.log(`[Gold EA] 💎 ═══════════════════════════════════════════════════`);
    }
    
    return qualifies;
  }
  
  async executeBulkEntry(signal: GoldSignal): Promise<{ success: boolean; positionIds: string[] }> {
    if (!this.metaApiAccountId) {
      return { success: false, positionIds: [] };
    }
    
    const bulk = this.config.bulkTrading;
    const positionIds: string[] = [];
    const bulkLotSize = Math.round(signal.lotSize * bulk.lotSizeMultiplier * 100) / 100;
    
    console.log(`[Gold EA] 💎 Executing BULK ENTRY: ${bulk.positionsPerBulk}x ${bulkLotSize} lots`);
    
    const metaApi = this.getMetaApi();
    
    for (let i = 0; i < bulk.positionsPerBulk; i++) {
      try {
        // Slight price variation for each position to avoid same-tick execution
        const priceOffset = i * 0.05; // $0.05 increments
        const adjustedEntry = signal.action === 'BUY' 
          ? signal.entryPrice + priceOffset 
          : signal.entryPrice - priceOffset;
        
        const result = await metaApi.executeTrade(
          this.metaApiAccountId,
          this.SYMBOL,
          signal.action,
          bulkLotSize,
          signal.stopLoss,
          signal.takeProfit
        );
        
        if (result && result.positionId) {
          positionIds.push(result.positionId);
          
          // Track bulk position
          this.activeBulkPositions.push({
            id: result.positionId,
            entryPrice: adjustedEntry,
            lotSize: bulkLotSize,
            stopLoss: signal.stopLoss,
            takeProfit: signal.takeProfit,
            openTime: new Date()
          });
          
          console.log(`[Gold EA] 💎 Bulk position ${i + 1}/${bulk.positionsPerBulk} opened: ${result.positionId}`);
        }
        
        // Small delay between orders
        await new Promise(resolve => setTimeout(resolve, 100));
        
      } catch (error) {
        console.error(`[Gold EA] ❌ Bulk position ${i + 1} failed:`, error);
      }
    }
    
    const totalLots = bulkLotSize * positionIds.length;
    console.log(`[Gold EA] 💎 BULK ENTRY COMPLETE: ${positionIds.length}/${bulk.positionsPerBulk} positions, ${totalLots} total lots`);
    
    return { success: positionIds.length > 0, positionIds };
  }
  
  async closeAllBulkPositions(reason: string = 'Manual close'): Promise<{ closed: number; totalProfit: number }> {
    if (!this.metaApiAccountId || this.activeBulkPositions.length === 0) {
      return { closed: 0, totalProfit: 0 };
    }
    
    console.log(`[Gold EA] 💰 ═══════════════════════════════════════════════════`);
    console.log(`[Gold EA] 💰 BULK CLOSE - Closing ${this.activeBulkPositions.length} positions`);
    console.log(`[Gold EA] 💰 Reason: ${reason}`);
    console.log(`[Gold EA] 💰 ═══════════════════════════════════════════════════`);
    
    const metaApi = this.getMetaApi();
    let closedCount = 0;
    let totalProfit = 0;
    
    for (const position of this.activeBulkPositions) {
      try {
        await metaApi.closePosition(this.metaApiAccountId, position.id);
        closedCount++;
        console.log(`[Gold EA] 💰 Closed position ${position.id}`);
        
        // Small delay between closes
        await new Promise(resolve => setTimeout(resolve, 50));
        
      } catch (error) {
        console.error(`[Gold EA] ❌ Failed to close ${position.id}:`, error);
      }
    }
    
    // Clear tracked positions
    this.activeBulkPositions = [];
    
    const emoji = totalProfit >= 0 ? '🎉' : '😞';
    console.log(`[Gold EA] ${emoji} BULK CLOSE COMPLETE: ${closedCount} positions, $${totalProfit.toFixed(2)} total P/L`);
    
    return { closed: closedCount, totalProfit };
  }
  
  async manageBulkPositions(currentPrice: number): Promise<void> {
    if (this.activeBulkPositions.length === 0) return;
    
    const bulk = this.config.bulkTrading;
    
    // Calculate average entry and current P/L
    const avgEntry = this.activeBulkPositions.reduce((sum, p) => sum + p.entryPrice, 0) / this.activeBulkPositions.length;
    const avgSL = this.activeBulkPositions[0].stopLoss;
    const avgTP = this.activeBulkPositions[0].takeProfit;
    const totalLots = this.activeBulkPositions.reduce((sum, p) => sum + p.lotSize, 0);
    
    // Determine if positions are BUY or SELL based on SL position
    const isBuy = avgSL < avgEntry;
    
    // Calculate current profit/loss in price terms
    const priceDiff = isBuy ? (currentPrice - avgEntry) : (avgEntry - currentPrice);
    const targetProfit = Math.abs(avgTP - avgEntry);
    const targetLoss = Math.abs(avgEntry - avgSL);
    
    // Calculate actual dollar profit (Gold: $1/pip per 0.01 lot = $100/pip per lot)
    // For XAUUSD: pip = $0.10, so 1 lot moves $10 per pip, $100 per $1 move
    const dollarProfit = priceDiff * totalLots * 100; // $100 per $1 move per lot
    
    // ═══════════════════════════════════════════════════════════════
    // AUTO PROFIT CLOSE - Close all when combined profit hits target
    // ═══════════════════════════════════════════════════════════════
    if (bulk.autoProfitClose && dollarProfit >= bulk.minProfitToClose) {
      console.log(`[Gold EA] 💰 ═══════════════════════════════════════════════════`);
      console.log(`[Gold EA] 💰 BULK PROFIT TARGET HIT! Closing all positions...`);
      console.log(`[Gold EA] 💰 Combined Profit: +$${dollarProfit.toFixed(2)} (target: $${bulk.minProfitToClose})`);
      console.log(`[Gold EA] 💰 Positions: ${this.activeBulkPositions.length} | Total Lots: ${totalLots.toFixed(2)}`);
      console.log(`[Gold EA] 💰 ═══════════════════════════════════════════════════`);
      await this.closeAllBulkPositions(`💰 BULK PROFIT: +$${dollarProfit.toFixed(2)}`);
      return;
    }
    
    // Check bulk take profit (close all when avg profit reaches target)
    const bulkTPLevel = targetProfit * bulk.bulkTakeProfitMultiplier;
    if (priceDiff >= bulkTPLevel) {
      console.log(`[Gold EA] 💰 Bulk TP triggered at $${currentPrice.toFixed(2)} (+$${dollarProfit.toFixed(2)})`);
      await this.closeAllBulkPositions(`Bulk Take Profit (+$${dollarProfit.toFixed(2)})`);
      return;
    }
    
    // Check bulk stop loss (close all if avg loss hits threshold)
    const bulkSLLevel = targetLoss * bulk.bulkStopLossMultiplier;
    if (priceDiff <= -bulkSLLevel) {
      console.log(`[Gold EA] ❌ Bulk SL triggered at $${currentPrice.toFixed(2)} (-$${Math.abs(dollarProfit).toFixed(2)})`);
      await this.closeAllBulkPositions(`Bulk Stop Loss (-$${Math.abs(dollarProfit).toFixed(2)})`);
      return;
    }
    
    // Trailing profit lock - if we've made 50%+ of target, trail to protect gains
    if (priceDiff > targetProfit * 0.5) {
      // If price pulls back 40% from peak profit, lock in remaining gains
      const lockThreshold = priceDiff * (1 - bulk.trailingProfitLock);
      if (lockThreshold > targetProfit * 0.3 && dollarProfit > 5) {
        console.log(`[Gold EA] 💰 Trailing profit lock triggered - securing gains!`);
        console.log(`[Gold EA] 💰 Locking in: +$${dollarProfit.toFixed(2)}`);
        await this.closeAllBulkPositions(`Trailing Profit Lock (+$${dollarProfit.toFixed(2)})`);
        return;
      }
    }
    
    // Log current bulk position status periodically
    if (Math.random() < 0.1) { // 10% chance to log
      const statusEmoji = dollarProfit >= 0 ? '📈' : '📉';
      console.log(`[Gold EA] ${statusEmoji} Bulk Status: ${this.activeBulkPositions.length} positions | P/L: ${dollarProfit >= 0 ? '+' : ''}$${dollarProfit.toFixed(2)}`);
    }
  }
  
  getBulkPositionStatus(): { 
    active: boolean; 
    positions: number; 
    totalLots: number;
    avgEntry: number;
  } {
    if (this.activeBulkPositions.length === 0) {
      return { active: false, positions: 0, totalLots: 0, avgEntry: 0 };
    }
    
    const totalLots = this.activeBulkPositions.reduce((sum, p) => sum + p.lotSize, 0);
    const avgEntry = this.activeBulkPositions.reduce((sum, p) => sum + p.entryPrice, 0) / this.activeBulkPositions.length;
    
    return {
      active: true,
      positions: this.activeBulkPositions.length,
      totalLots: Math.round(totalLots * 100) / 100,
      avgEntry: Math.round(avgEntry * 100) / 100
    };
  }

  // ============================================
  // TRADING SESSION ANALYSIS
  // ============================================
  
  private getCurrentSession(): TradingSession {
    const now = new Date();
    const hour = now.getUTCHours();
    
    // London-NY Overlap (13:00-17:00 UTC) - PRIME TIME
    if (hour >= 13 && hour < 17) {
      return { 
        name: 'London-NY Overlap', 
        quality: 'PRIME',
        volatilityMultiplier: 1.5
      };
    }
    
    // New York Session (13:00-22:00 UTC)
    if (hour >= 13 && hour < 22) {
      return { 
        name: 'New York', 
        quality: 'PRIME',
        volatilityMultiplier: 1.3
      };
    }
    
    // London Session (08:00-17:00 UTC)
    if (hour >= 8 && hour < 17) {
      return { 
        name: 'London', 
        quality: 'GOOD',
        volatilityMultiplier: 1.2
      };
    }
    
    // Asian Session (00:00-08:00 UTC)
    if (hour >= 0 && hour < 8) {
      return { 
        name: 'Asian', 
        quality: 'FAIR',
        volatilityMultiplier: 0.7
      };
    }
    
    return { 
      name: 'Off-Hours', 
      quality: 'AVOID',
      volatilityMultiplier: 0.5
    };
  }

  // ============================================
  // MULTI-TIMEFRAME ANALYSIS
  // ============================================
  
  private async getMultiTimeframeAlignment(): Promise<TimeframeAlignment> {
    if (!this.metaApiAccountId || !hasMetaApiToken()) {
      return this.getDefaultAlignment();
    }

    const metaApi = this.getMetaApi();
    const alignment: TimeframeAlignment = {
      m1Trend: 'NEUTRAL',
      m5Trend: 'NEUTRAL',
      m15Trend: 'NEUTRAL',
      h1Trend: 'NEUTRAL',
      h4Trend: 'NEUTRAL',
      alignmentScore: 0,
      recommendation: 'NEUTRAL'
    };

    try {
      // Fetch candles for each timeframe
      const [m1, m5, m15, h1, h4] = await Promise.all([
        metaApi.getCandles(this.metaApiAccountId, this.SYMBOL, '1m', undefined, 100),
        metaApi.getCandles(this.metaApiAccountId, this.SYMBOL, '5m', undefined, 100),
        metaApi.getCandles(this.metaApiAccountId, this.SYMBOL, '15m', undefined, 100),
        metaApi.getCandles(this.metaApiAccountId, this.SYMBOL, '1h', undefined, 100),
        metaApi.getCandles(this.metaApiAccountId, this.SYMBOL, '4h', undefined, 50)
      ]);

      // Convert and cache candles for other analysis
      const m1Candles = convertCandles(m1 || []);
      const m5Candles = convertCandles(m5 || []);
      const m15Candles = convertCandles(m15 || []);
      const h1Candles = convertCandles(h1 || []);
      const h4Candles = convertCandles(h4 || []);
      
      this.cachedCandles.set('1m', m1Candles);
      this.cachedCandles.set('5m', m5Candles);
      this.cachedCandles.set('15m', m15Candles);
      this.cachedCandles.set('1h', h1Candles);
      this.cachedCandles.set('4h', h4Candles);

      // Analyze each timeframe
      alignment.m1Trend = this.analyzeTrend(m1Candles);
      alignment.m5Trend = this.analyzeTrend(m5Candles);
      alignment.m15Trend = this.analyzeTrend(m15Candles);
      alignment.h1Trend = this.analyzeTrend(h1Candles);
      alignment.h4Trend = this.analyzeTrend(h4Candles);

      // Calculate alignment score
      const trends = [alignment.m1Trend, alignment.m5Trend, alignment.m15Trend, alignment.h1Trend, alignment.h4Trend];
      const bullishCount = trends.filter(t => t === 'BULLISH').length;
      const bearishCount = trends.filter(t => t === 'BEARISH').length;
      
      // Weight higher timeframes more heavily
      const weights = { m1: 1, m5: 1.5, m15: 2, h1: 3, h4: 4 };
      let weightedBullish = 0;
      let weightedBearish = 0;
      let totalWeight = 0;
      
      if (alignment.m1Trend === 'BULLISH') weightedBullish += weights.m1;
      else if (alignment.m1Trend === 'BEARISH') weightedBearish += weights.m1;
      totalWeight += weights.m1;
      
      if (alignment.m5Trend === 'BULLISH') weightedBullish += weights.m5;
      else if (alignment.m5Trend === 'BEARISH') weightedBearish += weights.m5;
      totalWeight += weights.m5;
      
      if (alignment.m15Trend === 'BULLISH') weightedBullish += weights.m15;
      else if (alignment.m15Trend === 'BEARISH') weightedBearish += weights.m15;
      totalWeight += weights.m15;
      
      if (alignment.h1Trend === 'BULLISH') weightedBullish += weights.h1;
      else if (alignment.h1Trend === 'BEARISH') weightedBearish += weights.h1;
      totalWeight += weights.h1;
      
      if (alignment.h4Trend === 'BULLISH') weightedBullish += weights.h4;
      else if (alignment.h4Trend === 'BEARISH') weightedBearish += weights.h4;
      totalWeight += weights.h4;

      const bullishScore = (weightedBullish / totalWeight) * 100;
      const bearishScore = (weightedBearish / totalWeight) * 100;
      
      alignment.alignmentScore = Math.max(bullishScore, bearishScore);

      // Determine recommendation
      if (bullishScore >= 80) alignment.recommendation = 'STRONG_BUY';
      else if (bullishScore >= 60) alignment.recommendation = 'BUY';
      else if (bearishScore >= 80) alignment.recommendation = 'STRONG_SELL';
      else if (bearishScore >= 60) alignment.recommendation = 'SELL';
      else alignment.recommendation = 'NEUTRAL';

      console.log(`[Gold EA] 📊 MTF Alignment: M1=${alignment.m1Trend} M5=${alignment.m5Trend} M15=${alignment.m15Trend} H1=${alignment.h1Trend} H4=${alignment.h4Trend} Score=${alignment.alignmentScore.toFixed(0)}%`);
      
    } catch (error) {
      console.error('[Gold EA] Multi-timeframe analysis error:', error);
    }

    return alignment;
  }

  private getDefaultAlignment(): TimeframeAlignment {
    return {
      m1Trend: 'NEUTRAL',
      m5Trend: 'NEUTRAL',
      m15Trend: 'NEUTRAL',
      h1Trend: 'NEUTRAL',
      h4Trend: 'NEUTRAL',
      alignmentScore: 0,
      recommendation: 'NEUTRAL'
    };
  }

  private analyzeTrend(candles: Candle[]): 'BULLISH' | 'BEARISH' | 'NEUTRAL' {
    if (!candles || candles.length < 50) return 'NEUTRAL';
    
    const closes = candles.map(c => c.close);
    
    // Calculate EMAs
    const ema9 = this.calculateEMA(closes, 9);
    const ema20 = this.calculateEMA(closes, 20);
    const ema50 = this.calculateEMA(closes, 50);
    
    const currentPrice = closes[closes.length - 1];
    
    // Trend determination using EMA alignment
    const ema9Value = ema9[ema9.length - 1];
    const ema20Value = ema20[ema20.length - 1];
    const ema50Value = ema50[ema50.length - 1];
    
    // Strong bullish: Price > EMA9 > EMA20 > EMA50
    if (currentPrice > ema9Value && ema9Value > ema20Value && ema20Value > ema50Value) {
      return 'BULLISH';
    }
    
    // Strong bearish: Price < EMA9 < EMA20 < EMA50
    if (currentPrice < ema9Value && ema9Value < ema20Value && ema20Value < ema50Value) {
      return 'BEARISH';
    }
    
    // Weak bullish: Price above EMA20
    if (currentPrice > ema20Value) {
      return 'BULLISH';
    }
    
    // Weak bearish: Price below EMA20
    if (currentPrice < ema20Value) {
      return 'BEARISH';
    }
    
    return 'NEUTRAL';
  }

  private calculateEMA(data: number[], period: number): number[] {
    const ema: number[] = [];
    const multiplier = 2 / (period + 1);
    
    // Start with SMA for first value
    let sum = 0;
    for (let i = 0; i < period && i < data.length; i++) {
      sum += data[i];
    }
    ema.push(sum / Math.min(period, data.length));
    
    // Calculate EMA for rest
    for (let i = period; i < data.length; i++) {
      ema.push((data[i] - ema[ema.length - 1]) * multiplier + ema[ema.length - 1]);
    }
    
    return ema;
  }

  // ============================================
  // SMART MONEY CONCEPTS
  // ============================================
  
  private detectSmartMoneySignals(candles: Candle[]): SmartMoneySignal | null {
    if (!candles || candles.length < 30) return null;
    
    const signals: SmartMoneySignal[] = [];
    
    // Check for Liquidity Sweep
    const liquiditySweep = this.detectLiquiditySweep(candles);
    if (liquiditySweep) signals.push(liquiditySweep);
    
    // Check for Order Block
    const orderBlock = this.detectOrderBlock(candles);
    if (orderBlock) signals.push(orderBlock);
    
    // Check for Fair Value Gap
    const fvg = this.detectFairValueGap(candles);
    if (fvg) signals.push(fvg);
    
    // Check for Break of Structure
    const bos = this.detectBreakOfStructure(candles);
    if (bos) signals.push(bos);
    
    // Return strongest signal
    if (signals.length === 0) return null;
    return signals.reduce((a, b) => a.strength > b.strength ? a : b);
  }

  private detectLiquiditySweep(candles: Candle[]): SmartMoneySignal | null {
    const recent = candles.slice(-20);
    if (recent.length < 20) return null;
    
    // Find recent swing high/low
    let swingHigh = Math.max(...recent.slice(0, -3).map(c => c.high));
    let swingLow = Math.min(...recent.slice(0, -3).map(c => c.low));
    
    const lastCandle = recent[recent.length - 1];
    const prevCandle = recent[recent.length - 2];
    
    // Bullish sweep: Price swept below swing low then closed above
    if (lastCandle.low < swingLow && lastCandle.close > swingLow && lastCandle.close > lastCandle.open) {
      return {
        type: 'LIQUIDITY_SWEEP',
        direction: 'BULLISH',
        level: swingLow,
        strength: 85,
        description: `Bullish liquidity sweep below ${swingLow.toFixed(2)}`
      };
    }
    
    // Bearish sweep: Price swept above swing high then closed below
    if (lastCandle.high > swingHigh && lastCandle.close < swingHigh && lastCandle.close < lastCandle.open) {
      return {
        type: 'LIQUIDITY_SWEEP',
        direction: 'BEARISH',
        level: swingHigh,
        strength: 85,
        description: `Bearish liquidity sweep above ${swingHigh.toFixed(2)}`
      };
    }
    
    return null;
  }

  private detectOrderBlock(candles: Candle[]): SmartMoneySignal | null {
    const recent = candles.slice(-30);
    if (recent.length < 30) return null;
    
    // Look for strong impulsive move followed by return to origin
    for (let i = recent.length - 5; i >= 5; i--) {
      const candle = recent[i];
      const nextCandles = recent.slice(i + 1);
      
      // Bullish order block: Strong bearish candle before bullish reversal
      const isBearishOB = candle.close < candle.open && 
        Math.abs(candle.close - candle.open) > 2; // At least $2 body
      
      if (isBearishOB) {
        // Check if price moved up significantly after
        const maxHighAfter = Math.max(...nextCandles.map(c => c.high));
        if (maxHighAfter > candle.high + 3) {
          // Check if price is returning to order block
          const currentPrice = recent[recent.length - 1].close;
          if (currentPrice >= candle.low && currentPrice <= candle.high) {
            return {
              type: 'ORDER_BLOCK',
              direction: 'BULLISH',
              level: (candle.high + candle.low) / 2,
              strength: 80,
              description: `Bullish order block at ${candle.low.toFixed(2)}-${candle.high.toFixed(2)}`
            };
          }
        }
      }
      
      // Bearish order block: Strong bullish candle before bearish reversal
      const isBullishOB = candle.close > candle.open && 
        Math.abs(candle.close - candle.open) > 2;
      
      if (isBullishOB) {
        const minLowAfter = Math.min(...nextCandles.map(c => c.low));
        if (minLowAfter < candle.low - 3) {
          const currentPrice = recent[recent.length - 1].close;
          if (currentPrice >= candle.low && currentPrice <= candle.high) {
            return {
              type: 'ORDER_BLOCK',
              direction: 'BEARISH',
              level: (candle.high + candle.low) / 2,
              strength: 80,
              description: `Bearish order block at ${candle.low.toFixed(2)}-${candle.high.toFixed(2)}`
            };
          }
        }
      }
    }
    
    return null;
  }

  private detectFairValueGap(candles: Candle[]): SmartMoneySignal | null {
    const recent = candles.slice(-10);
    if (recent.length < 3) return null;
    
    // Look for gaps in recent candles
    for (let i = 2; i < recent.length; i++) {
      const candle1 = recent[i - 2];
      const candle2 = recent[i - 1];
      const candle3 = recent[i];
      
      // Bullish FVG: Gap between candle 1 high and candle 3 low
      if (candle3.low > candle1.high) {
        const gapSize = candle3.low - candle1.high;
        if (gapSize >= 1.5) { // At least $1.50 gap
          const currentPrice = recent[recent.length - 1].close;
          // Price entering the gap = opportunity
          if (currentPrice >= candle1.high && currentPrice <= candle3.low) {
            return {
              type: 'FAIR_VALUE_GAP',
              direction: 'BULLISH',
              level: (candle1.high + candle3.low) / 2,
              strength: 75,
              description: `Bullish FVG: ${candle1.high.toFixed(2)}-${candle3.low.toFixed(2)}`
            };
          }
        }
      }
      
      // Bearish FVG: Gap between candle 1 low and candle 3 high
      if (candle3.high < candle1.low) {
        const gapSize = candle1.low - candle3.high;
        if (gapSize >= 1.5) {
          const currentPrice = recent[recent.length - 1].close;
          if (currentPrice <= candle1.low && currentPrice >= candle3.high) {
            return {
              type: 'FAIR_VALUE_GAP',
              direction: 'BEARISH',
              level: (candle1.low + candle3.high) / 2,
              strength: 75,
              description: `Bearish FVG: ${candle3.high.toFixed(2)}-${candle1.low.toFixed(2)}`
            };
          }
        }
      }
    }
    
    return null;
  }

  private detectBreakOfStructure(candles: Candle[]): SmartMoneySignal | null {
    const recent = candles.slice(-30);
    if (recent.length < 30) return null;
    
    // Find swing highs and lows
    const swingPoints: { price: number; type: 'HIGH' | 'LOW'; index: number }[] = [];
    
    for (let i = 2; i < recent.length - 2; i++) {
      const isSwingHigh = recent[i].high > recent[i-1].high && 
                          recent[i].high > recent[i-2].high &&
                          recent[i].high > recent[i+1].high &&
                          recent[i].high > recent[i+2].high;
      
      const isSwingLow = recent[i].low < recent[i-1].low && 
                         recent[i].low < recent[i-2].low &&
                         recent[i].low < recent[i+1].low &&
                         recent[i].low < recent[i+2].low;
      
      if (isSwingHigh) {
        swingPoints.push({ price: recent[i].high, type: 'HIGH', index: i });
      }
      if (isSwingLow) {
        swingPoints.push({ price: recent[i].low, type: 'LOW', index: i });
      }
    }
    
    if (swingPoints.length < 2) return null;
    
    const lastCandle = recent[recent.length - 1];
    const recentSwings = swingPoints.slice(-4);
    
    // Check for bullish BOS (break above recent swing high)
    const recentHighs = recentSwings.filter(s => s.type === 'HIGH');
    if (recentHighs.length > 0) {
      const highestRecent = Math.max(...recentHighs.map(h => h.price));
      if (lastCandle.close > highestRecent) {
        return {
          type: 'BREAK_OF_STRUCTURE',
          direction: 'BULLISH',
          level: highestRecent,
          strength: 90,
          description: `Bullish BOS: Broke above ${highestRecent.toFixed(2)}`
        };
      }
    }
    
    // Check for bearish BOS (break below recent swing low)
    const recentLows = recentSwings.filter(s => s.type === 'LOW');
    if (recentLows.length > 0) {
      const lowestRecent = Math.min(...recentLows.map(l => l.price));
      if (lastCandle.close < lowestRecent) {
        return {
          type: 'BREAK_OF_STRUCTURE',
          direction: 'BEARISH',
          level: lowestRecent,
          strength: 90,
          description: `Bearish BOS: Broke below ${lowestRecent.toFixed(2)}`
        };
      }
    }
    
    return null;
  }

  // ============================================
  // FIBONACCI RETRACEMENT ANALYSIS
  // ============================================
  
  private calculateFibonacciLevels(candles: Candle[]): FibonacciLevels | null {
    if (!candles || candles.length < 50) return null;
    
    // Find significant swing high and low in recent price action
    const lookback = Math.min(100, candles.length);
    const recentCandles = candles.slice(-lookback);
    
    let swingHigh = recentCandles[0].high;
    let swingLow = recentCandles[0].low;
    let swingHighIndex = 0;
    let swingLowIndex = 0;
    
    // Find the most significant swing points
    for (let i = 5; i < recentCandles.length - 5; i++) {
      // Check for swing high (higher than 5 candles before and after)
      const isSwingHigh = recentCandles.slice(i - 5, i).every(c => c.high <= recentCandles[i].high) &&
                          recentCandles.slice(i + 1, i + 6).every(c => c.high <= recentCandles[i].high);
      
      // Check for swing low
      const isSwingLow = recentCandles.slice(i - 5, i).every(c => c.low >= recentCandles[i].low) &&
                         recentCandles.slice(i + 1, i + 6).every(c => c.low >= recentCandles[i].low);
      
      if (isSwingHigh && recentCandles[i].high > swingHigh) {
        swingHigh = recentCandles[i].high;
        swingHighIndex = i;
      }
      if (isSwingLow && recentCandles[i].low < swingLow) {
        swingLow = recentCandles[i].low;
        swingLowIndex = i;
      }
    }
    
    const range = swingHigh - swingLow;
    if (range < 5) return null; // Need at least $5 range
    
    // Determine trend direction based on which swing came first
    const trend: 'UP' | 'DOWN' = swingLowIndex < swingHighIndex ? 'UP' : 'DOWN';
    
    // Calculate Fibonacci levels
    let level236, level382, level500, level618, level786;
    
    if (trend === 'UP') {
      // Retracement from high to low (looking for buy)
      level236 = swingHigh - (range * 0.236);
      level382 = swingHigh - (range * 0.382);
      level500 = swingHigh - (range * 0.500);
      level618 = swingHigh - (range * 0.618);
      level786 = swingHigh - (range * 0.786);
    } else {
      // Retracement from low to high (looking for sell)
      level236 = swingLow + (range * 0.236);
      level382 = swingLow + (range * 0.382);
      level500 = swingLow + (range * 0.500);
      level618 = swingLow + (range * 0.618);
      level786 = swingLow + (range * 0.786);
    }
    
    const currentPrice = recentCandles[recentCandles.length - 1].close;
    
    // Determine current zone
    let currentZone: 'GOLDEN_ZONE' | 'SHALLOW' | 'DEEP' | 'EXTENDED' | 'NONE' = 'NONE';
    const tolerance = range * 0.02; // 2% tolerance
    
    if (trend === 'UP') {
      if (currentPrice >= level618 - tolerance && currentPrice <= level382 + tolerance) {
        currentZone = 'GOLDEN_ZONE'; // 0.382-0.618 = Golden Zone
      } else if (currentPrice > level382 && currentPrice <= level236 + tolerance) {
        currentZone = 'SHALLOW';
      } else if (currentPrice < level618 && currentPrice >= level786 - tolerance) {
        currentZone = 'DEEP';
      } else if (currentPrice < level786) {
        currentZone = 'EXTENDED';
      }
    } else {
      if (currentPrice <= level618 + tolerance && currentPrice >= level382 - tolerance) {
        currentZone = 'GOLDEN_ZONE';
      } else if (currentPrice < level382 && currentPrice >= level236 - tolerance) {
        currentZone = 'SHALLOW';
      } else if (currentPrice > level618 && currentPrice <= level786 + tolerance) {
        currentZone = 'DEEP';
      } else if (currentPrice > level786) {
        currentZone = 'EXTENDED';
      }
    }
    
    // Find nearest Fibonacci level
    const levels = [level236, level382, level500, level618, level786];
    let nearestLevel = levels[0];
    let minDistance = Math.abs(currentPrice - levels[0]);
    
    for (const level of levels) {
      const distance = Math.abs(currentPrice - level);
      if (distance < minDistance) {
        minDistance = distance;
        nearestLevel = level;
      }
    }
    
    console.log(`[Gold EA] 📐 Fibonacci: ${trend} trend | Zone: ${currentZone} | Nearest: $${nearestLevel.toFixed(2)} (${minDistance.toFixed(2)} away)`);
    
    return {
      trend,
      swingHigh,
      swingLow,
      level236,
      level382,
      level500,
      level618,
      level786,
      currentZone,
      nearestLevel,
      distanceToLevel: minDistance
    };
  }

  // ============================================
  // ADVANCED MARKET STRUCTURE ANALYSIS
  // ============================================
  
  private analyzeMarketStructure(candles: Candle[]): MarketStructure | null {
    if (!candles || candles.length < 50) return null;
    
    const swingPoints: SwingPoint[] = [];
    const recent = candles.slice(-60);
    
    // Identify swing points with strength measurement
    for (let i = 3; i < recent.length - 3; i++) {
      const leftCandles = recent.slice(i - 3, i);
      const rightCandles = recent.slice(i + 1, i + 4);
      const currentCandle = recent[i];
      
      // Swing High detection
      const isSwingHigh = leftCandles.every(c => c.high < currentCandle.high) &&
                          rightCandles.every(c => c.high < currentCandle.high);
      
      // Swing Low detection
      const isSwingLow = leftCandles.every(c => c.low > currentCandle.low) &&
                         rightCandles.every(c => c.low > currentCandle.low);
      
      if (isSwingHigh) {
        // Calculate strength based on distance from neighboring swings
        const strength = Math.min(100, (currentCandle.high - Math.max(...leftCandles.map(c => c.high))) * 10);
        swingPoints.push({ price: currentCandle.high, type: 'HH', index: i, strength });
      }
      
      if (isSwingLow) {
        const strength = Math.min(100, (Math.min(...leftCandles.map(c => c.low)) - currentCandle.low) * 10);
        swingPoints.push({ price: currentCandle.low, type: 'LL', index: i, strength });
      }
    }
    
    if (swingPoints.length < 4) {
      return {
        trend: 'RANGING',
        pattern: 'CONSOLIDATION',
        swingPoints,
        structureBreak: false,
        lastBOS: null,
        changeOfCharacter: false
      };
    }
    
    // Classify swing points as HH/HL/LH/LL
    const highs = swingPoints.filter(s => s.type === 'HH').sort((a, b) => a.index - b.index);
    const lows = swingPoints.filter(s => s.type === 'LL').sort((a, b) => a.index - b.index);
    
    // Re-classify based on previous swings
    for (let i = 1; i < highs.length; i++) {
      if (highs[i].price > highs[i - 1].price) {
        highs[i].type = 'HH';
      } else if (highs[i].price < highs[i - 1].price) {
        highs[i].type = 'LH';
      } else {
        highs[i].type = 'EQ';
      }
    }
    
    for (let i = 1; i < lows.length; i++) {
      if (lows[i].price > lows[i - 1].price) {
        lows[i].type = 'HL';
      } else if (lows[i].price < lows[i - 1].price) {
        lows[i].type = 'LL';
      } else {
        lows[i].type = 'EQ';
      }
    }
    
    // Determine trend and pattern
    const recentHighs = highs.slice(-3);
    const recentLows = lows.slice(-3);
    
    let trend: 'UPTREND' | 'DOWNTREND' | 'RANGING' = 'RANGING';
    let pattern: 'HH_HL' | 'LH_LL' | 'CONSOLIDATION' | 'REVERSAL' = 'CONSOLIDATION';
    
    // Check for uptrend (HH + HL)
    const hasHH = recentHighs.some(h => h.type === 'HH');
    const hasHL = recentLows.some(l => l.type === 'HL');
    const hasLH = recentHighs.some(h => h.type === 'LH');
    const hasLL = recentLows.some(l => l.type === 'LL');
    
    if (hasHH && hasHL && !hasLH && !hasLL) {
      trend = 'UPTREND';
      pattern = 'HH_HL';
    } else if (hasLH && hasLL && !hasHH && !hasHL) {
      trend = 'DOWNTREND';
      pattern = 'LH_LL';
    } else if ((hasHH && hasLL) || (hasLH && hasHL)) {
      pattern = 'REVERSAL';
    }
    
    // Check for Break of Structure
    const currentPrice = recent[recent.length - 1].close;
    let structureBreak = false;
    let lastBOS: number | null = null;
    let changeOfCharacter = false;
    
    if (highs.length >= 2 && trend === 'DOWNTREND') {
      const lastHigh = highs[highs.length - 1].price;
      if (currentPrice > lastHigh) {
        structureBreak = true;
        lastBOS = lastHigh;
        changeOfCharacter = true; // Potential trend change
      }
    }
    
    if (lows.length >= 2 && trend === 'UPTREND') {
      const lastLow = lows[lows.length - 1].price;
      if (currentPrice < lastLow) {
        structureBreak = true;
        lastBOS = lastLow;
        changeOfCharacter = true;
      }
    }
    
    console.log(`[Gold EA] 📊 Structure: ${trend} | Pattern: ${pattern} | BOS: ${structureBreak} | CHoCH: ${changeOfCharacter}`);
    
    return {
      trend,
      pattern,
      swingPoints: [...highs, ...lows].sort((a, b) => a.index - b.index),
      structureBreak,
      lastBOS,
      changeOfCharacter
    };
  }

  // ============================================
  // MOMENTUM DIVERGENCE DETECTION
  // ============================================
  
  private detectDivergences(candles: Candle[]): Divergence[] {
    if (!candles || candles.length < 30) return [];
    
    const divergences: Divergence[] = [];
    const recent = candles.slice(-50);
    
    // Calculate RSI for divergence
    const rsiValues = this.calculateRSI(recent);
    if (rsiValues.length < 20) return [];
    
    // Find price swing points
    const priceSwings: { index: number; price: number; type: 'HIGH' | 'LOW' }[] = [];
    
    for (let i = 3; i < recent.length - 3; i++) {
      const isHigh = recent[i].high > recent[i - 1].high && 
                     recent[i].high > recent[i - 2].high &&
                     recent[i].high > recent[i + 1].high &&
                     recent[i].high > recent[i + 2].high;
      
      const isLow = recent[i].low < recent[i - 1].low && 
                    recent[i].low < recent[i - 2].low &&
                    recent[i].low < recent[i + 1].low &&
                    recent[i].low < recent[i + 2].low;
      
      if (isHigh) priceSwings.push({ index: i, price: recent[i].high, type: 'HIGH' });
      if (isLow) priceSwings.push({ index: i, price: recent[i].low, type: 'LOW' });
    }
    
    // Check for RSI divergences
    const highs = priceSwings.filter(s => s.type === 'HIGH').slice(-4);
    const lows = priceSwings.filter(s => s.type === 'LOW').slice(-4);
    
    // Regular Bearish Divergence: Higher High in price, Lower High in RSI
    for (let i = 0; i < highs.length - 1; i++) {
      const h1 = highs[i];
      const h2 = highs[i + 1];
      
      if (h2.price > h1.price) {
        const rsi1 = rsiValues[Math.min(h1.index, rsiValues.length - 1)];
        const rsi2 = rsiValues[Math.min(h2.index, rsiValues.length - 1)];
        
        if (rsi2 < rsi1 && rsi1 > 60 && rsi2 > 50) {
          divergences.push({
            type: 'REGULAR_BEARISH',
            indicator: 'RSI',
            strength: Math.min(100, Math.abs(h2.price - h1.price) + Math.abs(rsi1 - rsi2)),
            pricePoint1: h1.price,
            pricePoint2: h2.price,
            indicatorPoint1: rsi1,
            indicatorPoint2: rsi2
          });
        }
      }
    }
    
    // Regular Bullish Divergence: Lower Low in price, Higher Low in RSI
    for (let i = 0; i < lows.length - 1; i++) {
      const l1 = lows[i];
      const l2 = lows[i + 1];
      
      if (l2.price < l1.price) {
        const rsi1 = rsiValues[Math.min(l1.index, rsiValues.length - 1)];
        const rsi2 = rsiValues[Math.min(l2.index, rsiValues.length - 1)];
        
        if (rsi2 > rsi1 && rsi1 < 40 && rsi2 < 50) {
          divergences.push({
            type: 'REGULAR_BULLISH',
            indicator: 'RSI',
            strength: Math.min(100, Math.abs(l1.price - l2.price) + Math.abs(rsi2 - rsi1)),
            pricePoint1: l1.price,
            pricePoint2: l2.price,
            indicatorPoint1: rsi1,
            indicatorPoint2: rsi2
          });
        }
      }
    }
    
    // Hidden Bullish Divergence: Higher Low in price, Lower Low in RSI (trend continuation)
    for (let i = 0; i < lows.length - 1; i++) {
      const l1 = lows[i];
      const l2 = lows[i + 1];
      
      if (l2.price > l1.price) {
        const rsi1 = rsiValues[Math.min(l1.index, rsiValues.length - 1)];
        const rsi2 = rsiValues[Math.min(l2.index, rsiValues.length - 1)];
        
        if (rsi2 < rsi1 && rsi1 > 30) {
          divergences.push({
            type: 'HIDDEN_BULLISH',
            indicator: 'RSI',
            strength: Math.min(80, Math.abs(l2.price - l1.price) + Math.abs(rsi1 - rsi2)),
            pricePoint1: l1.price,
            pricePoint2: l2.price,
            indicatorPoint1: rsi1,
            indicatorPoint2: rsi2
          });
        }
      }
    }
    
    // Hidden Bearish Divergence: Lower High in price, Higher High in RSI
    for (let i = 0; i < highs.length - 1; i++) {
      const h1 = highs[i];
      const h2 = highs[i + 1];
      
      if (h2.price < h1.price) {
        const rsi1 = rsiValues[Math.min(h1.index, rsiValues.length - 1)];
        const rsi2 = rsiValues[Math.min(h2.index, rsiValues.length - 1)];
        
        if (rsi2 > rsi1 && rsi1 < 70) {
          divergences.push({
            type: 'HIDDEN_BEARISH',
            indicator: 'RSI',
            strength: Math.min(80, Math.abs(h1.price - h2.price) + Math.abs(rsi2 - rsi1)),
            pricePoint1: h1.price,
            pricePoint2: h2.price,
            indicatorPoint1: rsi1,
            indicatorPoint2: rsi2
          });
        }
      }
    }
    
    if (divergences.length > 0) {
      const strongest = divergences.reduce((a, b) => a.strength > b.strength ? a : b);
      console.log(`[Gold EA] 📉 Divergence: ${strongest.type} (${strongest.indicator}) | Strength: ${strongest.strength.toFixed(0)}`);
    }
    
    return divergences;
  }
  
  private calculateRSI(candles: Candle[], period: number = 14): number[] {
    if (candles.length < period + 1) return [];
    
    const gains: number[] = [];
    const losses: number[] = [];
    const rsi: number[] = [];
    
    for (let i = 1; i < candles.length; i++) {
      const change = candles[i].close - candles[i - 1].close;
      gains.push(change > 0 ? change : 0);
      losses.push(change < 0 ? Math.abs(change) : 0);
    }
    
    // Calculate initial average
    let avgGain = gains.slice(0, period).reduce((a, b) => a + b, 0) / period;
    let avgLoss = losses.slice(0, period).reduce((a, b) => a + b, 0) / period;
    
    // First RSI value
    if (avgLoss === 0) {
      rsi.push(100);
    } else {
      const rs = avgGain / avgLoss;
      rsi.push(100 - (100 / (1 + rs)));
    }
    
    // Wilder's smoothing for rest
    for (let i = period; i < gains.length; i++) {
      avgGain = ((avgGain * (period - 1)) + gains[i]) / period;
      avgLoss = ((avgLoss * (period - 1)) + losses[i]) / period;
      
      if (avgLoss === 0) {
        rsi.push(100);
      } else {
        const rs = avgGain / avgLoss;
        rsi.push(100 - (100 / (1 + rs)));
      }
    }
    
    return rsi;
  }

  // ============================================
  // ADAPTIVE VOLATILITY REGIME
  // ============================================
  
  private analyzeVolatilityRegime(candles: Candle[]): VolatilityRegime {
    const currentATR = this.calculateATR(candles);
    
    // Track ATR history
    this.atrHistory.push(currentATR);
    if (this.atrHistory.length > this.ATR_HISTORY_SIZE) {
      this.atrHistory.shift();
    }
    
    // Calculate percentile of current ATR
    const sortedATR = [...this.atrHistory].sort((a, b) => a - b);
    const percentileIndex = sortedATR.findIndex(a => a >= currentATR);
    const percentile = (percentileIndex / sortedATR.length) * 100;
    
    // Determine regime
    let type: 'LOW' | 'NORMAL' | 'HIGH' | 'EXTREME';
    let recommendation: 'TRADE_SMALLER' | 'NORMAL_SIZE' | 'TRADE_LARGER' | 'AVOID';
    let dynamicMultiplier: number;
    
    if (percentile < 20) {
      type = 'LOW';
      recommendation = 'TRADE_LARGER'; // Can take larger positions in quiet markets
      dynamicMultiplier = 1.3;
    } else if (percentile < 50) {
      type = 'NORMAL';
      recommendation = 'NORMAL_SIZE';
      dynamicMultiplier = 1.0;
    } else if (percentile < 80) {
      type = 'HIGH';
      recommendation = 'TRADE_SMALLER';
      dynamicMultiplier = 0.7;
    } else {
      type = 'EXTREME';
      recommendation = 'AVOID';
      dynamicMultiplier = 0.5;
    }
    
    console.log(`[Gold EA] 🌊 Volatility: ${type} (${percentile.toFixed(0)}th percentile) | ATR: $${currentATR.toFixed(2)} | Multiplier: ${dynamicMultiplier}x`);
    
    return {
      type,
      atr: currentATR,
      atrPercentile: percentile,
      recommendation,
      dynamicMultiplier
    };
  }

  // ============================================
  // VOLUME PROFILE ANALYSIS
  // ============================================
  
  private analyzeVolumeProfile(candles: Candle[]): VolumeProfile | null {
    if (!candles || candles.length < 30) return null;
    
    // Create price buckets for volume analysis
    const priceRange = Math.max(...candles.map(c => c.high)) - Math.min(...candles.map(c => c.low));
    const bucketSize = priceRange / 20; // 20 price levels
    const minPrice = Math.min(...candles.map(c => c.low));
    
    const volumeByLevel: Map<number, number> = new Map();
    
    // Distribute volume across price levels touched by each candle
    for (const candle of candles) {
      const lowBucket = Math.floor((candle.low - minPrice) / bucketSize);
      const highBucket = Math.floor((candle.high - minPrice) / bucketSize);
      
      // Distribute volume evenly across touched levels
      const touchedLevels = highBucket - lowBucket + 1;
      const volumePerLevel = (candle.volume || 1) / touchedLevels;
      
      for (let bucket = lowBucket; bucket <= highBucket; bucket++) {
        const levelPrice = minPrice + (bucket * bucketSize) + (bucketSize / 2);
        volumeByLevel.set(levelPrice, (volumeByLevel.get(levelPrice) || 0) + volumePerLevel);
      }
    }
    
    // Find Point of Control (highest volume level)
    let pointOfControl = 0;
    let maxVolume = 0;
    
    volumeByLevel.forEach((volume, price) => {
      if (volume > maxVolume) {
        maxVolume = volume;
        pointOfControl = price;
      }
    });
    
    // Calculate Value Area (70% of volume)
    const totalVolume = Array.from(volumeByLevel.values()).reduce((a, b) => a + b, 0);
    const targetVolume = totalVolume * 0.7;
    
    const sortedLevels = Array.from(volumeByLevel.entries())
      .sort((a, b) => b[1] - a[1]);
    
    let accumulatedVolume = 0;
    const valueAreaLevels: number[] = [];
    
    for (const [price, volume] of sortedLevels) {
      accumulatedVolume += volume;
      valueAreaLevels.push(price);
      if (accumulatedVolume >= targetVolume) break;
    }
    
    const valueAreaHigh = Math.max(...valueAreaLevels);
    const valueAreaLow = Math.min(...valueAreaLevels);
    
    // Identify high volume zones (accumulation/distribution)
    const avgVolume = totalVolume / volumeByLevel.size;
    const highVolumeZones: VolumeProfile['highVolumeZones'] = [];
    
    volumeByLevel.forEach((volume, price) => {
      if (volume > avgVolume * 1.5) {
        // Determine if accumulation or distribution based on price action
        const nearbyCandles = candles.filter(c => 
          c.low <= price + bucketSize && c.high >= price - bucketSize
        );
        
        const bullishCandles = nearbyCandles.filter(c => c.close > c.open).length;
        const bearishCandles = nearbyCandles.filter(c => c.close < c.open).length;
        
        highVolumeZones.push({
          price,
          volume,
          type: bullishCandles > bearishCandles ? 'ACCUMULATION' : 'DISTRIBUTION'
        });
      }
    });
    
    // Calculate relative volume (current vs average)
    const recentVolume = candles.slice(-5).reduce((a, c) => a + (c.volume || 1), 0) / 5;
    const historicalVolume = candles.slice(0, -5).reduce((a, c) => a + (c.volume || 1), 0) / (candles.length - 5);
    const relativeVolume = historicalVolume > 0 ? recentVolume / historicalVolume : 1;
    
    console.log(`[Gold EA] 📊 Volume: POC=$${pointOfControl.toFixed(2)} | VA: $${valueAreaLow.toFixed(2)}-$${valueAreaHigh.toFixed(2)} | RelVol: ${relativeVolume.toFixed(2)}x`);
    
    return {
      highVolumeZones: highVolumeZones.slice(0, 5),
      pointOfControl,
      valueAreaHigh,
      valueAreaLow,
      currentRelativeVolume: relativeVolume
    };
  }

  // ============================================
  // TRADE MEMORY SYSTEM (Pattern Learning)
  // ============================================
  
  recordTradeResult(
    pattern: string,
    direction: 'BUY' | 'SELL',
    result: 'WIN' | 'LOSS',
    profitPips: number,
    session: string,
    volatility: string,
    mtfAlignment: number,
    confluence: number
  ) {
    const memory: TradeMemory = {
      pattern,
      direction,
      result,
      profitPips,
      timestamp: new Date(),
      conditions: { session, volatility, mtfAlignment, confluence }
    };
    
    this.tradeMemory.push(memory);
    
    // Maintain max size
    if (this.tradeMemory.length > this.MAX_MEMORY_SIZE) {
      this.tradeMemory.shift();
    }
    
    // Update pattern statistics
    const key = `${pattern}_${direction}`;
    if (result === 'WIN') {
      this.winningPatterns.set(key, (this.winningPatterns.get(key) || 0) + 1);
    } else {
      this.losingPatterns.set(key, (this.losingPatterns.get(key) || 0) + 1);
    }
    
    console.log(`[Gold EA] 🧠 Memory recorded: ${pattern} ${direction} ${result} (${profitPips.toFixed(1)} pips)`);
  }
  
  private getPatternWinRate(pattern: string, direction: 'BUY' | 'SELL'): number {
    const key = `${pattern}_${direction}`;
    const wins = this.winningPatterns.get(key) || 0;
    const losses = this.losingPatterns.get(key) || 0;
    const total = wins + losses;
    
    if (total < 3) return 0.5; // Not enough data, neutral
    
    return wins / total;
  }
  
  private getConditionWinRate(session: string, volatility: string): number {
    const relevant = this.tradeMemory.filter(m => 
      m.conditions.session === session && m.conditions.volatility === volatility
    );
    
    if (relevant.length < 5) return 0.5; // Not enough data
    
    const wins = relevant.filter(m => m.result === 'WIN').length;
    return wins / relevant.length;
  }

  // ============================================
  // OPTIMAL ENTRY REFINEMENT
  // ============================================
  
  private refineEntry(
    action: 'BUY' | 'SELL',
    currentPrice: number,
    fibLevels: FibonacciLevels | null,
    volumeProfile: VolumeProfile | null,
    atr: number
  ): { refinedEntry: number; entryQuality: 'PREMIUM' | 'STANDARD' | 'ACCEPTABLE' } {
    let refinedEntry = currentPrice;
    let entryQuality: 'PREMIUM' | 'STANDARD' | 'ACCEPTABLE' = 'STANDARD';
    
    // Check if price is at premium entry location
    if (fibLevels && fibLevels.currentZone === 'GOLDEN_ZONE') {
      entryQuality = 'PREMIUM';
      // Slight adjustment towards golden zone center
      if (action === 'BUY' && fibLevels.trend === 'UP') {
        // In uptrend, buying at retracement - entry at 0.618 is ideal
        refinedEntry = Math.min(currentPrice, fibLevels.level618 + (atr * 0.2));
      } else if (action === 'SELL' && fibLevels.trend === 'DOWN') {
        refinedEntry = Math.max(currentPrice, fibLevels.level618 - (atr * 0.2));
      }
    }
    
    // Check volume profile for institutional zones
    if (volumeProfile) {
      const distanceToPOC = Math.abs(currentPrice - volumeProfile.pointOfControl);
      
      // If near Point of Control, that's a good entry
      if (distanceToPOC < atr * 0.5) {
        if (entryQuality !== 'PREMIUM') entryQuality = 'STANDARD';
        refinedEntry = volumeProfile.pointOfControl;
      }
      
      // If at value area boundary, also good
      if (action === 'BUY' && Math.abs(currentPrice - volumeProfile.valueAreaLow) < atr * 0.3) {
        if (entryQuality !== 'PREMIUM') entryQuality = 'STANDARD';
      }
      if (action === 'SELL' && Math.abs(currentPrice - volumeProfile.valueAreaHigh) < atr * 0.3) {
        if (entryQuality !== 'PREMIUM') entryQuality = 'STANDARD';
      }
    }
    
    // If neither Fib golden zone nor volume zone, it's acceptable but not ideal
    if (entryQuality !== 'PREMIUM' && (!fibLevels || fibLevels.currentZone === 'NONE')) {
      entryQuality = 'ACCEPTABLE';
    }
    
    console.log(`[Gold EA] 🎯 Entry Quality: ${entryQuality} | Refined: $${refinedEntry.toFixed(2)}`);
    
    return { refinedEntry, entryQuality };
  }

  // ============================================
  // COMPREHENSIVE AI SCORE CALCULATION
  // ============================================
  
  private calculateAIScore(
    baseConfidence: number,
    fibLevels: FibonacciLevels | null,
    structure: MarketStructure | null,
    divergences: Divergence[],
    volatilityRegime: VolatilityRegime,
    volumeProfile: VolumeProfile | null,
    session: TradingSession,
    mtfAlignment: TimeframeAlignment,
    action: 'BUY' | 'SELL',
    pattern: string
  ): number {
    let score = baseConfidence * 100; // Start with base confidence
    
    // Fibonacci Bonus (+0 to +15)
    if (fibLevels) {
      if (fibLevels.currentZone === 'GOLDEN_ZONE') score += 15;
      else if (fibLevels.currentZone === 'SHALLOW') score += 5;
      else if (fibLevels.currentZone === 'DEEP') score += 10;
      
      // Alignment with Fib trend
      if ((action === 'BUY' && fibLevels.trend === 'UP') ||
          (action === 'SELL' && fibLevels.trend === 'DOWN')) {
        score += 5;
      }
    }
    
    // Market Structure Bonus (+0 to +20)
    if (structure) {
      if (structure.trend === 'UPTREND' && action === 'BUY') score += 10;
      if (structure.trend === 'DOWNTREND' && action === 'SELL') score += 10;
      
      if (structure.structureBreak && 
          ((action === 'BUY' && structure.changeOfCharacter && structure.lastBOS) ||
           (action === 'SELL' && structure.changeOfCharacter && structure.lastBOS))) {
        score += 10;
      }
      
      if (structure.pattern === 'REVERSAL') score -= 5; // Caution on reversal patterns
    }
    
    // Divergence Bonus (+0 to +15)
    for (const div of divergences) {
      if ((div.type === 'REGULAR_BULLISH' && action === 'BUY') ||
          (div.type === 'REGULAR_BEARISH' && action === 'SELL')) {
        score += Math.min(15, div.strength / 5);
      }
      if ((div.type === 'HIDDEN_BULLISH' && action === 'BUY') ||
          (div.type === 'HIDDEN_BEARISH' && action === 'SELL')) {
        score += Math.min(10, div.strength / 5);
      }
    }
    
    // Volatility Adjustment (-20 to +5)
    if (volatilityRegime.type === 'EXTREME') score -= 20;
    else if (volatilityRegime.type === 'HIGH') score -= 10;
    else if (volatilityRegime.type === 'LOW') score += 5;
    
    // Volume Profile Bonus (+0 to +10)
    if (volumeProfile && volumeProfile.currentRelativeVolume > 1.3) {
      score += 10; // High volume confirmation
    }
    
    // Session Quality (+0 to +10)
    if (session.quality === 'PRIME') score += 10;
    else if (session.quality === 'GOOD') score += 5;
    else if (session.quality === 'AVOID') score -= 15;
    
    // MTF Alignment Bonus (+0 to +15)
    score += (mtfAlignment.alignmentScore / 100) * 15;
    
    // Pattern Memory Adjustment (-10 to +10)
    const patternWinRate = this.getPatternWinRate(pattern, action);
    score += (patternWinRate - 0.5) * 20; // -10 to +10 based on historical performance
    
    // Cap score at 100
    return Math.min(100, Math.max(0, score));
  }

  // ============================================
  // ATR-BASED RISK MANAGEMENT
  // ============================================
  
  private calculateATR(candles: Candle[], period: number = 14): number {
    if (!candles || candles.length < period + 1) return 5; // Default $5 ATR for gold
    
    const trueRanges: number[] = [];
    
    for (let i = 1; i < candles.length; i++) {
      const high = candles[i].high;
      const low = candles[i].low;
      const prevClose = candles[i - 1].close;
      
      const tr = Math.max(
        high - low,
        Math.abs(high - prevClose),
        Math.abs(low - prevClose)
      );
      trueRanges.push(tr);
    }
    
    // Calculate ATR using Wilder's smoothing
    if (trueRanges.length < period) {
      return trueRanges.reduce((a, b) => a + b, 0) / trueRanges.length;
    }
    
    let atr = trueRanges.slice(0, period).reduce((a, b) => a + b, 0) / period;
    
    for (let i = period; i < trueRanges.length; i++) {
      atr = ((atr * (period - 1)) + trueRanges[i]) / period;
    }
    
    return atr;
  }

  private calculateDynamicStopLoss(
    action: 'BUY' | 'SELL',
    entryPrice: number,
    atr: number,
    keyLevels?: KeyLevel[]
  ): number {
    // Base stop loss on 2x ATR
    const atrStop = atr * this.config.atrMultiplierSL;
    
    // Find nearest key level for additional confirmation
    let levelStop = atrStop;
    
    if (keyLevels && keyLevels.length > 0) {
      if (action === 'BUY') {
        // For buys, find support below entry
        const supports = keyLevels
          .filter(l => l.type === 'SUPPORT' && l.price < entryPrice)
          .sort((a, b) => b.price - a.price);
        
        if (supports.length > 0) {
          const nearestSupport = supports[0].price;
          const supportDistance = entryPrice - nearestSupport;
          // Use support if it's within reasonable range (max 3x ATR)
          if (supportDistance > 0 && supportDistance < atr * 3) {
            levelStop = supportDistance + 0.5; // Add $0.50 buffer
          }
        }
      } else {
        // For sells, find resistance above entry
        const resistances = keyLevels
          .filter(l => l.type === 'RESISTANCE' && l.price > entryPrice)
          .sort((a, b) => a.price - b.price);
        
        if (resistances.length > 0) {
          const nearestResistance = resistances[0].price;
          const resistanceDistance = nearestResistance - entryPrice;
          if (resistanceDistance > 0 && resistanceDistance < atr * 3) {
            levelStop = resistanceDistance + 0.5;
          }
        }
      }
    }
    
    // Use the larger of ATR stop or level stop for safety
    const finalStopDistance = Math.max(atrStop, Math.min(levelStop, atr * 2.5));
    
    if (action === 'BUY') {
      return entryPrice - finalStopDistance;
    } else {
      return entryPrice + finalStopDistance;
    }
  }

  private calculateDynamicTakeProfit(
    action: 'BUY' | 'SELL',
    entryPrice: number,
    stopLoss: number,
    atr: number
  ): number {
    // Minimum 1.5:1 risk-reward ratio
    const riskDistance = Math.abs(entryPrice - stopLoss);
    const minTpDistance = riskDistance * this.config.minRiskReward;
    
    // Also consider ATR-based TP (3x ATR)
    const atrTpDistance = atr * this.config.atrMultiplierTP;
    
    // Use the larger of the two
    const tpDistance = Math.max(minTpDistance, atrTpDistance);
    
    if (action === 'BUY') {
      return entryPrice + tpDistance;
    } else {
      return entryPrice - tpDistance;
    }
  }

  private calculateLotSize(stopLossDistance: number): number {
    if (this.balance <= 0) return 0.01;
    
    // Risk amount based on account balance
    const riskAmount = this.balance * this.config.maxRiskPercent;
    
    // Gold pip value is approximately $1 per 0.01 lot per $1 move
    // For standard lot (1.0), $1 move = $100
    // So for 0.01 lot, $1 move = $1
    const pipValue = 1; // $1 per $1 move per 0.01 lot
    
    // Calculate lot size
    let lotSize = riskAmount / (stopLossDistance * pipValue * 100);
    
    // Ensure minimum and maximum lot sizes
    lotSize = Math.max(0.01, Math.min(2.0, lotSize));
    
    // Round to 2 decimal places
    return Math.round(lotSize * 100) / 100;
  }

  // ============================================
  // MAIN ANALYSIS FUNCTION (ENHANCED AI)
  // ============================================
  
  async analyzeGold(): Promise<GoldSignal | null> {
    if (!this.metaApiAccountId || !hasMetaApiToken()) {
      console.log('[Gold EA] ⚠️ No MetaAPI account connected');
      return null;
    }

    console.log('[Gold EA] 🔍 ══════════════════════════════════════════════════');
    console.log('[Gold EA] 🧠 INTELLIGENT Gold Analysis Starting...');
    console.log('[Gold EA] 🔍 ══════════════════════════════════════════════════');
    
    // Get current session
    const session = this.getCurrentSession();
    console.log(`[Gold EA] 📅 Session: ${session.name} (${session.quality})`);
    
    // Skip if session quality is too low
    if (session.quality === 'AVOID') {
      console.log('[Gold EA] ⏸️ Low quality session - waiting for better conditions');
      return null;
    }

    try {
      // Get multi-timeframe alignment
      const mtfAlignment = await this.getMultiTimeframeAlignment();
      
      if (mtfAlignment.alignmentScore < this.config.minAlignmentScore) {
        console.log(`[Gold EA] ⏸️ Insufficient MTF alignment: ${mtfAlignment.alignmentScore.toFixed(0)}% (need ${this.config.minAlignmentScore}%)`);
        return null;
      }

      // Get primary timeframe candles
      const candles = this.cachedCandles.get('5m') || [];
      if (candles.length < 50) {
        console.log('[Gold EA] ⚠️ Insufficient candle data');
        return null;
      }

      // ============================================
      // ADVANCED AI ANALYSIS SUITE
      // ============================================
      
      // 1. Calculate ATR and Volatility Regime
      const atr = this.calculateATR(candles);
      const volatilityRegime = this.analyzeVolatilityRegime(candles);
      
      // EXTREME volatility check - DISABLED for aggressive scalping in ALL conditions
      if (this.config.blockExtremeVolatility && (volatilityRegime.type === 'EXTREME' || volatilityRegime.recommendation === 'AVOID')) {
        console.log(`[Gold EA] ⚠️ EXTREME volatility (${volatilityRegime.atrPercentile.toFixed(0)}th percentile) - Trading anyway for aggressive scalping!`);
        // DO NOT return null - trade through all conditions
      }
      
      // Also be more cautious in HIGH volatility - require stronger signals
      const isHighVolatility = volatilityRegime.type === 'HIGH';
      const volatilityConfidenceBoost = isHighVolatility ? 0.05 : 0; // Need 5% extra confidence in high vol
      
      // 2. Fibonacci Retracement Analysis
      const fibLevels = this.calculateFibonacciLevels(candles);
      
      // 3. Advanced Market Structure
      const marketStructure = this.analyzeMarketStructure(candles);
      
      // 4. Momentum Divergences
      const divergences = this.detectDivergences(candles);
      
      // 5. Volume Profile Analysis
      const volumeProfile = this.analyzeVolumeProfile(candles);
      
      // 6. Smart Money Concepts
      const smcSignal = this.detectSmartMoneySignals(candles);
      if (smcSignal) {
        console.log(`[Gold EA] 🏦 Smart Money: ${smcSignal.type} ${smcSignal.direction} @ ${smcSignal.level.toFixed(2)}`);
      }

      // 7. Pattern Recognition
      const patternAnalysis: DetectedPattern[] = patternRecognitionService.analyzeCandles(candles);
      const indicators = patternRecognitionService.getIndicatorConfluence(candles);

      // ============================================
      // INTELLIGENT SIGNAL GENERATION
      // ============================================
      
      let action: 'BUY' | 'SELL' | null = null;
      let confidence = 0;
      let strategy: GoldStrategy = 'TREND_FOLLOWING';
      let reason = '';
      let patternName = '';

      // Priority 1: Divergence with Structure Confirmation (High Win Rate)
      if (!action && divergences.length > 0 && marketStructure) {
        const strongDivergence = divergences.find(d => d.strength >= 70);
        
        if (strongDivergence) {
          if (strongDivergence.type === 'REGULAR_BULLISH' && 
              (marketStructure.trend === 'UPTREND' || marketStructure.changeOfCharacter) &&
              (mtfAlignment.recommendation === 'BUY' || mtfAlignment.recommendation === 'STRONG_BUY')) {
            action = 'BUY';
            confidence = 0.92 + (strongDivergence.strength / 500);
            strategy = 'REVERSAL';
            reason = `${strongDivergence.type} divergence with ${marketStructure.pattern} structure`;
            patternName = 'DIVERGENCE_BUY';
          } else if (strongDivergence.type === 'REGULAR_BEARISH' && 
                     (marketStructure.trend === 'DOWNTREND' || marketStructure.changeOfCharacter) &&
                     (mtfAlignment.recommendation === 'SELL' || mtfAlignment.recommendation === 'STRONG_SELL')) {
            action = 'SELL';
            confidence = 0.92 + (strongDivergence.strength / 500);
            strategy = 'REVERSAL';
            reason = `${strongDivergence.type} divergence with ${marketStructure.pattern} structure`;
            patternName = 'DIVERGENCE_SELL';
          }
        }
      }

      // Priority 2: Smart Money in Fibonacci Golden Zone
      if (!action && smcSignal && smcSignal.strength >= 80 && fibLevels) {
        const inGoldenZone = fibLevels.currentZone === 'GOLDEN_ZONE';
        
        if (inGoldenZone) {
          if (smcSignal.direction === 'BULLISH' && fibLevels.trend === 'UP' &&
              (mtfAlignment.recommendation === 'BUY' || mtfAlignment.recommendation === 'STRONG_BUY')) {
            action = 'BUY';
            confidence = 0.94 + (smcSignal.strength / 600);
            strategy = 'SMART_MONEY';
            reason = `${smcSignal.description} in Fib Golden Zone`;
            patternName = 'SMC_FIB_BUY';
          } else if (smcSignal.direction === 'BEARISH' && fibLevels.trend === 'DOWN' &&
                     (mtfAlignment.recommendation === 'SELL' || mtfAlignment.recommendation === 'STRONG_SELL')) {
            action = 'SELL';
            confidence = 0.94 + (smcSignal.strength / 600);
            strategy = 'SMART_MONEY';
            reason = `${smcSignal.description} in Fib Golden Zone`;
            patternName = 'SMC_FIB_SELL';
          }
        }
      }

      // Priority 3: Smart Money with Volume Confirmation
      if (!action && smcSignal && smcSignal.strength >= 80) {
        const highVolume = volumeProfile && volumeProfile.currentRelativeVolume > 1.2;
        
        if (smcSignal.direction === 'BULLISH' && 
            (mtfAlignment.recommendation === 'BUY' || mtfAlignment.recommendation === 'STRONG_BUY')) {
          action = 'BUY';
          confidence = (smcSignal.strength / 100) + (highVolume ? 0.05 : 0);
          strategy = 'SMART_MONEY';
          reason = smcSignal.description + (highVolume ? ' with high volume' : '');
          patternName = 'SMC_BUY';
        } else if (smcSignal.direction === 'BEARISH' && 
                   (mtfAlignment.recommendation === 'SELL' || mtfAlignment.recommendation === 'STRONG_SELL')) {
          action = 'SELL';
          confidence = (smcSignal.strength / 100) + (highVolume ? 0.05 : 0);
          strategy = 'SMART_MONEY';
          reason = smcSignal.description + (highVolume ? ' with high volume' : '');
          patternName = 'SMC_SELL';
        }
      }

      // Priority 4: Market Structure Break with Trend
      if (!action && marketStructure && marketStructure.structureBreak) {
        if (marketStructure.changeOfCharacter) {
          // Change of Character is a strong signal
          if (marketStructure.trend === 'DOWNTREND' && marketStructure.lastBOS &&
              (mtfAlignment.recommendation === 'BUY' || mtfAlignment.recommendation === 'STRONG_BUY')) {
            action = 'BUY';
            confidence = 0.90;
            strategy = 'BREAKOUT';
            reason = `Change of Character - bullish BOS at ${marketStructure.lastBOS.toFixed(2)}`;
            patternName = 'CHOCH_BUY';
          } else if (marketStructure.trend === 'UPTREND' && marketStructure.lastBOS &&
                     (mtfAlignment.recommendation === 'SELL' || mtfAlignment.recommendation === 'STRONG_SELL')) {
            action = 'SELL';
            confidence = 0.90;
            strategy = 'BREAKOUT';
            reason = `Change of Character - bearish BOS at ${marketStructure.lastBOS.toFixed(2)}`;
            patternName = 'CHOCH_SELL';
          }
        }
      }

      // Priority 5: ANY pattern - RELAXED for more signals
      if (!action && patternAnalysis.length > 0) {
        const bestPattern = patternAnalysis.reduce((a, b) => a.confidence > b.confidence ? a : b);
        
        // Very low threshold - accept any pattern with 60%+ confidence
        if (bestPattern.confidence >= 0.60) {
          const patternAction = bestPattern.type.includes('BULLISH') || 
                                bestPattern.type.includes('HAMMER') ||
                                bestPattern.type.includes('MORNING') ||
                                bestPattern.type.includes('PIERCING') ||
                                bestPattern.type.includes('WHITE') ||
                                bestPattern.type.includes('RISING') ? 'BUY' : 'SELL';
          
          // Allow any pattern regardless of MTF alignment for scalping
          action = patternAction;
          confidence = bestPattern.confidence;
          strategy = 'SCALP';
          reason = `${bestPattern.type} pattern (${(bestPattern.confidence * 100).toFixed(0)}% conf)`;
          patternName = bestPattern.type;
        }
      }

      // Priority 6: Indicator confluence fallback - ENABLED for aggressive scalping
      if (!action && indicators) {
        const bullishSignals = ['BULLISH', 'BULLISH_CROSS', 'BUY', 'STRONG_BUY'];
        const bearishSignals = ['BEARISH', 'BEARISH_CROSS', 'SELL', 'STRONG_SELL'];
        
        let bullScore = 0;
        let bearScore = 0;
        
        if (bullishSignals.includes(indicators.rsi.signal)) bullScore++;
        if (bullishSignals.includes(indicators.macd.signal)) bullScore++;
        if (bullishSignals.includes(indicators.stochastic.signal)) bullScore++;
        if (bullishSignals.includes(indicators.adx.signal)) bullScore++;
        
        if (bearishSignals.includes(indicators.rsi.signal)) bearScore++;
        if (bearishSignals.includes(indicators.macd.signal)) bearScore++;
        if (bearishSignals.includes(indicators.stochastic.signal)) bearScore++;
        if (bearishSignals.includes(indicators.adx.signal)) bearScore++;
        
        // Only need 2 indicators to agree for a signal
        if (bullScore >= 2) {
          action = 'BUY';
          confidence = 0.75 + (bullScore * 0.05);
          strategy = 'INDICATOR';
          reason = `${bullScore} bullish indicators aligned`;
          patternName = 'IndicatorConfluence';
        } else if (bearScore >= 2) {
          action = 'SELL';
          confidence = 0.75 + (bearScore * 0.05);
          strategy = 'INDICATOR';
          reason = `${bearScore} bearish indicators aligned`;
          patternName = 'IndicatorConfluence';
        }
      }

      // No valid signal
      if (!action) {
        console.log('[Gold EA] ⏸️ No signal - waiting for pattern or indicator confluence');
        return null;
      }

      // ============================================
      // CALCULATE AI SCORE
      // ============================================
      
      const aiScore = this.calculateAIScore(
        confidence,
        fibLevels,
        marketStructure,
        divergences,
        volatilityRegime,
        volumeProfile,
        session,
        mtfAlignment,
        action,
        patternName
      );
      
      console.log(`[Gold EA] 🧠 AI Score: ${aiScore.toFixed(0)}/100`);
      
      // Adjust confidence based on AI score
      confidence = Math.min(0.99, (confidence * 0.7) + (aiScore / 100 * 0.3));

      // In high volatility, require even higher confidence
      const requiredConfidence = this.config.minConfidence + volatilityConfidenceBoost;
      
      // STRICT: Check minimum confidence
      if (confidence < requiredConfidence) {
        console.log(`[Gold EA] 🚫 BLOCKED: Confidence too low: ${(confidence * 100).toFixed(0)}% (need ${(requiredConfidence * 100).toFixed(0)}%${isHighVolatility ? ' - HIGH VOL penalty' : ''})`);
        return null;
      }

      // STRICT: Check pattern historical performance (threshold reduced to learn faster)
      const patternWinRate = this.getPatternWinRate(patternName, action);
      if (patternWinRate < this.config.minPatternWinRate && this.tradeMemory.length >= this.config.patternMemoryThreshold) {
        console.log(`[Gold EA] 🚫 BLOCKED: Pattern ${patternName} has poor history: ${(patternWinRate * 100).toFixed(0)}% win rate (need ${(this.config.minPatternWinRate * 100).toFixed(0)}%)`);
        return null;
      }

      // ============================================
      // ENTRY REFINEMENT
      // ============================================
      
      const currentPrice = candles[candles.length - 1].close;
      const { refinedEntry, entryQuality } = this.refineEntry(action, currentPrice, fibLevels, volumeProfile, atr);
      
      // STRICT: Only allow PREMIUM and STANDARD entries - reject ACCEPTABLE
      if (entryQuality === 'ACCEPTABLE' && !this.config.allowAcceptableEntry) {
        console.log(`[Gold EA] 🚫 BLOCKED: Entry quality too low (${entryQuality}) - waiting for better entry zone`);
        return null;
      }
      
      // Calculate SL/TP with VOLATILITY-ADJUSTED multipliers (key fix for whipsaws)
      // Use wider stops in high volatility to avoid being stopped out by normal gold swings
      const volType = volatilityRegime.type as 'LOW' | 'NORMAL' | 'HIGH' | 'EXTREME';
      const stopLossMultiplier = this.config.stopLossMultipliers[volType] || this.config.atrMultiplierSL;
      
      // If multiplier is 0, we shouldn't be here (EXTREME blocked above), but safety check
      if (stopLossMultiplier === 0) {
        console.log(`[Gold EA] 🚫 BLOCKED: No valid SL multiplier for ${volType} volatility`);
        return null;
      }
      
      const adjustedAtr = atr * stopLossMultiplier;
      const stopLoss = this.calculateDynamicStopLoss(action, refinedEntry, adjustedAtr);
      const takeProfit = this.calculateDynamicTakeProfit(action, refinedEntry, stopLoss, adjustedAtr);
      const stopLossDistance = Math.abs(refinedEntry - stopLoss);
      const takeProfitDistance = Math.abs(takeProfit - refinedEntry);
      const riskReward = takeProfitDistance / stopLossDistance;
      
      // STRICT: Ensure minimum Risk:Reward ratio
      if (riskReward < this.config.minRiskReward) {
        console.log(`[Gold EA] 🚫 BLOCKED: R:R too low (1:${riskReward.toFixed(2)}) - need minimum 1:${this.config.minRiskReward}`);
        return null;
      }
      
      // Adjust lot size based on volatility - REDUCE size in high vol
      let lotSize = this.calculateLotSize(stopLossDistance);
      // Invert multiplier for lot sizing: higher vol = smaller lots
      const lotSizeMultiplier = volType === 'HIGH' ? 0.5 : volType === 'LOW' ? 1.2 : 1.0;
      lotSize = Math.round(lotSize * lotSizeMultiplier * 100) / 100;
      lotSize = Math.max(0.01, Math.min(1.0, lotSize)); // Reduced max from 2.0 to 1.0

      // Check if this qualifies for BULK MODE (exceptional signal)
      const useBulkMode = this.shouldUseBulkMode(aiScore, confidence, entryQuality, session.quality);
      const bulkPositionCount = useBulkMode ? this.config.bulkTrading.positionsPerBulk : 1;
      
      // Create enhanced signal with AI intelligence
      const signal: GoldSignal = {
        id: `GOLD_AI_${Date.now()}`,
        action,
        confidence,
        entryPrice: refinedEntry,
        stopLoss,
        takeProfit,
        lotSize,
        reason: useBulkMode ? `💎 BULK: ${reason}` : reason,
        strategy,
        timeframe: this.config.primaryTimeframe,
        atrValue: atr,
        riskRewardRatio: riskReward,
        sessionQuality: session.quality,
        smartMoneySignal: smcSignal,
        multiTimeframeAlignment: mtfAlignment,
        timestamp: new Date(),
        // Enhanced AI Intelligence Fields
        aiScore,
        entryQuality,
        fibonacciZone: fibLevels?.currentZone || 'NONE',
        marketStructureTrend: marketStructure ? `${marketStructure.trend} (${marketStructure.pattern})` : 'N/A',
        volatilityRegime: volatilityRegime.type,
        divergenceDetected: divergences.length > 0 ? divergences[0].type : null,
        patternWinRate,
        // Bulk mode
        bulkMode: useBulkMode,
        bulkPositions: bulkPositionCount
      };

      // ============================================
      // DETAILED SIGNAL LOGGING
      // ============================================
      
      const emoji = action === 'BUY' ? '🟢' : '🔴';
      console.log(`[Gold EA] ${emoji} ═══════════════════════════════════════════════════`);
      console.log(`[Gold EA] 🧠 INTELLIGENT GOLD SIGNAL: ${action}`);
      console.log(`[Gold EA] ═══════════════════════════════════════════════════`);
      console.log(`[Gold EA] 📈 Entry: $${refinedEntry.toFixed(2)} (Quality: ${entryQuality})`);
      console.log(`[Gold EA] 🛡️ Stop Loss: $${stopLoss.toFixed(2)} (-$${stopLossDistance.toFixed(2)})`);
      console.log(`[Gold EA] 🎯 Take Profit: $${takeProfit.toFixed(2)} (+$${takeProfitDistance.toFixed(2)})`);
      console.log(`[Gold EA] 📊 R:R = 1:${riskReward.toFixed(2)}`);
      console.log(`[Gold EA] 📦 Lot Size: ${lotSize} (Vol: ${volType}, SL×${stopLossMultiplier})`);
      if (useBulkMode) {
        const bulkLotSize = Math.round(lotSize * this.config.bulkTrading.lotSizeMultiplier * 100) / 100;
        const totalLots = bulkLotSize * bulkPositionCount;
        console.log(`[Gold EA] 💎 BULK MODE: ${bulkPositionCount} positions × ${bulkLotSize} lots = ${totalLots} TOTAL`);
      }
      console.log(`[Gold EA] ═══════════════════════════════════════════════════`);
      console.log(`[Gold EA] 🧠 AI Score: ${aiScore.toFixed(0)}/100`);
      console.log(`[Gold EA] 💪 Confidence: ${(confidence * 100).toFixed(1)}% (required: ${(requiredConfidence * 100).toFixed(1)}%)`);
      console.log(`[Gold EA] 📋 Entry Quality: ${entryQuality}`);
      console.log(`[Gold EA] 🎯 Strategy: ${strategy}`);
      console.log(`[Gold EA] 📝 Reason: ${signal.reason}`);
      console.log(`[Gold EA] ═══════════════════════════════════════════════════`);
      console.log(`[Gold EA] 📐 Fib Zone: ${fibLevels?.currentZone || 'N/A'}`);
      console.log(`[Gold EA] 📊 Structure: ${marketStructure?.trend || 'N/A'} (${marketStructure?.pattern || 'N/A'})`);
      console.log(`[Gold EA] 📉 Divergences: ${divergences.length > 0 ? divergences[0].type : 'None'}`);
      console.log(`[Gold EA] 🌊 Volatility: ${volatilityRegime.type} (${volatilityRegime.atrPercentile.toFixed(0)}th percentile)`);
      console.log(`[Gold EA] ═══════════════════════════════════════════════════`);

      this.lastSignal = signal;
      return signal;

    } catch (error) {
      console.error('[Gold EA] Analysis error:', error);
      return null;
    }
  }

  private calculateConfluenceScore(indicators: IndicatorConfluence): { score: number; direction: 'BULLISH' | 'BEARISH' | 'NEUTRAL' } {
    let bullishCount = 0;
    let bearishCount = 0;

    // RSI
    if (indicators.rsi.signal === 'OVERSOLD') bullishCount++;
    if (indicators.rsi.signal === 'OVERBOUGHT') bearishCount++;

    // MACD
    if (indicators.macd.signal === 'BULLISH_CROSS') bullishCount++;
    if (indicators.macd.signal === 'BEARISH_CROSS') bearishCount++;

    // Stochastic
    if (indicators.stochastic.signal === 'OVERSOLD' || indicators.stochastic.signal === 'BULLISH_CROSS') bullishCount++;
    if (indicators.stochastic.signal === 'OVERBOUGHT' || indicators.stochastic.signal === 'BEARISH_CROSS') bearishCount++;

    // Bollinger Bands
    if (indicators.bollinger.position === 'BELOW_LOWER' || indicators.bollinger.position === 'NEAR_LOWER') bullishCount++;
    if (indicators.bollinger.position === 'ABOVE_UPPER' || indicators.bollinger.position === 'NEAR_UPPER') bearishCount++;

    // ADX (trend strength)
    if (indicators.adx.trendStrength === 'STRONG') {
      // Add weight to direction if trend is strong
      if (bullishCount > bearishCount) bullishCount++;
      if (bearishCount > bullishCount) bearishCount++;
    }

    const maxScore = Math.max(bullishCount, bearishCount);
    const direction = bullishCount > bearishCount ? 'BULLISH' : 
                      bearishCount > bullishCount ? 'BEARISH' : 'NEUTRAL';

    return { score: maxScore, direction };
  }

  getLastSignal(): GoldSignal | null {
    return this.lastSignal;
  }

  getStatus() {
    return {
      accountId: this.metaApiAccountId,
      balance: this.balance,
      config: this.config,
      lastSignal: this.lastSignal,
      cachedTimeframes: Array.from(this.cachedCandles.keys())
    };
  }
}

export const goldExpertAdvisor = new GoldExpertAdvisor();
