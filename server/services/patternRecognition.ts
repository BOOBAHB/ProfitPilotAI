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

  // Full analysis with market context
  analyzeWithContext(candles: Candle[]): PatternAnalysisResult {
    const trend = this.determineTrend(candles);
    const volatility = this.determineVolatility(candles);
    const momentum = this.calculateMomentum(candles);

    const lastCandle = candles[candles.length - 1];
    const dataFreshness = this.getDataFreshness(lastCandle);
    const ageMs = Date.now() - new Date(lastCandle.time).getTime();

    const detectors = [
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
