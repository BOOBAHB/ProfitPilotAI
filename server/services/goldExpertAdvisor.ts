import { patternRecognitionService, type Candle, type IndicatorConfluence, type MarketRegime, type DetectedPattern } from './patternRecognition';
import { getMetaApiService, hasMetaApiToken, type CandleData } from './metaapi';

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

class GoldExpertAdvisor {
  private readonly SYMBOL = 'XAUUSD';
  private metaApiAccountId: string | null = null;
  private balance: number = 0;
  private cachedCandles: Map<string, Candle[]> = new Map();
  private keyLevels: KeyLevel[] = [];
  private orderBlocks: OrderBlock[] = [];
  private lastSignal: GoldSignal | null = null;
  
  // Professional EA Configuration
  private config = {
    // Risk Management (Professional standards)
    maxRiskPercent: 0.02,           // 2% max risk per trade
    minRiskReward: 1.5,             // Minimum 1.5:1 RR
    atrMultiplierSL: 2.0,           // 2x ATR for stop loss
    atrMultiplierTP: 3.0,           // 3x ATR for take profit (1.5 RR)
    trailingAtrMultiplier: 1.0,     // Trail at 1x ATR
    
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
    
    // Entry Requirements
    minConfidence: 0.90,            // 90% minimum confidence
    minAlignmentScore: 60,          // 60% multi-TF alignment
    requireTrendAlignment: true,    // Must align with higher TF trend
    avoidLowVolatility: true,       // Skip trades in quiet markets
  };

  setAccountId(accountId: string) {
    this.metaApiAccountId = accountId;
    console.log('[Gold EA] 🥇 Expert Advisor initialized for account:', accountId);
  }

  setBalance(balance: number) {
    this.balance = balance;
  }

  updateConfig(newConfig: Partial<typeof this.config>) {
    this.config = { ...this.config, ...newConfig };
    console.log('[Gold EA] Configuration updated:', this.config);
  }

