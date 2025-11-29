import { useState, useEffect, useMemo, useRef } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine, Line, ComposedChart, Legend, Scatter, Cell, ReferenceArea, ReferenceDot } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Maximize2, TrendingUp, TrendingDown, Activity, CandlestickChart, Wifi, WifiOff, BarChart3, ArrowUpCircle, ArrowDownCircle } from "lucide-react";
import { useTradingData } from "@/hooks/useTradingData";
import { useQuery } from "@tanstack/react-query";
import { mt5Api } from "@/lib/api";
import { RSI, MACD, BollingerBands, SMA, EMA } from "technicalindicators";

export interface TradeMarker {
  time: number;
  price: number;
  type: 'BUY' | 'SELL';
  status: 'ENTRY' | 'EXIT' | 'PENDING';
  symbol: string;
}

interface ChartDataPoint {
  time: string;
  timestamp: number;
  price: number;
  open: number;
  high: number;
  low: number;
  close: number;
  pattern: string | null;
  rsi?: number;
  macd?: number;
  signal?: number;
  histogram?: number;
  bb_upper?: number;
  bb_middle?: number;
  bb_lower?: number;
  sma20?: number;
  ema9?: number;
  buyMarker?: number;
  sellMarker?: number;
  markerStatus?: 'ENTRY' | 'EXIT' | 'PENDING';
}

const SYMBOLS = [
  // Forex
  { value: 'EURUSD', label: 'EUR/USD', category: 'forex' },
  { value: 'GBPUSD', label: 'GBP/USD', category: 'forex' },
  { value: 'USDJPY', label: 'USD/JPY', category: 'forex' },
  { value: 'XAUUSD', label: 'XAU/USD', category: 'metal' },
  // Major Crypto
  { value: 'BTCUSD', label: 'BTC/USD', category: 'crypto' },
  { value: 'ETHUSD', label: 'ETH/USD', category: 'crypto' },
  { value: 'SOLUSD', label: 'SOL/USD', category: 'crypto' },
  { value: 'XRPUSD', label: 'XRP/USD', category: 'crypto' },
  { value: 'ADAUSD', label: 'ADA/USD', category: 'crypto' },
  { value: 'DOGEUSD', label: 'DOGE/USD', category: 'crypto' },
  { value: 'DOTUSD', label: 'DOT/USD', category: 'crypto' },
  { value: 'AVAXUSD', label: 'AVAX/USD', category: 'crypto' },
  { value: 'LINKUSD', label: 'LINK/USD', category: 'crypto' },
  { value: 'MATICUSD', label: 'MATIC/USD', category: 'crypto' },
];

const TIMEFRAMES = [
  { value: '1m', label: '1M' },
  { value: '5m', label: '5M' },
  { value: '15m', label: '15M' },
  { value: '1h', label: '1H' },
];

interface TradingChartProps {
  metaApiAccountId?: string | null;
  selectedSymbol?: string;
  tradeMarkers?: TradeMarker[];
}

