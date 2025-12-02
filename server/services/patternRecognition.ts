export interface Candle {
  open: number;
  high: number;
  low: number;
  close: number;
  time: Date;
  volume?: number;
}

export interface DetectedPattern {
  pattern: string;
  type: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  confidence: number;
  candle: Candle;
  confirmationFactors: string[];
  dataFreshness: 'REALTIME' | 'DELAYED' | 'STALE';
}

export interface PatternAnalysisResult {
  patterns: DetectedPattern[];
  marketContext: {
    trend: 'UPTREND' | 'DOWNTREND' | 'RANGING';
    volatility: 'HIGH' | 'MEDIUM' | 'LOW';
    momentum: number;
  };
  dataQuality: {
    isFresh: boolean;
    ageMs: number;
    candleCount: number;
  };
}

// Professional EA Indicator Types
export interface RSIResult {
  value: number;
  signal: 'OVERBOUGHT' | 'OVERSOLD' | 'NEUTRAL';
}

export interface MACDResult {
  macdLine: number;
  signalLine: number;
  histogram: number;
  signal: 'BULLISH_CROSS' | 'BEARISH_CROSS' | 'BULLISH' | 'BEARISH' | 'NEUTRAL';
}

export interface BollingerResult {
  upper: number;
  middle: number;
  lower: number;
  bandwidth: number;
  position: 'ABOVE_UPPER' | 'NEAR_UPPER' | 'MIDDLE' | 'NEAR_LOWER' | 'BELOW_LOWER';
  squeeze: boolean;
}

export interface StochasticResult {
  k: number;
  d: number;
  signal: 'OVERBOUGHT' | 'OVERSOLD' | 'BULLISH_CROSS' | 'BEARISH_CROSS' | 'NEUTRAL';
}

export interface ADXResult {
  adx: number;
  plusDI: number;
  minusDI: number;
  trendStrength: 'STRONG' | 'MODERATE' | 'WEAK' | 'NO_TREND';
}

export interface IndicatorConfluence {
  rsi: RSIResult;
  macd: MACDResult;
  bollinger: BollingerResult;
  stochastic: StochasticResult;
  adx: ADXResult;
  confluenceScore: number;
  direction: 'STRONG_BUY' | 'BUY' | 'NEUTRAL' | 'SELL' | 'STRONG_SELL';
}

export interface TradingSession {
  isOptimal: boolean;
  session: string;
  reason: string;
}

// Multi-Timeframe Analysis Types
export interface TimeframeTrend {
  trend: 'UPTREND' | 'DOWNTREND' | 'RANGING';
  strength: number;
  emaAlignment: boolean;
  momentum: number;
}

export interface MultiTimeframeResult {
  m1: TimeframeTrend;
  m5: TimeframeTrend;
  m15: TimeframeTrend;
  alignmentScore: number;
  confirmation: 'STRONG' | 'MODERATE' | 'WEAK' | 'CONFLICTING';
  recommendation: string;
  shouldTrade: boolean;
}

// Market Regime Detection
export interface MarketRegime {
  regime: 'TRENDING' | 'RANGING' | 'VOLATILE' | 'QUIET';
  trendDirection: 'UP' | 'DOWN' | 'NONE';
  volatilityLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  recommendedStrategy: string;
  confidence: number;
}

export class PatternRecognitionService {
  private readonly STALE_THRESHOLD_MS = 120000; // 2 minutes - allows for current candle + processing
  private readonly DELAYED_THRESHOLD_MS = 90000; // 1.5 minutes - current candle is forming

  // Calculate data freshness
  private getDataFreshness(candle: Candle): 'REALTIME' | 'DELAYED' | 'STALE' {
    const now = Date.now();
    const candleTime = new Date(candle.time).getTime();
    const ageMs = now - candleTime;

    if (ageMs > this.STALE_THRESHOLD_MS) return 'STALE';
    if (ageMs > this.DELAYED_THRESHOLD_MS) return 'DELAYED';
    return 'REALTIME';
  }

  // Calculate candle body as percentage of total range
  private getBodyPercentage(candle: Candle): number {
    const range = candle.high - candle.low;
    if (range === 0) return 0;
    const body = Math.abs(candle.close - candle.open);
    return (body / range) * 100;
  }

  // Calculate upper shadow percentage
  private getUpperShadowPercentage(candle: Candle): number {
    const range = candle.high - candle.low;
    if (range === 0) return 0;
    const upperShadow = candle.high - Math.max(candle.open, candle.close);
    return (upperShadow / range) * 100;
  }

  // Calculate lower shadow percentage
  private getLowerShadowPercentage(candle: Candle): number {
    const range = candle.high - candle.low;
    if (range === 0) return 0;
    const lowerShadow = Math.min(candle.open, candle.close) - candle.low;
    return (lowerShadow / range) * 100;
  }

  // Check if candle is bullish
  private isBullish(candle: Candle): boolean {
    return candle.close > candle.open;
  }

  // Check if candle is bearish
  private isBearish(candle: Candle): boolean {
    return candle.close < candle.open;
  }

  // Get absolute body size of a candle
  private getBody(candle: Candle): number {
    return Math.abs(candle.close - candle.open);
  }

