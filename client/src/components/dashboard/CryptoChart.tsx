import { useState, useEffect, useMemo, useRef } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine, Line, ComposedChart, Bar } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Maximize2, TrendingUp, TrendingDown, Activity, Wifi, WifiOff, Bitcoin, Zap } from "lucide-react";
import { useTradingData } from "@/hooks/useTradingData";
import { RSI, MACD, BollingerBands, SMA, EMA } from "technicalindicators";

interface ChartDataPoint {
  time: string;
  timestamp: number;
  price: number;
  open: number;
  high: number;
  low: number;
  close: number;
  rsi?: number;
  macd?: number;
  signal?: number;
  histogram?: number;
  bb_upper?: number;
  bb_middle?: number;
  bb_lower?: number;
  sma20?: number;
  ema9?: number;
}

const CRYPTO_SYMBOLS = [
  { value: 'BTCUSD', label: 'BTC/USD', icon: '₿' },
  { value: 'ETHUSD', label: 'ETH/USD', icon: 'Ξ' },
  { value: 'SOLUSD', label: 'SOL/USD', icon: '◎' },
  { value: 'XRPUSD', label: 'XRP/USD', icon: '✕' },
  { value: 'ADAUSD', label: 'ADA/USD', icon: '₳' },
  { value: 'DOGEUSD', label: 'DOGE/USD', icon: 'Ð' },
  { value: 'DOTUSD', label: 'DOT/USD', icon: '●' },
  { value: 'AVAXUSD', label: 'AVAX/USD', icon: '▲' },
  { value: 'LINKUSD', label: 'LINK/USD', icon: '⬡' },
  { value: 'LTCUSD', label: 'LTC/USD', icon: 'Ł' },
  { value: 'BCHUSD', label: 'BCH/USD', icon: '฿' },
  { value: 'ATOMUSD', label: 'ATOM/USD', icon: '⚛' },
  { value: 'XLMUSD', label: 'XLM/USD', icon: '✦' },
];

interface CryptoChartProps {
  selectedSymbol: string;
  onSymbolChange?: (symbol: string) => void;
}