export function TradingChart({ metaApiAccountId, selectedSymbol, tradeMarkers = [] }: TradingChartProps = {}) {
  const [symbolIndex, setSymbolIndex] = useState(0);
  const [timeframe, setTimeframe] = useState('1m');
  const [activeIndicator, setActiveIndicator] = useState<'rsi' | 'macd' | null>('rsi');
  const [isMounted, setIsMounted] = useState(false);
  const [showMarkers, setShowMarkers] = useState(true);
  const { getPrice, patterns, isConnected, hasReceivedData } = useTradingData();
  
  useEffect(() => {
    const timer = setTimeout(() => setIsMounted(true), 50);
    return () => clearTimeout(timer);
  }, []);
  
  const symbol = selectedSymbol || SYMBOLS[symbolIndex].value;
  const currentPrice = getPrice(symbol);

  // Fetch real candle data - 30s intervals to avoid rate limiting
  const { data: candleData } = useQuery({
    queryKey: ['candles', metaApiAccountId, symbol, timeframe],
    queryFn: () => metaApiAccountId 
      ? mt5Api.getCandles(metaApiAccountId, symbol, timeframe, 100) 
      : null,
    enabled: !!metaApiAccountId,
    refetchInterval: 30000, // 30s - sustainable for rate limits
    staleTime: 25000,
  });

  // Filter trade markers for current symbol
  const symbolMarkers = useMemo(() => {
    return tradeMarkers.filter(m => m.symbol === symbol);
  }, [tradeMarkers, symbol]);

  // Calculate technical indicators - NO DEMO DATA, only real MT5 data
  const chartData = useMemo<ChartDataPoint[]>(() => {
    if (!candleData || candleData.length === 0) {
      // Return empty array - no demo data, only real MT5 data
      return [];
    }

    const formattedData: ChartDataPoint[] = candleData.map((candle: any) => {
      const candleTime = new Date(candle.time).getTime();
      
      // Find matching trade markers for this candle
      const matchingMarker = symbolMarkers.find(m => {
        const timeDiff = Math.abs(m.time - candleTime);
        return timeDiff < 60000; // Within 1 minute
      });
      
      return {
        time: new Date(candle.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        timestamp: candleTime,
        price: (candle.open + candle.close) / 2,
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
        pattern: null,
        buyMarker: matchingMarker?.type === 'BUY' ? matchingMarker.price : undefined,
        sellMarker: matchingMarker?.type === 'SELL' ? matchingMarker.price : undefined,
        markerStatus: matchingMarker?.status,
      };
    });

    return calculateIndicators(formattedData);
  }, [candleData, symbol, symbolMarkers]);

  function calculateIndicators(data: ChartDataPoint[]): ChartDataPoint[] {
    if (data.length < 14) return data;

    const closes = data.map(d => d.close);
    
    // RSI (14 period)
    const rsiValues = RSI.calculate({ period: 14, values: closes });
    
    // MACD
    const macdValues = MACD.calculate({
      values: closes,
      fastPeriod: 12,
      slowPeriod: 26,
      signalPeriod: 9,
      SimpleMAOscillator: false,
      SimpleMASignal: false
    });

    // Bollinger Bands
    const bbValues = BollingerBands.calculate({
      period: 20,
      values: closes,
      stdDev: 2
    });

    // SMA 20
    const smaValues = SMA.calculate({ period: 20, values: closes });
    
    // EMA 9
    const emaValues = EMA.calculate({ period: 9, values: closes });

    // Map indicators to data points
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

  // Update with live prices
  useEffect(() => {
    if (currentPrice && chartData.length > 0) {
      // Live price updates are handled via WebSocket, data refreshes via query
    }
  }, [currentPrice, chartData]);

  const lastPoint = chartData[chartData.length - 1];
  const previousPoint = chartData[chartData.length - 2];
  const priceChange = lastPoint && previousPoint ? lastPoint.close - previousPoint.close : 0;
  const priceChangePercent = previousPoint?.close ? ((priceChange / previousPoint.close) * 100) : 0;
  const isPositive = priceChange >= 0;

  const currentRSI = lastPoint?.rsi;
  const isOverbought = currentRSI && currentRSI > 70;
  const isOversold = currentRSI && currentRSI < 30;
  
  const isStreamingData = isConnected && hasReceivedData;
  const hasRealData = !!metaApiAccountId && candleData && candleData.length > 0;

  const cycleSymbol = () => setSymbolIndex((prev) => (prev + 1) % SYMBOLS.length);
  const displayLabel = SYMBOLS.find(s => s.value === symbol)?.label || symbol;
  const hasGlobalSymbol = !!selectedSymbol;

  return (
    <Card className="glass-panel h-full flex flex-col overflow-hidden" data-testid="trading-chart">
      {/* Row 1: Header with controls */}
      <div className="flex items-center justify-between px-3 md:px-4 py-2 border-b border-border shrink-0">
        {/* Left: Symbol & Status */}
        <div className="flex items-center gap-2">
          {hasGlobalSymbol ? (
            <span className="text-sm md:text-base font-mono font-semibold text-foreground">{displayLabel}</span>
          ) : (
            <Button 
              variant="ghost" 
              onClick={cycleSymbol}
              className="text-sm md:text-base font-mono font-semibold text-foreground h-9 px-2 hover:bg-muted"
              data-testid="symbol-selector"
            >
              {displayLabel}
            </Button>
          )}
          {hasRealData ? (
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" title="Live MT5 Data" />
          ) : metaApiAccountId ? (
            <span className="w-2 h-2 rounded-full bg-yellow-500 animate-pulse" title="Loading..." />
          ) : (
            <span className="w-2 h-2 rounded-full bg-muted-foreground/30" title="Not Connected" />
          )}
        </div>

        {/* Right: Timeframes & Indicators */}
        <div className="flex items-center gap-1">
          <Tabs value={timeframe} onValueChange={setTimeframe} className="w-auto">
            <TabsList className="bg-muted h-8 p-0.5">
              {TIMEFRAMES.map(tf => (
                <TabsTrigger 
                  key={tf.value} 
                  value={tf.value} 
                  className="text-[10px] px-2 h-7 min-w-[32px] data-[state=active]:bg-background data-[state=active]:text-foreground"
                >
                  {tf.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="hidden md:flex items-center gap-0.5 ml-1">
            <Button
              size="sm"
              variant="ghost"
              className={`h-8 text-[10px] px-2 ${activeIndicator === 'rsi' ? 'bg-muted text-foreground' : 'text-muted-foreground'}`}
              onClick={() => setActiveIndicator(activeIndicator === 'rsi' ? null : 'rsi')}
            >
              RSI
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className={`h-8 text-[10px] px-2 ${activeIndicator === 'macd' ? 'bg-muted text-foreground' : 'text-muted-foreground'}`}
              onClick={() => setActiveIndicator(activeIndicator === 'macd' ? null : 'macd')}
            >
              MACD
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className={`h-8 text-[10px] px-2 ${showMarkers ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/50' : 'text-muted-foreground'}`}
              onClick={() => setShowMarkers(!showMarkers)}
              data-testid="toggle-markers"
            >
              <Activity className="h-3 w-3 mr-1" />
              Trades
            </Button>
          </div>
        </div>
      </div>

      {/* Row 2: Price Bar */}
      <div className="flex items-center justify-between px-3 md:px-4 py-1.5 bg-muted/30 border-b border-border/50 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-base md:text-lg font-bold font-mono text-foreground" data-testid="current-price">
            {lastPoint?.close.toFixed(symbol === 'USDJPY' ? 3 : symbol === 'XAUUSD' ? 2 : 5)}
          </span>
          <span className={`flex items-center gap-1 text-xs font-medium ${isPositive ? 'text-primary' : 'text-destructive'}`}>
            {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            {isPositive ? '+' : ''}{priceChange.toFixed(symbol === 'XAUUSD' ? 2 : 4)} ({priceChangePercent.toFixed(2)}%)
          </span>
        </div>
        {currentRSI && (
          <span className={`text-[10px] font-medium ${isOverbought ? 'text-destructive' : isOversold ? 'text-primary' : 'text-muted-foreground'}`}>
            RSI {currentRSI.toFixed(0)} {isOverbought ? '• OB' : isOversold ? '• OS' : ''}
          </span>
        )}
      </div>
      
      {/* Row 3: Chart Canvas */}
      <div className="flex-1 min-h-[200px]">
        {!isMounted ? (
          <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
            Initializing chart...
          </div>
        ) : chartData.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-2">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <span className="text-sm">{metaApiAccountId ? 'Loading live data...' : 'Connect MT5 to view charts'}</span>
          </div>
        ) : (
        <ResponsiveContainer width="100%" height="100%" minHeight={200}>
          <ComposedChart data={chartData} margin={{ top: 8, right: 40, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="bbFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--accent))" stopOpacity={0.1}/>
                  <stop offset="100%" stopColor="hsl(var(--accent))" stopOpacity={0.05}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis 
                dataKey="time" 
                stroke="rgba(255,255,255,0.2)" 
                fontSize={10}
                tickLine={false}
                axisLine={false}
              />
              <YAxis 
                domain={['auto', 'auto']} 
                orientation="right"
                stroke="rgba(255,255,255,0.2)"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                tickFormatter={(val) => val.toFixed(symbol === 'USDJPY' ? 2 : symbol === 'XAUUSD' ? 1 : 4)}
              />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: 'rgba(0,0,0,0.9)', 
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '8px',
                  color: '#fff',
                  padding: '8px 12px'
                }}
                labelStyle={{ color: 'rgba(255,255,255,0.5)', fontSize: 10 }}
                formatter={(value: number, name: string) => {
                  const labels: Record<string, string> = {
                    close: 'Price',
                    bb_upper: 'BB Upper',
                    bb_middle: 'BB Middle',
                    bb_lower: 'BB Lower',
                    sma20: 'SMA(20)',
                    ema9: 'EMA(9)'
                  };
                  return [value?.toFixed(5), labels[name] || name];
                }}
              />
              
              {/* Bollinger Bands */}
              <Area
                type="monotone"
                dataKey="bb_upper"
                stroke="rgba(139, 92, 246, 0.5)"
                fill="none"
                strokeDasharray="3 3"
                dot={false}
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="bb_lower"
                stroke="rgba(139, 92, 246, 0.5)"
                fill="url(#bbFill)"
                strokeDasharray="3 3"
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="bb_middle"
                stroke="rgba(139, 92, 246, 0.7)"
                dot={false}
                strokeWidth={1}
                isAnimationActive={false}
              />

              {/* Moving Averages */}
              <Line
                type="monotone"
                dataKey="sma20"
                stroke="rgba(255, 165, 0, 0.7)"
                dot={false}
                strokeWidth={1}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="ema9"
                stroke="rgba(0, 191, 255, 0.7)"
                dot={false}
                strokeWidth={1}
                isAnimationActive={false}
              />
              
              {/* Price Line */}
              <Area 
                type="monotone" 
                dataKey="close" 
                stroke="hsl(var(--primary))" 
                strokeWidth={2}
                fillOpacity={1} 
                fill="url(#colorPrice)" 
                isAnimationActive={false}
              />

              {/* Trade Markers - Buy Entries (Green arrows up) */}
              {showMarkers && (
                <Scatter
                  dataKey="buyMarker"
                  fill="#22c55e"
                  shape={(props: any) => {
                    const { cx, cy, payload } = props;
                    if (payload?.buyMarker === undefined || cx === undefined || cy === undefined) return <g />;
                    const isPending = payload?.markerStatus === 'PENDING';
                    return (
                      <g>
                        <polygon
                          points={`${cx},${cy - 10} ${cx - 6},${cy + 2} ${cx + 6},${cy + 2}`}
                          fill={isPending ? "rgba(34, 197, 94, 0.4)" : "#22c55e"}
                          stroke={isPending ? "rgba(34, 197, 94, 0.6)" : "#16a34a"}
                          strokeWidth={isPending ? 1 : 2}
                          strokeDasharray={isPending ? "3 2" : "0"}
                        />
                        <circle
                          cx={cx}
                          cy={cy}
                          r={3}
                          fill="#22c55e"
                          stroke="#fff"
                          strokeWidth={1}
                        />
                      </g>
                    );
                  }}
                  isAnimationActive={false}
                />
              )}

              {/* Trade Markers - Sell Entries (Red arrows down) */}
              {showMarkers && (
                <Scatter
                  dataKey="sellMarker"
                  fill="#ef4444"
                  shape={(props: any) => {
                    const { cx, cy, payload } = props;
                    if (payload?.sellMarker === undefined || cx === undefined || cy === undefined) return <g />;
                    const isPending = payload?.markerStatus === 'PENDING';
                    return (
                      <g>
                        <polygon
                          points={`${cx},${cy + 10} ${cx - 6},${cy - 2} ${cx + 6},${cy - 2}`}
                          fill={isPending ? "rgba(239, 68, 68, 0.4)" : "#ef4444"}
                          stroke={isPending ? "rgba(239, 68, 68, 0.6)" : "#dc2626"}
                          strokeWidth={isPending ? 1 : 2}
                          strokeDasharray={isPending ? "3 2" : "0"}
                        />
                        <circle
                          cx={cx}
                          cy={cy}
                          r={3}
                          fill="#ef4444"
                          stroke="#fff"
                          strokeWidth={1}
                        />
                      </g>
                    );
                  }}
                  isAnimationActive={false}
                />
              )}

              {/* Active Position Reference Lines */}
              {showMarkers && symbolMarkers.filter(m => m.status === 'ENTRY').slice(-3).map((marker, idx) => (
                <ReferenceLine
                  key={`ref-${marker.time}-${idx}`}
                  y={marker.price}
                  stroke={marker.type === 'BUY' ? 'rgba(34, 197, 94, 0.6)' : 'rgba(239, 68, 68, 0.6)'}
                  strokeDasharray="5 5"
                  strokeWidth={1}
                  label={{
                    value: `${marker.type} @ ${marker.price.toFixed(5)}`,
                    position: 'insideRight',
                    fill: marker.type === 'BUY' ? '#22c55e' : '#ef4444',
                    fontSize: 9,
                  }}
                />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Indicator Panel */}
      {activeIndicator && (
        <div className="h-24 min-h-[96px] border-t border-white/5 shrink-0">
          <ResponsiveContainer width="100%" height="100%" minHeight={96}>
              {activeIndicator === 'rsi' ? (
                <AreaChart data={chartData} margin={{ top: 5, right: 50, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" vertical={false} />
                  <XAxis dataKey="time" hide />
                  <YAxis 
                    domain={[0, 100]} 
                    orientation="right"
                    stroke="rgba(255,255,255,0.2)"
                    fontSize={9}
                    tickLine={false}
                    axisLine={false}
                    ticks={[30, 50, 70]}
                  />
                  <ReferenceLine y={70} stroke="rgba(239, 68, 68, 0.5)" strokeDasharray="3 3" />
                  <ReferenceLine y={30} stroke="rgba(34, 197, 94, 0.5)" strokeDasharray="3 3" />
                  <Area
                    type="monotone"
                    dataKey="rsi"
                    stroke="hsl(var(--accent))"
                    fill="hsl(var(--accent))"
                    fillOpacity={0.2}
                    strokeWidth={1.5}
                    isAnimationActive={false}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: 'rgba(0,0,0,0.9)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px' }}
                    formatter={(value: number) => [value?.toFixed(1), 'RSI']}
                  />
                </AreaChart>
              ) : (
                <ComposedChart data={chartData} margin={{ top: 5, right: 50, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" vertical={false} />
                  <XAxis dataKey="time" hide />
                  <YAxis 
                    orientation="right"
                    stroke="rgba(255,255,255,0.2)"
                    fontSize={9}
                    tickLine={false}
                    axisLine={false}
                  />
                  <ReferenceLine y={0} stroke="rgba(255,255,255,0.2)" />
                  <Bar
                    dataKey="histogram"
                    fill="hsl(var(--primary))"
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="macd"
                    stroke="hsl(var(--accent))"
                    dot={false}
                    strokeWidth={1.5}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="signal"
                    stroke="rgba(255, 165, 0, 0.8)"
                    dot={false}
                    strokeWidth={1.5}
                    isAnimationActive={false}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: 'rgba(0,0,0,0.9)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px' }}
                    formatter={(value: number, name: string) => [value?.toFixed(5), name.toUpperCase()]}
                  />
                </ComposedChart>
              )}
            </ResponsiveContainer>
          </div>
        )}

        {/* Indicator Legend - Hidden on mobile */}
        <div className="hidden md:flex px-3 py-1.5 border-t border-border/50 items-center justify-between text-[9px] shrink-0 bg-white/[0.01]">
          <div className="flex items-center gap-3 text-white/40">
            <span className="flex items-center gap-1">
              <div className="w-1.5 h-1.5 rounded-full bg-primary" />
              Price
            </span>
            <span className="flex items-center gap-1">
              <div className="w-1.5 h-1.5 rounded-full bg-purple-500" />
              BB
            </span>
            {showMarkers && symbolMarkers.length > 0 && (
              <>
                <span className="flex items-center gap-1">
                  <ArrowUpCircle className="w-3 h-3 text-green-500" />
                  Buy ({symbolMarkers.filter(m => m.type === 'BUY').length})
                </span>
                <span className="flex items-center gap-1">
                  <ArrowDownCircle className="w-3 h-3 text-red-500" />
                  Sell ({symbolMarkers.filter(m => m.type === 'SELL').length})
                </span>
              </>
            )}
            <span className="flex items-center gap-1">
              <div className="w-1.5 h-1.5 rounded-full bg-orange-500" />
              SMA
            </span>
            <span className="flex items-center gap-1">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-500" />
              EMA
            </span>
          </div>
          <div className="text-white/30">
            {hasRealData ? 'Live MT5' : metaApiAccountId ? 'Connecting...' : 'Not Connected'}
          </div>
        </div>
    </Card>
  );
}
