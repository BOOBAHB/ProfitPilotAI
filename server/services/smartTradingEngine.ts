import { patternRecognitionService, type Candle, type IndicatorConfluence, type MarketRegime } from './patternRecognition';
import { getMetaApiService, hasMetaApiToken } from './metaapi';

export interface SmartTradeConfig {
  maxPositionsPerSymbol: number;
  maxTotalPositions: number;
  maxDailyTrades: number;
  useTrailingStop: boolean;
  usePartialClose: boolean;
  useDCA: boolean;
  useGridTrading: boolean;
  aggressiveMode: boolean;
  scalpingMode: boolean;
  riskPerTrade: number;
  trailingStopPips: number;
  breakEvenPips: number;
  partialClosePercent: number;
  gridSpacingPips: number;
  dcaMultiplier: number;
}

export interface PositionTracker {
  symbol: string;
  positionId: string;
  type: 'BUY' | 'SELL';
  openPrice: number;
  currentPrice: number;
  lotSize: number;
  profit: number;
  profitPips: number;
  profitPercent: number;       // Profit as % of account balance
  peakProfit: number;          // Highest profit reached (for trail-down)
  peakProfitPercent: number;   // Peak profit as % of balance
  trailDownActive: boolean;    // Trail-down protection active
  trailDownThreshold: number;  // % drop from peak to trigger close
  openTime: Date;
  hasTrailingStop: boolean;
  trailingStopPrice: number | null;
  hasBreakEven: boolean;
  partialClosed: boolean;
  gridLevel: number;
  dcaLevel: number;
}

export interface TradeOpportunity {
  symbol: string;
  action: 'BUY' | 'SELL';
  confidence: number;
  signalStrength: 'STRONG' | 'MEDIUM' | 'WEAK';
  entryPrice: number;
  takeProfitPips: number;
  stopLossPips: number;
  lotSize: number;
  reason: string;
  indicators: IndicatorConfluence;
  marketRegime: MarketRegime;
  riskReward: number;
  probabilityScore: number;
  timestamp: Date;
}

export interface SmartExitDecision {
  shouldClose: boolean;
  closePercent: number;
  reason: string;
  newStopLoss?: number;
  newTakeProfit?: number;
  moveToBreakeven: boolean;
  activateTrailing: boolean;
}

const DEFAULT_CONFIG: SmartTradeConfig = {
  maxPositionsPerSymbol: 999999, // UNLIMITED positions per symbol
  maxTotalPositions: 999999, // UNLIMITED total positions
  maxDailyTrades: Number.MAX_SAFE_INTEGER, // Unlimited daily trades
  useTrailingStop: true,
  usePartialClose: true,
  useDCA: true,
  useGridTrading: true,
  aggressiveMode: true,
  scalpingMode: true,
  riskPerTrade: 0.01, // 1% risk per trade - conservative per position
  trailingStopPips: 8, // Tighter trailing for scalping
  breakEvenPips: 12,
  partialClosePercent: 50,
  gridSpacingPips: 12, // Tighter grid for more entries
  dcaMultiplier: 1.5
};

class SmartTradingEngine {
  private config: SmartTradeConfig = DEFAULT_CONFIG;
  private positionTrackers: Map<string, PositionTracker> = new Map();
  private dailyStats = {
    trades: 0,
    profits: 0,
    losses: 0,
    totalPL: 0,
    winRate: 0,
    lastReset: new Date().toDateString()
  };
  private signalCache: Map<string, TradeOpportunity[]> = new Map();
  private priceCache: Map<string, { bid: number; ask: number; time: Date }> = new Map();

  updateConfig(config: Partial<SmartTradeConfig>) {
    this.config = { ...this.config, ...config };
    console.log('[SmartEngine] Config updated:', this.config);
  }

  getConfig(): SmartTradeConfig {
    return this.config;
  }

  updatePriceCache(symbol: string, bid: number, ask: number) {
    this.priceCache.set(symbol, { bid, ask, time: new Date() });
  }

