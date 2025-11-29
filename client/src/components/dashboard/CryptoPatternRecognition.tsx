import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Bitcoin, TrendingUp, TrendingDown, Activity, Zap } from "lucide-react";
import { useTradingData } from "@/hooks/useTradingData";
import { useState, useEffect, useMemo } from "react";
import { RSI, MACD, BollingerBands, SMA, EMA, Stochastic } from "technicalindicators";

interface CryptoPatternRecognitionProps {
  symbol: string;
}

interface PatternResult {
  name: string;
  type: 'bullish' | 'bearish' | 'neutral';
  confidence: number;
  description: string;
}

interface IndicatorResult {
  name: string;
  value: number | string;
  signal: 'buy' | 'sell' | 'neutral';
  strength: number;
}

export function CryptoPatternRecognition({ symbol }: CryptoPatternRecognitionProps) {
  const { getPrice, isConnected } = useTradingData();
  const [priceHistory, setPriceHistory] = useState<number[]>([]);
  
  const currentPrice = getPrice(symbol);
  
  useEffect(() => {
    if (currentPrice?.bid) {
      setPriceHistory(prev => {
        const updated = [...prev, currentPrice.bid];
        return updated.slice(-100);
      });
    }
  }, [currentPrice?.bid]);
  
  useEffect(() => {
    setPriceHistory([]);
  }, [symbol]);

  const indicators = useMemo<IndicatorResult[]>(() => {
    if (priceHistory.length < 26) return [];
    
    const results: IndicatorResult[] = [];
    
    const rsiValues = RSI.calculate({ period: 14, values: priceHistory });
    if (rsiValues.length > 0) {
      const rsi = rsiValues[rsiValues.length - 1];
      results.push({
        name: 'RSI (14)',
        value: rsi.toFixed(1),
        signal: rsi < 30 ? 'buy' : rsi > 70 ? 'sell' : 'neutral',
        strength: rsi < 20 || rsi > 80 ? 90 : rsi < 30 || rsi > 70 ? 70 : 50,
      });
    }
    
    const macdValues = MACD.calculate({
      values: priceHistory,
      fastPeriod: 12,
      slowPeriod: 26,
      signalPeriod: 9,
      SimpleMAOscillator: false,
      SimpleMASignal: false
    });
    if (macdValues.length > 1) {
      const current = macdValues[macdValues.length - 1];
      const prev = macdValues[macdValues.length - 2];
      const crossover = current.histogram !== undefined && prev.histogram !== undefined &&
        ((current.histogram > 0 && prev.histogram <= 0) || (current.histogram < 0 && prev.histogram >= 0));
      results.push({
        name: 'MACD',
        value: current.histogram?.toFixed(4) || '0',
        signal: current.histogram !== undefined ? (current.histogram > 0 ? 'buy' : 'sell') : 'neutral',
        strength: crossover ? 85 : 60,
      });
    }
    
    const bbValues = BollingerBands.calculate({
      period: 20,
      values: priceHistory,
      stdDev: 2
    });
    if (bbValues.length > 0 && priceHistory.length > 0) {
      const bb = bbValues[bbValues.length - 1];
      const price = priceHistory[priceHistory.length - 1];
      const position = ((price - bb.lower) / (bb.upper - bb.lower)) * 100;
      results.push({
        name: 'Bollinger',
        value: `${position.toFixed(0)}%`,
        signal: position < 20 ? 'buy' : position > 80 ? 'sell' : 'neutral',
        strength: position < 10 || position > 90 ? 85 : 55,
      });
    }
    
    const stochValues = Stochastic.calculate({
      high: priceHistory,
      low: priceHistory.map(p => p * 0.999),
      close: priceHistory,
      period: 14,
      signalPeriod: 3
    });
    if (stochValues.length > 0) {
      const stoch = stochValues[stochValues.length - 1];
      results.push({
        name: 'Stochastic',
        value: `${stoch.k?.toFixed(0)}`,
        signal: (stoch.k ?? 50) < 20 ? 'buy' : (stoch.k ?? 50) > 80 ? 'sell' : 'neutral',
        strength: (stoch.k ?? 50) < 10 || (stoch.k ?? 50) > 90 ? 80 : 50,
      });
    }
    
    return results;
  }, [priceHistory]);

  const patterns = useMemo<PatternResult[]>(() => {
    if (priceHistory.length < 5) return [];
    
    const results: PatternResult[] = [];
    const len = priceHistory.length;
    const current = priceHistory[len - 1];
    const prev1 = priceHistory[len - 2];
    const prev2 = priceHistory[len - 3];
    const prev3 = priceHistory[len - 4];
    const prev4 = priceHistory[len - 5];
    
    if (prev1 < prev2 && current > prev1 * 1.002) {
      results.push({
        name: 'Bullish Reversal',
        type: 'bullish',
        confidence: 72,
        description: 'Price showing reversal after decline'
      });
    }
    
    if (prev1 > prev2 && current < prev1 * 0.998) {
      results.push({
        name: 'Bearish Reversal',
        type: 'bearish',
        confidence: 70,
        description: 'Price showing reversal after rise'
      });
    }
    
    if (current > prev1 && prev1 > prev2 && prev2 > prev3) {
      results.push({
        name: 'Strong Uptrend',
        type: 'bullish',
        confidence: 78,
        description: 'Consistent higher prices'
      });
    }
    
    if (current < prev1 && prev1 < prev2 && prev2 < prev3) {
      results.push({
        name: 'Strong Downtrend',
        type: 'bearish',
        confidence: 76,
        description: 'Consistent lower prices'
      });
    }
    
    const range = Math.max(...priceHistory.slice(-10)) - Math.min(...priceHistory.slice(-10));
    const avgPrice = priceHistory.slice(-10).reduce((a, b) => a + b, 0) / 10;
    if (range / avgPrice < 0.002) {
      results.push({
        name: 'Consolidation',
        type: 'neutral',
        confidence: 65,
        description: 'Price in tight range - breakout pending'
      });
    }
    
    return results.slice(0, 3);
  }, [priceHistory]);

  const overallSignal = useMemo(() => {
    const buySignals = indicators.filter(i => i.signal === 'buy').length;
    const sellSignals = indicators.filter(i => i.signal === 'sell').length;
    const bullishPatterns = patterns.filter(p => p.type === 'bullish').length;
    const bearishPatterns = patterns.filter(p => p.type === 'bearish').length;
    
    const buyScore = buySignals * 2 + bullishPatterns;
    const sellScore = sellSignals * 2 + bearishPatterns;
    
    if (buyScore > sellScore + 2) return { signal: 'STRONG BUY', color: 'text-green-400', bg: 'bg-green-500/20' };
    if (buyScore > sellScore) return { signal: 'BUY', color: 'text-green-400', bg: 'bg-green-500/10' };
    if (sellScore > buyScore + 2) return { signal: 'STRONG SELL', color: 'text-red-400', bg: 'bg-red-500/20' };
    if (sellScore > buyScore) return { signal: 'SELL', color: 'text-red-400', bg: 'bg-red-500/10' };
    return { signal: 'NEUTRAL', color: 'text-yellow-400', bg: 'bg-yellow-500/10' };
  }, [indicators, patterns]);

  return (
    <Card className="glass-card border-orange-500/20" data-testid="crypto-pattern-recognition">
      <CardHeader className="py-3 px-4 border-b border-orange-500/20">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm flex items-center gap-2">
            <Bitcoin className="h-4 w-4 text-orange-400" />
            <span className="text-orange-400">Crypto Patterns</span>
          </CardTitle>
          <Badge variant="outline" className={`${overallSignal.bg} ${overallSignal.color} border-0`}>
            {overallSignal.signal}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="p-3 space-y-3">
        {!isConnected || priceHistory.length < 14 ? (
          <div className="text-center py-4 text-muted-foreground text-xs">
            <Activity className="h-5 w-5 mx-auto mb-2 animate-pulse text-orange-400" />
            Collecting crypto data...
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Indicators</p>
              {indicators.map((ind, i) => (
                <div key={i} className="flex items-center justify-between p-2 rounded-lg bg-secondary/30">
                  <span className="text-xs font-medium">{ind.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs">{ind.value}</span>
                    <Badge 
                      variant="outline" 
                      className={`text-[10px] ${
                        ind.signal === 'buy' ? 'bg-green-500/20 text-green-400' :
                        ind.signal === 'sell' ? 'bg-red-500/20 text-red-400' :
                        'bg-yellow-500/20 text-yellow-400'
                      }`}
                    >
                      {ind.signal.toUpperCase()}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
            
            {patterns.length > 0 && (
              <div className="space-y-2">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Patterns Detected</p>
                {patterns.map((pattern, i) => (
                  <div key={i} className="flex items-center justify-between p-2 rounded-lg bg-secondary/30">
                    <div className="flex items-center gap-2">
                      {pattern.type === 'bullish' ? (
                        <TrendingUp className="h-3 w-3 text-green-400" />
                      ) : pattern.type === 'bearish' ? (
                        <TrendingDown className="h-3 w-3 text-red-400" />
                      ) : (
                        <Activity className="h-3 w-3 text-yellow-400" />
                      )}
                      <span className="text-xs font-medium">{pattern.name}</span>
                    </div>
                    <Badge 
                      variant="outline"
                      className={`text-[10px] ${
                        pattern.type === 'bullish' ? 'bg-green-500/20 text-green-400' :
                        pattern.type === 'bearish' ? 'bg-red-500/20 text-red-400' :
                        'bg-yellow-500/20 text-yellow-400'
                      }`}
                    >
                      {pattern.confidence}%
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
