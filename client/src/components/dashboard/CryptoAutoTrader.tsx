import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Bitcoin, Bot, TrendingUp, TrendingDown, AlertTriangle, Zap, Target, Shield, Activity, Brain, Eye, Flame, Gauge, Sparkles, Lock, Settings } from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { krakenApi } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useTradingData } from "@/hooks/useTradingData";
import { CRYPTO_SYMBOLS, useCryptoMarket } from "@/contexts/MarketContext";
import { RSI, MACD, BollingerBands } from "technicalindicators";

interface CryptoAutoTraderProps {
  krakenAccountId: string | null;
  balance: number;
}

interface CryptoTrade {
  symbol: string;
  type: 'BUY' | 'SELL';
  volume: number;
  entryPrice: number;
  timestamp: Date;
  status: 'pending' | 'executed' | 'closed';
  pnl?: number;
}

type CryptoTradingMode = 'momentum' | 'swing' | 'scalp' | 'dca';

interface ModeConfig {
  name: string;
  icon: React.ReactNode;
  color: string;
  description: string;
  minConfidence: number;
  tradeIntervalMs: number;
  symbols: string[];
}

const CRYPTO_TRADING_MODES: Record<CryptoTradingMode, ModeConfig> = {
  momentum: {
    name: 'Momentum',
    icon: <Flame className="h-4 w-4" />,
    color: 'text-orange-400',
    description: 'Follow strong crypto trends',
    minConfidence: 70,
    tradeIntervalMs: 60000,
    symbols: ['BTCUSD', 'ETHUSD', 'SOLUSD', 'XRPUSD'],
  },
  swing: {
    name: 'Swing',
    icon: <Activity className="h-4 w-4" />,
    color: 'text-purple-400',
    description: 'Capture 24/7 market swings',
    minConfidence: 75,
    tradeIntervalMs: 120000,
    symbols: ['BTCUSD', 'ETHUSD', 'ADAUSD', 'DOTUSD', 'LINKUSD'],
  },
  scalp: {
    name: 'Scalp',
    icon: <Zap className="h-4 w-4" />,
    color: 'text-yellow-400',
    description: 'Quick crypto scalps',
    minConfidence: 65,
    tradeIntervalMs: 30000,
    symbols: ['BTCUSD', 'ETHUSD', 'DOGEUSD', 'SOLUSD'],
  },
  dca: {
    name: 'DCA Grid',
    icon: <Target className="h-4 w-4" />,
    color: 'text-cyan-400',
    description: 'Dollar cost averaging',
    minConfidence: 60,
    tradeIntervalMs: 300000,
    symbols: ['BTCUSD', 'ETHUSD'],
  },
};