  async analyzeOpportunity(
    symbol: string,
    candles: Candle[],
    accountBalance: number
  ): Promise<TradeOpportunity[]> {
    const opportunities: TradeOpportunity[] = [];
    
    if (candles.length < 30) return opportunities;

    const patternAnalysis = patternRecognitionService.analyzeWithContext(candles);
    const indicators = patternRecognitionService.getIndicatorConfluence(candles);
    const marketRegime = patternRecognitionService.detectMarketRegime(candles);
    const tradingSession = patternRecognitionService.isOptimalTradingSession(symbol);
    const atr = this.calculateATR(candles, 14);
    const lastPrice = candles[candles.length - 1].close;

    const momentum = this.calculateMomentum(candles);
    const volatilityScore = this.calculateVolatilityScore(candles);
    const trendStrength = this.calculateTrendStrength(candles);
    const priceVelocity = this.calculatePriceVelocity(candles);

    const strongBullishSignal = this.detectStrongBullishSignal(indicators, patternAnalysis, momentum);
    const strongBearishSignal = this.detectStrongBearishSignal(indicators, patternAnalysis, momentum);

    if (strongBullishSignal.isStrong) {
      const opportunity = this.createOpportunity(
        symbol, 'BUY', lastPrice, atr, accountBalance,
        indicators, marketRegime, strongBullishSignal.confidence,
        strongBullishSignal.reason, tradingSession.isOptimal
      );
      if (opportunity) opportunities.push(opportunity);
    }

    if (strongBearishSignal.isStrong) {
      const opportunity = this.createOpportunity(
        symbol, 'SELL', lastPrice, atr, accountBalance,
        indicators, marketRegime, strongBearishSignal.confidence,
        strongBearishSignal.reason, tradingSession.isOptimal
      );
      if (opportunity) opportunities.push(opportunity);
    }

    if (this.config.scalpingMode && volatilityScore > 0.6) {
      const scalpOpportunity = this.detectScalpingOpportunity(
        symbol, candles, indicators, lastPrice, atr, accountBalance
      );
      if (scalpOpportunity) opportunities.push(scalpOpportunity);
    }

    if (this.config.aggressiveMode && trendStrength > 0.7) {
      const momentumOpp = this.detectMomentumOpportunity(
        symbol, candles, indicators, momentum, priceVelocity, lastPrice, atr, accountBalance
      );
      if (momentumOpp) opportunities.push(momentumOpp);
    }

    for (const pattern of patternAnalysis.patterns) {
      if (pattern.confidence >= 0.55 && pattern.type !== 'NEUTRAL') {
        const action: 'BUY' | 'SELL' = pattern.type === 'BULLISH' ? 'BUY' : 'SELL';
        const opportunity = this.createOpportunity(
          symbol, action, lastPrice, atr, accountBalance,
          indicators, marketRegime, pattern.confidence,
          `Pattern: ${pattern.pattern}`, tradingSession.isOptimal
        );
        if (opportunity) opportunities.push(opportunity);
      }
    }

    if (marketRegime.regime === 'RANGING' && this.config.useGridTrading) {
      const gridOpportunities = this.detectGridOpportunities(
        symbol, candles, indicators, lastPrice, atr, accountBalance
      );
      opportunities.push(...gridOpportunities);
    }

    this.signalCache.set(symbol, opportunities);
    return opportunities;
  }

  private detectStrongBullishSignal(
    indicators: IndicatorConfluence,
    patternAnalysis: any,
    momentum: number
  ): { isStrong: boolean; confidence: number; reason: string } {
    let confidence = 0;
    const reasons: string[] = [];

    if (indicators.rsi.signal === 'OVERSOLD' && indicators.rsi.value < 35) {
      confidence += 0.2;
      reasons.push('RSI deeply oversold');
    }

    if (indicators.macd.signal === 'BULLISH_CROSS') {
      confidence += 0.25;
      reasons.push('MACD bullish crossover');
    } else if (indicators.macd.signal === 'BULLISH' && indicators.macd.histogram > 0) {
      confidence += 0.15;
      reasons.push('MACD bullish momentum');
    }

    if (indicators.stochastic.signal === 'BULLISH_CROSS' || 
        (indicators.stochastic.signal === 'OVERSOLD' && indicators.stochastic.k > indicators.stochastic.d)) {
      confidence += 0.2;
      reasons.push('Stochastic bullish');
    }

    if (indicators.bollinger.position === 'BELOW_LOWER' || indicators.bollinger.position === 'NEAR_LOWER') {
      confidence += 0.15;
      reasons.push('Near lower Bollinger Band');
    }

    if (indicators.adx.trendStrength === 'STRONG' && indicators.adx.plusDI > indicators.adx.minusDI) {
      confidence += 0.15;
      reasons.push('Strong ADX uptrend');
    }

    if (momentum > 0.5) {
      confidence += 0.1;
      reasons.push('Positive momentum');
    }

    const bullishPatterns = patternAnalysis.patterns.filter((p: any) => p.type === 'BULLISH');
    if (bullishPatterns.length > 0) {
      confidence += 0.1;
      reasons.push(`${bullishPatterns.length} bullish patterns`);
    }

    return {
      isStrong: confidence >= 0.45,
      confidence: Math.min(0.95, confidence),
      reason: reasons.join(' + ')
    };
  }

