import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Scan, TrendingUp, TrendingDown, AlertTriangle } from "lucide-react";
import { useTradingData } from "@/hooks/useTradingData";
import { useEffect, useState } from "react";

interface PatternItem {
  id: number;
  name: string;
  symbol: string;
  type: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  confidence: string;
  time: string;
  desc: string;
  action: string;
}

const PATTERN_DESCRIPTIONS: Record<string, string> = {
  'Bullish Engulfing': 'Strong reversal signal. Buying pressure overwhelming sellers.',
  'Bearish Engulfing': 'Reversal warning. Selling pressure taking control.',
  'Morning Star': 'Bottom reversal pattern confirmed by 3rd candle.',
  'Evening Star': 'Top reversal pattern. Potential trend change.',
  'Hammer': 'Price rejection at lower levels. Uptrend continuation likely.',
  'Shooting Star': 'Price rejection at highs. Potential pullback.',
  'Three White Soldiers': 'Strong bullish momentum with consecutive green candles.',
  'Three Black Crows': 'Strong bearish momentum with consecutive red candles.',
  'Doji': 'Indecision in the market. Waiting for confirmation.',
  'Dragonfly Doji': 'Potential bullish reversal at support level.',
};

const defaultPatterns: PatternItem[] = [
  { id: 1, name: "Bullish Engulfing", symbol: "EUR/USD", type: "BULLISH", confidence: "99.8%", time: "Now", desc: "Strong reversal signal detected.", action: "EXECUTING BUY" },
  { id: 2, name: "Morning Star", symbol: "GBP/USD", type: "BULLISH", confidence: "98.5%", time: "1m ago", desc: "Bottom reversal pattern confirmed.", action: "BUY ORDER FILLED" },
  { id: 3, name: "Hammer", symbol: "XAU/USD", type: "BULLISH", confidence: "97.2%", time: "3m ago", desc: "Price rejection at lower levels.", action: "WATCHING" },
];

export function PatternRecognition() {
  const { patterns: livePatterns, isConnected } = useTradingData();
  const [displayPatterns, setDisplayPatterns] = useState<PatternItem[]>(defaultPatterns);

  useEffect(() => {
    if (livePatterns.length > 0) {
      const mapped = livePatterns.map((p, idx) => ({
        id: idx + 1,
        name: p.pattern,
        symbol: p.symbol,
        type: p.type,
        confidence: `${p.confidence.toFixed(1)}%`,
        time: getTimeAgo(p.time),
        desc: PATTERN_DESCRIPTIONS[p.pattern] || 'Pattern detected by AI.',
        action: p.type === 'BULLISH' ? 'BUY SIGNAL' : p.type === 'BEARISH' ? 'SELL SIGNAL' : 'WATCHING'
      }));
      setDisplayPatterns(mapped);
    }
  }, [livePatterns]);

  function getTimeAgo(date: Date): string {
    const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    return `${Math.floor(minutes / 60)}h ago`;
  }

  return (
    <Card className="glass-panel flex flex-col h-full border-accent/20" data-testid="pattern-recognition">
      <CardHeader className="pb-3 border-b border-white/5 bg-accent/5">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium text-white flex items-center gap-2">
            <Scan className="h-4 w-4 text-accent" />
            PATTERN RECOGNITION AI
          </CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-muted-foreground animate-pulse">
              {isConnected ? 'LIVE FEED' : 'SIMULATED'}
            </span>
            <div className="h-2 w-2 rounded-full bg-primary animate-ping" />
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0 flex-1">
        <ScrollArea className="h-[300px]">
          <div className="divide-y divide-white/5">
            {displayPatterns.map((pattern) => (
              <div key={pattern.id} className="p-4 hover:bg-white/5 transition-all duration-300 group relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />
                
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    {pattern.type === 'BULLISH' ? (
                      <TrendingUp className="h-4 w-4 text-primary" />
                    ) : pattern.type === 'BEARISH' ? (
                      <TrendingDown className="h-4 w-4 text-destructive" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-yellow-500" />
                    )}
                    <span className="font-bold font-mono text-white">{pattern.name}</span>
                    <span className="text-xs text-muted-foreground">• {pattern.symbol}</span>
                  </div>
                  <span className="text-[10px] font-mono text-muted-foreground">{pattern.time}</span>
                </div>
                
                <p className="text-xs text-muted-foreground mb-3 line-clamp-2">
                  {pattern.desc}
                </p>

                <div className="flex items-center justify-between">
                  <Badge variant="outline" className={`
                    text-[10px] border-opacity-50
                    ${pattern.type === 'BULLISH' ? 'border-primary text-primary bg-primary/10' : 
                      pattern.type === 'BEARISH' ? 'border-destructive text-destructive bg-destructive/10' : 
                      'border-yellow-500 text-yellow-500 bg-yellow-500/10'}
                  `}>
                    CONFIDENCE: {pattern.confidence}
                  </Badge>
                  
                  <div className="flex items-center gap-1 text-[10px] font-bold tracking-wider text-accent">
                    {pattern.action.includes("EXECUTING") && <span className="animate-pulse">⚡</span>}
                    {pattern.action}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
