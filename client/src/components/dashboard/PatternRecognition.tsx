import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Scan, Check, TrendingUp, TrendingDown, AlertTriangle } from "lucide-react";

const detectedPatterns = [
  { 
    id: 1, 
    name: "Bullish Engulfing", 
    type: "BULLISH", 
    confidence: "99.8%", 
    time: "Now", 
    desc: "Strong reversal signal detected. Buying pressure overcoming selling pressure.",
    action: "EXECUTING BUY"
  },
  { 
    id: 2, 
    name: "Morning Star", 
    type: "BULLISH", 
    confidence: "98.5%", 
    time: "1m ago", 
    desc: "Bottom reversal pattern confirmed by 3rd candle.",
    action: "BUY ORDER FILLED"
  },
  { 
    id: 3, 
    name: "Hammer", 
    type: "BULLISH", 
    confidence: "97.2%", 
    time: "3m ago", 
    desc: "Price rejection at lower levels. Potential uptrend continuation.",
    action: "WATCHING"
  },
  { 
    id: 4, 
    name: "Three White Soldiers", 
    type: "BULLISH", 
    confidence: "99.1%", 
    time: "5m ago", 
    desc: "Strong bullish momentum confirmed by three consecutive long green candles.",
    action: "PROFIT SECURED"
  },
  { 
    id: 5, 
    name: "Dragonfly Doji", 
    type: "NEUTRAL", 
    confidence: "85.0%", 
    time: "8m ago", 
    desc: "Indecision in the market. AI waiting for confirmation.",
    action: "HOLDING"
  }
];

export function PatternRecognition() {
  return (
    <Card className="glass-panel flex flex-col h-full border-accent/20">
      <CardHeader className="pb-3 border-b border-white/5 bg-accent/5">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium text-white flex items-center gap-2">
            <Scan className="h-4 w-4 text-accent" />
            PATTERN RECOGNITION AI
          </CardTitle>
          <div className="flex items-center gap-2">
             <span className="text-[10px] text-muted-foreground animate-pulse">LIVE FEED</span>
             <div className="h-2 w-2 rounded-full bg-primary animate-ping" />
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0 flex-1">
        <ScrollArea className="h-[300px]">
          <div className="divide-y divide-white/5">
            {detectedPatterns.map((pattern) => (
              <div key={pattern.id} className="p-4 hover:bg-white/5 transition-all duration-300 group relative overflow-hidden">
                {/* Background glow effect on hover */}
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
                    {pattern.action === "EXECUTING BUY" && <span className="animate-pulse">⚡</span>}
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