  // Calculate Average True Range for volatility
  private calculateATR(candles: Candle[], period: number = 14): number {
    if (candles.length < 2) return 0;
    
    const trueRanges: number[] = [];
    for (let i = 1; i < Math.min(candles.length, period + 1); i++) {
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
    
    return trueRanges.reduce((a, b) => a + b, 0) / trueRanges.length;
  }

  // Determine market trend using EMA crossover
  private determineTrend(candles: Candle[]): 'UPTREND' | 'DOWNTREND' | 'RANGING' {
    if (candles.length < 20) return 'RANGING';
    
    const closes = candles.map(c => c.close);
    const ema10 = this.calculateEMA(closes, 10);
    const ema20 = this.calculateEMA(closes, 20);
    
    const diff = (ema10 - ema20) / ema20;
    
    if (diff > 0.001) return 'UPTREND';
    if (diff < -0.001) return 'DOWNTREND';
    return 'RANGING';
  }

  // Calculate Exponential Moving Average
  private calculateEMA(values: number[], period: number): number {
    if (values.length === 0) return 0;
    if (values.length < period) {
      return values.reduce((a, b) => a + b, 0) / values.length;
    }
    
    const multiplier = 2 / (period + 1);
    let ema = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
    
    for (let i = period; i < values.length; i++) {
      ema = (values[i] - ema) * multiplier + ema;
    }
    
    return ema;
  }

  // Calculate momentum (Rate of Change)
  private calculateMomentum(candles: Candle[], period: number = 10): number {
    if (candles.length < period + 1) return 0;
    
    const currentClose = candles[candles.length - 1].close;
    const pastClose = candles[candles.length - 1 - period].close;
    
    return ((currentClose - pastClose) / pastClose) * 100;
  }

  // ============ PROFESSIONAL EA INDICATORS ============

  // RSI (Relative Strength Index) - Standard 14 period with Wilder's smoothing
  calculateRSI(candles: Candle[], period: number = 14): RSIResult {
    if (candles.length < period + 1) return { value: 50, signal: 'NEUTRAL' };

    const closes = candles.map(c => c.close);
    
    // Calculate initial average gain/loss (simple average for first period)
    let avgGain = 0;
    let avgLoss = 0;
    
    // Start from index 1 since we need closes[i] - closes[i-1]
    for (let i = 1; i <= period; i++) {
      const change = closes[i] - closes[i - 1];
      if (change > 0) avgGain += change;
      else avgLoss += Math.abs(change);
    }
    avgGain /= period;
    avgLoss /= period;
    
    // Apply Wilder's smoothing for remaining data
    // Wilder smoothing: newAvg = (prevAvg * (period - 1) + currentValue) / period
    for (let i = period + 1; i < closes.length; i++) {
      const change = closes[i] - closes[i - 1];
      const currentGain = change > 0 ? change : 0;
      const currentLoss = change < 0 ? Math.abs(change) : 0;
      
      avgGain = (avgGain * (period - 1) + currentGain) / period;
      avgLoss = (avgLoss * (period - 1) + currentLoss) / period;
    }
    
    if (avgLoss === 0) return { value: 100, signal: 'OVERBOUGHT' };
    
    const rs = avgGain / avgLoss;
    const rsi = 100 - (100 / (1 + rs));

    let signal: 'OVERBOUGHT' | 'OVERSOLD' | 'NEUTRAL' = 'NEUTRAL';
    if (rsi >= 70) signal = 'OVERBOUGHT';
    else if (rsi <= 30) signal = 'OVERSOLD';

    return { value: rsi, signal };
  }

  // MACD with dual mode support: Standard (12/26/9) and Fast Linda Raschke (3/10/16)
  calculateMACD(candles: Candle[], mode: 'STANDARD' | 'FAST' = 'STANDARD'): MACDResult {
    // Select parameters based on mode
    const params = mode === 'FAST' 
      ? { fast: 3, slow: 10, signal: 16 }   // Linda Raschke fast settings
      : { fast: 12, slow: 26, signal: 9 };  // Standard settings

    if (candles.length < params.slow + params.signal) {
      return { macdLine: 0, signalLine: 0, histogram: 0, signal: 'NEUTRAL' };
    }

    const closes = candles.map(c => c.close);
    
    const fastMultiplier = 2 / (params.fast + 1);
    const slowMultiplier = 2 / (params.slow + 1);
    const signalMultiplier = 2 / (params.signal + 1);
    
    // Initialize EMAs with SMAs of their respective periods
    let fastEMA = closes.slice(0, params.fast).reduce((a, b) => a + b, 0) / params.fast;
    let slowEMA = closes.slice(0, params.slow).reduce((a, b) => a + b, 0) / params.slow;
    
    // First, advance fast EMA through all candles up to slow period
    // This ensures fast EMA uses all data from params.fast to params.slow
    for (let i = params.fast; i < params.slow; i++) {
      fastEMA = (closes[i] - fastEMA) * fastMultiplier + fastEMA;
    }
    
    // Now calculate MACD history - both EMAs advance together from params.slow
    const macdHistory: number[] = [];
    for (let i = params.slow; i < closes.length; i++) {
      fastEMA = (closes[i] - fastEMA) * fastMultiplier + fastEMA;
      slowEMA = (closes[i] - slowEMA) * slowMultiplier + slowEMA;
      macdHistory.push(fastEMA - slowEMA);
    }
    
    // Allow MACD signals as soon as we have any history (for FAST mode responsiveness)
    if (macdHistory.length === 0) {
      return { macdLine: 0, signalLine: 0, histogram: 0, signal: 'NEUTRAL' };
    }

    const macdLine = macdHistory[macdHistory.length - 1];
    
    // Calculate signal line using continuous EMA progression
    // Seed with first MACD value and apply EMA smoothing across entire history
    let signalLineValue = macdHistory[0];
    const signalLineHistory: number[] = [signalLineValue];
    
    for (let i = 1; i < macdHistory.length; i++) {
      signalLineValue = (macdHistory[i] - signalLineValue) * signalMultiplier + signalLineValue;
      signalLineHistory.push(signalLineValue);
    }
    
    const histogram = macdLine - signalLineValue;
    
    // Previous MACD and signal for crossover detection (use stored history)
    const prevMacd = macdHistory.length > 1 ? macdHistory[macdHistory.length - 2] : macdLine;
    const prevSignal = signalLineHistory.length > 1 ? signalLineHistory[signalLineHistory.length - 2] : signalLineValue;

    let signal: 'BULLISH_CROSS' | 'BEARISH_CROSS' | 'BULLISH' | 'BEARISH' | 'NEUTRAL' = 'NEUTRAL';
    
    // Detect crossovers (most powerful signals)
    if (prevMacd <= prevSignal && macdLine > signalLineValue) {
      signal = 'BULLISH_CROSS';
    } else if (prevMacd >= prevSignal && macdLine < signalLineValue) {
      signal = 'BEARISH_CROSS';
    } else if (macdLine > signalLineValue && histogram > 0) {
      signal = 'BULLISH';
    } else if (macdLine < signalLineValue && histogram < 0) {
      signal = 'BEARISH';
    }

    return { macdLine, signalLine: signalLineValue, histogram, signal };
  }

  // Bollinger Bands - Standard 20,2 settings
  calculateBollingerBands(candles: Candle[], period: number = 20, stdDev: number = 2): {
    upper: number;
    middle: number;
    lower: number;
    bandwidth: number;
    position: 'ABOVE_UPPER' | 'NEAR_UPPER' | 'MIDDLE' | 'NEAR_LOWER' | 'BELOW_LOWER';
    squeeze: boolean;
  } {
    if (candles.length < period) {
      const mid = candles[candles.length - 1]?.close || 0;
      return { upper: mid, middle: mid, lower: mid, bandwidth: 0, position: 'MIDDLE', squeeze: false };
    }

    const closes = candles.slice(-period).map(c => c.close);
    const middle = closes.reduce((a, b) => a + b, 0) / period;
    
    const variance = closes.reduce((sum, val) => sum + Math.pow(val - middle, 2), 0) / period;
    const standardDeviation = Math.sqrt(variance);
    
    const upper = middle + (stdDev * standardDeviation);
    const lower = middle - (stdDev * standardDeviation);
    const bandwidth = ((upper - lower) / middle) * 100;
    
    const currentPrice = candles[candles.length - 1].close;
    const range = upper - lower;
    const pricePosition = (currentPrice - lower) / range;
    
    let position: 'ABOVE_UPPER' | 'NEAR_UPPER' | 'MIDDLE' | 'NEAR_LOWER' | 'BELOW_LOWER' = 'MIDDLE';
    if (currentPrice > upper) position = 'ABOVE_UPPER';
    else if (pricePosition > 0.8) position = 'NEAR_UPPER';
    else if (currentPrice < lower) position = 'BELOW_LOWER';
    else if (pricePosition < 0.2) position = 'NEAR_LOWER';

    // Squeeze detection (low volatility = potential breakout)
    const squeeze = bandwidth < 2.0;

    return { upper, middle, lower, bandwidth, position, squeeze };
  }

  // Stochastic Oscillator - 14,3,3 settings
  calculateStochastic(candles: Candle[], kPeriod: number = 14, dPeriod: number = 3): {
    k: number;
    d: number;
    signal: 'OVERBOUGHT' | 'OVERSOLD' | 'BULLISH_CROSS' | 'BEARISH_CROSS' | 'NEUTRAL';
  } {
    if (candles.length < kPeriod + dPeriod) {
      return { k: 50, d: 50, signal: 'NEUTRAL' };
    }

    // Calculate %K values
    const kValues: number[] = [];
    for (let i = kPeriod - 1; i < candles.length; i++) {
      const periodCandles = candles.slice(i - kPeriod + 1, i + 1);
      const highest = Math.max(...periodCandles.map(c => c.high));
      const lowest = Math.min(...periodCandles.map(c => c.low));
      const current = periodCandles[periodCandles.length - 1].close;
      
      if (highest === lowest) {
        kValues.push(50);
      } else {
        kValues.push(((current - lowest) / (highest - lowest)) * 100);
      }
    }

    // %K is the latest raw stochastic
    const k = kValues[kValues.length - 1];
    
    // %D is SMA of %K
    const recentK = kValues.slice(-dPeriod);
    const d = recentK.reduce((a, b) => a + b, 0) / dPeriod;
    
    // Previous values for crossover detection
    const prevK = kValues.length > 1 ? kValues[kValues.length - 2] : k;
    const prevD = kValues.length > dPeriod ? 
      kValues.slice(-dPeriod - 1, -1).reduce((a, b) => a + b, 0) / dPeriod : d;

    let signal: 'OVERBOUGHT' | 'OVERSOLD' | 'BULLISH_CROSS' | 'BEARISH_CROSS' | 'NEUTRAL' = 'NEUTRAL';
    
    // Crossover in oversold/overbought zones (strongest signals)
    if (prevK <= prevD && k > d && k < 30) {
      signal = 'BULLISH_CROSS';
    } else if (prevK >= prevD && k < d && k > 70) {
      signal = 'BEARISH_CROSS';
    } else if (k >= 80) {
      signal = 'OVERBOUGHT';
    } else if (k <= 20) {
      signal = 'OVERSOLD';
    }

    return { k, d, signal };
  }

  // ADX (Average Directional Index) - Trend strength with proper Wilder smoothing
  calculateADX(candles: Candle[], period: number = 14): ADXResult {
    if (candles.length < period * 2) {
      return { adx: 0, plusDI: 0, minusDI: 0, trendStrength: 'NO_TREND' };
    }

    const trueRanges: number[] = [];
    const plusDMs: number[] = [];
    const minusDMs: number[] = [];

    // Calculate TR, +DM, -DM for all bars
    for (let i = 1; i < candles.length; i++) {
      const high = candles[i].high;
      const low = candles[i].low;
      const prevHigh = candles[i - 1].high;
      const prevLow = candles[i - 1].low;
      const prevClose = candles[i - 1].close;

      // True Range
      const tr = Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose));
      trueRanges.push(tr);

      // Directional Movement
      const upMove = high - prevHigh;
      const downMove = prevLow - low;
      
      let plusDM = 0;
      let minusDM = 0;
      
      if (upMove > downMove && upMove > 0) {
        plusDM = upMove;
      }
      if (downMove > upMove && downMove > 0) {
        minusDM = downMove;
      }
      
      plusDMs.push(plusDM);
      minusDMs.push(minusDM);
    }

    // Apply Wilder's smoothing (same as RSI smoothing)
    // Initial values: sum of first `period` values
    let smoothTR = trueRanges.slice(0, period).reduce((a, b) => a + b, 0);
    let smoothPlusDM = plusDMs.slice(0, period).reduce((a, b) => a + b, 0);
    let smoothMinusDM = minusDMs.slice(0, period).reduce((a, b) => a + b, 0);
    
    // Store DX values for ADX calculation
    const dxValues: number[] = [];
    
    // Calculate smoothed values using Wilder's method
    for (let i = period; i < trueRanges.length; i++) {
      // Wilder smoothing: newSmooth = prevSmooth - (prevSmooth / period) + currentValue
      smoothTR = smoothTR - (smoothTR / period) + trueRanges[i];
      smoothPlusDM = smoothPlusDM - (smoothPlusDM / period) + plusDMs[i];
      smoothMinusDM = smoothMinusDM - (smoothMinusDM / period) + minusDMs[i];
      
      // Calculate +DI and -DI
      const plusDI = smoothTR > 0 ? (smoothPlusDM / smoothTR) * 100 : 0;
      const minusDI = smoothTR > 0 ? (smoothMinusDM / smoothTR) * 100 : 0;
      
      // Calculate DX
      const diSum = plusDI + minusDI;
      const dx = diSum > 0 ? (Math.abs(plusDI - minusDI) / diSum) * 100 : 0;
      dxValues.push(dx);
    }
    
    // Calculate ADX (Wilder smoothed average of DX)
    if (dxValues.length < period) {
      return { adx: 0, plusDI: 0, minusDI: 0, trendStrength: 'NO_TREND' };
    }
    
    // Initial ADX is average of first `period` DX values
    let adx = dxValues.slice(0, period).reduce((a, b) => a + b, 0) / period;
    
    // Apply Wilder smoothing to get final ADX
    for (let i = period; i < dxValues.length; i++) {
      adx = (adx * (period - 1) + dxValues[i]) / period;
    }
    
    // Final +DI and -DI values
    const plusDI = smoothTR > 0 ? (smoothPlusDM / smoothTR) * 100 : 0;
    const minusDI = smoothTR > 0 ? (smoothMinusDM / smoothTR) * 100 : 0;

    let trendStrength: 'STRONG' | 'MODERATE' | 'WEAK' | 'NO_TREND' = 'NO_TREND';
    if (adx >= 50) trendStrength = 'STRONG';
    else if (adx >= 25) trendStrength = 'MODERATE';
    else if (adx >= 15) trendStrength = 'WEAK';