  private detectStrongBearishSignal(
    indicators: IndicatorConfluence,
    patternAnalysis: any,
    momentum: number
  ): { isStrong: boolean; confidence: number; reason: string } {
    let confidence = 0;
    const reasons: string[] = [];

    if (indicators.rsi.signal === 'OVERBOUGHT' && indicators.rsi.value > 65) {
      confidence += 0.2;
      reasons.push('RSI overbought');
    }

    if (indicators.macd.signal === 'BEARISH_CROSS') {
      confidence += 0.25;
      reasons.push('MACD bearish crossover');
    } else if (indicators.macd.signal === 'BEARISH' && indicators.macd.histogram < 0) {
      confidence += 0.15;
      reasons.push('MACD bearish momentum');
    }

    if (indicators.stochastic.signal === 'BEARISH_CROSS' || 
        (indicators.stochastic.signal === 'OVERBOUGHT' && indicators.stochastic.k < indicators.stochastic.d)) {
      confidence += 0.2;
      reasons.push('Stochastic bearish');
    }

    if (indicators.bollinger.position === 'ABOVE_UPPER' || indicators.bollinger.position === 'NEAR_UPPER') {
      confidence += 0.15;
      reasons.push('Near upper Bollinger Band');
    }

    if (indicators.adx.trendStrength === 'STRONG' && indicators.adx.minusDI > indicators.adx.plusDI) {
      confidence += 0.15;
      reasons.push('Strong ADX downtrend');
    }

    if (momentum < -0.5) {
      confidence += 0.1;
      reasons.push('Negative momentum');
    }

    const bearishPatterns = patternAnalysis.patterns.filter((p: any) => p.type === 'BEARISH');
    if (bearishPatterns.length > 0) {
      confidence += 0.1;
      reasons.push(`${bearishPatterns.length} bearish patterns`);
    }

    return {
      isStrong: confidence >= 0.45,
      confidence: Math.min(0.95, confidence),
      reason: reasons.join(' + ')
    };
  }

  private detectScalpingOpportunity(
    symbol: string,
    candles: Candle[],
    indicators: IndicatorConfluence,
    price: number,
    atr: number,
    balance: number
  ): TradeOpportunity | null {
    const last5 = candles.slice(-5);
    const bullishBars = last5.filter(c => c.close > c.open).length;
    const bearishBars = last5.filter(c => c.close < c.open).length;

    const quickMove = Math.abs(last5[4].close - last5[0].open) / last5[0].open;
    
    if (quickMove < 0.0003) return null;

    let action: 'BUY' | 'SELL' | null = null;
    let confidence = 0.55;
    let reason = '';

    if (bullishBars >= 4 && indicators.rsi.value > 50 && indicators.rsi.value < 70) {
      action = 'BUY';
      reason = 'Scalp: 4+ bullish bars with room to run';
      confidence = 0.6 + (quickMove * 100);
    } else if (bearishBars >= 4 && indicators.rsi.value < 50 && indicators.rsi.value > 30) {
      action = 'SELL';
      reason = 'Scalp: 4+ bearish bars with room to fall';
      confidence = 0.6 + (quickMove * 100);
    }

    if (!action) return null;

    const isGold = symbol.includes('XAU');
    const isSilver = symbol.includes('XAG');
    const isJPY = symbol.includes('JPY');
    const pipMultiplier = isGold ? 10 : isSilver ? 100 : isJPY ? 100 : 10000;
    
    const takeProfitPips = Math.round(atr * pipMultiplier * 0.8);
    const stopLossPips = Math.round(atr * pipMultiplier * 0.5);
    
    const pipValue = isGold ? 10 : isSilver ? 50 : 10;
    const riskAmount = balance * 0.01;
    let lotSize = riskAmount / (stopLossPips * pipValue);
    lotSize = Math.max(0.01, Math.min(0.2, Math.round(lotSize * 100) / 100));

    return {
      symbol,
      action,
      confidence: Math.min(0.85, confidence),
      signalStrength: 'MEDIUM',
      entryPrice: price,
      takeProfitPips: Math.max(5, Math.min(20, takeProfitPips)),
      stopLossPips: Math.max(3, Math.min(15, stopLossPips)),
      lotSize,
      reason,
      indicators,
      marketRegime: { regime: 'VOLATILE', trendDirection: 'NONE', volatilityLevel: 'HIGH', recommendedStrategy: 'Scalping', confidence: 0.7 },
      riskReward: takeProfitPips / stopLossPips,
      probabilityScore: confidence,
      timestamp: new Date()
    };
  }

