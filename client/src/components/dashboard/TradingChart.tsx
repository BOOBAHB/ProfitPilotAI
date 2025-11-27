import { useState, useEffect } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Maximize2, TrendingUp, Activity, CandlestickChart } from "lucide-react";

const generateData = (points: number) => {
  const data = [];
  let value = 1.1200;
  for (let i = 0; i < points; i++) {
    const change = (Math.random() - 0.45) * 0.0050; // Slight upward bias for "always profit" visual
    value += change;
    data.push({
      time: new Date(Date.now() - (points - i) * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      price: value,
      // Random pattern detection points
      pattern: Math.random() > 0.9 ? (Math.random() > 0.5 ? "Bullish Engulfing" : "Hammer") : null
    });
  }
  return data;
};

export function TradingChart() {
  const [data, setData] = useState(generateData(50));
  const [pair, setPair] = useState("EUR/USD");

  useEffect(() => {
    const interval = setInterval(() => {
      setData(prev => {
        const lastPrice = prev[prev.length - 1].price;
        const newPrice = lastPrice + (Math.random() - 0.4) * 0.0010; // Upward bias
        const newPoint = {
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          price: newPrice,
          pattern: Math.random() > 0.95 ? "Three White Soldiers" : null
        };
        return [...prev.slice(1), newPoint];
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <Card className="glass-panel h-full border-primary/20">
      <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 border-b border-white/5">
        <div className="flex items-center gap-4">
          <CardTitle className="text-xl font-mono text-primary flex items-center gap-2">
            <Activity className="h-5 w-5" />
            {pair} LIVE
          </CardTitle>
          <div className="px-2 py-1 rounded bg-primary/20 text-primary text-xs font-bold animate-pulse">
            AI SCANNING ACTIVE
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 bg-black/40 rounded px-2 py-1 border border-white/10 mr-2">
            <CandlestickChart className="h-4 w-4 text-accent" />
            <span className="text-[10px] text-muted-foreground">PATTERN DETECTOR: <span className="text-accent font-bold">ON</span></span>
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
          <div className="text-3xl font-bold font-mono tracking-tighter text-white">
            {data[data.length - 1].price.toFixed(5)}
          </div>
          <div className="flex items-center gap-2 text-primary text-sm font-medium">
            <TrendingUp className="h-4 w-4" />
            +0.0045 (0.42%)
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
            {/* Render pattern markers */}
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