  getConfig() {
    return this.config;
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

    const metaApi = getMetaApiService();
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
  // MAIN ANALYSIS FUNCTION
  // ============================================
  
  async analyzeGold(): Promise<GoldSignal | null> {
    if (!this.metaApiAccountId || !hasMetaApiToken()) {
      console.log('[Gold EA] ⚠️ No MetaAPI account connected');
      return null;
    }

    console.log('[Gold EA] 🔍 ══════════════════════════════════════');
    console.log('[Gold EA] 🥇 Professional Gold Analysis Starting...');
    
    // Get current session
    const session = this.getCurrentSession();
    console.log(`[Gold EA] 📅 Session: ${session.name} (${session.quality})`);
    
    // Skip if session quality is too low (unless override)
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

      // Calculate ATR
      const atr = this.calculateATR(candles);
      console.log(`[Gold EA] 📊 ATR(14): $${atr.toFixed(2)}`);

      // Check for Smart Money signals
      const smcSignal = this.detectSmartMoneySignals(candles);
      if (smcSignal) {
        console.log(`[Gold EA] 🏦 Smart Money: ${smcSignal.type} ${smcSignal.direction} @ ${smcSignal.level.toFixed(2)}`);
      }

      // Get pattern recognition analysis
      const patternAnalysis: DetectedPattern[] = patternRecognitionService.analyzeCandles(candles);
      const indicators = patternRecognitionService.getIndicatorConfluence(candles);
      const marketRegime = patternRecognitionService.detectMarketRegime(candles);

      // Determine trade direction
      let action: 'BUY' | 'SELL' | null = null;
      let confidence = 0;
      let strategy: GoldStrategy = 'TREND_FOLLOWING';
      let reason = '';

      // Priority 1: Smart Money Concepts signal
      if (smcSignal && smcSignal.strength >= 80) {
        if (smcSignal.direction === 'BULLISH' && 
            (mtfAlignment.recommendation === 'BUY' || mtfAlignment.recommendation === 'STRONG_BUY')) {
          action = 'BUY';
          confidence = smcSignal.strength / 100;
          strategy = 'SMART_MONEY';
          reason = smcSignal.description;
        } else if (smcSignal.direction === 'BEARISH' && 
                   (mtfAlignment.recommendation === 'SELL' || mtfAlignment.recommendation === 'STRONG_SELL')) {
          action = 'SELL';
          confidence = smcSignal.strength / 100;
          strategy = 'SMART_MONEY';
          reason = smcSignal.description;
        }
      }

      // Priority 2: Strong pattern with MTF alignment
      if (!action && patternAnalysis.length > 0) {
        const bestPattern = patternAnalysis.reduce((a, b) => a.confidence > b.confidence ? a : b);
        
        if (bestPattern.confidence >= 0.85) {
          const patternAction = bestPattern.type.includes('BULLISH') || 
                                bestPattern.type.includes('HAMMER') ||
                                bestPattern.type.includes('MORNING') ? 'BUY' : 'SELL';
          
          // Verify alignment with MTF
          const isBullish = mtfAlignment.recommendation === 'BUY' || mtfAlignment.recommendation === 'STRONG_BUY';
          const isBearish = mtfAlignment.recommendation === 'SELL' || mtfAlignment.recommendation === 'STRONG_SELL';
          
          if ((patternAction === 'BUY' && isBullish) || (patternAction === 'SELL' && isBearish)) {
            action = patternAction;
            confidence = bestPattern.confidence * (mtfAlignment.alignmentScore / 100);
            strategy = 'STRUCTURE';
            reason = `${bestPattern.type} pattern with ${mtfAlignment.alignmentScore.toFixed(0)}% MTF alignment`;
          }
        }
      }

      // Priority 3: Strong indicator confluence
      if (!action) {
        const confluenceScore = this.calculateConfluenceScore(indicators);
        
        if (confluenceScore.score >= 4) {
          const isBullish = mtfAlignment.recommendation === 'BUY' || mtfAlignment.recommendation === 'STRONG_BUY';
          const isBearish = mtfAlignment.recommendation === 'SELL' || mtfAlignment.recommendation === 'STRONG_SELL';
          
          if (confluenceScore.direction === 'BULLISH' && isBullish) {
            action = 'BUY';
            confidence = 0.85 + (confluenceScore.score * 0.02);
            strategy = 'MOMENTUM';
            reason = `${confluenceScore.score} indicators bullish with MTF confirmation`;
          } else if (confluenceScore.direction === 'BEARISH' && isBearish) {
            action = 'SELL';
            confidence = 0.85 + (confluenceScore.score * 0.02);
            strategy = 'MOMENTUM';
            reason = `${confluenceScore.score} indicators bearish with MTF confirmation`;
          }
        }
      }

      // No valid signal
      if (!action) {
        console.log('[Gold EA] ⏸️ No high-quality signal detected');
        return null;
      }

      // Check minimum confidence
      if (confidence < this.config.minConfidence) {
        console.log(`[Gold EA] ⏸️ Confidence too low: ${(confidence * 100).toFixed(0)}% (need ${(this.config.minConfidence * 100).toFixed(0)}%)`);
        return null;
      }

      // Calculate entry, SL, TP
      const currentPrice = candles[candles.length - 1].close;
      const stopLoss = this.calculateDynamicStopLoss(action, currentPrice, atr);
      const takeProfit = this.calculateDynamicTakeProfit(action, currentPrice, stopLoss, atr);
      const stopLossDistance = Math.abs(currentPrice - stopLoss);
      const takeProfitDistance = Math.abs(takeProfit - currentPrice);
      const riskReward = takeProfitDistance / stopLossDistance;
      const lotSize = this.calculateLotSize(stopLossDistance);

      // Create signal
      const signal: GoldSignal = {
        id: `GOLD_${Date.now()}`,
        action,
        confidence,
        entryPrice: currentPrice,
        stopLoss,
        takeProfit,
        lotSize,
        reason,
        strategy,
        timeframe: this.config.primaryTimeframe,
        atrValue: atr,
        riskRewardRatio: riskReward,
        sessionQuality: session.quality,
        smartMoneySignal: smcSignal,
        multiTimeframeAlignment: mtfAlignment,
        timestamp: new Date()
      };

      // Log the signal
      const emoji = action === 'BUY' ? '🟢' : '🔴';
      console.log(`[Gold EA] ${emoji} ═══════════════════════════════════════`);
      console.log(`[Gold EA] ${emoji} GOLD SIGNAL: ${action}`);
      console.log(`[Gold EA] 📈 Entry: $${currentPrice.toFixed(2)}`);
      console.log(`[Gold EA] 🛡️ Stop Loss: $${stopLoss.toFixed(2)} (-$${stopLossDistance.toFixed(2)})`);
      console.log(`[Gold EA] 🎯 Take Profit: $${takeProfit.toFixed(2)} (+$${takeProfitDistance.toFixed(2)})`);
      console.log(`[Gold EA] 📊 R:R = 1:${riskReward.toFixed(2)}`);
      console.log(`[Gold EA] 📦 Lot Size: ${lotSize}`);
      console.log(`[Gold EA] 💪 Confidence: ${(confidence * 100).toFixed(0)}%`);
      console.log(`[Gold EA] 🎯 Strategy: ${strategy}`);
      console.log(`[Gold EA] 📝 Reason: ${reason}`);
      console.log(`[Gold EA] ═══════════════════════════════════════`);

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