  private detectMomentumOpportunity(
    symbol: string,
    candles: Candle[],
    indicators: IndicatorConfluence,
    momentum: number,
    velocity: number,
    price: number,
    atr: number,
    balance: number
  ): TradeOpportunity | null {
    if (Math.abs(momentum) < 0.3 || Math.abs(velocity) < 0.001) return null;

    const action: 'BUY' | 'SELL' = momentum > 0 ? 'BUY' : 'SELL';
    const aligned = (action === 'BUY' && indicators.direction.includes('BUY')) ||
                   (action === 'SELL' && indicators.direction.includes('SELL'));
    
    if (!aligned) return null;

    const isGold = symbol.includes('XAU');
    const isSilver = symbol.includes('XAG');
    const isJPY = symbol.includes('JPY');
    const pipMultiplier = isGold ? 10 : isSilver ? 100 : isJPY ? 100 : 10000;

    const takeProfitPips = Math.round(atr * pipMultiplier * 2.0);
    const stopLossPips = Math.round(atr * pipMultiplier * 0.8);

    const pipValue = isGold ? 10 : isSilver ? 50 : 10;
    const riskAmount = balance * 0.015;
    let lotSize = riskAmount / (stopLossPips * pipValue);
    lotSize = Math.max(0.01, Math.min(0.3, Math.round(lotSize * 100) / 100));

    const confidence = 0.65 + (Math.abs(momentum) * 0.2) + (indicators.confluenceScore / 20);

    return {
      symbol,
      action,
      confidence: Math.min(0.9, confidence),
      signalStrength: 'STRONG',
      entryPrice: price,
      takeProfitPips,
      stopLossPips,
      lotSize,
      reason: `Momentum: ${momentum > 0 ? 'Bullish' : 'Bearish'} surge with ${indicators.direction}`,
      indicators,
      marketRegime: { regime: 'TRENDING', trendDirection: momentum > 0 ? 'UP' : 'DOWN', volatilityLevel: 'HIGH', recommendedStrategy: 'Trend following', confidence: 0.8 },
      riskReward: takeProfitPips / stopLossPips,
      probabilityScore: confidence,
      timestamp: new Date()
    };
  }

  private detectGridOpportunities(
    symbol: string,
    candles: Candle[],
    indicators: IndicatorConfluence,
    price: number,
    atr: number,
    balance: number
  ): TradeOpportunity[] {
    const opportunities: TradeOpportunity[] = [];
    
    const isGold = symbol.includes('XAU');
    const isSilver = symbol.includes('XAG');
    const isJPY = symbol.includes('JPY');
    const pipDivisor = isGold ? 0.1 : isSilver ? 0.01 : isJPY ? 0.01 : 0.0001;
    
    const gridSpacing = this.config.gridSpacingPips * pipDivisor;
    const bb = indicators.bollinger;
    
    const distanceToLower = (price - bb.lower) / pipDivisor;
    const distanceToUpper = (bb.upper - price) / pipDivisor;

    if (distanceToLower < this.config.gridSpacingPips * 2) {
      const opp = this.createOpportunity(
        symbol, 'BUY', price, atr, balance,
        indicators, { regime: 'RANGING', trendDirection: 'NONE', volatilityLevel: 'MEDIUM', recommendedStrategy: 'Range trading', confidence: 0.7 },
        0.65, `Grid BUY near support (${distanceToLower.toFixed(0)} pips from lower BB)`, true
      );
      if (opp) opportunities.push(opp);
    }

    if (distanceToUpper < this.config.gridSpacingPips * 2) {
      const opp = this.createOpportunity(
        symbol, 'SELL', price, atr, balance,
        indicators, { regime: 'RANGING', trendDirection: 'NONE', volatilityLevel: 'MEDIUM', recommendedStrategy: 'Range trading', confidence: 0.7 },
        0.65, `Grid SELL near resistance (${distanceToUpper.toFixed(0)} pips from upper BB)`, true
      );
      if (opp) opportunities.push(opp);
    }

    return opportunities;
  }

