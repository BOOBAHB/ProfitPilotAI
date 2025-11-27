export interface Candle {
  open: number;
  high: number;
  low: number;
  close: number;
  time: Date;
}

export interface DetectedPattern {
  pattern: string;
  type: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  confidence: number;
  candle: Candle;
}

export class PatternRecognitionService {
  
  // Detect Bullish Engulfing
  detectBullishEngulfing(candles: Candle[]): DetectedPattern | null {
    if (candles.length < 2) return null;

    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];

    const prevBearish = prev.close < prev.open;
    const currentBullish = current.close > current.open;
    const engulfing = current.close > prev.open && current.open < prev.close;

    if (prevBearish && currentBullish && engulfing) {
      return {
        pattern: 'Bullish Engulfing',
        type: 'BULLISH',
        confidence: 98.5,
        candle: current
      };
    }

    return null;
  }

  // Detect Bearish Engulfing
  detectBearishEngulfing(candles: Candle[]): DetectedPattern | null {
    if (candles.length < 2) return null;

    const prev = candles[candles.length - 2];
    const current = candles[candles.length - 1];

    const prevBullish = prev.close > prev.open;
    const currentBearish = current.close < current.open;
    const engulfing = current.open > prev.close && current.close < prev.open;

    if (prevBullish && currentBearish && engulfing) {
      return {
        pattern: 'Bearish Engulfing',
        type: 'BEARISH',
        confidence: 98.5,
        candle: current
      };
    }

    return null;
  }

  // Detect Hammer
  detectHammer(candles: Candle[]): DetectedPattern | null {
    if (candles.length < 1) return null;

    const candle = candles[candles.length - 1];
    const body = Math.abs(candle.close - candle.open);
    const lowerShadow = Math.min(candle.open, candle.close) - candle.low;
    const upperShadow = candle.high - Math.max(candle.open, candle.close);

    // Hammer: small body, long lower shadow, small upper shadow
    if (lowerShadow > body * 2 && upperShadow < body * 0.3) {
      return {
        pattern: 'Hammer',
        type: 'BULLISH',
        confidence: 97.2,
        candle
      };
    }

    return null;
  }

  // Detect Shooting Star
  detectShootingStar(candles: Candle[]): DetectedPattern | null {
    if (candles.length < 1) return null;

    const candle = candles[candles.length - 1];
    const body = Math.abs(candle.close - candle.open);
    const lowerShadow = Math.min(candle.open, candle.close) - candle.low;
    const upperShadow = candle.high - Math.max(candle.open, candle.close);

    // Shooting Star: small body, long upper shadow, small lower shadow
    if (upperShadow > body * 2 && lowerShadow < body * 0.3) {
      return {
        pattern: 'Shooting Star',
        type: 'BEARISH',
        confidence: 96.8,
        candle
      };
    }

    return null;
  }

  // Detect Morning Star (3-candle bullish reversal)
  detectMorningStar(candles: Candle[]): DetectedPattern | null {
    if (candles.length < 3) return null;

    const [first, second, third] = candles.slice(-3);

    const firstBearish = first.close < first.open;
    const secondSmall = Math.abs(second.close - second.open) < Math.abs(first.close - first.open) * 0.3;
    const thirdBullish = third.close > third.open;
    const gapDown = second.open < first.close;
    const gapUp = third.open > second.close;

    if (firstBearish && secondSmall && thirdBullish && gapDown && gapUp) {
      return {
        pattern: 'Morning Star',
        type: 'BULLISH',
        confidence: 98.8,
        candle: third
      };
    }

    return null;
  }

  // Detect Evening Star (3-candle bearish reversal)
  detectEveningStar(candles: Candle[]): DetectedPattern | null {
    if (candles.length < 3) return null;

    const [first, second, third] = candles.slice(-3);

    const firstBullish = first.close > first.open;
    const secondSmall = Math.abs(second.close - second.open) < Math.abs(first.close - first.open) * 0.3;
    const thirdBearish = third.close < third.open;
    const gapUp = second.open > first.close;
    const gapDown = third.open < second.close;

    if (firstBullish && secondSmall && thirdBearish && gapUp && gapDown) {
      return {
        pattern: 'Evening Star',
        type: 'BEARISH',
        confidence: 98.8,
        candle: third
      };
    }

    return null;
  }

  // Detect Doji
  detectDoji(candles: Candle[]): DetectedPattern | null {
    if (candles.length < 1) return null;

    const candle = candles[candles.length - 1];
    const body = Math.abs(candle.close - candle.open);
    const range = candle.high - candle.low;

    // Doji: very small body relative to range
    if (body < range * 0.1) {
      return {
        pattern: 'Doji',
        type: 'NEUTRAL',
        confidence: 85.0,
        candle
      };
    }

    return null;
  }

  // Detect Dragonfly Doji
  detectDragonflyDoji(candles: Candle[]): DetectedPattern | null {
    if (candles.length < 1) return null;

    const candle = candles[candles.length - 1];
    const body = Math.abs(candle.close - candle.open);
    const lowerShadow = Math.min(candle.open, candle.close) - candle.low;
    const upperShadow = candle.high - Math.max(candle.open, candle.close);

    // Dragonfly Doji: small body, long lower shadow, no upper shadow
    if (body < (candle.high - candle.low) * 0.1 && lowerShadow > body * 3 && upperShadow < body) {
      return {
        pattern: 'Dragonfly Doji',
        type: 'NEUTRAL',
        confidence: 85.0,
        candle
      };
    }

    return null;
  }

  // Detect Three White Soldiers
  detectThreeWhiteSoldiers(candles: Candle[]): DetectedPattern | null {
    if (candles.length < 3) return null;

    const last3 = candles.slice(-3);
    const allBullish = last3.every(c => c.close > c.open);
    const risingCloses = last3[1].close > last3[0].close && last3[2].close > last3[1].close;
    const longBodies = last3.every(c => Math.abs(c.close - c.open) > (c.high - c.low) * 0.7);

    if (allBullish && risingCloses && longBodies) {
      return {
        pattern: 'Three White Soldiers',
        type: 'BULLISH',
        confidence: 99.1,
        candle: candles[candles.length - 1]
      };
    }

    return null;
  }

  // Detect Three Black Crows
  detectThreeBlackCrows(candles: Candle[]): DetectedPattern | null {
    if (candles.length < 3) return null;

    const last3 = candles.slice(-3);
    const allBearish = last3.every(c => c.close < c.open);
    const fallingCloses = last3[1].close < last3[0].close && last3[2].close < last3[1].close;
    const longBodies = last3.every(c => Math.abs(c.close - c.open) > (c.high - c.low) * 0.7);

    if (allBearish && fallingCloses && longBodies) {
      return {
        pattern: 'Three Black Crows',
        type: 'BEARISH',
        confidence: 99.1,
        candle: candles[candles.length - 1]
      };
    }

    return null;
  }

  // Analyze candles and return all detected patterns
  analyzeCandles(candles: Candle[]): DetectedPattern[] {
    const patterns: DetectedPattern[] = [];

    const detectors = [
      this.detectBullishEngulfing.bind(this),
      this.detectBearishEngulfing.bind(this),
      this.detectHammer.bind(this),
      this.detectShootingStar.bind(this),
      this.detectMorningStar.bind(this),
      this.detectEveningStar.bind(this),
      this.detectDoji.bind(this),
      this.detectDragonflyDoji.bind(this),
      this.detectThreeWhiteSoldiers.bind(this),
      this.detectThreeBlackCrows.bind(this)
    ];

    for (const detector of detectors) {
      const pattern = detector(candles);
      if (pattern) {
        patterns.push(pattern);
      }
    }

    return patterns;
  }
}

export const patternRecognitionService = new PatternRecognitionService();