export function CryptoAutoTrader({ krakenAccountId, balance }: CryptoAutoTraderProps) {
  const { aiEnabled: isEnabled, setAiEnabled: setIsEnabled } = useCryptoMarket();
  const [mode, setMode] = useState<CryptoTradingMode>('momentum');
  const [riskPercent, setRiskPercent] = useState(2);
  const [trades, setTrades] = useState<CryptoTrade[]>([]);
  const [stats, setStats] = useState({
    totalTrades: 0,
    winRate: 0,
    totalPnL: 0,
    lastSignal: null as { symbol: string; type: 'BUY' | 'SELL'; confidence: number } | null,
  });
  const [showSettings, setShowSettings] = useState(false);
  const [priceHistory, setPriceHistory] = useState<Record<string, number[]>>({});
  
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { getPrice, isConnected } = useTradingData();
  const lastTradeRef = useRef<number>(0);

  useEffect(() => {
    const modeConfig = CRYPTO_TRADING_MODES[mode];
    modeConfig.symbols.forEach(symbol => {
      const price = getPrice(symbol);
      if (price?.bid) {
        setPriceHistory(prev => {
          const history = prev[symbol] || [];
          const updated = [...history, price.bid].slice(-100);
          return { ...prev, [symbol]: updated };
        });
      }
    });
  }, [getPrice, mode]);

  const analyzeSymbol = useCallback((symbol: string): { signal: 'BUY' | 'SELL' | null; confidence: number; reason: string } => {
    const history = priceHistory[symbol];
    if (!history || history.length < 26) {
      return { signal: null, confidence: 0, reason: 'Insufficient data' };
    }

    let buyScore = 0;
    let sellScore = 0;
    const reasons: string[] = [];

    const rsiValues = RSI.calculate({ period: 14, values: history });
    if (rsiValues.length > 0) {
      const rsi = rsiValues[rsiValues.length - 1];
      if (rsi < 30) {
        buyScore += 30;
        reasons.push('RSI oversold');
      } else if (rsi > 70) {
        sellScore += 30;
        reasons.push('RSI overbought');
      }
    }

    const macdValues = MACD.calculate({
      values: history,
      fastPeriod: 12,
      slowPeriod: 26,
      signalPeriod: 9,
      SimpleMAOscillator: false,
      SimpleMASignal: false
    });
    if (macdValues.length > 1) {
      const current = macdValues[macdValues.length - 1];
      const prev = macdValues[macdValues.length - 2];
      if (current.histogram !== undefined && prev.histogram !== undefined) {
        if (current.histogram > 0 && prev.histogram <= 0) {
          buyScore += 35;
          reasons.push('MACD bullish crossover');
        } else if (current.histogram < 0 && prev.histogram >= 0) {
          sellScore += 35;
          reasons.push('MACD bearish crossover');
        }
      }
    }

    const bbValues = BollingerBands.calculate({
      period: 20,
      values: history,
      stdDev: 2
    });
    if (bbValues.length > 0) {
      const bb = bbValues[bbValues.length - 1];
      const price = history[history.length - 1];
      if (price < bb.lower) {
        buyScore += 25;
        reasons.push('Below Bollinger lower band');
      } else if (price > bb.upper) {
        sellScore += 25;
        reasons.push('Above Bollinger upper band');
      }
    }

    const shortTrend = (history[history.length - 1] - history[history.length - 6]) / history[history.length - 6] * 100;
    if (shortTrend > 1) {
      buyScore += 15;
      reasons.push('Short-term uptrend');
    } else if (shortTrend < -1) {
      sellScore += 15;
      reasons.push('Short-term downtrend');
    }

    if (buyScore > sellScore && buyScore >= 50) {
      return { signal: 'BUY', confidence: Math.min(95, buyScore), reason: reasons.join(', ') };
    } else if (sellScore > buyScore && sellScore >= 50) {
      return { signal: 'SELL', confidence: Math.min(95, sellScore), reason: reasons.join(', ') };
    }

    return { signal: null, confidence: 0, reason: 'No clear signal' };
  }, [priceHistory]);

  const executeTradeMutation = useMutation({
    mutationFn: async (trade: { symbol: string; type: 'BUY' | 'SELL'; volume: number }) => {
      if (!krakenAccountId) throw new Error('No Kraken account connected');
      return krakenApi.executeTrade({
        krakenAccountId,
        symbol: trade.symbol,
        type: trade.type,
        volume: trade.volume,
        orderType: 'market',
      });
    },
    onSuccess: (data, variables) => {
      const price = getPrice(variables.symbol)?.bid || 0;
      setTrades(prev => [...prev, {
        symbol: variables.symbol,
        type: variables.type,
        volume: variables.volume,
        entryPrice: price,
        timestamp: new Date(),
        status: 'executed',
      }]);
      setStats(prev => ({
        ...prev,
        totalTrades: prev.totalTrades + 1,
      }));
      toast({
        title: `Crypto ${variables.type} Executed`,
        description: `${variables.symbol}: ${variables.volume} @ $${price.toFixed(2)}`,
      });
      queryClient.invalidateQueries({ queryKey: ['kraken-balance'] });
      queryClient.invalidateQueries({ queryKey: ['kraken-trades'] });
    },
    onError: (error) => {
      toast({
        title: 'Trade Failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  useEffect(() => {
    if (!isEnabled || !krakenAccountId || balance <= 0) return;

    const interval = setInterval(() => {
      const modeConfig = CRYPTO_TRADING_MODES[mode];
      const now = Date.now();
      
      if (now - lastTradeRef.current < modeConfig.tradeIntervalMs) return;

      for (const symbol of modeConfig.symbols) {
        const analysis = analyzeSymbol(symbol);
        
        if (analysis.signal && analysis.confidence >= modeConfig.minConfidence) {
          setStats(prev => ({
            ...prev,
            lastSignal: { symbol, type: analysis.signal!, confidence: analysis.confidence },
          }));

          const tradeAmount = (balance * riskPercent) / 100;
          const price = getPrice(symbol)?.bid || 0;
          if (price > 0) {
            const volume = tradeAmount / price;
            
            executeTradeMutation.mutate({
              symbol,
              type: analysis.signal,
              volume: parseFloat(volume.toFixed(8)),
            });
            
            lastTradeRef.current = now;
            break;
          }
        }
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [isEnabled, krakenAccountId, balance, mode, riskPercent, analyzeSymbol, getPrice, executeTradeMutation]);

  const modeConfig = CRYPTO_TRADING_MODES[mode];

  return (
    <Card className="glass-card border-orange-500/20" data-testid="crypto-auto-trader">
      <CardHeader className="py-3 px-4 border-b border-orange-500/20">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm flex items-center gap-2">
            <Bot className="h-4 w-4 text-orange-400" />
            <span className="text-orange-400">Crypto AI Trader</span>
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setShowSettings(!showSettings)}
            >
              <Settings className="h-3.5 w-3.5" />
            </Button>
            <Switch
              checked={isEnabled}
              onCheckedChange={setIsEnabled}
              disabled={!krakenAccountId || balance <= 0}
              data-testid="crypto-ai-toggle"
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4 space-y-4">
        {!krakenAccountId ? (
          <div className="text-center py-4">
            <Lock className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Connect Kraken account to enable AI trading</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between p-3 rounded-xl bg-orange-500/10 border border-orange-500/20">
              <div className="flex items-center gap-2">
                <div className={`p-2 rounded-lg bg-secondary/50 ${modeConfig.color}`}>
                  {modeConfig.icon}
                </div>
                <div>
                  <p className="font-semibold text-sm">{modeConfig.name} Mode</p>
                  <p className="text-[10px] text-muted-foreground">{modeConfig.description}</p>
                </div>
              </div>
              <Badge 
                variant="outline" 
                className={isEnabled ? 'bg-green-500/20 text-green-400' : 'bg-muted text-muted-foreground'}
              >
                {isEnabled ? 'ACTIVE' : 'PAUSED'}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(CRYPTO_TRADING_MODES) as CryptoTradingMode[]).map((m) => {
                const config = CRYPTO_TRADING_MODES[m];
                return (
                  <Button
                    key={m}
                    variant={mode === m ? 'default' : 'outline'}
                    size="sm"
                    className={`h-auto py-2 flex flex-col items-start gap-0.5 ${mode === m ? 'bg-orange-500/20 border-orange-500/50 text-orange-400' : ''}`}
                    onClick={() => setMode(m)}
                  >
                    <div className="flex items-center gap-1.5">
                      {config.icon}
                      <span className="text-xs font-medium">{config.name}</span>
                    </div>
                  </Button>
                );
              })}
            </div>

            {showSettings && (
              <div className="space-y-3 p-3 rounded-lg bg-secondary/30">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs">Risk Per Trade</span>
                    <span className="text-xs font-mono text-orange-400">{riskPercent}%</span>
                  </div>
                  <Slider
                    value={[riskPercent]}
                    onValueChange={([v]) => setRiskPercent(v)}
                    min={0.5}
                    max={5}
                    step={0.5}
                    className="w-full"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <div className="text-center p-2 rounded-lg bg-secondary/30">
                <p className="text-lg font-bold font-mono">{stats.totalTrades}</p>
                <p className="text-[10px] text-muted-foreground">Trades</p>
              </div>
              <div className="text-center p-2 rounded-lg bg-secondary/30">
                <p className="text-lg font-bold font-mono">{stats.winRate}%</p>
                <p className="text-[10px] text-muted-foreground">Win Rate</p>
              </div>
              <div className={`text-center p-2 rounded-lg ${stats.totalPnL >= 0 ? 'bg-green-500/10' : 'bg-red-500/10'}`}>
                <p className={`text-lg font-bold font-mono ${stats.totalPnL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  ${stats.totalPnL.toFixed(2)}
                </p>
                <p className="text-[10px] text-muted-foreground">P/L</p>
              </div>
            </div>

            {stats.lastSignal && (
              <div className={`p-2 rounded-lg border ${
                stats.lastSignal.type === 'BUY' 
                  ? 'bg-green-500/10 border-green-500/30' 
                  : 'bg-red-500/10 border-red-500/30'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {stats.lastSignal.type === 'BUY' ? (
                      <TrendingUp className="h-4 w-4 text-green-400" />
                    ) : (
                      <TrendingDown className="h-4 w-4 text-red-400" />
                    )}
                    <span className="font-mono text-sm font-bold">{stats.lastSignal.symbol}</span>
                  </div>
                  <Badge variant="outline" className="text-[10px]">
                    {stats.lastSignal.confidence}% confidence
                  </Badge>
                </div>
              </div>
            )}

            {trades.length > 0 && (
              <div className="space-y-1">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Recent Trades</p>
                {trades.slice(-3).reverse().map((trade, i) => (
                  <div 
                    key={i}
                    className={`p-2 rounded text-xs flex items-center justify-between ${
                      trade.type === 'BUY' ? 'bg-green-500/10' : 'bg-red-500/10'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={trade.type === 'BUY' ? 'text-green-400' : 'text-red-400'}>
                        {trade.type}
                      </span>
                      <span className="font-mono">{trade.symbol}</span>
                    </div>
                    <span className="font-mono text-muted-foreground">
                      ${trade.entryPrice.toFixed(2)}
                    </span>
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