  private createOpportunity(
    symbol: string,
    action: 'BUY' | 'SELL',
    price: number,
    atr: number,
    balance: number,
    indicators: IndicatorConfluence,
    marketRegime: MarketRegime,
    confidence: number,
    reason: string,
    isOptimalSession: boolean
  ): TradeOpportunity | null {
    const isGold = symbol.includes('XAU');
    const isSilver = symbol.includes('XAG');
    const isJPY = symbol.includes('JPY');
    const pipMultiplier = isGold ? 10 : isSilver ? 100 : isJPY ? 100 : 10000;

    let tpMultiplier = 1.5;
    let slMultiplier = 1.0;

    // ADAPTIVE TP BASED ON CONFIDENCE - Higher confidence = tighter TP for quick profits
    if (confidence >= 0.80) {
      tpMultiplier = 0.8; // High confidence - take quick profits
    } else if (confidence >= 0.70) {
      tpMultiplier = 1.0;
    } else if (confidence >= 0.60) {
      tpMultiplier = 1.2;
    }

    if (marketRegime.regime === 'TRENDING') {
      tpMultiplier *= 1.5; // Extend a bit in trends
    } else if (marketRegime.regime === 'RANGING') {
      tpMultiplier *= 0.9; // Quick profits in ranges
      slMultiplier = 0.7;
    } else if (marketRegime.regime === 'VOLATILE') {
      tpMultiplier *= 0.85; // Quick profits in volatile
      slMultiplier = 1.3;
    }

    // Strong confluence = take profits faster
    if (indicators.confluenceScore >= 5) tpMultiplier *= 0.9;
    if (!isOptimalSession) tpMultiplier *= 0.85;
    if (this.config.aggressiveMode) tpMultiplier *= 0.9; // Aggressive = quick profits

    let takeProfitPips = Math.round(atr * pipMultiplier * tpMultiplier);
    let stopLossPips = Math.round(atr * pipMultiplier * slMultiplier);

    // Tighter ranges for quick profit capture
    const minTP = isGold ? 25 : isSilver ? 5 : 5;
    const maxTP = isGold ? 400 : isSilver ? 80 : 40;
    const minSL = isGold ? 20 : isSilver ? 4 : 5;
    const maxSL = isGold ? 400 : isSilver ? 80 : 40;

    takeProfitPips = Math.max(minTP, Math.min(maxTP, takeProfitPips));
    stopLossPips = Math.max(minSL, Math.min(maxSL, stopLossPips));

    const riskReward = takeProfitPips / stopLossPips;
    if (riskReward < 1.2) return null;

    const pipValue = isGold ? 10 : isSilver ? 50 : 10;
    const riskAmount = balance * this.config.riskPerTrade;
    let lotSize = riskAmount / (stopLossPips * pipValue);
    lotSize = Math.max(0.01, Math.min(0.5, Math.round(lotSize * 100) / 100));

    let probability = 0.5;
    probability += (indicators.confluenceScore / 10) * 0.25;
    probability += (confidence * 0.2);
    if (isOptimalSession) probability += 0.05;
    if (marketRegime.regime === 'TRENDING') probability += 0.1;
    probability = Math.min(0.9, Math.max(0.4, probability));

    const signalStrength: 'STRONG' | 'MEDIUM' | 'WEAK' = 
      confidence >= 0.75 ? 'STRONG' : confidence >= 0.6 ? 'MEDIUM' : 'WEAK';

    return {
      symbol,
      action,
      confidence,
      signalStrength,
      entryPrice: price,
      takeProfitPips,
      stopLossPips,
      lotSize,
      reason,
      indicators,
      marketRegime,
      riskReward,
      probabilityScore: probability,
      timestamp: new Date()
    };
  }

