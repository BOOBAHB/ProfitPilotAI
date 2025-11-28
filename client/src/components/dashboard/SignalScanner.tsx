import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Copy, Radar, Sparkles } from "lucide-react";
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
  { id: 1, pair: "USD/JPY", type: "BUY", confidence: "99.2%", source: "Quantum Core", time: "2s ago" },
  { id: 2, pair: "EUR/AUD", type: "SELL", confidence: "98.5%", source: "Neural Net A", time: "15s ago" },
  { id: 3, pair: "GBP/USD", type: "BUY", confidence: "99.9%", source: "Deep Learning", time: "42s ago" },
  { id: 4, pair: "NAS100", type: "BUY", confidence: "97.8%", source: "Trend Scanner", time: "1m ago" },
  { id: 5, pair: "XAU/USD", type: "BUY", confidence: "99.5%", source: "Quantum Core", time: "2m ago" },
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
      title: "SIGNAL COPIED",
      description: `Copied ${signal.pair} ${signal.type} to clipboard. Auto-execution queued.`,
      className: "border-accent text-accent",
    });
  };

  return (
    <Card className="glass-panel h-full flex flex-col" data-testid="signal-scanner">
      <CardHeader className="pb-3 border-b border-border">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium text-foreground flex items-center gap-2">
            <Radar className="h-4 w-4 animate-spin" style={{ animationDuration: '3s' }} />
            AI SIGNAL SCANNER
          </CardTitle>
          <Badge variant="outline" className="bg-muted border-border text-muted-foreground animate-pulse">
            {isConnected ? 'LIVE' : 'SCANNING...'}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="p-0 flex-1">
        <ScrollArea className="h-[300px]">
          <div className="divide-y divide-border">
            {displaySignals.map((signal) => (
              <div key={signal.id} className="p-3 hover:bg-muted transition-colors group">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold font-mono text-foreground">{signal.pair}</span>
                    <Badge className={signal.type === 'BUY' ? "bg-primary/20 text-primary hover:bg-primary/30" : "bg-destructive/20 text-destructive hover:bg-destructive/30"}>
                      {signal.type}
                    </Badge>
                  </div>
                  <span className="text-[10px] text-muted-foreground">{signal.time}</span>
                </div>
                
                <div className="flex items-center justify-between mt-2">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Sparkles className="h-3 w-3 text-muted-foreground" />
                    <span className="text-foreground font-bold">{signal.confidence}</span> Win Prob.
                  </div>
                  <Button 
                    size="sm" 
                    variant="secondary" 
                    className="h-6 text-xs bg-muted hover:bg-muted/80 border border-border"
                    onClick={() => copySignal(signal)}
                    data-testid={`copy-signal-${signal.id}`}
                  >
                    <Copy className="h-3 w-3 mr-1" /> AUTO-COPY
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
