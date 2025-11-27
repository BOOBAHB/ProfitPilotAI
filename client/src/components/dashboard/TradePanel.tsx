import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ArrowDown, ArrowUp, Zap, Shield } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

export function TradePanel() {
  const [lotSize, setLotSize] = useState("1.00");
  const { toast } = useToast();

  const handleTrade = (type: 'buy' | 'sell') => {
    toast({
      title: "AI TRADE EXECUTED",
      description: `${type.toUpperCase()} EUR/USD @ MARKET - PREDICTED WIN: 99.8%`,
      className: type === 'buy' ? "border-primary text-primary" : "border-destructive text-destructive",
    });
  };

  return (
    <Card className="glass-panel h-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground flex justify-between items-center">
          <span>QUANTUM EXECUTION</span>
          <div className="flex items-center gap-2">
             <span className="text-[10px] text-primary">AI AUTO-PILOT</span>
             <Switch defaultChecked id="ai-mode" />
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Lot Size</Label>
            <Input 
              value={lotSize} 
              onChange={(e) => setLotSize(e.target.value)}
              className="bg-black/40 border-white/10 font-mono text-lg" 
            />
          </div>
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Leverage</Label>
            <div className="flex items-center h-10 px-3 rounded-md bg-black/40 border border-white/10 text-muted-foreground font-mono text-sm">
              1:500
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Button 
            variant="destructive" 
            className="h-16 flex flex-col gap-1 hover:bg-red-900/50 border border-red-900/30"
            onClick={() => handleTrade('sell')}
          >
            <div className="flex items-center gap-1 text-xs opacity-70">
              <ArrowDown className="h-3 w-3" /> SELL
            </div>
            <span className="text-xl font-mono font-bold">1.1245</span>
          </Button>
          <Button 
            className="h-16 flex flex-col gap-1 bg-primary hover:bg-primary/90 text-black font-bold"
            onClick={() => handleTrade('buy')}
          >
             <div className="flex items-center gap-1 text-xs opacity-70">
              <ArrowUp className="h-3 w-3" /> BUY
            </div>
            <span className="text-xl font-mono font-bold">1.1248</span>
          </Button>
        </div>

        <div className="pt-4 space-y-3 border-t border-white/5">
          <div className="flex justify-between items-center text-xs">
             <span className="text-muted-foreground flex items-center gap-1">
               <Zap className="h-3 w-3 text-yellow-500" /> Latency
             </span>
             <span className="font-mono text-primary">2ms</span>
          </div>
          <div className="flex justify-between items-center text-xs">
             <span className="text-muted-foreground flex items-center gap-1">
               <Shield className="h-3 w-3 text-blue-500" /> AI Protection
             </span>
             <span className="font-mono text-primary">ACTIVE</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