  evaluateSmartExit(
    position: PositionTracker,
    currentPrice: number,
    indicators: IndicatorConfluence,
    marketRegime: MarketRegime,
    accountBalance: number = 100
  ): SmartExitDecision {
    const decision: SmartExitDecision = {
      shouldClose: false,
      closePercent: 0,
      reason: '',
      moveToBreakeven: false,
      activateTrailing: false
    };

    const isGold = position.symbol.includes('XAU');
    const isSilver = position.symbol.includes('XAG');
    const isJPY = position.symbol.includes('JPY');
    const pipDivisor = isGold ? 0.1 : isSilver ? 0.01 : isJPY ? 0.01 : 0.0001;

    const priceDiff = currentPrice - position.openPrice;
    const direction = position.type === 'BUY' ? 1 : -1;
    const profitPips = (priceDiff * direction) / pipDivisor;
    position.profitPips = profitPips;
    
    // PERCENTAGE-BASED PROFIT TRACKING
    position.profitPercent = accountBalance > 0 ? (position.profit / accountBalance) * 100 : 0;
    
    // PEAK PROFIT TRACKING - Always update the peak
    if (position.profit > (position.peakProfit || 0)) {
      position.peakProfit = position.profit;
      position.peakProfitPercent = position.profitPercent;
    }
    
    // TRAIL-DOWN PROTECTION: If profit drops from peak, protect the scalp
    // Activate trail-down once we reach a minimum profit threshold
    const trailDownActivationProfit = isGold ? 0.40 : 0.25; // Activate at $0.25-$0.40 profit
    const trailDownDropPercent = 40; // Close if profit drops 40% from peak
    
    if (position.peakProfit >= trailDownActivationProfit) {
      position.trailDownActive = true;
      position.trailDownThreshold = trailDownDropPercent;
      
      // Check if current profit has dropped significantly from peak
      const profitDropPercent = position.peakProfit > 0 
        ? ((position.peakProfit - position.profit) / position.peakProfit) * 100 
        : 0;
      
      if (position.profit > 0 && profitDropPercent >= trailDownDropPercent) {
        decision.shouldClose = true;
        decision.closePercent = 100;
        decision.reason = `🛡️ TRAIL-DOWN: Peak $${position.peakProfit.toFixed(2)} → $${position.profit.toFixed(2)} (${profitDropPercent.toFixed(0)}% drop)`;
        console.log(`[SmartEngine] 🛡️ Trail-down protection on ${position.symbol}: Dropped ${profitDropPercent.toFixed(0)}% from peak $${position.peakProfit.toFixed(2)}`);
        return decision;
      }
    }
    
    // PERCENTAGE-BASED TAKE PROFIT: Close at target % of balance
    // For scalping: 0.5% profit target (e.g., $0.50 on $100 balance)
    const percentTPTarget = isGold ? 0.8 : 0.5; // 0.5-0.8% of balance
    if (position.profitPercent >= percentTPTarget) {
      decision.shouldClose = true;
      decision.closePercent = 100;
      decision.reason = `💎 Percent TP: +${position.profitPercent.toFixed(2)}% ($${position.profit.toFixed(2)})`;
      console.log(`[SmartEngine] 💎 Taking ${position.profitPercent.toFixed(2)}% profit on ${position.symbol}: $${position.profit.toFixed(2)}`);
      return decision;
    }
    
    // SMART TAKE PROFIT: Close at small profit to lock in gains
    // For regular pairs: 3+ pips profit, Gold: 15+ pips, Silver: 5+ pips
    const quickProfitTarget = isGold ? 15 : isSilver ? 5 : 3;
    if (profitPips >= quickProfitTarget) {
      decision.shouldClose = true;
      decision.closePercent = 100;
      decision.reason = `Smart TP: ${profitPips.toFixed(1)} pips (+${position.profitPercent.toFixed(2)}%)`;
      console.log(`[SmartEngine] 💰 Taking profit on ${position.symbol}: ${profitPips.toFixed(1)} pips`);
      return decision;
    }
    
    // Also close if dollar profit is $0.50 or more
    if (position.profit >= 0.50) {
      decision.shouldClose = true;
      decision.closePercent = 100;
      decision.reason = `Dollar TP: $${position.profit.toFixed(2)} (+${position.profitPercent.toFixed(2)}%)`;
      console.log(`[SmartEngine] 💵 Taking profit on ${position.symbol}: $${position.profit.toFixed(2)}`);
      return decision;
    }

    if (profitPips >= 5 && !position.hasBreakEven) {
      decision.moveToBreakeven = true;
      const newSL = position.type === 'BUY' 
        ? position.openPrice + (2 * pipDivisor)
        : position.openPrice - (2 * pipDivisor);
      decision.newStopLoss = newSL;
      position.hasBreakEven = true;
      console.log(`[SmartEngine] Moving ${position.symbol} to breakeven at ${profitPips.toFixed(1)} pips profit`);
    }

    if (this.config.useTrailingStop && profitPips >= 5) {
      decision.activateTrailing = true;
      const trailDistance = 3 * pipDivisor; // Tight trailing stop
      const newTrailingSL = position.type === 'BUY'
        ? currentPrice - trailDistance
        : currentPrice + trailDistance;
      
      if (!position.trailingStopPrice || 
          (position.type === 'BUY' && newTrailingSL > position.trailingStopPrice) ||
          (position.type === 'SELL' && newTrailingSL < position.trailingStopPrice)) {
        position.trailingStopPrice = newTrailingSL;
        decision.newStopLoss = newTrailingSL;
        position.hasTrailingStop = true;
      }
    }

    const reversingSignal = this.detectReversalSignal(position, indicators, marketRegime);
    if (reversingSignal && profitPips > 2) {
      decision.shouldClose = true;
      decision.closePercent = 100;
      decision.reason = `Reversal detected: ${reversingSignal}`;
      return decision;
    }

    // Close stale trades faster
    const holdingMinutes = (Date.now() - position.openTime.getTime()) / 60000;
    if (holdingMinutes > 30 && profitPips > 0) {
      decision.shouldClose = true;
      decision.closePercent = 100;
      decision.reason = `Locking profit after ${holdingMinutes.toFixed(0)} min: ${profitPips.toFixed(1)} pips`;
      return decision;
    }

    return decision;
  }