export function CryptoChart({ selectedSymbol, onSymbolChange }: CryptoChartProps) {
  const [activeIndicator, setActiveIndicator] = useState<'rsi' | 'macd' | null>('rsi');
  const [isMounted, setIsMounted] = useState(false);
  const [priceHistory, setPriceHistory] = useState<ChartDataPoint[]>([]);
  const lastPriceRef = useRef<number | null>(null);
  const { getPrice, isConnected, hasReceivedData } = useTradingData();
  
  useEffect(() => {
    const timer = setTimeout(() => setIsMounted(true), 50);
    return () => clearTimeout(timer);
  }, []);
  
  const symbol = selectedSymbol;
  const currentPrice = getPrice(symbol);
  const symbolData = CRYPTO_SYMBOLS.find(s => s.value === symbol);

  useEffect(() => {
    if (currentPrice?.bid && currentPrice.bid !== lastPriceRef.current) {
      lastPriceRef.current = currentPrice.bid;
      const now = new Date();
      const newPoint: ChartDataPoint = {
        time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        timestamp: now.getTime(),
        price: currentPrice.bid,
        open: currentPrice.bid,
        high: currentPrice.bid,
        low: currentPrice.bid,
        close: currentPrice.bid,
      };
      
      setPriceHistory(prev => {
        const updated = [...prev, newPoint];
        if (updated.length > 100) {
          return updated.slice(-100);
        }
        return updated;
      });
    }
  }, [currentPrice?.bid]);

  useEffect(() => {
    setPriceHistory([]);
    lastPriceRef.current = null;
  }, [symbol]);

  const chartData = useMemo<ChartDataPoint[]>(() => {
    if (priceHistory.length < 2) {
      return priceHistory;
    }
    return calculateIndicators(priceHistory);
  }, [priceHistory]);

  function calculateIndicators(data: ChartDataPoint[]): ChartDataPoint[] {
    if (data.length < 14) return data;

    const closes = data.map(d => d.close);
    
    const rsiValues = RSI.calculate({ period: 14, values: closes });
    
    const macdValues = MACD.calculate({
      values: closes,
      fastPeriod: 12,
      slowPeriod: 26,
      signalPeriod: 9,
      SimpleMAOscillator: false,
      SimpleMASignal: false
    });

    const bbValues = BollingerBands.calculate({
      period: 20,
      values: closes,
      stdDev: 2
    });

    const smaValues = SMA.calculate({ period: 20, values: closes });
    const emaValues = EMA.calculate({ period: 9, values: closes });

    return data.map((point, index) => {
      const rsiIndex = index - (data.length - rsiValues.length);
      const macdIndex = index - (data.length - macdValues.length);
      const bbIndex = index - (data.length - bbValues.length);
      const smaIndex = index - (data.length - smaValues.length);
      const emaIndex = index - (data.length - emaValues.length);

      return {
        ...point,
        rsi: rsiIndex >= 0 ? rsiValues[rsiIndex] : undefined,
        macd: macdIndex >= 0 ? macdValues[macdIndex]?.MACD : undefined,
        signal: macdIndex >= 0 ? macdValues[macdIndex]?.signal : undefined,
        histogram: macdIndex >= 0 ? macdValues[macdIndex]?.histogram : undefined,
        bb_upper: bbIndex >= 0 ? bbValues[bbIndex]?.upper : undefined,
        bb_middle: bbIndex >= 0 ? bbValues[bbIndex]?.middle : undefined,
        bb_lower: bbIndex >= 0 ? bbValues[bbIndex]?.lower : undefined,
        sma20: smaIndex >= 0 ? smaValues[smaIndex] : undefined,
        ema9: emaIndex >= 0 ? emaValues[emaIndex] : undefined,
      };
    });
  }

  const isStreamingData = isConnected && hasReceivedData;
  const hasData = chartData.length > 0;
  const priceChange = chartData.length >= 2 
    ? chartData[chartData.length - 1].close - chartData[0].close 
    : 0;
  const priceChangePercent = chartData.length >= 2 && chartData[0].close > 0
    ? (priceChange / chartData[0].close) * 100
    : 0;

  const displayLabel = symbolData?.label || symbol;

  return (
    <Card className="glass-card flex flex-col h-full" data-testid="crypto-chart-card">
      <CardHeader className="py-3 px-4 border-b border-border/50">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center h-8 px-3">
              <Bitcoin className="h-4 w-4 mr-2 text-orange-400" />
              <span className="font-mono font-bold text-orange-400">{displayLabel}</span>
            </div>
            
            {currentPrice && (
              <div className="flex items-center gap-2">
                <span className="font-mono text-lg font-bold">
                  ${currentPrice.bid?.toFixed(symbol.includes('SHIB') ? 8 : 2)}
                </span>
                {priceChange !== 0 && (
                  <Badge 
                    variant="outline" 
                    className={priceChange >= 0 
                      ? 'bg-green-500/20 text-green-400 border-green-500/30' 
                      : 'bg-red-500/20 text-red-400 border-red-500/30'
                    }
                  >
                    {priceChange >= 0 ? '+' : ''}{priceChangePercent.toFixed(2)}%
                  </Badge>
                )}
              </div>
            )}
          </div>
          
          <div className="flex items-center gap-2">
            <Badge 
              variant="outline" 
              className={isStreamingData 
                ? 'bg-orange-500/20 text-orange-400 border-orange-500/30' 
                : 'bg-muted text-muted-foreground'
              }
            >
              {isStreamingData ? (
                <>
                  <Zap className="h-3 w-3 mr-1" />
                  KRAKEN LIVE
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3 mr-1" />
                  OFFLINE
                </>
              )}
            </Badge>
            
            <Tabs value={activeIndicator || 'none'} onValueChange={(v) => setActiveIndicator(v === 'none' ? null : v as 'rsi' | 'macd')}>
              <TabsList className="h-7 bg-secondary/50">
                <TabsTrigger value="rsi" className="text-xs h-6 px-2">RSI</TabsTrigger>
                <TabsTrigger value="macd" className="text-xs h-6 px-2">MACD</TabsTrigger>
                <TabsTrigger value="none" className="text-xs h-6 px-2">None</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="flex-1 p-2 min-h-0">
        {!hasData ? (
          <div className="h-full flex flex-col items-center justify-center text-muted-foreground">
            <Bitcoin className="h-12 w-12 mb-4 text-orange-400/50 animate-pulse" />
            <p className="text-sm font-medium">Waiting for Kraken price data...</p>
            <p className="text-xs opacity-70 mt-1">Live crypto prices streaming 24/7</p>
          </div>
        ) : (
          <div className="h-full flex flex-col gap-2">
            <div className={activeIndicator ? 'h-[70%]' : 'h-full'}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 5 }}>
                  <defs>
                    <linearGradient id="cryptoPriceGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f97316" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#f97316" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                  <XAxis 
                    dataKey="time" 
                    stroke="hsl(var(--muted-foreground))" 
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis 
                    stroke="hsl(var(--muted-foreground))" 
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    domain={['auto', 'auto']}
                    tickFormatter={(value) => `$${value.toLocaleString()}`}
                    width={70}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    labelStyle={{ color: 'hsl(var(--foreground))' }}
                    formatter={(value: number, name: string) => {
                      if (name === 'price') return [`$${value.toLocaleString()}`, 'Price'];
                      if (name === 'bb_upper') return [`$${value.toFixed(2)}`, 'BB Upper'];
                      if (name === 'bb_lower') return [`$${value.toFixed(2)}`, 'BB Lower'];
                      if (name === 'sma20') return [`$${value.toFixed(2)}`, 'SMA 20'];
                      if (name === 'ema9') return [`$${value.toFixed(2)}`, 'EMA 9'];
                      return [value, name];
                    }}
                  />
                  
                  {chartData.some(d => d.bb_upper) && (
                    <>
                      <Line type="monotone" dataKey="bb_upper" stroke="#6366f1" strokeWidth={1} dot={false} strokeDasharray="3 3" />
                      <Line type="monotone" dataKey="bb_lower" stroke="#6366f1" strokeWidth={1} dot={false} strokeDasharray="3 3" />
                    </>
                  )}
                  
                  {chartData.some(d => d.sma20) && (
                    <Line type="monotone" dataKey="sma20" stroke="#8b5cf6" strokeWidth={1} dot={false} />
                  )}
                  {chartData.some(d => d.ema9) && (
                    <Line type="monotone" dataKey="ema9" stroke="#22c55e" strokeWidth={1} dot={false} />
                  )}
                  
                  <Area
                    type="monotone"
                    dataKey="price"
                    stroke="#f97316"
                    strokeWidth={2}
                    fill="url(#cryptoPriceGradient)"
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            
            {activeIndicator === 'rsi' && chartData.some(d => d.rsi !== undefined) && (
              <div className="h-[30%] border-t border-border/50 pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 5 }}>
                    <defs>
                      <linearGradient id="cryptoRsiGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f97316" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#f97316" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                    <XAxis dataKey="time" stroke="hsl(var(--muted-foreground))" fontSize={9} hide />
                    <YAxis 
                      stroke="hsl(var(--muted-foreground))" 
                      fontSize={9} 
                      domain={[0, 100]}
                      ticks={[30, 50, 70]}
                      width={30}
                    />
                    <ReferenceLine y={70} stroke="#ef4444" strokeDasharray="3 3" strokeOpacity={0.5} />
                    <ReferenceLine y={30} stroke="#22c55e" strokeDasharray="3 3" strokeOpacity={0.5} />
                    <Area
                      type="monotone"
                      dataKey="rsi"
                      stroke="#f97316"
                      strokeWidth={1.5}
                      fill="url(#cryptoRsiGradient)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
            
            {activeIndicator === 'macd' && chartData.some(d => d.macd !== undefined) && (
              <div className="h-[30%] border-t border-border/50 pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                    <XAxis dataKey="time" stroke="hsl(var(--muted-foreground))" fontSize={9} hide />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={9} width={40} />
                    <Bar dataKey="histogram" fill="#f97316" opacity={0.5} />
                    <Line type="monotone" dataKey="macd" stroke="#3b82f6" strokeWidth={1.5} dot={false} />
                    <Line type="monotone" dataKey="signal" stroke="#ef4444" strokeWidth={1.5} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
