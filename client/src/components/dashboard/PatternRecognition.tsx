import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Scan, TrendingUp, TrendingDown, AlertTriangle, Sparkles } from "lucide-react";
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
  { id: 1, name: "Bullish Engulfing", symbol: "BTC/USD", type: "BULLISH", confidence: "99.8%", time: "Now", desc: "Strong reversal signal detected.", action: "EXECUTING BUY" },
  { id: 2, name: "Morning Star", symbol: "ETH/USD", type: "BULLISH", confidence: "98.5%", time: "1m ago", desc: "Bottom reversal pattern confirmed.", action: "BUY ORDER FILLED" },
  { id: 3, name: "Hammer", symbol: "SOL/USD", type: "BULLISH", confidence: "97.2%", time: "3m ago", desc: "Price rejection at lower levels.", action: "WATCHING" },
  { id: 4, name: "Three White Soldiers", symbol: "EUR/USD", type: "BULLISH", confidence: "96.5%", time: "5m ago", desc: "Strong bullish momentum.", action: "BUY SIGNAL" },
  { id: 5, name: "Shooting Star", symbol: "XRP/USD", type: "BEARISH", confidence: "95.8%", time: "8m ago", desc: "Potential pullback incoming.", action: "SELL SIGNAL" },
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
    <div className="glass-panel flex flex-col h-full overflow-hidden" data-testid="pattern-recognition">
      {/* Header */}
      <div className="px-5 py-4 border-b border-border/50 bg-gradient-to-r from-card to-transparent">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-chart-3/20 to-chart-3/5 flex items-center justify-center">
              <Scan className="h-5 w-5 text-chart-3" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Pattern Recognition</h3>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">AI Analysis</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-muted-foreground">
              {isConnected ? 'LIVE' : 'SIMULATED'}
            </span>
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-chart-3 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-chart-3" />
            </span>
          </div>
        </div>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1">
        <div className="p-4 space-y-3">
          {displayPatterns.map((pattern) => (
            <div 
              key={pattern.id} 
              className={`p-4 rounded-xl border transition-all card-hover ${
                pattern.type === 'BULLISH' 
                  ? 'bg-primary/5 border-primary/20 hover:border-primary/40' 
                  : pattern.type === 'BEARISH' 
                    ? 'bg-destructive/5 border-destructive/20 hover:border-destructive/40' 
                    : 'bg-secondary/50 border-border/50 hover:border-border'
              }`}
            >
              {/* Pattern Header */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${
                    pattern.type === 'BULLISH' ? 'bg-primary/10' : 
                    pattern.type === 'BEARISH' ? 'bg-destructive/10' : 'bg-yellow-500/10'
                  }`}>
                    {pattern.type === 'BULLISH' ? (
                      <TrendingUp className="h-4 w-4 text-primary" />
                    ) : pattern.type === 'BEARISH' ? (
                      <TrendingDown className="h-4 w-4 text-destructive" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-yellow-500" />
                    )}
                  </div>
                  <div>
                    <span className="text-sm font-bold text-foreground">{pattern.name}</span>
                    <p className="text-[10px] text-muted-foreground mono-nums">{pattern.symbol}</p>
                  </div>
                </div>
                <span className="text-[10px] text-muted-foreground">{pattern.time}</span>
              </div>
              
              {/* Description */}
              <p className="text-xs text-muted-foreground mb-3 line-clamp-2">
                {pattern.desc}
              </p>

              {/* Footer */}
              <div className="flex items-center justify-between">
                <Badge className={`text-[10px] ${
                  pattern.type === 'BULLISH' 
                    ? 'bg-primary/10 text-primary border-primary/20' 
                    : pattern.type === 'BEARISH' 
                      ? 'bg-destructive/10 text-destructive border-destructive/20' 
                      : 'bg-secondary text-muted-foreground border-border'
                }`}>
                  <Sparkles className="h-3 w-3 mr-1" />
                  {pattern.confidence}
                </Badge>
                
                <div className={`flex items-center gap-1.5 text-[10px] font-bold tracking-wider ${
                  pattern.action.includes("EXECUTING") || pattern.action.includes("BUY") 
                    ? 'text-primary' 
                    : pattern.action.includes("SELL") 
                      ? 'text-destructive' 
                      : 'text-muted-foreground'
                }`}>
                  {pattern.action.includes("EXECUTING") && (
                    <span className="relative flex h-2 w-2 mr-1">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
                    </span>
                  )}
                  {pattern.action}
                </div>
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
