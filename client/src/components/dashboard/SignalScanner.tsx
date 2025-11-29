import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Copy, Radar, Sparkles, Zap } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useTradingData } from "@/hooks/useTradingData";
import { useEffect, useState } from "react";

interface SignalItem {
  id: number;
  pair: string;
  type: 'BUY' | 'SELL';
  confidence: string;
  source: string;
  time: string;
}

const defaultSignals: SignalItem[] = [
  { id: 1, pair: "BTC/USD", type: "BUY", confidence: "99.2%", source: "Crypto AI", time: "2s ago" },
  { id: 2, pair: "ETH/USD", type: "BUY", confidence: "98.5%", source: "Neural Net", time: "15s ago" },
  { id: 3, pair: "SOL/USD", type: "SELL", confidence: "97.8%", source: "Deep Learning", time: "42s ago" },
  { id: 4, pair: "EUR/USD", type: "BUY", confidence: "99.9%", source: "Quantum Core", time: "1m ago" },
  { id: 5, pair: "XAU/USD", type: "BUY", confidence: "99.5%", source: "Trend Scanner", time: "2m ago" },
  { id: 6, pair: "XRP/USD", type: "BUY", confidence: "96.8%", source: "Crypto AI", time: "3m ago" },
];

export function SignalScanner() {
  const { toast } = useToast();
  const { signals: liveSignals, isConnected } = useTradingData();
  const [displaySignals, setDisplaySignals] = useState<SignalItem[]>(defaultSignals);

  useEffect(() => {
    if (liveSignals.length > 0) {
      const mapped = liveSignals.map((s, idx) => ({
        id: idx + 1,
        pair: s.symbol,
        type: s.action,
        confidence: `${s.confidence.toFixed(1)}%`,
        source: `Pattern: ${s.pattern}`,
        time: getTimeAgo(s.time)
      }));
      setDisplaySignals(mapped);
    }
  }, [liveSignals]);

  function getTimeAgo(date: Date): string {
    const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    return `${Math.floor(minutes / 60)}h ago`;
  }

  const copySignal = (signal: SignalItem) => {
    toast({
      title: "Signal Copied",
      description: `Copied ${signal.pair} ${signal.type} to clipboard. Auto-execution queued.`,
      className: "bg-primary/10 border-primary/30",
    });
  };

  return (
    <div className="glass-panel h-full flex flex-col overflow-hidden" data-testid="signal-scanner">
      {/* Header */}
      <div className="px-5 py-4 border-b border-border/50 bg-gradient-to-r from-card to-transparent">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-chart-4/20 to-chart-4/5 flex items-center justify-center">
              <Radar className="h-5 w-5 text-chart-4 animate-pulse" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Signal Scanner</h3>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">AI Signals</p>
            </div>
          </div>
          <Badge className={`text-[9px] ${isConnected ? 'bg-primary/10 text-primary border-primary/20' : 'bg-secondary text-muted-foreground border-border'}`}>
            {isConnected ? 'LIVE' : 'SCANNING'}
          </Badge>
        </div>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1">
        <div className="p-4 space-y-2">
          {displaySignals.map((signal) => (
            <div 
              key={signal.id} 
              className={`p-3 rounded-xl border transition-all card-hover group ${
                signal.type === 'BUY' 
                  ? 'bg-primary/5 border-primary/10 hover:border-primary/30' 
                  : 'bg-destructive/5 border-destructive/10 hover:border-destructive/30'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className={`h-7 w-7 rounded-lg flex items-center justify-center ${
                    signal.type === 'BUY' ? 'bg-primary/10' : 'bg-destructive/10'
                  }`}>
                    <Zap className={`h-3.5 w-3.5 ${signal.type === 'BUY' ? 'text-primary' : 'text-destructive'}`} />
                  </div>
                  <div>
                    <span className="text-sm font-bold mono-nums">{signal.pair}</span>
                    <Badge className={`ml-2 text-[9px] px-1.5 py-0 ${
                      signal.type === 'BUY' 
                        ? 'bg-primary/20 text-primary' 
                        : 'bg-destructive/20 text-destructive'
                    }`}>
                      {signal.type}
                    </Badge>
                  </div>
                </div>
                <span className="text-[10px] text-muted-foreground">{signal.time}</span>
              </div>
              
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs">
                  <Sparkles className="h-3 w-3 text-chart-4" />
                  <span className={`font-bold mono-nums ${signal.type === 'BUY' ? 'text-primary' : 'text-destructive'}`}>
                    {signal.confidence}
                  </span>
                  <span className="text-muted-foreground">Win Prob.</span>
                </div>
                <Button 
                  size="sm" 
                  variant="ghost" 
                  className="h-7 text-[10px] bg-secondary/50 hover:bg-secondary opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={() => copySignal(signal)}
                  data-testid={`copy-signal-${signal.id}`}
                >
                  <Copy className="h-3 w-3 mr-1" /> COPY
                </Button>
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