    return { adx, plusDI, minusDI, trendStrength };
  }

  // Combined indicator analysis for confluence scoring
  getIndicatorConfluence(candles: Candle[]): IndicatorConfluence {
    const rsi = this.calculateRSI(candles);
    const macd = this.calculateMACD(candles);
    const bollinger = this.calculateBollingerBands(candles);
    const stochastic = this.calculateStochastic(candles);
    const adx = this.calculateADX(candles);

    let bullishScore = 0;
    let bearishScore = 0;

    // RSI signals
    if (rsi.signal === 'OVERSOLD') bullishScore += 2;
    else if (rsi.signal === 'OVERBOUGHT') bearishScore += 2;

    // MACD signals (weighted higher for crossovers)
    if (macd.signal === 'BULLISH_CROSS') bullishScore += 3;
    else if (macd.signal === 'BEARISH_CROSS') bearishScore += 3;
    else if (macd.signal === 'BULLISH') bullishScore += 1;
    else if (macd.signal === 'BEARISH') bearishScore += 1;

    // Bollinger Bands signals
    if (bollinger.position === 'BELOW_LOWER' || bollinger.position === 'NEAR_LOWER') bullishScore += 2;
    else if (bollinger.position === 'ABOVE_UPPER' || bollinger.position === 'NEAR_UPPER') bearishScore += 2;

    // Stochastic signals (crossovers most important)
    if (stochastic.signal === 'BULLISH_CROSS') bullishScore += 3;
    else if (stochastic.signal === 'BEARISH_CROSS') bearishScore += 3;
    else if (stochastic.signal === 'OVERSOLD') bullishScore += 1;
    else if (stochastic.signal === 'OVERBOUGHT') bearishScore += 1;

    // ADX modifies confidence (strong trend = higher confidence)
    const trendMultiplier = adx.trendStrength === 'STRONG' ? 1.5 : 
                           adx.trendStrength === 'MODERATE' ? 1.2 : 1.0;

    const netScore = (bullishScore - bearishScore) * trendMultiplier;
    const confluenceScore = Math.abs(netScore);

    let direction: 'STRONG_BUY' | 'BUY' | 'NEUTRAL' | 'SELL' | 'STRONG_SELL' = 'NEUTRAL';
    if (netScore >= 5) direction = 'STRONG_BUY';
    else if (netScore >= 2) direction = 'BUY';
    else if (netScore <= -5) direction = 'STRONG_SELL';
    else if (netScore <= -2) direction = 'SELL';

    return { rsi, macd, bollinger, stochastic, adx, confluenceScore, direction };
  }

  // Trading session filter - Best times to trade for Forex/CFD
  isOptimalTradingSession(symbol?: string): TradingSession {
    const now = new Date();
    const utcHour = now.getUTCHours();

    // London session: 08:00-17:00 UTC
    // New York session: 13:00-22:00 UTC
    // Overlap (best liquidity): 13:00-17:00 UTC

    if (utcHour >= 13 && utcHour < 17) {
      return { isOptimal: true, session: 'London-NY Overlap', reason: 'Highest liquidity and volatility' };
    } else if (utcHour >= 8 && utcHour < 17) {
      return { isOptimal: true, session: 'London', reason: 'Good liquidity for European pairs' };
    } else if (utcHour >= 13 && utcHour < 22) {
      return { isOptimal: true, session: 'New York', reason: 'Good liquidity for USD pairs' };
    } else if (utcHour >= 0 && utcHour < 9) {
      return { isOptimal: false, session: 'Asian', reason: 'Lower volatility, best for JPY pairs only' };
    }

    return { isOptimal: false, session: 'Off-hours', reason: 'Low liquidity, avoid trading' };
  }

  // ============ MULTI-TIMEFRAME ANALYSIS ============
  
  // Analyze trend on a single timeframe
  analyzeTimeframeTrend(candles: Candle[]): TimeframeTrend {
    if (candles.length < 20) {
      return {
        trend: 'RANGING',
        strength: 0,
        emaAlignment: false,
        momentum: 0
      };
    }

    // Calculate EMAs for trend determination
    const closes = candles.map(c => c.close);
    const ema10 = this.calculateEMA(closes, 10);
    const ema20 = this.calculateEMA(closes, 20);
    const ema50 = candles.length >= 50 ? this.calculateEMA(closes, 50) : ema20;

    const currentPrice = candles[candles.length - 1].close;
    const momentum = this.calculateMomentum(candles);
    
    // Check EMA alignment (perfect alignment = strong trend)
    const bullishAlignment = ema10 > ema20 && ema20 > ema50 && currentPrice > ema10;
    const bearishAlignment = ema10 < ema20 && ema20 < ema50 && currentPrice < ema10;
    
    // Calculate trend strength using ADX
    const adx = this.calculateADX(candles);
    const strength = adx.adx;
    
    let trend: 'UPTREND' | 'DOWNTREND' | 'RANGING' = 'RANGING';
    if (bullishAlignment && strength > 20) {
      trend = 'UPTREND';
    } else if (bearishAlignment && strength > 20) {
      trend = 'DOWNTREND';
    }

    return {
      trend,
      strength,
      emaAlignment: bullishAlignment || bearishAlignment,
      momentum
    };
  }

  // Multi-timeframe analysis - checks if higher timeframes confirm the signal
  getMultiTimeframeConfirmation(
    m1Candles: Candle[],
    m5Candles: Candle[],
    m15Candles: Candle[],
    signalDirection: 'BUY' | 'SELL'
  ): MultiTimeframeResult {
    const m1Analysis = this.analyzeTimeframeTrend(m1Candles);
    const m5Analysis = this.analyzeTimeframeTrend(m5Candles);
    const m15Analysis = this.analyzeTimeframeTrend(m15Candles);

    const expectedTrend = signalDirection === 'BUY' ? 'UPTREND' : 'DOWNTREND';
    
    // Check alignment on each timeframe
    const m1Aligned = m1Analysis.trend === expectedTrend || m1Analysis.trend === 'RANGING';
    const m5Aligned = m5Analysis.trend === expectedTrend || m5Analysis.trend === 'RANGING';
    const m15Aligned = m15Analysis.trend === expectedTrend || m15Analysis.trend === 'RANGING';
    
    // Strong alignment = higher timeframe confirms direction
    const m5Confirms = m5Analysis.trend === expectedTrend;
    const m15Confirms = m15Analysis.trend === expectedTrend;
    
    // Calculate overall alignment score (0-100)
    let alignmentScore = 0;
    if (m1Aligned) alignmentScore += 20;
    if (m5Aligned) alignmentScore += 30;
    if (m15Aligned) alignmentScore += 50;
    
    // Bonus for strong confirmation
    if (m5Confirms && m5Analysis.strength > 25) alignmentScore += 10;
    if (m15Confirms && m15Analysis.strength > 25) alignmentScore += 15;
    
    // Overall confirmation status
    let confirmation: 'STRONG' | 'MODERATE' | 'WEAK' | 'CONFLICTING' = 'WEAK';
    if (m15Confirms && m5Confirms) {
      confirmation = 'STRONG';
    } else if (m15Confirms || (m5Confirms && m5Analysis.strength > 30)) {
      confirmation = 'MODERATE';
    } else if (!m15Aligned || !m5Aligned) {
      confirmation = 'CONFLICTING';
    }

    // Generate recommendation
    let recommendation = '';
    if (confirmation === 'STRONG') {
      recommendation = 'Higher timeframes confirm direction - high probability trade';
    } else if (confirmation === 'MODERATE') {
      recommendation = 'Partial confirmation - reduce position size';
    } else if (confirmation === 'CONFLICTING') {
      recommendation = 'Higher timeframes conflict - avoid or wait for alignment';
    } else {
      recommendation = 'No clear trend on higher timeframes - use caution';
    }

    return {
      m1: m1Analysis,
      m5: m5Analysis,
      m15: m15Analysis,
      alignmentScore,
      confirmation,
      recommendation,
      shouldTrade: confirmation === 'STRONG' || confirmation === 'MODERATE'
    };
  }

  // Quick check if signal should be taken based on higher timeframe
  isHigherTimeframeAligned(
    higherTfCandles: Candle[],
    signalDirection: 'BUY' | 'SELL'
  ): { aligned: boolean; trend: string; strength: number } {
    const analysis = this.analyzeTimeframeTrend(higherTfCandles);
    const expectedTrend = signalDirection === 'BUY' ? 'UPTREND' : 'DOWNTREND';
    
    // Aligned if same direction OR ranging (not fighting the trend)
    const aligned = analysis.trend === expectedTrend || 
                   (analysis.trend === 'RANGING' && analysis.strength < 20);
    
    return {
      aligned,
      trend: analysis.trend,
      strength: analysis.strength
    };
  }

  // ============ END MULTI-TIMEFRAME ANALYSIS ============

  // ============ MARKET REGIME DETECTION ============

  // Detect current market regime to select optimal trading strategy
  detectMarketRegime(candles: Candle[]): MarketRegime {
    if (candles.length < 50) {
      return {
        regime: 'QUIET',
        trendDirection: 'NONE',
        volatilityLevel: 'LOW',
        recommendedStrategy: 'Wait for more data',
        confidence: 0
      };
    }

    // Calculate key metrics
    const adx = this.calculateADX(candles);
    const volatility = this.determineVolatility(candles);
    const trend = this.determineTrend(candles);
    const bollinger = this.calculateBollingerBands(candles);
    
    // Calculate average range for the period
    const recentCandles = candles.slice(-20);
    const avgRange = recentCandles.reduce((sum, c) => sum + (c.high - c.low), 0) / 20;
    const currentPrice = candles[candles.length - 1].close;
    const rangePercent = (avgRange / currentPrice) * 100;

    let regime: 'TRENDING' | 'RANGING' | 'VOLATILE' | 'QUIET' = 'QUIET';
    let trendDirection: 'UP' | 'DOWN' | 'NONE' = 'NONE';
    let recommendedStrategy = '';
    let confidence = 50;

    // Determine regime based on ADX and volatility
    if (adx.adx >= 25) {
      // Strong trend present
      regime = 'TRENDING';
      trendDirection = adx.plusDI > adx.minusDI ? 'UP' : 'DOWN';
      confidence = Math.min(95, 50 + adx.adx);
      
      if (trendDirection === 'UP') {
        recommendedStrategy = 'Trend-following LONG entries on pullbacks to EMA';
      } else {
        recommendedStrategy = 'Trend-following SHORT entries on rallies to EMA';
      }
    } else if (bollinger.squeeze) {
      // Bollinger squeeze = consolidation, expect breakout
      regime = 'QUIET';
      recommendedStrategy = 'Wait for breakout from consolidation, prepare for volatility expansion';
      confidence = 70;
    } else if (volatility === 'HIGH' && adx.adx < 20) {
      // High volatility but no trend = choppy/ranging
      regime = 'VOLATILE';
      recommendedStrategy = 'Fade extremes at support/resistance, tight stops, quick profits';
      confidence = 60;
    } else if (adx.adx < 20) {
      // Low ADX = ranging market
      regime = 'RANGING';
      recommendedStrategy = 'Trade range boundaries - buy support, sell resistance';
      confidence = 65;
      
      // Check if price is near range extremes
      if (bollinger.position === 'BELOW_LOWER' || bollinger.position === 'NEAR_LOWER') {
        trendDirection = 'UP'; // Expect bounce
        recommendedStrategy = 'Buy near lower Bollinger Band with tight stop';
      } else if (bollinger.position === 'ABOVE_UPPER' || bollinger.position === 'NEAR_UPPER') {
        trendDirection = 'DOWN'; // Expect rejection
        recommendedStrategy = 'Sell near upper Bollinger Band with tight stop';
      }
    }

    // Adjust confidence based on ADX strength
    if (adx.trendStrength === 'STRONG') confidence = Math.min(95, confidence + 15);
    else if (adx.trendStrength === 'MODERATE') confidence = Math.min(90, confidence + 5);
    else if (adx.trendStrength === 'NO_TREND') confidence = Math.max(30, confidence - 10);

    return {
      regime,
      trendDirection,
      volatilityLevel: volatility,
      recommendedStrategy,
      confidence
    };
  }

  // Get trade quality score based on all factors
  getTradeQualityScore(
    patternConfidence: number,
    confluence: IndicatorConfluence,
    session: TradingSession,
    regime: MarketRegime
  ): { score: number; grade: 'A' | 'B' | 'C' | 'D' | 'F'; shouldTrade: boolean } {
    let score = 0;
    
    // Pattern confidence (0-25 points)
    score += (patternConfidence / 100) * 25;
    
    // Indicator confluence (0-25 points)
    score += Math.min(25, confluence.confluenceScore * 4);
    
    // Trading session (0-15 points)
    if (session.isOptimal) score += 15;
    else if (session.session === 'Asian') score += 5; // Some value for Asian session
    
    // Market regime alignment (0-20 points)
    if (regime.regime === 'TRENDING' && regime.confidence >= 70) score += 20;
    else if (regime.regime === 'RANGING' && regime.confidence >= 60) score += 15;
    else if (regime.regime === 'VOLATILE') score += 5; // Risky
    else score += 10; // Quiet/unknown
    
    // Strong signal direction bonus (0-15 points)
    if (confluence.direction === 'STRONG_BUY' || confluence.direction === 'STRONG_SELL') {
      score += 15;
    } else if (confluence.direction === 'BUY' || confluence.direction === 'SELL') {
      score += 8;
    }
    
    // Calculate grade
    let grade: 'A' | 'B' | 'C' | 'D' | 'F';
    if (score >= 85) grade = 'A';
    else if (score >= 70) grade = 'B';
    else if (score >= 55) grade = 'C';
    else if (score >= 40) grade = 'D';
    else grade = 'F';
    
    return {
      score,
      grade,
      shouldTrade: grade === 'A' || grade === 'B'
    };
  }

  // ============ END MARKET REGIME DETECTION ============

  // Determine volatility level
  private determineVolatility(candles: Candle[]): 'HIGH' | 'MEDIUM' | 'LOW' {
    const atr = this.calculateATR(candles);
    const currentPrice = candles[candles.length - 1].close;
    const atrPercentage = (atr / currentPrice) * 100;
    
    if (atrPercentage > 0.5) return 'HIGH';
    if (atrPercentage > 0.2) return 'MEDIUM';
    return 'LOW';
  }

  // Calculate dynamic confidence based on pattern strength and market context
  private calculateDynamicConfidence(
    baseConfidence: number,
    confirmationFactors: string[],
    trend: 'UPTREND' | 'DOWNTREND' | 'RANGING',
    patternType: 'BULLISH' | 'BEARISH' | 'NEUTRAL',
    volatility: 'HIGH' | 'MEDIUM' | 'LOW',
    dataFreshness: 'REALTIME' | 'DELAYED' | 'STALE'
  ): number {
    let confidence = baseConfidence;
    
    // Boost confidence for trend alignment
    if ((trend === 'UPTREND' && patternType === 'BULLISH') ||
        (trend === 'DOWNTREND' && patternType === 'BEARISH')) {
      confidence += 3;
    } else if ((trend === 'UPTREND' && patternType === 'BEARISH') ||
               (trend === 'DOWNTREND' && patternType === 'BULLISH')) {
      confidence -= 5; // Counter-trend patterns are less reliable
    }
    
    // Boost for each confirmation factor
    confidence += confirmationFactors.length * 1.5;
    
    // Adjust for volatility
    if (volatility === 'HIGH') {
      confidence -= 2; // High volatility = less reliable patterns
    } else if (volatility === 'LOW') {
      confidence += 1;
    }
    
    // Penalize for stale data
    if (dataFreshness === 'STALE') {
      confidence -= 10;
    } else if (dataFreshness === 'DELAYED') {
      confidence -= 3;
    }
    
    // Clamp to valid range
    return Math.min(100, Math.max(0, confidence));
  }

  // Detect Bullish Engulfing with enhanced accuracy
  detectBullishEngulfing(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 2) return null;

    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);

    // Strict mathematical conditions
    const prevBearish = prev.close < prev.open;
    const currentBullish = current.close > current.open;
    
    // Body must completely engulf previous body
    const bodyEngulfs = current.close > prev.open && current.open < prev.close;
    
    // Current body should be significantly larger
    const prevBody = Math.abs(prev.close - prev.open);
    const currentBody = Math.abs(current.close - current.open);
    const bodyRatio = currentBody / prevBody;

    if (!prevBearish || !currentBullish || !bodyEngulfs) return null;

    const confirmationFactors: string[] = [];
    let baseConfidence = 85;

    // Body ratio confirmation
    if (bodyRatio >= 1.5) {
      confirmationFactors.push('Strong engulfing (1.5x+ body)');
      baseConfidence += 5;
    } else if (bodyRatio >= 1.2) {
      confirmationFactors.push('Clean engulfing (1.2x+ body)');
      baseConfidence += 2;
    }

    // Volume confirmation (if available)
    if (current.volume && prev.volume && current.volume > prev.volume * 1.3) {
      confirmationFactors.push('Volume confirmation');
      baseConfidence += 3;
    }

    // Close near high (strong buying pressure)
    const upperShadowPct = this.getUpperShadowPercentage(current);
    if (upperShadowPct < 10) {
      confirmationFactors.push('Close near high');
      baseConfidence += 2;
    }

    // Wicks confirmation - current candle opens/closes beyond previous body
    if (current.open <= prev.low || current.close >= prev.high) {
      confirmationFactors.push('Full range engulfing');
      baseConfidence += 3;
    }

    const confidence = this.calculateDynamicConfidence(
      baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness
    );

    return {
      pattern: 'Bullish Engulfing',
      type: 'BULLISH',
      confidence,
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Detect Bearish Engulfing with enhanced accuracy
  detectBearishEngulfing(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 2) return null;

    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);

    const prevBullish = prev.close > prev.open;
    const currentBearish = current.close < current.open;
    
    const bodyEngulfs = current.open > prev.close && current.close < prev.open;
    
    const prevBody = Math.abs(prev.close - prev.open);
    const currentBody = Math.abs(current.close - current.open);
    const bodyRatio = currentBody / prevBody;

    if (!prevBullish || !currentBearish || !bodyEngulfs) return null;

    const confirmationFactors: string[] = [];
    let baseConfidence = 85;

    if (bodyRatio >= 1.5) {
      confirmationFactors.push('Strong engulfing (1.5x+ body)');
      baseConfidence += 5;
    } else if (bodyRatio >= 1.2) {
      confirmationFactors.push('Clean engulfing (1.2x+ body)');
      baseConfidence += 2;
    }

    if (current.volume && prev.volume && current.volume > prev.volume * 1.3) {
      confirmationFactors.push('Volume confirmation');
      baseConfidence += 3;
    }

    const lowerShadowPct = this.getLowerShadowPercentage(current);
    if (lowerShadowPct < 10) {
      confirmationFactors.push('Close near low');
      baseConfidence += 2;
    }

    if (current.open >= prev.high || current.close <= prev.low) {
      confirmationFactors.push('Full range engulfing');
      baseConfidence += 3;
    }

    const confidence = this.calculateDynamicConfidence(
      baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness
    );

    return {
      pattern: 'Bearish Engulfing',
      type: 'BEARISH',
      confidence,
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Detect Hammer with precise measurements
  detectHammer(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 5) return null;

    const candle = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(candle);

    const bodyPct = this.getBodyPercentage(candle);
    const lowerShadowPct = this.getLowerShadowPercentage(candle);
    const upperShadowPct = this.getUpperShadowPercentage(candle);

    // Precise hammer criteria
    const hasSmallBody = bodyPct <= 35;
    const hasLongLowerShadow = lowerShadowPct >= 60;
    const hasSmallUpperShadow = upperShadowPct <= 10;

    if (!hasSmallBody || !hasLongLowerShadow || !hasSmallUpperShadow) return null;

    // Should appear after a downtrend
    const recentCandles = candles.slice(-5, -1);
    const isAfterDowntrend = recentCandles.filter(c => c.close < c.open).length >= 3;

    const confirmationFactors: string[] = [];
    let baseConfidence = 80;

    if (lowerShadowPct >= 70) {
      confirmationFactors.push('Extended lower shadow (70%+)');
      baseConfidence += 5;
    }

    if (isAfterDowntrend) {
      confirmationFactors.push('Appears after downtrend');
      baseConfidence += 8;
    }

    if (this.isBullish(candle)) {
      confirmationFactors.push('Bullish close (green hammer)');
      baseConfidence += 3;
    }

    // Check if low is at/near support (lowest of recent candles)
    const recentLows = candles.slice(-10).map(c => c.low);
    if (candle.low <= Math.min(...recentLows)) {
      confirmationFactors.push('At support level');
      baseConfidence += 4;
    }

    const confidence = this.calculateDynamicConfidence(
      baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness
    );

    return {
      pattern: 'Hammer',
      type: 'BULLISH',
      confidence,
      candle,
      confirmationFactors,
      dataFreshness
    };
  }

  // Detect Shooting Star with precise measurements
  detectShootingStar(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 5) return null;

    const candle = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(candle);

    const bodyPct = this.getBodyPercentage(candle);
    const upperShadowPct = this.getUpperShadowPercentage(candle);
    const lowerShadowPct = this.getLowerShadowPercentage(candle);

    const hasSmallBody = bodyPct <= 35;
    const hasLongUpperShadow = upperShadowPct >= 60;
    const hasSmallLowerShadow = lowerShadowPct <= 10;

    if (!hasSmallBody || !hasLongUpperShadow || !hasSmallLowerShadow) return null;

    const recentCandles = candles.slice(-5, -1);
    const isAfterUptrend = recentCandles.filter(c => c.close > c.open).length >= 3;

    const confirmationFactors: string[] = [];
    let baseConfidence = 80;

    if (upperShadowPct >= 70) {
      confirmationFactors.push('Extended upper shadow (70%+)');
      baseConfidence += 5;
    }

    if (isAfterUptrend) {
      confirmationFactors.push('Appears after uptrend');
      baseConfidence += 8;
    }

    if (this.isBearish(candle)) {
      confirmationFactors.push('Bearish close (red star)');
      baseConfidence += 3;
    }

    const recentHighs = candles.slice(-10).map(c => c.high);
    if (candle.high >= Math.max(...recentHighs)) {
      confirmationFactors.push('At resistance level');
      baseConfidence += 4;
    }

    const confidence = this.calculateDynamicConfidence(
      baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness
    );

    return {
      pattern: 'Shooting Star',
      type: 'BEARISH',
      confidence,
      candle,
      confirmationFactors,
      dataFreshness
    };
  }

  // Detect Morning Star (3-candle bullish reversal)
  detectMorningStar(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;

    const [first, second, third] = candles.slice(-3);
    const dataFreshness = this.getDataFreshness(third);

    const firstBearish = first.close < first.open;
    const firstBodyLarge = this.getBodyPercentage(first) >= 50;
    
    const secondBodySmall = this.getBodyPercentage(second) <= 30;
    const secondGapsDown = second.high < first.close;
    
    const thirdBullish = third.close > third.open;
    const thirdBodyLarge = this.getBodyPercentage(third) >= 50;
    const thirdClosesIntoFirst = third.close > (first.open + first.close) / 2;

    if (!firstBearish || !firstBodyLarge || !secondBodySmall || !thirdBullish || !thirdBodyLarge) {
      return null;
    }

    const confirmationFactors: string[] = [];
    let baseConfidence = 88;

    if (secondGapsDown) {
      confirmationFactors.push('Gap down on star');
      baseConfidence += 4;
    }

    if (thirdClosesIntoFirst) {
      confirmationFactors.push('Third candle closes into first body');
      baseConfidence += 5;
    }

    if (third.close > first.open) {
      confirmationFactors.push('Third candle closes above first open');
      baseConfidence += 3;
    }

    const secondIsDoji = this.getBodyPercentage(second) <= 10;
    if (secondIsDoji) {
      confirmationFactors.push('Star is a doji');
      baseConfidence += 2;
    }

    const confidence = this.calculateDynamicConfidence(
      baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness
    );

    return {
      pattern: 'Morning Star',
      type: 'BULLISH',
      confidence,
      candle: third,
      confirmationFactors,
      dataFreshness
    };
  }

  // Detect Evening Star (3-candle bearish reversal)
  detectEveningStar(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;

    const [first, second, third] = candles.slice(-3);
    const dataFreshness = this.getDataFreshness(third);

    const firstBullish = first.close > first.open;
    const firstBodyLarge = this.getBodyPercentage(first) >= 50;
    
    const secondBodySmall = this.getBodyPercentage(second) <= 30;
    const secondGapsUp = second.low > first.close;
    
    const thirdBearish = third.close < third.open;
    const thirdBodyLarge = this.getBodyPercentage(third) >= 50;
    const thirdClosesIntoFirst = third.close < (first.open + first.close) / 2;

    if (!firstBullish || !firstBodyLarge || !secondBodySmall || !thirdBearish || !thirdBodyLarge) {
      return null;
    }

    const confirmationFactors: string[] = [];
    let baseConfidence = 88;

    if (secondGapsUp) {
      confirmationFactors.push('Gap up on star');
      baseConfidence += 4;
    }

    if (thirdClosesIntoFirst) {
      confirmationFactors.push('Third candle closes into first body');
      baseConfidence += 5;
    }

    if (third.close < first.open) {
      confirmationFactors.push('Third candle closes below first open');
      baseConfidence += 3;
    }

    const secondIsDoji = this.getBodyPercentage(second) <= 10;
    if (secondIsDoji) {
      confirmationFactors.push('Star is a doji');
      baseConfidence += 2;
    }

    const confidence = this.calculateDynamicConfidence(
      baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness
    );

    return {
      pattern: 'Evening Star',
      type: 'BEARISH',
      confidence,
      candle: third,
      confirmationFactors,
      dataFreshness
    };
  }

  // Detect Doji with precise measurements
  detectDoji(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 1) return null;

    const candle = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(candle);

    const bodyPct = this.getBodyPercentage(candle);
    const range = candle.high - candle.low;

    // True doji: body is less than 5% of range
    if (bodyPct > 5 || range === 0) return null;

    const upperShadowPct = this.getUpperShadowPercentage(candle);
    const lowerShadowPct = this.getLowerShadowPercentage(candle);

    const confirmationFactors: string[] = [];
    let baseConfidence = 75;

    // Classify doji type for better analysis
    if (upperShadowPct > 40 && lowerShadowPct > 40) {
      confirmationFactors.push('Long-legged doji (high indecision)');
      baseConfidence += 5;
    } else if (lowerShadowPct > 60 && upperShadowPct < 10) {
      confirmationFactors.push('Dragonfly doji (bullish signal)');
      baseConfidence += 8;
    } else if (upperShadowPct > 60 && lowerShadowPct < 10) {
      confirmationFactors.push('Gravestone doji (bearish signal)');
      baseConfidence += 8;
    }

    // Check for doji at key levels
    const recentHighs = candles.slice(-20).map(c => c.high);
    const recentLows = candles.slice(-20).map(c => c.low);
    
    if (candle.high >= Math.max(...recentHighs) * 0.99) {
      confirmationFactors.push('At resistance');
      baseConfidence += 4;
    }
    if (candle.low <= Math.min(...recentLows) * 1.01) {
      confirmationFactors.push('At support');
      baseConfidence += 4;
    }

    const confidence = this.calculateDynamicConfidence(
      baseConfidence, confirmationFactors, trend, 'NEUTRAL', volatility, dataFreshness
    );

    return {
      pattern: 'Doji',
      type: 'NEUTRAL',
      confidence,
      candle,
      confirmationFactors,
      dataFreshness
    };
  }

  // Detect Three White Soldiers with strict criteria
  detectThreeWhiteSoldiers(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;

    const last3 = candles.slice(-3);
    const dataFreshness = this.getDataFreshness(last3[2]);

    // All three must be bullish
    const allBullish = last3.every(c => c.close > c.open);
    if (!allBullish) return null;

    // Each close higher than previous
    const risingCloses = last3[1].close > last3[0].close && last3[2].close > last3[1].close;
    if (!risingCloses) return null;

    // Each open within previous body
    const opensWithinPrevBody = 
      last3[1].open >= last3[0].open && last3[1].open <= last3[0].close &&
      last3[2].open >= last3[1].open && last3[2].open <= last3[1].close;

    // Bodies should be substantial (>50% of range)
    const substantialBodies = last3.every(c => this.getBodyPercentage(c) >= 50);

    const confirmationFactors: string[] = [];
    let baseConfidence = 90;

    if (opensWithinPrevBody) {
      confirmationFactors.push('Each opens within previous body');
      baseConfidence += 5;
    }

    if (substantialBodies) {
      confirmationFactors.push('Strong bodies (50%+ of range)');
      baseConfidence += 3;
    }

    // Check for small upper shadows (strong closes)
    const smallUpperShadows = last3.every(c => this.getUpperShadowPercentage(c) <= 15);
    if (smallUpperShadows) {
      confirmationFactors.push('Small upper shadows');
      baseConfidence += 3;
    }

    // Volume increasing pattern
    if (last3[0].volume && last3[1].volume && last3[2].volume) {
      if (last3[2].volume > last3[1].volume && last3[1].volume > last3[0].volume) {
        confirmationFactors.push('Increasing volume');
        baseConfidence += 4;
      }
    }

    const confidence = this.calculateDynamicConfidence(
      baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness
    );

    return {
      pattern: 'Three White Soldiers',
      type: 'BULLISH',
      confidence,
      candle: last3[2],
      confirmationFactors,
      dataFreshness
    };
  }

  // Detect Three Black Crows with strict criteria
  detectThreeBlackCrows(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;

    const last3 = candles.slice(-3);
    const dataFreshness = this.getDataFreshness(last3[2]);

    const allBearish = last3.every(c => c.close < c.open);
    if (!allBearish) return null;

    const fallingCloses = last3[1].close < last3[0].close && last3[2].close < last3[1].close;
    if (!fallingCloses) return null;

    const opensWithinPrevBody = 
      last3[1].open <= last3[0].open && last3[1].open >= last3[0].close &&
      last3[2].open <= last3[1].open && last3[2].open >= last3[1].close;

    const substantialBodies = last3.every(c => this.getBodyPercentage(c) >= 50);

    const confirmationFactors: string[] = [];
    let baseConfidence = 90;

    if (opensWithinPrevBody) {
      confirmationFactors.push('Each opens within previous body');
      baseConfidence += 5;
    }

    if (substantialBodies) {
      confirmationFactors.push('Strong bodies (50%+ of range)');
      baseConfidence += 3;
    }

    const smallLowerShadows = last3.every(c => this.getLowerShadowPercentage(c) <= 15);
    if (smallLowerShadows) {
      confirmationFactors.push('Small lower shadows');
      baseConfidence += 3;
    }

    if (last3[0].volume && last3[1].volume && last3[2].volume) {
      if (last3[2].volume > last3[1].volume && last3[1].volume > last3[0].volume) {
        confirmationFactors.push('Increasing volume');
        baseConfidence += 4;
      }
    }

    const confidence = this.calculateDynamicConfidence(
      baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness
    );

    return {
      pattern: 'Three Black Crows',
      type: 'BEARISH',
      confidence,
      candle: last3[2],
      confirmationFactors,
      dataFreshness
    };
  }

  // Detect Piercing Line pattern
  detectPiercingLine(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 2) return null;

    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);

    const prevBearish = prev.close < prev.open;
    const currentBullish = current.close > current.open;
    const gapsDown = current.open < prev.low;
    const closesAboveMidpoint = current.close > (prev.open + prev.close) / 2;
    const closesWithinPrevBody = current.close < prev.open;

    if (!prevBearish || !currentBullish || !closesAboveMidpoint || !closesWithinPrevBody) {
      return null;
    }

    const confirmationFactors: string[] = [];
    let baseConfidence = 82;

    if (gapsDown) {
      confirmationFactors.push('Gap down open');
      baseConfidence += 5;
    }

    if (current.close > (prev.open + prev.close) / 2 + (prev.open - prev.close) * 0.3) {
      confirmationFactors.push('Deep penetration (>80%)');
      baseConfidence += 4;
    }

    if (this.getBodyPercentage(current) >= 60) {
      confirmationFactors.push('Strong bullish body');
      baseConfidence += 3;
    }

    const confidence = this.calculateDynamicConfidence(
      baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness
    );

    return {
      pattern: 'Piercing Line',
      type: 'BULLISH',
      confidence,
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Detect Dark Cloud Cover pattern
  detectDarkCloudCover(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 2) return null;

    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);

    const prevBullish = prev.close > prev.open;
    const currentBearish = current.close < current.open;
    const gapsUp = current.open > prev.high;
    const closesBelowMidpoint = current.close < (prev.open + prev.close) / 2;
    const closesWithinPrevBody = current.close > prev.open;

    if (!prevBullish || !currentBearish || !closesBelowMidpoint || !closesWithinPrevBody) {
      return null;
    }

    const confirmationFactors: string[] = [];
    let baseConfidence = 82;

    if (gapsUp) {
      confirmationFactors.push('Gap up open');
      baseConfidence += 5;
    }

    if (current.close < (prev.open + prev.close) / 2 - (prev.close - prev.open) * 0.3) {
      confirmationFactors.push('Deep penetration (>80%)');
      baseConfidence += 4;
    }

    if (this.getBodyPercentage(current) >= 60) {
      confirmationFactors.push('Strong bearish body');
      baseConfidence += 3;
    }

    const confidence = this.calculateDynamicConfidence(
      baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness
    );

    return {
      pattern: 'Dark Cloud Cover',
      type: 'BEARISH',
      confidence,
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // ============ ADDITIONAL CANDLESTICK PATTERNS ============

  // Inverted Hammer - Bullish reversal after downtrend
  detectInvertedHammer(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    const bodyPercent = this.getBodyPercentage(current);
    const upperShadow = this.getUpperShadowPercentage(current);
    const lowerShadow = this.getLowerShadowPercentage(current);
    
    // Small body, long upper shadow, minimal lower shadow
    if (bodyPercent > 35 || upperShadow < 50 || lowerShadow > 15) return null;
    
    const confirmationFactors: string[] = ['Inverted hammer shape detected'];
    let baseConfidence = 55;
    
    if (trend === 'DOWNTREND') {
      confirmationFactors.push('Occurs after downtrend');
      baseConfidence += 15;
    }
    if (upperShadow >= 65) {
      confirmationFactors.push('Very long upper shadow');
      baseConfidence += 5;
    }
    
    return {
      pattern: 'Inverted Hammer',
      type: 'BULLISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Hanging Man - Bearish reversal after uptrend (same shape as hammer)
  detectHangingMan(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    const bodyPercent = this.getBodyPercentage(current);
    const upperShadow = this.getUpperShadowPercentage(current);
    const lowerShadow = this.getLowerShadowPercentage(current);
    
    // Same shape as hammer but in uptrend
    if (bodyPercent > 35 || lowerShadow < 50 || upperShadow > 15) return null;
    if (trend !== 'UPTREND') return null;
    
    const confirmationFactors: string[] = ['Hanging man shape in uptrend'];
    let baseConfidence = 60;
    
    if (lowerShadow >= 65) {
      confirmationFactors.push('Very long lower shadow');
      baseConfidence += 5;
    }
    if (this.isBearish(current)) {
      confirmationFactors.push('Bearish close adds confirmation');
      baseConfidence += 5;
    }
    
    return {
      pattern: 'Hanging Man',
      type: 'BEARISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Dragonfly Doji - Bullish, T-shaped doji
  detectDragonflyDoji(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 2) return null;
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    const bodyPercent = this.getBodyPercentage(current);
    const upperShadow = this.getUpperShadowPercentage(current);
    const lowerShadow = this.getLowerShadowPercentage(current);
    
    // Very small/no body, no upper shadow, long lower shadow
    if (bodyPercent > 10 || upperShadow > 5 || lowerShadow < 70) return null;
    
    const confirmationFactors: string[] = ['Dragonfly doji (T-shape)'];
    let baseConfidence = 60;
    
    if (trend === 'DOWNTREND') {
      confirmationFactors.push('Strong reversal signal in downtrend');
      baseConfidence += 15;
    }
    
    return {
      pattern: 'Dragonfly Doji',
      type: 'BULLISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Gravestone Doji - Bearish, inverted T-shaped doji
  detectGravestoneDoji(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 2) return null;
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    const bodyPercent = this.getBodyPercentage(current);
    const upperShadow = this.getUpperShadowPercentage(current);
    const lowerShadow = this.getLowerShadowPercentage(current);
    
    // Very small/no body, long upper shadow, no lower shadow
    if (bodyPercent > 10 || lowerShadow > 5 || upperShadow < 70) return null;
    
    const confirmationFactors: string[] = ['Gravestone doji (inverted T)'];
    let baseConfidence = 60;
    
    if (trend === 'UPTREND') {
      confirmationFactors.push('Strong reversal signal in uptrend');
      baseConfidence += 15;
    }
    
    return {
      pattern: 'Gravestone Doji',
      type: 'BEARISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Bullish Harami - Small bullish candle inside large bearish candle
  detectBullishHarami(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;
    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    if (!this.isBearish(prev) || !this.isBullish(current)) return null;
    
    // Current candle must be inside previous candle's body
    const prevBodyTop = Math.max(prev.open, prev.close);
    const prevBodyBottom = Math.min(prev.open, prev.close);
    const currBodyTop = Math.max(current.open, current.close);
    const currBodyBottom = Math.min(current.open, current.close);
    
    if (currBodyTop >= prevBodyTop || currBodyBottom <= prevBodyBottom) return null;
    
    const confirmationFactors: string[] = ['Bullish harami - small body inside large bearish'];
    let baseConfidence = 58;
    
    if (trend === 'DOWNTREND') {
      confirmationFactors.push('Reversal signal in downtrend');
      baseConfidence += 12;
    }
    
    const prevBodySize = Math.abs(prev.close - prev.open);
    const currBodySize = Math.abs(current.close - current.open);
    if (currBodySize < prevBodySize * 0.4) {
      confirmationFactors.push('Very small inner body');
      baseConfidence += 5;
    }
    
    return {
      pattern: 'Bullish Harami',
      type: 'BULLISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Bearish Harami - Small bearish candle inside large bullish candle
  detectBearishHarami(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;
    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    if (!this.isBullish(prev) || !this.isBearish(current)) return null;
    
    const prevBodyTop = Math.max(prev.open, prev.close);
    const prevBodyBottom = Math.min(prev.open, prev.close);
    const currBodyTop = Math.max(current.open, current.close);
    const currBodyBottom = Math.min(current.open, current.close);
    
    if (currBodyTop >= prevBodyTop || currBodyBottom <= prevBodyBottom) return null;
    
    const confirmationFactors: string[] = ['Bearish harami - small body inside large bullish'];
    let baseConfidence = 58;
    
    if (trend === 'UPTREND') {
      confirmationFactors.push('Reversal signal in uptrend');
      baseConfidence += 12;
    }
    
    return {
      pattern: 'Bearish Harami',
      type: 'BEARISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Tweezer Bottom - Two candles with same low
  detectTweezerBottom(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;
    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    // Lows should be very close (within 0.1%)
    const lowDiff = Math.abs(prev.low - current.low) / prev.low;
    if (lowDiff > 0.001) return null;
    
    // First should be bearish, second bullish
    if (!this.isBearish(prev) || !this.isBullish(current)) return null;
    
    const confirmationFactors: string[] = ['Tweezer bottom - matching lows'];
    let baseConfidence = 62;
    
    if (trend === 'DOWNTREND') {
      confirmationFactors.push('Strong reversal in downtrend');
      baseConfidence += 12;
    }
    
    return {
      pattern: 'Tweezer Bottom',
      type: 'BULLISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Tweezer Top - Two candles with same high
  detectTweezerTop(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;
    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    const highDiff = Math.abs(prev.high - current.high) / prev.high;
    if (highDiff > 0.001) return null;
    
    if (!this.isBullish(prev) || !this.isBearish(current)) return null;
    
    const confirmationFactors: string[] = ['Tweezer top - matching highs'];
    let baseConfidence = 62;
    
    if (trend === 'UPTREND') {
      confirmationFactors.push('Strong reversal in uptrend');
      baseConfidence += 12;
    }
    
    return {
      pattern: 'Tweezer Top',
      type: 'BEARISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Bullish Kicker - Strong gap up reversal
  detectBullishKicker(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;
    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    if (!this.isBearish(prev) || !this.isBullish(current)) return null;
    
    // Gap up - current open above previous open
    if (current.open <= prev.open) return null;
    
    // Both should be strong candles
    if (this.getBodyPercentage(prev) < 50 || this.getBodyPercentage(current) < 50) return null;
    
    const confirmationFactors: string[] = ['Bullish kicker - gap up reversal'];
    let baseConfidence = 75;
    
    if (current.open > prev.high) {
      confirmationFactors.push('Gap above previous high');
      baseConfidence += 10;
    }
    
    return {
      pattern: 'Bullish Kicker',
      type: 'BULLISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Bearish Kicker - Strong gap down reversal
  detectBearishKicker(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;
    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    if (!this.isBullish(prev) || !this.isBearish(current)) return null;
    
    if (current.open >= prev.open) return null;
    if (this.getBodyPercentage(prev) < 50 || this.getBodyPercentage(current) < 50) return null;
    
    const confirmationFactors: string[] = ['Bearish kicker - gap down reversal'];
    let baseConfidence = 75;
    
    if (current.open < prev.low) {
      confirmationFactors.push('Gap below previous low');
      baseConfidence += 10;
    }
    
    return {
      pattern: 'Bearish Kicker',
      type: 'BEARISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Three Inside Up - Bullish reversal confirmation
  detectThreeInsideUp(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 4) return null;
    const first = candles[candles.length - 3];
    const second = candles[candles.length - 2];
    const third = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(third);
    
    // First: bearish, Second: bullish harami, Third: bullish closes above first open
    if (!this.isBearish(first) || !this.isBullish(second) || !this.isBullish(third)) return null;
    
    // Second inside first
    if (second.high >= first.open || second.low <= first.close) return null;
    
    // Third closes above first open
    if (third.close <= first.open) return null;
    
    const confirmationFactors: string[] = ['Three inside up pattern'];
    let baseConfidence = 70;
    
    if (trend === 'DOWNTREND') {
      confirmationFactors.push('Strong reversal in downtrend');
      baseConfidence += 10;
    }
    
    return {
      pattern: 'Three Inside Up',
      type: 'BULLISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness),
      candle: third,
      confirmationFactors,
      dataFreshness
    };
  }

  // Three Inside Down - Bearish reversal confirmation
  detectThreeInsideDown(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 4) return null;
    const first = candles[candles.length - 3];
    const second = candles[candles.length - 2];
    const third = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(third);
    
    if (!this.isBullish(first) || !this.isBearish(second) || !this.isBearish(third)) return null;
    
    if (second.high >= first.close || second.low <= first.open) return null;
    if (third.close >= first.open) return null;
    
    const confirmationFactors: string[] = ['Three inside down pattern'];
    let baseConfidence = 70;
    
    if (trend === 'UPTREND') {
      confirmationFactors.push('Strong reversal in uptrend');
      baseConfidence += 10;
    }
    
    return {
      pattern: 'Three Inside Down',
      type: 'BEARISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness),
      candle: third,
      confirmationFactors,
      dataFreshness
    };
  }

  // Three Outside Up - Strong bullish reversal
  detectThreeOutsideUp(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 4) return null;
    const first = candles[candles.length - 3];
    const second = candles[candles.length - 2];
    const third = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(third);
    
    // First small bearish, Second bullish engulfing, Third bullish confirmation
    if (!this.isBearish(first) || !this.isBullish(second) || !this.isBullish(third)) return null;
    
    // Second engulfs first
    if (second.close <= first.open || second.open >= first.close) return null;
    
    // Third closes higher
    if (third.close <= second.close) return null;
    
    const confirmationFactors: string[] = ['Three outside up - engulfing with confirmation'];
    let baseConfidence = 72;
    
    if (trend === 'DOWNTREND') {
      confirmationFactors.push('Strong reversal signal');
      baseConfidence += 10;
    }
    
    return {
      pattern: 'Three Outside Up',
      type: 'BULLISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness),
      candle: third,
      confirmationFactors,
      dataFreshness
    };
  }

  // Three Outside Down - Strong bearish reversal
  detectThreeOutsideDown(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 4) return null;
    const first = candles[candles.length - 3];
    const second = candles[candles.length - 2];
    const third = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(third);
    
    if (!this.isBullish(first) || !this.isBearish(second) || !this.isBearish(third)) return null;
    
    if (second.close >= first.open || second.open <= first.close) return null;
    if (third.close >= second.close) return null;
    
    const confirmationFactors: string[] = ['Three outside down - engulfing with confirmation'];
    let baseConfidence = 72;
    
    if (trend === 'UPTREND') {
      confirmationFactors.push('Strong reversal signal');
      baseConfidence += 10;
    }
    
    return {
      pattern: 'Three Outside Down',
      type: 'BEARISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness),
      candle: third,
      confirmationFactors,
      dataFreshness
    };
  }

  // Bullish Marubozu - Strong bullish candle with no shadows
  detectBullishMarubozu(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 2) return null;
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    if (!this.isBullish(current)) return null;
    
    const upperShadow = this.getUpperShadowPercentage(current);
    const lowerShadow = this.getLowerShadowPercentage(current);
    const bodyPercent = this.getBodyPercentage(current);
    
    // Minimal shadows, large body
    if (upperShadow > 5 || lowerShadow > 5 || bodyPercent < 90) return null;
    
    const confirmationFactors: string[] = ['Bullish marubozu - full body candle'];
    let baseConfidence = 68;
    
    if (trend === 'UPTREND') {
      confirmationFactors.push('Continuation in uptrend');
      baseConfidence += 8;
    }
    
    return {
      pattern: 'Bullish Marubozu',
      type: 'BULLISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Bearish Marubozu - Strong bearish candle with no shadows
  detectBearishMarubozu(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 2) return null;
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    if (!this.isBearish(current)) return null;
    
    const upperShadow = this.getUpperShadowPercentage(current);
    const lowerShadow = this.getLowerShadowPercentage(current);
    const bodyPercent = this.getBodyPercentage(current);
    
    if (upperShadow > 5 || lowerShadow > 5 || bodyPercent < 90) return null;
    
    const confirmationFactors: string[] = ['Bearish marubozu - full body candle'];
    let baseConfidence = 68;
    
    if (trend === 'DOWNTREND') {
      confirmationFactors.push('Continuation in downtrend');
      baseConfidence += 8;
    }
    
    return {
      pattern: 'Bearish Marubozu',
      type: 'BEARISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Spinning Top - Indecision pattern
  detectSpinningTop(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 2) return null;
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    const bodyPercent = this.getBodyPercentage(current);
    const upperShadow = this.getUpperShadowPercentage(current);
    const lowerShadow = this.getLowerShadowPercentage(current);
    
    // Small body with roughly equal shadows
    if (bodyPercent > 30 || bodyPercent < 10) return null;
    if (Math.abs(upperShadow - lowerShadow) > 25) return null;
    if (upperShadow < 25 || lowerShadow < 25) return null;
    
    const confirmationFactors: string[] = ['Spinning top - market indecision'];
    let baseConfidence = 50;
    
    // Can signal reversal at trend extremes
    if (trend === 'UPTREND' || trend === 'DOWNTREND') {
      confirmationFactors.push('Potential reversal signal at trend extreme');
      baseConfidence += 10;
    }
    
    return {
      pattern: 'Spinning Top',
      type: 'NEUTRAL',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'NEUTRAL', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Rising Window (Bullish Gap)
  detectRisingWindow(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;
    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    // Gap up - current low above previous high
    if (current.low <= prev.high) return null;
    
    const gapSize = (current.low - prev.high) / prev.high;
    if (gapSize < 0.001) return null; // Minimum 0.1% gap
    
    const confirmationFactors: string[] = ['Rising window - bullish gap'];
    let baseConfidence = 65;
    
    if (trend === 'UPTREND') {
      confirmationFactors.push('Continuation gap in uptrend');
      baseConfidence += 10;
    }
    if (gapSize > 0.003) {
      confirmationFactors.push('Large gap size');
      baseConfidence += 5;
    }
    
    return {
      pattern: 'Rising Window',
      type: 'BULLISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Falling Window (Bearish Gap)
  detectFallingWindow(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;
    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    // Gap down - current high below previous low
    if (current.high >= prev.low) return null;
    
    const gapSize = (prev.low - current.high) / prev.low;
    if (gapSize < 0.001) return null;
    
    const confirmationFactors: string[] = ['Falling window - bearish gap'];
    let baseConfidence = 65;
    
    if (trend === 'DOWNTREND') {
      confirmationFactors.push('Continuation gap in downtrend');
      baseConfidence += 10;
    }
    
    return {
      pattern: 'Falling Window',
      type: 'BEARISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Inside Bar - Consolidation pattern
  detectInsideBar(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;
    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(current);
    
    // Current candle completely inside previous candle
    if (current.high >= prev.high || current.low <= prev.low) return null;
    
    const confirmationFactors: string[] = ['Inside bar - consolidation/breakout setup'];
    let baseConfidence = 55;
    
    // Direction depends on breakout, for now use trend bias
    const type = trend === 'UPTREND' ? 'BULLISH' : trend === 'DOWNTREND' ? 'BEARISH' : 'NEUTRAL';
    
    if (trend !== 'RANGING') {
      confirmationFactors.push(`Breakout likely in ${trend.toLowerCase()} direction`);
      baseConfidence += 8;
    }
    
    return {
      pattern: 'Inside Bar',
      type,
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, type, volatility, dataFreshness),
      candle: current,
      confirmationFactors,
      dataFreshness
    };
  }

  // Morning Doji Star - Strong bullish reversal
  detectMorningDojiStar(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 4) return null;
    const first = candles[candles.length - 3];
    const second = candles[candles.length - 2]; // Doji
    const third = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(third);
    
    if (!this.isBearish(first) || !this.isBullish(third)) return null;
    
    // Middle candle should be a doji
    const dojiBody = this.getBodyPercentage(second);
    if (dojiBody > 15) return null;
    
    // Gap down to doji, gap up from doji
    if (second.high >= first.close || third.open <= second.high) return null;
    
    const confirmationFactors: string[] = ['Morning doji star - powerful reversal'];
    let baseConfidence = 78;
    
    if (trend === 'DOWNTREND') {
      confirmationFactors.push('At end of downtrend');
      baseConfidence += 10;
    }
    
    return {
      pattern: 'Morning Doji Star',
      type: 'BULLISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness),
      candle: third,
      confirmationFactors,
      dataFreshness
    };
  }

  // Evening Doji Star - Strong bearish reversal
  detectEveningDojiStar(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 4) return null;
    const first = candles[candles.length - 3];
    const second = candles[candles.length - 2];
    const third = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(third);
    
    if (!this.isBullish(first) || !this.isBearish(third)) return null;
    
    const dojiBody = this.getBodyPercentage(second);
    if (dojiBody > 15) return null;
    
    if (second.low <= first.close || third.open >= second.low) return null;
    
    const confirmationFactors: string[] = ['Evening doji star - powerful reversal'];
    let baseConfidence = 78;
    
    if (trend === 'UPTREND') {
      confirmationFactors.push('At end of uptrend');
      baseConfidence += 10;
    }
    
    return {
      pattern: 'Evening Doji Star',
      type: 'BEARISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness),
      candle: third,
      confirmationFactors,
      dataFreshness
    };
  }

  // Rising Three Methods - Bullish continuation (5 candles)
  detectRisingThreeMethods(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 6) return null;
    const first = candles[candles.length - 5];
    const second = candles[candles.length - 4];
    const third = candles[candles.length - 3];
    const fourth = candles[candles.length - 2];
    const fifth = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(fifth);
    
    // First candle: Long bullish
    if (!this.isBullish(first) || this.getBodyPercentage(first) < 50) return null;
    
    // Middle 3 candles: Small bearish candles within first candle's range
    const smallCandles = [second, third, fourth];
    for (const c of smallCandles) {
      if (this.isBullish(c)) return null; // Must be bearish
      if (c.high > first.high || c.low < first.low) return null; // Within range
    }
    
    // Fifth candle: Long bullish closing above first's high
    if (!this.isBullish(fifth) || fifth.close <= first.high) return null;
    
    const confirmationFactors: string[] = ['Rising three methods - bullish continuation'];
    let baseConfidence = 75;
    
    if (trend === 'UPTREND') {
      confirmationFactors.push('Aligned with uptrend');
      baseConfidence += 12;
    }
    
    return {
      pattern: 'Rising Three Methods',
      type: 'BULLISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness),
      candle: fifth,
      confirmationFactors,
      dataFreshness
    };
  }

  // Falling Three Methods - Bearish continuation (5 candles)
  detectFallingThreeMethods(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 6) return null;
    const first = candles[candles.length - 5];
    const second = candles[candles.length - 4];
    const third = candles[candles.length - 3];
    const fourth = candles[candles.length - 2];
    const fifth = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(fifth);
    
    // First candle: Long bearish
    if (!this.isBearish(first) || this.getBodyPercentage(first) < 50) return null;
    
    // Middle 3 candles: Small bullish candles within first candle's range
    const smallCandles = [second, third, fourth];
    for (const c of smallCandles) {
      if (this.isBearish(c)) return null; // Must be bullish
      if (c.high > first.high || c.low < first.low) return null; // Within range
    }
    
    // Fifth candle: Long bearish closing below first's low
    if (!this.isBearish(fifth) || fifth.close >= first.low) return null;
    
    const confirmationFactors: string[] = ['Falling three methods - bearish continuation'];
    let baseConfidence = 75;
    
    if (trend === 'DOWNTREND') {
      confirmationFactors.push('Aligned with downtrend');
      baseConfidence += 12;
    }
    
    return {
      pattern: 'Falling Three Methods',
      type: 'BEARISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness),
      candle: fifth,
      confirmationFactors,
      dataFreshness
    };
  }

  // Upside Tasuki Gap - Bullish continuation
  detectUpsideTasukiGap(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 4) return null;
    const first = candles[candles.length - 3];
    const second = candles[candles.length - 2];
    const third = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(third);
    
    // First two candles: Bullish with gap up
    if (!this.isBullish(first) || !this.isBullish(second)) return null;
    if (second.open <= first.close) return null; // Must gap up
    
    // Third candle: Bearish that opens within second and closes within gap but doesn't fill it
    if (!this.isBearish(third)) return null;
    if (third.open < second.open || third.open > second.close) return null;
    if (third.close <= first.close) return null; // Must not fill gap completely
    
    const confirmationFactors: string[] = ['Upside Tasuki gap - bullish continuation'];
    let baseConfidence = 70;
    
    if (trend === 'UPTREND') {
      confirmationFactors.push('Aligned with uptrend');
      baseConfidence += 10;
    }
    
    return {
      pattern: 'Upside Tasuki Gap',
      type: 'BULLISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness),
      candle: third,
      confirmationFactors,
      dataFreshness
    };
  }

  // Downside Tasuki Gap - Bearish continuation
  detectDownsideTasukiGap(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 4) return null;
    const first = candles[candles.length - 3];
    const second = candles[candles.length - 2];
    const third = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(third);
    
    // First two candles: Bearish with gap down
    if (!this.isBearish(first) || !this.isBearish(second)) return null;
    if (second.open >= first.close) return null; // Must gap down
    
    // Third candle: Bullish that opens within second and closes within gap but doesn't fill it
    if (!this.isBullish(third)) return null;
    if (third.open > second.open || third.open < second.close) return null;
    if (third.close >= first.close) return null; // Must not fill gap completely
    
    const confirmationFactors: string[] = ['Downside Tasuki gap - bearish continuation'];
    let baseConfidence = 70;
    
    if (trend === 'DOWNTREND') {
      confirmationFactors.push('Aligned with downtrend');
      baseConfidence += 10;
    }
    
    return {
      pattern: 'Downside Tasuki Gap',
      type: 'BEARISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness),
      candle: third,
      confirmationFactors,
      dataFreshness
    };
  }

  // Bullish Mat Hold - Strong bullish continuation (5 candles)
  detectBullishMatHold(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 6) return null;
    const first = candles[candles.length - 5];
    const second = candles[candles.length - 4];
    const third = candles[candles.length - 3];
    const fourth = candles[candles.length - 2];
    const fifth = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(fifth);
    
    // First: Long bullish candle
    if (!this.isBullish(first) || this.getBodyPercentage(first) < 50) return null;
    
    // Second: Gap up, small bearish
    if (!this.isBearish(second) || second.open <= first.close) return null;
    
    // Third & Fourth: Small candles drifting down but staying above first's open
    if (third.low < first.open || fourth.low < first.open) return null;
    
    // Fifth: Long bullish closing at new high
    if (!this.isBullish(fifth) || fifth.close <= first.high) return null;
    
    const confirmationFactors: string[] = ['Bullish mat hold - strong continuation'];
    let baseConfidence = 78;
    
    if (trend === 'UPTREND') {
      confirmationFactors.push('Strong uptrend momentum');
      baseConfidence += 12;
    }
    
    return {
      pattern: 'Bullish Mat Hold',
      type: 'BULLISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness),
      candle: fifth,
      confirmationFactors,
      dataFreshness
    };
  }

  // Bearish Mat Hold - Strong bearish continuation (5 candles)
  detectBearishMatHold(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 6) return null;
    const first = candles[candles.length - 5];
    const second = candles[candles.length - 4];
    const third = candles[candles.length - 3];
    const fourth = candles[candles.length - 2];
    const fifth = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(fifth);
    
    // First: Long bearish candle
    if (!this.isBearish(first) || this.getBodyPercentage(first) < 50) return null;
    
    // Second: Gap down, small bullish
    if (!this.isBullish(second) || second.open >= first.close) return null;
    
    // Third & Fourth: Small candles drifting up but staying below first's open
    if (third.high > first.open || fourth.high > first.open) return null;
    
    // Fifth: Long bearish closing at new low
    if (!this.isBearish(fifth) || fifth.close >= first.low) return null;
    
    const confirmationFactors: string[] = ['Bearish mat hold - strong continuation'];
    let baseConfidence = 78;
    
    if (trend === 'DOWNTREND') {
      confirmationFactors.push('Strong downtrend momentum');
      baseConfidence += 12;
    }
    
    return {
      pattern: 'Bearish Mat Hold',
      type: 'BEARISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness),
      candle: fifth,
      confirmationFactors,
      dataFreshness
    };
  }

  // Bullish Separating Lines - Bullish continuation
  detectBullishSeparatingLines(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;
    const first = candles[candles.length - 2];
    const second = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(second);
    
    // First: Bearish candle
    if (!this.isBearish(first)) return null;
    
    // Second: Bullish candle opening at same level as first's open
    if (!this.isBullish(second)) return null;
    const openDiff = Math.abs(second.open - first.open);
    const avgBody = (this.getBody(first) + this.getBody(second)) / 2;
    if (openDiff > avgBody * 0.05) return null; // Opens must be nearly equal
    
    const confirmationFactors: string[] = ['Bullish separating lines - continuation'];
    let baseConfidence = 68;
    
    if (trend === 'UPTREND') {
      confirmationFactors.push('Aligned with uptrend');
      baseConfidence += 10;
    }
    
    // Strong bodies increase confidence
    if (this.getBodyPercentage(second) > 60) {
      confirmationFactors.push('Strong bullish body');
      baseConfidence += 5;
    }
    
    return {
      pattern: 'Bullish Separating Lines',
      type: 'BULLISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BULLISH', volatility, dataFreshness),
      candle: second,
      confirmationFactors,
      dataFreshness
    };
  }

  // Bearish Separating Lines - Bearish continuation
  detectBearishSeparatingLines(candles: Candle[], trend: 'UPTREND' | 'DOWNTREND' | 'RANGING', volatility: 'HIGH' | 'MEDIUM' | 'LOW'): DetectedPattern | null {
    if (candles.length < 3) return null;
    const first = candles[candles.length - 2];
    const second = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(second);
    
    // First: Bullish candle
    if (!this.isBullish(first)) return null;
    
    // Second: Bearish candle opening at same level as first's open
    if (!this.isBearish(second)) return null;
    const openDiff = Math.abs(second.open - first.open);
    const avgBody = (this.getBody(first) + this.getBody(second)) / 2;
    if (openDiff > avgBody * 0.05) return null; // Opens must be nearly equal
    
    const confirmationFactors: string[] = ['Bearish separating lines - continuation'];
    let baseConfidence = 68;
    
    if (trend === 'DOWNTREND') {
      confirmationFactors.push('Aligned with downtrend');
      baseConfidence += 10;
    }
    
    // Strong bodies increase confidence
    if (this.getBodyPercentage(second) > 60) {
      confirmationFactors.push('Strong bearish body');
      baseConfidence += 5;
    }
    
    return {
      pattern: 'Bearish Separating Lines',
      type: 'BEARISH',
      confidence: this.calculateDynamicConfidence(baseConfidence, confirmationFactors, trend, 'BEARISH', volatility, dataFreshness),
      candle: second,
      confirmationFactors,
      dataFreshness
    };
  }

  // Full analysis with market context
  analyzeWithContext(candles: Candle[]): PatternAnalysisResult {
    const trend = this.determineTrend(candles);
    const volatility = this.determineVolatility(candles);
    const momentum = this.calculateMomentum(candles);

    const lastCandle = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(lastCandle);
    const ageMs = Date.now() - new Date(lastCandle.time).getTime();

    const detectors = [
      // Original patterns
      () => this.detectBullishEngulfing(candles, trend, volatility),
      () => this.detectBearishEngulfing(candles, trend, volatility),
      () => this.detectHammer(candles, trend, volatility),
      () => this.detectShootingStar(candles, trend, volatility),
      () => this.detectMorningStar(candles, trend, volatility),
      () => this.detectEveningStar(candles, trend, volatility),
      () => this.detectDoji(candles, trend, volatility),
      () => this.detectThreeWhiteSoldiers(candles, trend, volatility),
      () => this.detectThreeBlackCrows(candles, trend, volatility),
      () => this.detectPiercingLine(candles, trend, volatility),
      () => this.detectDarkCloudCover(candles, trend, volatility),
      // Additional patterns from chart reference
      () => this.detectInvertedHammer(candles, trend, volatility),
      () => this.detectHangingMan(candles, trend, volatility),
      () => this.detectDragonflyDoji(candles, trend, volatility),
      () => this.detectGravestoneDoji(candles, trend, volatility),
      () => this.detectBullishHarami(candles, trend, volatility),
      () => this.detectBearishHarami(candles, trend, volatility),
      () => this.detectTweezerBottom(candles, trend, volatility),
      () => this.detectTweezerTop(candles, trend, volatility),
      () => this.detectBullishKicker(candles, trend, volatility),
      () => this.detectBearishKicker(candles, trend, volatility),
      () => this.detectThreeInsideUp(candles, trend, volatility),
      () => this.detectThreeInsideDown(candles, trend, volatility),
      () => this.detectThreeOutsideUp(candles, trend, volatility),
      () => this.detectThreeOutsideDown(candles, trend, volatility),
      () => this.detectBullishMarubozu(candles, trend, volatility),
      () => this.detectBearishMarubozu(candles, trend, volatility),
      () => this.detectSpinningTop(candles, trend, volatility),
      () => this.detectRisingWindow(candles, trend, volatility),
      () => this.detectFallingWindow(candles, trend, volatility),
      () => this.detectInsideBar(candles, trend, volatility),
      () => this.detectMorningDojiStar(candles, trend, volatility),
      () => this.detectEveningDojiStar(candles, trend, volatility),
      // New patterns from user reference images
      () => this.detectRisingThreeMethods(candles, trend, volatility),
      () => this.detectFallingThreeMethods(candles, trend, volatility),
      () => this.detectUpsideTasukiGap(candles, trend, volatility),
      () => this.detectDownsideTasukiGap(candles, trend, volatility),
      () => this.detectBullishMatHold(candles, trend, volatility),
      () => this.detectBearishMatHold(candles, trend, volatility),
      () => this.detectBullishSeparatingLines(candles, trend, volatility),
      () => this.detectBearishSeparatingLines(candles, trend, volatility),
    ];

    const patterns: DetectedPattern[] = [];
    for (const detector of detectors) {
      const pattern = detector();
      if (pattern) {
        patterns.push(pattern);
      }
    }

    // Sort by confidence descending
    patterns.sort((a, b) => b.confidence - a.confidence);

    return {
      patterns,
      marketContext: {
        trend,
        volatility,
        momentum
      },
      dataQuality: {
        isFresh: dataFreshness === 'REALTIME',
        ageMs,
        candleCount: candles.length
      }
    };
  }

  // Legacy method for backward compatibility
  analyzeCandles(candles: Candle[]): DetectedPattern[] {
    const result = this.analyzeWithContext(candles);
    return result.patterns;
  }
}

export const patternRecognitionService = new PatternRecognitionService();
