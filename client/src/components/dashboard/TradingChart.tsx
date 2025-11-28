import { useState, useEffect, useMemo } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine, Line, ComposedChart, Legend } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Maximize2, TrendingUp, TrendingDown, Activity, CandlestickChart, Wifi, WifiOff, BarChart3 } from "lucide-react";
import { useTradingData } from "@/hooks/useTradingData";
import { useQuery } from "@tanstack/react-query";
import { mt5Api } from "@/lib/api";
import { RSI, MACD, BollingerBands, SMA, EMA } from "technicalindicators";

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
}

const SYMBOLS = [
  { value: 'EURUSD', label: 'EUR/USD' },
  { value: 'GBPUSD', label: 'GBP/USD' },
  { value: 'USDJPY', label: 'USD/JPY' },
  { value: 'XAUUSD', label: 'XAU/USD' },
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
}

export function TradingChart({ metaApiAccountId, selectedSymbol }: TradingChartProps = {}) {
  const [symbolIndex, setSymbolIndex] = useState(0);
  const [timeframe, setTimeframe] = useState('1m');
  const [activeIndicator, setActiveIndicator] = useState<'rsi' | 'macd' | null>('rsi');
  const { getPrice, patterns, isConnected, hasReceivedData } = useTradingData();
  
  const symbol = selectedSymbol || SYMBOLS[symbolIndex].value;
  const currentPrice = getPrice(symbol);

  // Fetch real candle data when connected
  const { data: candleData } = useQuery({
    queryKey: ['candles', metaApiAccountId, symbol, timeframe],
    queryFn: () => metaApiAccountId 
      ? mt5Api.getCandles(metaApiAccountId, symbol, timeframe, 100) 
      : null,
    enabled: !!metaApiAccountId,
    refetchInterval: 2000, // Refresh every 2 seconds for live chart updates
    staleTime: 0,
  });

  // Calculate technical indicators
  const chartData = useMemo<ChartDataPoint[]>(() => {
    if (!candleData || candleData.length === 0) {
      // Generate demo data if no real data
      const basePrice = symbol === 'XAUUSD' ? 2040 : symbol === 'USDJPY' ? 149.5 : 1.1;
      const volatility = symbol === 'XAUUSD' ? 5 : symbol === 'USDJPY' ? 0.5 : 0.001;
      
      const demoData: ChartDataPoint[] = [];
      let price = basePrice;
      
      for (let i = 0; i < 50; i++) {
        const change = (Math.random() - 0.45) * volatility;
        price += change;
        const open = price - (Math.random() * volatility * 0.5);
        const close = price;
        const high = Math.max(open, close) + (Math.random() * volatility * 0.3);
        const low = Math.min(open, close) - (Math.random() * volatility * 0.3);
        
        demoData.push({
          time: new Date(Date.now() - (50 - i) * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          timestamp: Date.now() - (50 - i) * 60000,
          price: (open + close) / 2,
          open, high, low, close,
          pattern: null
        });
      }
      
      return calculateIndicators(demoData);
    }

    const formattedData: ChartDataPoint[] = candleData.map((candle: any) => ({
      time: new Date(candle.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      timestamp: new Date(candle.time).getTime(),
      price: (candle.open + candle.close) / 2,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
      pattern: null
    }));

    return calculateIndicators(formattedData);
  }, [candleData, symbol]);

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
    <Card className="glass-panel h-full flex flex-col" data-testid="trading-chart">
      <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 border-b border-border shrink-0 px-3 md:px-6">
        <div className="flex items-center gap-2 md:gap-4">
          {/* Show symbol display - clickable only if no global symbol provided */}
          {hasGlobalSymbol ? (
            <div className="text-base md:text-xl font-mono text-white flex items-center gap-2">
              <Activity className="h-4 w-4 md:h-5 md:w-5 text-primary" />
              {displayLabel}
            </div>
          ) : (
            <Button 
              variant="ghost" 
              onClick={cycleSymbol}
              className="text-base md:text-xl font-mono text-white flex items-center gap-2 hover:bg-white/5 h-11"
              data-testid="symbol-selector"
            >
              <Activity className="h-4 w-4 md:h-5 md:w-5" />
              {displayLabel}
            </Button>
          )}
          <div className="flex items-center gap-2">
            {hasRealData ? (
              <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 text-[10px] md:text-xs">
                <Wifi className="h-3 w-3 mr-1" />
                <span className="hidden md:inline">LIVE</span>
              </Badge>
            ) : isStreamingData ? (
              <Badge variant="outline" className="bg-white/5 text-white/70 border-white/20 text-[10px] md:text-xs">
                <Wifi className="h-3 w-3 mr-1" />
                <span className="hidden md:inline">STREAMING</span>
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-white/5 text-white/50 border-white/10 text-[10px] md:text-xs">
                <WifiOff className="h-3 w-3 mr-1" />
                <span className="hidden md:inline">DEMO</span>
              </Badge>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 md:gap-2">
          {/* Indicator toggles - 44px touch targets on mobile */}
          <div className="flex items-center gap-1 mr-1 md:mr-2">
            <Button
              size="sm"
              variant={activeIndicator === 'rsi' ? 'default' : 'ghost'}
              className={`h-11 md:h-8 text-xs px-3 md:px-3 min-w-[44px] ${activeIndicator === 'rsi' ? 'bg-white text-black' : 'text-white/70 hover:text-white'}`}
              onClick={() => setActiveIndicator(activeIndicator === 'rsi' ? null : 'rsi')}
            >
              RSI
            </Button>
            <Button
              size="sm"
              variant={activeIndicator === 'macd' ? 'default' : 'ghost'}
              className={`h-11 md:h-8 text-xs px-3 md:px-3 min-w-[44px] ${activeIndicator === 'macd' ? 'bg-white text-black' : 'text-white/70 hover:text-white'}`}
              onClick={() => setActiveIndicator(activeIndicator === 'macd' ? null : 'macd')}
            >
              MACD
            </Button>
          </div>
          
          <Tabs value={timeframe} onValueChange={setTimeframe} className="w-auto">
            <TabsList className="bg-white/5 border border-white/10 h-12 md:h-8">
              {TIMEFRAMES.map(tf => (
                <TabsTrigger 
                  key={tf.value} 
                  value={tf.value} 
                  className="text-[10px] md:text-xs px-3 md:px-3 min-w-[44px] h-11 md:h-7 data-[state=active]:bg-white data-[state=active]:text-black"
                >
                  {tf.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
      </CardHeader>
      
      <CardContent className="p-0 flex-1 flex flex-col min-h-0 relative">
        {/* Main Price Chart with Bollinger Bands */}
        <div className="flex-1 min-h-0 relative">
          {/* Price Info - positioned inside chart area */}
          <div className="absolute top-2 left-3 z-10 pointer-events-none">
            <div className="text-lg md:text-xl font-bold font-mono tracking-tight text-white" data-testid="current-price">
              {lastPoint?.close.toFixed(symbol === 'USDJPY' ? 3 : symbol === 'XAUUSD' ? 2 : 5)}
            </div>
            <div className={`flex items-center gap-1 text-xs font-medium ${isPositive ? 'text-primary' : 'text-destructive'}`}>
              {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
              {isPositive ? '+' : ''}{priceChange.toFixed(symbol === 'XAUUSD' ? 2 : 5)} ({priceChangePercent.toFixed(2)}%)
            </div>
            {currentRSI && (
              <div className={`text-[10px] mt-0.5 ${isOverbought ? 'text-destructive' : isOversold ? 'text-primary' : 'text-muted-foreground'}`}>
                RSI: {currentRSI.toFixed(1)} {isOverbought ? '(OB)' : isOversold ? '(OS)' : ''}
              </div>
            )}
          </div>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 50, right: 45, left: 0, bottom: 0 }}>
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
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Indicator Panel */}
        {activeIndicator && (
          <div className="h-24 border-t border-white/5 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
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

        {/* Indicator Legend */}
        <div className="px-4 py-2 border-t border-white/5 flex items-center justify-between text-[10px] shrink-0">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <div className="w-2 h-2 rounded-full bg-primary" />
              Price
            </span>
            <span className="flex items-center gap-1">
              <div className="w-2 h-2 rounded-full bg-purple-500" />
              Bollinger Bands
            </span>
            <span className="flex items-center gap-1">
              <div className="w-2 h-2 rounded-full bg-orange-500" />
              SMA(20)
            </span>
            <span className="flex items-center gap-1">
              <div className="w-2 h-2 rounded-full bg-cyan-500" />
              EMA(9)
            </span>
          </div>
          <div className="text-muted-foreground">
            {hasRealData ? 'Real-time MetaTrader 5 data' : 'Demo data - Connect MT5 for live feed'}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
