import { useState, useEffect, useMemo } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Maximize2, TrendingUp, TrendingDown, Activity, CandlestickChart, Wifi, WifiOff } from "lucide-react";
import { useTradingData } from "@/hooks/useTradingData";

interface ChartDataPoint {
  time: string;
  price: number;
  pattern: string | null;
}

const SYMBOLS = [
  { value: 'EURUSD', label: 'EUR/USD' },
  { value: 'GBPUSD', label: 'GBP/USD' },
  { value: 'USDJPY', label: 'USD/JPY' },
  { value: 'XAUUSD', label: 'XAU/USD' },
];

const generateInitialData = (basePrice: number, points: number): ChartDataPoint[] => {
  const data: ChartDataPoint[] = [];
  let value = basePrice;
  for (let i = 0; i < points; i++) {
    const change = (Math.random() - 0.45) * 0.0050;
    value += change;
    data.push({
      time: new Date(Date.now() - (points - i) * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      price: value,
      pattern: null
    });
  }
  return data;
};

export function TradingChart() {
  const [symbolIndex, setSymbolIndex] = useState(0);
  const [data, setData] = useState<ChartDataPoint[]>(() => generateInitialData(1.1200, 50));
  const { getPrice, patterns, isConnected, hasReceivedData } = useTradingData();
  
  const symbol = SYMBOLS[symbolIndex].value;
  const currentPrice = getPrice(symbol);
  const lastDataPrice = data[data.length - 1]?.price || 0;
  const previousPrice = data[data.length - 2]?.price || lastDataPrice;
  const priceChange = lastDataPrice - previousPrice;
  const priceChangePercent = previousPrice ? ((priceChange / previousPrice) * 100) : 0;
  const isPositive = priceChange >= 0;
  
  const isStreamingData = isConnected && hasReceivedData;

  const cycleSymbol = () => {
    setSymbolIndex((prev) => (prev + 1) % SYMBOLS.length);
  };

  // Update chart with real prices when available
  useEffect(() => {
    if (currentPrice) {
      setData(prev => {
        const lastPattern = patterns.find(p => p.symbol === symbol);
        const newPoint: ChartDataPoint = {
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          price: (currentPrice.bid + currentPrice.ask) / 2,
          pattern: lastPattern?.pattern || null
        };
        return [...prev.slice(1), newPoint];
      });
    }
  }, [currentPrice, symbol, patterns]);

  const displayLabel = SYMBOLS.find(s => s.value === symbol)?.label || symbol;

  return (
    <Card className="glass-panel h-full border-primary/20" data-testid="trading-chart">
      <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 border-b border-white/5">
        <div className="flex items-center gap-4">
          <Button 
            variant="ghost" 
            onClick={cycleSymbol}
            className="text-xl font-mono text-primary flex items-center gap-2 hover:bg-primary/10"
            data-testid="symbol-selector"
          >
            <Activity className="h-5 w-5" />
            {displayLabel}
          </Button>
          <div className="flex items-center gap-2">
            {isStreamingData ? (
              <div className="flex items-center gap-1 px-2 py-1 rounded bg-primary/20 text-primary text-xs font-bold animate-pulse">
                <Wifi className="h-3 w-3" />
                STREAMING
              </div>
            ) : isConnected ? (
              <div className="flex items-center gap-1 px-2 py-1 rounded bg-yellow-500/20 text-yellow-500 text-xs font-bold">
                <Wifi className="h-3 w-3" />
                CONNECTING...
              </div>
            ) : (
              <div className="flex items-center gap-1 px-2 py-1 rounded bg-orange-500/20 text-orange-500 text-xs font-bold">
                <WifiOff className="h-3 w-3" />
                DEMO MODE
              </div>
            )}
            <div className="px-2 py-1 rounded bg-accent/20 text-accent text-xs font-bold animate-pulse">
              AI SCANNING
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 bg-black/40 rounded px-2 py-1 border border-white/10 mr-2">
            <CandlestickChart className="h-4 w-4 text-accent" />
            <span className="text-[10px] text-muted-foreground">PATTERN: <span className="text-accent font-bold">ON</span></span>
          </div>
          <Tabs defaultValue="1m" className="w-auto">
            <TabsList className="bg-black/40 border border-white/10 h-8">
              <TabsTrigger value="1m" className="text-xs data-[state=active]:bg-primary/20 data-[state=active]:text-primary">1M</TabsTrigger>
              <TabsTrigger value="5m" className="text-xs data-[state=active]:bg-primary/20 data-[state=active]:text-primary">5M</TabsTrigger>
              <TabsTrigger value="15m" className="text-xs data-[state=active]:bg-primary/20 data-[state=active]:text-primary">15M</TabsTrigger>
              <TabsTrigger value="1h" className="text-xs data-[state=active]:bg-primary/20 data-[state=active]:text-primary">1H</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-primary">
            <Maximize2 className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0 h-[400px] relative">
        <div className="absolute top-4 left-4 z-10 pointer-events-none">
          <div className="text-3xl font-bold font-mono tracking-tighter text-white" data-testid="current-price">
            {lastDataPrice.toFixed(5)}
          </div>
          <div className={`flex items-center gap-2 text-sm font-medium ${isPositive ? 'text-primary' : 'text-destructive'}`}>
            {isPositive ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
            {isPositive ? '+' : ''}{priceChange.toFixed(5)} ({priceChangePercent.toFixed(2)}%)
          </div>
        </div>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>
            <defs>
              <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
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
              tickFormatter={(val) => val.toFixed(4)}
            />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: 'rgba(0,0,0,0.9)', 
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: '4px',
                color: '#fff'
              }}
              itemStyle={{ color: 'hsl(var(--primary))' }}
            />
            <Area 
              type="monotone" 
              dataKey="price" 
              stroke="hsl(var(--primary))" 
              strokeWidth={2}
              fillOpacity={1} 
              fill="url(#colorPrice)" 
              isAnimationActive={false}
            />
            {data.map((entry, index) => {
              if (entry.pattern) {
                return (
                  <ReferenceLine 
                    key={index} 
                    x={entry.time} 
                    stroke="hsl(var(--accent))" 
                    strokeDasharray="3 3"
                    label={{ 
                      value: entry.pattern, 
                      position: 'top', 
                      fill: 'hsl(var(--accent))',
                      fontSize: 10,
                      fontWeight: 'bold'
                    }} 
                  />
                );
              }
              return null;
            })}
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
