import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Bitcoin, Zap, TrendingUp, TrendingDown, Activity, Clock } from "lucide-react";
import { useTradingData } from "@/hooks/useTradingData";
import { useState, useEffect, useMemo } from "react";
import { CRYPTO_SYMBOLS } from "@/contexts/MarketContext";

interface CryptoSignal {
  symbol: string;
  type: 'BUY' | 'SELL';
  confidence: number;
  reason: string;
  price: number;
  timestamp: Date;
}

export function CryptoSignalScanner() {
  const { getPrice, isConnected } = useTradingData();
  const [signals, setSignals] = useState<CryptoSignal[]>([]);
  const [priceHistory, setPriceHistory] = useState<Record<string, number[]>>({});

  useEffect(() => {
    CRYPTO_SYMBOLS.forEach(s => {
      const price = getPrice(s.value);
      if (price?.bid) {
        setPriceHistory(prev => {
          const history = prev[s.value] || [];
          const updated = [...history, price.bid].slice(-50);
          return { ...prev, [s.value]: updated };
        });
      }
    });
  }, [getPrice]);

  useEffect(() => {
    const scanForSignals = () => {
      const newSignals: CryptoSignal[] = [];
      
      CRYPTO_SYMBOLS.forEach(s => {
        const history = priceHistory[s.value];
        if (!history || history.length < 20) return;
        
        const current = history[history.length - 1];
        const prev5Avg = history.slice(-6, -1).reduce((a, b) => a + b, 0) / 5;
        const prev10Avg = history.slice(-11, -1).reduce((a, b) => a + b, 0) / 10;
        const prev20Avg = history.slice(-21, -1).reduce((a, b) => a + b, 0) / 20;
        
        const shortTermTrend = (current - prev5Avg) / prev5Avg * 100;
        const mediumTermTrend = (current - prev10Avg) / prev10Avg * 100;
        
        const volatility = Math.abs(shortTermTrend);
        
        if (shortTermTrend > 0.5 && mediumTermTrend > 0.3 && current > prev20Avg) {
          const confidence = Math.min(85, 60 + volatility * 5);
          newSignals.push({
            symbol: s.value,
            type: 'BUY',
            confidence: Math.round(confidence),
            reason: 'Momentum breakout detected',
            price: current,
            timestamp: new Date(),
          });
        }
        
        if (shortTermTrend < -0.5 && mediumTermTrend < -0.3 && current < prev20Avg) {
          const confidence = Math.min(85, 60 + volatility * 5);
          newSignals.push({
            symbol: s.value,
            type: 'SELL',
            confidence: Math.round(confidence),
            reason: 'Bearish momentum detected',
            price: current,
            timestamp: new Date(),
          });
        }
        
        if (shortTermTrend > 1 && mediumTermTrend < 0.2) {
          newSignals.push({
            symbol: s.value,
            type: 'BUY',
            confidence: 72,
            reason: 'Sudden price surge',
            price: current,
            timestamp: new Date(),
          });
        }
        
        if (shortTermTrend < -1 && mediumTermTrend > -0.2) {
          newSignals.push({
            symbol: s.value,
            type: 'SELL',
            confidence: 70,
            reason: 'Sharp price decline',
            price: current,
            timestamp: new Date(),
          });
        }
      });
      
      const topSignals = newSignals
        .sort((a, b) => b.confidence - a.confidence)
        .slice(0, 5);
      
      if (topSignals.length > 0) {
        setSignals(topSignals);
      }
    };
    
    scanForSignals();
    const interval = setInterval(scanForSignals, 10000);
    return () => clearInterval(interval);
  }, [priceHistory]);

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <Card className="glass-card border-orange-500/20" data-testid="crypto-signal-scanner">
      <CardHeader className="py-3 px-4 border-b border-orange-500/20">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm flex items-center gap-2">
            <Zap className="h-4 w-4 text-orange-400" />
            <span className="text-orange-400">Crypto Signals</span>
          </CardTitle>
          <Badge variant="outline" className="bg-orange-500/20 text-orange-400 border-0 text-[10px]">
            {signals.length} Active
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="p-3">
        {!isConnected ? (
          <div className="text-center py-4 text-muted-foreground text-xs">
            <Activity className="h-5 w-5 mx-auto mb-2 animate-pulse text-orange-400" />
            Connecting to Kraken...
          </div>
        ) : signals.length === 0 ? (
          <div className="text-center py-4 text-muted-foreground text-xs">
            <Activity className="h-5 w-5 mx-auto mb-2 animate-pulse text-orange-400" />
            Scanning for opportunities...
          </div>
        ) : (
          <div className="space-y-2">
            {signals.map((signal, i) => (
              <div 
                key={`${signal.symbol}-${i}`}
                className={`p-2 rounded-lg border ${
                  signal.type === 'BUY' 
                    ? 'bg-green-500/10 border-green-500/30' 
                    : 'bg-red-500/10 border-red-500/30'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <Bitcoin className={`h-3 w-3 ${signal.type === 'BUY' ? 'text-green-400' : 'text-red-400'}`} />
                    <span className="font-mono text-xs font-bold">{signal.symbol}</span>
                    <Badge 
                      variant="outline" 
                      className={`text-[10px] ${
                        signal.type === 'BUY' 
                          ? 'bg-green-500/20 text-green-400' 
                          : 'bg-red-500/20 text-red-400'
                      }`}
                    >
                      {signal.type}
                    </Badge>
                  </div>
                  <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatTime(signal.timestamp)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground">{signal.reason}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px]">
                      ${signal.price.toFixed(signal.symbol.includes('SHIB') ? 8 : 2)}
                    </span>
                    <Badge variant="outline" className="text-[10px] bg-orange-500/10 text-orange-400">
                      {signal.confidence}%
                    </Badge>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
