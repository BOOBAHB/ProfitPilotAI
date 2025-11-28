import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowDown, ArrowUp, Zap, Shield, Loader2, Target, Activity } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { tradeApi } from "@/lib/api";
import { useTradingData } from "@/hooks/useTradingData";
import { FloatingPanel } from "./FloatingPanel";

interface FloatingTradeProps {
  metaApiAccountId: string | null;
  mt5AccountId: string | null;
  selectedSymbol?: string;
  isOpen: boolean;
  onClose: () => void;
  defaultPosition?: { x: number; y: number };
}

export function FloatingTrade({ 
  metaApiAccountId, 
  mt5AccountId, 
  selectedSymbol: propSymbol,
  isOpen,
  onClose,
  defaultPosition = { x: 100, y: 200 }
}: FloatingTradeProps) {
  const [lotSize, setLotSize] = useState("0.10");
  const selectedSymbol = propSymbol || "EURUSD";
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { getPrice, isConnected } = useTradingData();

  const currentPrice = getPrice(selectedSymbol);
  const bidPrice = currentPrice?.bid || 0;
  const askPrice = currentPrice?.ask || 0;
  const spread = (askPrice - bidPrice) * 10000;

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
        className: type === 'BUY' ? "bg-primary/10 border-primary/30" : "bg-destructive/10 border-destructive/30",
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
    <FloatingPanel
      title={`Manual Trade • ${selectedSymbol}`}
      icon={<Target className="h-4 w-4 text-chart-4" />}
      isOpen={isOpen}
      onClose={onClose}
      defaultPosition={defaultPosition}
      defaultSize={{ width: 380, height: 340 }}
      minSize={{ width: 340, height: 300 }}
    >
      <div className="p-4 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          {isConnected && currentPrice ? (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
              </span>
              <span className="text-xs font-medium text-primary">LIVE</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-secondary border border-border">
              <span className="h-2 w-2 rounded-full bg-muted-foreground" />
              <span className="text-xs font-medium text-muted-foreground">OFFLINE</span>
            </div>
          )}
          <div className={`px-3 py-1.5 rounded-full text-xs font-medium ${
            canTrade 
              ? 'bg-primary/10 border border-primary/20 text-primary' 
              : 'bg-secondary border border-border text-muted-foreground'
          }`}>
            <Activity className="h-3 w-3 inline mr-1.5" />
            {canTrade ? 'Ready to Trade' : 'Connect MT5'}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-[10px] text-muted-foreground uppercase tracking-wider">Lot Size</Label>
            <Input 
              value={lotSize} 
              onChange={(e) => setLotSize(e.target.value)}
              className="h-11 bg-secondary/50 border-border/50 mono-nums text-lg font-bold text-center" 
              data-testid="input-lot-size"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[10px] text-muted-foreground uppercase tracking-wider">Spread</Label>
            <div className="flex items-center justify-center h-11 px-3 rounded-lg bg-secondary/50 border border-border/50 text-muted-foreground mono-nums text-lg font-bold">
              {currentPrice ? spread.toFixed(1) : '0.0'}
              <span className="text-xs ml-1 font-normal">pips</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Button 
            variant="destructive" 
            className="h-20 flex flex-col gap-1 bg-gradient-to-b from-destructive to-destructive/80 hover:from-destructive/90 hover:to-destructive/70 border border-destructive/30 rounded-xl shadow-lg transition-all hover:scale-[1.02] active:scale-[0.98]"
            onClick={() => handleTrade('SELL')}
            disabled={!canTrade || executeTrade.isPending}
            data-testid="button-sell"
          >
            {executeTrade.isPending ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <>
                <div className="flex items-center gap-1.5 text-xs font-medium opacity-80">
                  <ArrowDown className="h-4 w-4" /> SELL
                </div>
                <span className="text-xl mono-nums font-bold tracking-tight">
                  {bidPrice > 0 ? bidPrice.toFixed(5) : '---'}
                </span>
              </>
            )}
          </Button>
          <Button 
            className="h-20 flex flex-col gap-1 bg-gradient-to-b from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70 text-primary-foreground border border-primary/30 rounded-xl shadow-lg transition-all hover:scale-[1.02] active:scale-[0.98]"
            onClick={() => handleTrade('BUY')}
            disabled={!canTrade || executeTrade.isPending}
            data-testid="button-buy"
          >
            {executeTrade.isPending ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <>
                <div className="flex items-center gap-1.5 text-xs font-medium opacity-80">
                  <ArrowUp className="h-4 w-4" /> BUY
                </div>
                <span className="text-xl mono-nums font-bold tracking-tight">
                  {askPrice > 0 ? askPrice.toFixed(5) : '---'}
                </span>
              </>
            )}
          </Button>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-border/50">
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Zap className="h-3.5 w-3.5 text-chart-4" />
              <span>Instant</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Shield className="h-3.5 w-3.5 text-primary" />
              <span>Protected</span>
            </div>
          </div>
          <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Market Order</span>
        </div>
      </div>
    </FloatingPanel>
  );
}