  private detectReversalSignal(
    position: PositionTracker,
    indicators: IndicatorConfluence,
    marketRegime: MarketRegime
  ): string | null {
    if (position.type === 'BUY') {
      if (indicators.rsi.signal === 'OVERBOUGHT' && indicators.rsi.value > 75) {
        return 'RSI extremely overbought';
      }
      if (indicators.macd.signal === 'BEARISH_CROSS') {
        return 'MACD bearish crossover';
      }
      if (indicators.stochastic.signal === 'BEARISH_CROSS' && indicators.stochastic.k > 80) {
        return 'Stochastic bearish crossover from overbought';
      }
    } else {
      if (indicators.rsi.signal === 'OVERSOLD' && indicators.rsi.value < 25) {
        return 'RSI extremely oversold';
      }
      if (indicators.macd.signal === 'BULLISH_CROSS') {
        return 'MACD bullish crossover';
      }
      if (indicators.stochastic.signal === 'BULLISH_CROSS' && indicators.stochastic.k < 20) {
        return 'Stochastic bullish crossover from oversold';
      }
    }
    return null;
  }

  shouldOpenDCAPosition(
    symbol: string,
    existingPositions: PositionTracker[],
    currentPrice: number,
    indicators: IndicatorConfluence
  ): { shouldOpen: boolean; lotMultiplier: number; reason: string } {
    if (!this.config.useDCA) {
      return { shouldOpen: false, lotMultiplier: 1, reason: 'DCA disabled' };
    }

    const symbolPositions = existingPositions.filter(p => p.symbol === symbol);
    if (symbolPositions.length === 0 || symbolPositions.length >= this.config.maxPositionsPerSymbol) {
      return { shouldOpen: false, lotMultiplier: 1, reason: 'No positions or max reached' };
    }

    const lastPosition = symbolPositions[symbolPositions.length - 1];
    const isGold = symbol.includes('XAU');
    const isSilver = symbol.includes('XAG');
    const isJPY = symbol.includes('JPY');
    const pipDivisor = isGold ? 0.1 : isSilver ? 0.01 : isJPY ? 0.01 : 0.0001;

    const priceDiff = Math.abs(currentPrice - lastPosition.openPrice);
    const pipsDiff = priceDiff / pipDivisor;
    const dcaThreshold = this.config.gridSpacingPips * 1.5;

    if (pipsDiff < dcaThreshold) {
      return { shouldOpen: false, lotMultiplier: 1, reason: 'Price not moved enough for DCA' };
    }

    const isInDrawdown = lastPosition.profitPips < -5;
    const indicatorsFavor = (lastPosition.type === 'BUY' && indicators.direction.includes('BUY')) ||
                           (lastPosition.type === 'SELL' && indicators.direction.includes('SELL'));

    if (isInDrawdown && indicatorsFavor) {
      const dcaLevel = symbolPositions.length;
      const lotMultiplier = Math.pow(this.config.dcaMultiplier, dcaLevel);
      return {
        shouldOpen: true,
        lotMultiplier: Math.min(3, lotMultiplier),
        reason: `DCA level ${dcaLevel + 1}: ${pipsDiff.toFixed(0)} pips from last entry`
      };
    }

    return { shouldOpen: false, lotMultiplier: 1, reason: 'DCA conditions not met' };
  }

