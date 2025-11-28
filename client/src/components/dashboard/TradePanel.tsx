import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowDown, ArrowUp, Zap, Shield, Loader2 } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { tradeApi } from "@/lib/api";
import { useTradingData } from "@/hooks/useTradingData";

interface TradePanelProps {
  metaApiAccountId: string | null;
  mt5AccountId: string | null;
  selectedSymbol?: string;
}

export function TradePanel({ metaApiAccountId, mt5AccountId, selectedSymbol: propSymbol }: TradePanelProps) {
  const [lotSize, setLotSize] = useState("0.10");
  const selectedSymbol = propSymbol || "EURUSD";
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { getPrice, isConnected } = useTradingData();

  const currentPrice = getPrice(selectedSymbol);
  const bidPrice = currentPrice?.bid || 0;
  const askPrice = currentPrice?.ask || 0;

  const executeTrade = useMutation({
    mutationFn: (type: 'BUY' | 'SELL') => tradeApi.execute({
      mt5AccountId: mt5AccountId!,
      symbol: selectedSymbol,
      type,
      volume: parseFloat(lotSize),
    }),
    onSuccess: (result, type) => {
      toast({
        title: "Trade Executed",
        description: `${type} ${lotSize} lots ${selectedSymbol} @ ${type === 'BUY' ? askPrice.toFixed(5) : bidPrice.toFixed(5)}`,
        className: type === 'BUY' ? "border-primary" : "border-destructive",
      });
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      queryClient.invalidateQueries({ queryKey: ['live-account-info'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Trade Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleTrade = (type: 'BUY' | 'SELL') => {
    if (!mt5AccountId || !metaApiAccountId) {
      toast({
        title: "Not Connected",
        description: "Please connect your MT5 account first",
        variant: "destructive",
      });
      return;
    }
    executeTrade.mutate(type);
  };

  const canTrade = !!mt5AccountId && !!metaApiAccountId && bidPrice > 0;

  return (
    <Card className="glass-panel h-full">
      <CardHeader className="pb-2 border-b border-border">
        <CardTitle className="text-sm font-medium text-foreground flex justify-between items-center">
          <span>MANUAL EXECUTION • {selectedSymbol}</span>
          <div className="flex items-center gap-2">
            {isConnected && currentPrice ? (
              <span className="text-[10px] text-primary">● LIVE</span>
            ) : (
              <span className="text-[10px] text-muted-foreground">● DEMO</span>
            )}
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
              className="bg-muted border-border font-mono text-lg" 
              data-testid="input-lot-size"
            />
          </div>
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Spread</Label>
            <div className="flex items-center h-10 px-3 rounded-md bg-muted border border-border text-muted-foreground font-mono text-sm">
              {currentPrice ? ((askPrice - bidPrice) * 10000).toFixed(1) : '0.0'} pips
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Button 
            variant="destructive" 
            className="h-16 flex flex-col gap-1 hover:bg-red-900/50 border border-red-900/30"
            onClick={() => handleTrade('SELL')}
            disabled={!canTrade || executeTrade.isPending}
            data-testid="button-sell"
          >
            {executeTrade.isPending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                <div className="flex items-center gap-1 text-xs opacity-70">
                  <ArrowDown className="h-3 w-3" /> SELL
                </div>
                <span className="text-xl font-mono font-bold">
                  {bidPrice > 0 ? bidPrice.toFixed(5) : '---'}
                </span>
              </>
            )}
          </Button>
          <Button 
            className="h-16 flex flex-col gap-1 bg-primary hover:bg-primary/90 text-black font-bold"
            onClick={() => handleTrade('BUY')}
            disabled={!canTrade || executeTrade.isPending}
            data-testid="button-buy"
          >
            {executeTrade.isPending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                <div className="flex items-center gap-1 text-xs opacity-70">
                  <ArrowUp className="h-3 w-3" /> BUY
                </div>
                <span className="text-xl font-mono font-bold">
                  {askPrice > 0 ? askPrice.toFixed(5) : '---'}
                </span>
              </>
            )}
          </Button>
        </div>

        <div className="pt-2 space-y-2 border-t border-border">
          <div className="flex justify-between items-center text-xs">
            <span className="text-muted-foreground flex items-center gap-1">
              <Zap className="h-3 w-3" /> Execution
            </span>
            <span className="font-mono text-foreground">INSTANT</span>
          </div>
          <div className="flex justify-between items-center text-xs">
            <span className="text-muted-foreground flex items-center gap-1">
              <Shield className="h-3 w-3" /> Status
            </span>
            <span className={`font-mono ${canTrade ? 'text-primary' : 'text-muted-foreground'}`}>
              {canTrade ? 'READY' : 'CONNECT MT5'}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
