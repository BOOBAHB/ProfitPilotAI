import { Activity, TrendingUp, TrendingDown, X, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mt5Api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useState, useCallback } from "react";
import { FloatingPanel } from "./FloatingPanel";

interface Position {
  id: string;
  symbol: string;
  type: 'POSITION_TYPE_BUY' | 'POSITION_TYPE_SELL';
  volume: number;
  openPrice: number;
  currentPrice: number;
  profit: number;
  swap: number;
  commission: number;
  stopLoss?: number;
  takeProfit?: number;
  openTime: string;
}

interface FloatingPositionsProps {
  metaApiAccountId: string | null;
  mt5AccountId?: string | null;
  isOpen: boolean;
  onClose: () => void;
  defaultPosition?: { x: number; y: number };
}

export function FloatingPositions({ 
  metaApiAccountId, 
  mt5AccountId,
  isOpen, 
  onClose,
  defaultPosition,
}: FloatingPositionsProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { data: positionsData, isLoading, refetch } = useQuery({
    queryKey: ['positions', metaApiAccountId],
    queryFn: async () => {
      if (!metaApiAccountId) return { positions: [] };
      const response = await mt5Api.getPositions(metaApiAccountId);
      return response;
    },
    enabled: !!metaApiAccountId && isOpen,
    refetchInterval: 20000, // 20s - reduced for rate limits
    staleTime: 15000,
  });

  const positions = Array.isArray(positionsData?.positions) ? positionsData.positions : [];

  const closeMutation = useMutation({
    mutationFn: (positionId: string) => mt5Api.closePosition(metaApiAccountId!, positionId),
    onSuccess: () => {
      toast({ title: "Position Closed", description: "Trade closed successfully" });
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      queryClient.invalidateQueries({ queryKey: ['live-account-info'] });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to Close", description: error.message, variant: "destructive" });
    },
  });

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await refetch();
    setTimeout(() => setIsRefreshing(false), 500);
  }, [refetch]);

  const totalProfit = positions.reduce((sum, p) => sum + (p.profit || 0), 0);
  const isProfit = totalProfit >= 0;

  return (
    <FloatingPanel
      title="Open Positions"
      icon={<Activity className="h-4 w-4 text-primary" />}
      isOpen={isOpen}
      onClose={onClose}
      defaultPosition={defaultPosition}
      defaultSize={{ width: 420, height: 400 }}
      minSize={{ width: 360, height: 280 }}
    >
      <div className="p-4 flex flex-col h-full">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">
              {positions.length} Position{positions.length !== 1 ? 's' : ''}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-sm font-bold mono-nums ${isProfit ? 'text-primary' : 'text-destructive'}`}>
              {isProfit ? '+' : ''}{totalProfit.toFixed(2)}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-lg"
              onClick={handleRefresh}
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        <ScrollArea className="flex-1">
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <RefreshCw className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : positions.length > 0 ? (
            <div className="space-y-2">
              {positions.map((position) => {
                const isBuy = position.type === 'POSITION_TYPE_BUY';
                const isPositionProfit = position.profit >= 0;
                const pips = isBuy
                  ? (position.currentPrice - position.openPrice) * 10000
                  : (position.openPrice - position.currentPrice) * 10000;

                return (
                  <div
                    key={position.id}
                    className={`p-3 rounded-xl border transition-all group ${
                      isPositionProfit
                        ? 'bg-primary/5 border-primary/20 hover:border-primary/40'
                        : 'bg-destructive/5 border-destructive/20 hover:border-destructive/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`h-9 w-9 rounded-lg flex items-center justify-center ${
                          isBuy ? 'bg-primary/15' : 'bg-destructive/15'
                        }`}>
                          {isBuy ? (
                            <TrendingUp className="h-4 w-4 text-primary" />
                          ) : (
                            <TrendingDown className="h-4 w-4 text-destructive" />
                          )}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold mono-nums">{position.symbol}</span>
                            <Badge className={`text-[9px] px-1.5 ${
                              isBuy ? 'bg-primary/20 text-primary' : 'bg-destructive/20 text-destructive'
                            }`}>
                              {isBuy ? 'BUY' : 'SELL'}
                            </Badge>
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {position.volume} Lots @ {position.openPrice.toFixed(5)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <span className={`text-sm font-bold mono-nums ${
                            isPositionProfit ? 'text-primary' : 'text-destructive'
                          }`}>
                            {isPositionProfit ? '+' : ''}{position.profit.toFixed(2)}
                          </span>
                          <p className={`text-[10px] mono-nums ${
                            isPositionProfit ? 'text-primary/70' : 'text-destructive/70'
                          }`}>
                            {pips.toFixed(1)} pips
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive hover:bg-destructive/10 rounded-lg"
                          onClick={() => closeMutation.mutate(position.id)}
                          disabled={closeMutation.isPending}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    {(position.stopLoss || position.takeProfit) && (
                      <div className="flex items-center gap-4 mt-2 pt-2 border-t border-border/50 text-[10px] text-muted-foreground">
                        {position.stopLoss && (
                          <span>SL: <span className="text-destructive mono-nums">{position.stopLoss.toFixed(5)}</span></span>
                        )}
                        {position.takeProfit && (
                          <span>TP: <span className="text-primary mono-nums">{position.takeProfit.toFixed(5)}</span></span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Activity className="h-10 w-10 text-muted-foreground/30 mb-3" />
              <p className="text-sm text-muted-foreground">No open positions</p>
              <p className="text-[11px] text-muted-foreground/70 mt-1">
                Positions will appear here when trades are opened
              </p>
            </div>
          )}
        </ScrollArea>
      </div>
    </FloatingPanel>
  );
}