  canOpenNewPosition(symbol: string): { allowed: boolean; reason: string } {
    const today = new Date().toDateString();
    if (today !== this.dailyStats.lastReset) {
      this.dailyStats = { trades: 0, profits: 0, losses: 0, totalPL: 0, winRate: 0, lastReset: today };
    }

    if (this.dailyStats.trades >= this.config.maxDailyTrades) {
      return { allowed: false, reason: `Daily trade limit reached (${this.config.maxDailyTrades})` };
    }

    const symbolPositions = Array.from(this.positionTrackers.values())
      .filter(p => p.symbol === symbol);
    
    if (symbolPositions.length >= this.config.maxPositionsPerSymbol) {
      return { allowed: false, reason: `Max positions per symbol reached (${this.config.maxPositionsPerSymbol})` };
    }

    if (this.positionTrackers.size >= this.config.maxTotalPositions) {
      return { allowed: false, reason: `Max total positions reached (${this.config.maxTotalPositions})` };
    }

    return { allowed: true, reason: 'OK' };
  }

  recordTrade(position: PositionTracker) {
    this.positionTrackers.set(position.positionId, position);
    this.dailyStats.trades++;
  }

  closeTrade(positionId: string, profit: number) {
    const position = this.positionTrackers.get(positionId);
    if (position) {
      if (profit > 0) {
        this.dailyStats.profits++;
      } else {
        this.dailyStats.losses++;
      }
      this.dailyStats.totalPL += profit;
      this.dailyStats.winRate = this.dailyStats.profits / (this.dailyStats.profits + this.dailyStats.losses);
      this.positionTrackers.delete(positionId);
    }
  }

  getDailyStats() {
    return { ...this.dailyStats };
  }

  getActivePositions(): PositionTracker[] {
    return Array.from(this.positionTrackers.values());
  }

  private calculateATR(candles: Candle[], period: number = 14): number {
    if (candles.length < period + 1) return 0;

    const trueRanges: number[] = [];
    for (let i = 1; i < candles.length; i++) {
      const high = candles[i].high;
      const low = candles[i].low;
      const prevClose = candles[i - 1].close;
      const tr = Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose));
      trueRanges.push(tr);
    }

    let atr = trueRanges.slice(0, period).reduce((a, b) => a + b, 0) / period;
    for (let i = period; i < trueRanges.length; i++) {
      atr = ((atr * (period - 1)) + trueRanges[i]) / period;
    }
    return atr;
  }

  private calculateMomentum(candles: Candle[], period: number = 10): number {
    if (candles.length < period + 1) return 0;
    const current = candles[candles.length - 1].close;
    const past = candles[candles.length - 1 - period].close;
    return ((current - past) / past) * 100;
  }

  private calculateVolatilityScore(candles: Candle[]): number {
    if (candles.length < 20) return 0.5;
    
    const last20 = candles.slice(-20);
    const ranges = last20.map(c => (c.high - c.low) / c.open);
    const avgRange = ranges.reduce((a, b) => a + b, 0) / ranges.length;
    
    return Math.min(1, avgRange * 100);
  }

  private calculateTrendStrength(candles: Candle[]): number {
    if (candles.length < 20) return 0.5;
    
    const closes = candles.slice(-20).map(c => c.close);
    let upMoves = 0;
    let downMoves = 0;
    
    for (let i = 1; i < closes.length; i++) {
      if (closes[i] > closes[i - 1]) upMoves++;
      else if (closes[i] < closes[i - 1]) downMoves++;
    }
    
    return Math.abs(upMoves - downMoves) / (closes.length - 1);
  }

  private calculatePriceVelocity(candles: Candle[]): number {
    if (candles.length < 5) return 0;
    
    const last5 = candles.slice(-5);
    const priceChange = last5[4].close - last5[0].open;
    const timeSpan = 5;
    
    return priceChange / timeSpan;
  }
}

export const smartTradingEngine = new SmartTradingEngine();
