import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Copy, Radar, Sparkles } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const signals = [
  { id: 1, pair: "USD/JPY", type: "BUY", confidence: "99.2%", source: "Quantum Core", time: "2s ago" },
  { id: 2, pair: "EUR/AUD", type: "SELL", confidence: "98.5%", source: "Neural Net A", time: "15s ago" },
  { id: 3, pair: "GBP/USD", type: "BUY", confidence: "99.9%", source: "Deep Learning", time: "42s ago" },
  { id: 4, pair: "NAS100", type: "BUY", confidence: "97.8%", source: "Trend Scanner", time: "1m ago" },
  { id: 5, pair: "XAU/USD", type: "BUY", confidence: "99.5%", source: "Quantum Core", time: "2m ago" },
  { id: 6, pair: "BTC/USD", type: "BUY", confidence: "98.9%", source: "Crypto Bot", time: "3m ago" },
];

export function SignalScanner() {
  const { toast } = useToast();

  const copySignal = (signal: any) => {
    toast({
      title: "SIGNAL COPIED",
      description: `Copied ${signal.pair} ${signal.type} to clipboard. Auto-execution queued.`,
      className: "border-accent text-accent",
    });
  };

  return (
    <Card className="glass-panel h-full flex flex-col">
      <CardHeader className="pb-3 border-b border-white/5 bg-accent/5">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium text-accent flex items-center gap-2">
            <Radar className="h-4 w-4 animate-spin-slow" />
            AI SIGNAL SCANNER
          </CardTitle>
          <Badge variant="outline" className="bg-black/50 border-accent/50 text-accent animate-pulse">
            SCANNING...
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="p-0 flex-1">
        <ScrollArea className="h-[300px]">
          <div className="divide-y divide-white/5">
            {signals.map((signal) => (
              <div key={signal.id} className="p-3 hover:bg-white/5 transition-colors group">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold font-mono text-white">{signal.pair}</span>
                    <Badge className={signal.type === 'BUY' ? "bg-primary/20 text-primary hover:bg-primary/30" : "bg-destructive/20 text-destructive hover:bg-destructive/30"}>
                      {signal.type}
                    </Badge>
                  </div>
                  <span className="text-[10px] text-muted-foreground">{signal.time}</span>
                </div>
                
                <div className="flex items-center justify-between mt-2">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Sparkles className="h-3 w-3 text-accent" />
                    <span className="text-accent font-bold">{signal.confidence}</span> Win Prob.
                  </div>
                  <Button 
                    size="sm" 
                    variant="secondary" 
                    className="h-6 text-xs bg-white/5 hover:bg-white/10"
                    onClick={() => copySignal(signal)}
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
