import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TrendingUp, TrendingDown, X, RefreshCw, Activity, Loader2 } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mt5Api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useState, useCallback, useEffect, useRef } from "react";
import { useTradingData } from "@/hooks/useTradingData";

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

export function PositionsPanel({ metaApiAccountId }: { metaApiAccountId: string | null }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [pendingTrade, setPendingTrade] = useState<string | null>(null);
  const [newPositionIds, setNewPositionIds] = useState<Set<string>>(new Set());
  const previousPositionIdsRef = useRef<Set<string>>(new Set());
  
  const { tradeExecuted, clearTradeExecuted } = useTradingData();

  const { data: positions, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['positions', metaApiAccountId],
    queryFn: () => metaApiAccountId ? mt5Api.getPositions(metaApiAccountId) : [],
    enabled: !!metaApiAccountId,
    refetchInterval: 2000, // Reduced from 200ms for API rate limiting
    refetchIntervalInBackground: true,
    staleTime: 1500,
  });

  useEffect(() => {
    if (tradeExecuted) {
      setPendingTrade(tradeExecuted.trade.symbol);
      refetch();
      
      const timeout = setTimeout(() => {
        setPendingTrade(null);
        clearTradeExecuted();
      }, 5000);
      
      return () => clearTimeout(timeout);
    }
  }, [tradeExecuted, refetch, clearTradeExecuted]);

  useEffect(() => {
    if (positions) {
      const currentIds = new Set(positions.map(p => p.id));
      const prevIds = previousPositionIdsRef.current;
      
      const newIds = new Set<string>();
      currentIds.forEach(id => {
        if (!prevIds.has(id)) {
          newIds.add(id);
        }
      });
      
      if (newIds.size > 0) {
        setNewPositionIds(newIds);
        setPendingTrade(null);
        
        setTimeout(() => {
          setNewPositionIds(new Set());
        }, 3000);
      }
      
      previousPositionIdsRef.current = currentIds;
    }
  }, [positions]);

  const handleManualRefresh = useCallback(async () => {
    setIsManualRefreshing(true);
    await refetch();
    setTimeout(() => setIsManualRefreshing(false), 500);
  }, [refetch]);

  const closeMutation = useMutation({
    mutationFn: (positionId: string) => mt5Api.closePosition(metaApiAccountId!, positionId),
    onSuccess: () => {
      toast({
        title: "Position Closed",
        description: "Trade closed successfully",
        className: "border-primary",
      });
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      queryClient.invalidateQueries({ queryKey: ['live-account-info'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Close",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const totalProfit = positions?.reduce((sum, p) => sum + (p.profit || 0), 0) || 0;
  const isProfit = totalProfit >= 0;

  if (!metaApiAccountId) {
    return (
      <Card className="glass-panel h-full" data-testid="positions-panel">
        <CardHeader className="pb-2 border-b border-border">
          <CardTitle className="text-sm font-medium flex items-center gap-2 text-foreground">
            <Activity className="h-4 w-4" />
            OPEN POSITIONS
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <p className="text-muted-foreground text-sm">Connect your MT5 account to see positions</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="glass-panel h-full flex flex-col" data-testid="positions-panel">
      <CardHeader className="pb-2 border-b border-border">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2 text-foreground">
            <Activity className="h-4 w-4" />
            OPEN POSITIONS
            {positions && positions.length > 0 && (
              <Badge variant="outline" className="ml-2 text-[10px] border-border">{positions.length}</Badge>
            )}
          </CardTitle>
          <div className="flex items-center gap-2">
            {isFetching && !isManualRefreshing && (
              <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" title="Updating..." />
            )}
            <div className={`text-xs font-mono font-bold ${isProfit ? 'text-primary' : 'text-destructive'}`}>
              {isProfit ? '+' : ''}{totalProfit.toFixed(2)}
            </div>
            <Badge variant="outline" className="text-[8px] px-1 py-0 h-4 border-border text-muted-foreground">
              LIVE
            </Badge>
            <RefreshCw 
              className={`h-3 w-3 text-muted-foreground cursor-pointer hover:text-foreground transition-colors ${isManualRefreshing ? 'animate-spin' : ''}`}
              onClick={handleManualRefresh}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0 flex-1">
        {isLoading && !positions ? (
          <div className="flex items-center justify-center py-8">
            <div className="flex flex-col items-center gap-2">
              <RefreshCw className="h-6 w-6 text-muted-foreground animate-spin" />
              <span className="text-xs text-muted-foreground">Loading positions...</span>
            </div>
          </div>
        ) : positions && positions.length > 0 ? (
          <ScrollArea className="h-[250px]">
            {pendingTrade && (
              <div className="p-3 bg-primary/10 border-b border-primary/30 animate-pulse">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 text-primary animate-spin" />
                  <span className="text-xs text-primary font-medium">Opening {pendingTrade} position...</span>
                </div>
              </div>
            )}
            <div className="divide-y divide-border">
              {positions.map((position) => {
                const isBuy = position.type === 'POSITION_TYPE_BUY';
                const isPositionProfit = position.profit >= 0;
                const pips = isBuy 
                  ? (position.currentPrice - position.openPrice) * 10000
                  : (position.openPrice - position.currentPrice) * 10000;
                const isNew = newPositionIds.has(position.id);

                return (
                  <div 
                    key={position.id} 
                    className={`p-3 hover:bg-muted transition-all group ${
                      isNew ? 'bg-primary/20 animate-pulse border-l-2 border-primary' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        {isBuy ? (
                          <TrendingUp className="h-4 w-4 text-primary" />
                        ) : (
                          <TrendingDown className="h-4 w-4 text-destructive" />
                        )}
                        <span className="font-bold font-mono text-foreground">{position.symbol}</span>
                        <Badge className={`text-[10px] ${isBuy ? 'bg-primary/20 text-primary' : 'bg-destructive/20 text-destructive'}`}>
                          {isBuy ? 'BUY' : 'SELL'}
                        </Badge>
                        <span className="text-xs text-muted-foreground">{position.volume} lots</span>
                        {isNew && (
                          <Badge className="text-[8px] bg-primary text-black font-bold animate-pulse">
                            NEW
                          </Badge>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => closeMutation.mutate(position.id)}
                        disabled={closeMutation.isPending}
                        data-testid={`close-position-${position.id}`}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <span className="text-muted-foreground">Open:</span>
                        <span className="font-mono ml-1 text-foreground">{position.openPrice.toFixed(5)}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Current:</span>
                        <span className="font-mono ml-1 text-foreground">{position.currentPrice.toFixed(5)}</span>
                      </div>
                      <div className="text-right">
                        <span className={`font-mono font-bold ${isPositionProfit ? 'text-primary' : 'text-destructive'}`}>
                          {isPositionProfit ? '+' : ''}{position.profit.toFixed(2)}
                        </span>
                        <span className={`text-[10px] ml-1 ${isPositionProfit ? 'text-primary' : 'text-destructive'}`}>
                          ({pips.toFixed(1)} pips)
                        </span>
                      </div>
                    </div>

                    {(position.stopLoss || position.takeProfit) && (
                      <div className="flex gap-4 mt-1 text-[10px]">
                        {position.stopLoss && (
                          <span className="text-destructive">SL: {position.stopLoss.toFixed(5)}</span>
                        )}
                        {position.takeProfit && (
                          <span className="text-primary">TP: {position.takeProfit.toFixed(5)}</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        ) : pendingTrade ? (
          <div className="flex flex-col items-center justify-center py-8">
            <div className="flex items-center gap-2 mb-2">
              <Loader2 className="h-6 w-6 text-accent animate-spin" />
            </div>
            <p className="text-sm text-accent font-medium">Opening {pendingTrade} position...</p>
            <p className="text-xs text-muted-foreground mt-1">Waiting for confirmation</p>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
            <Activity className="h-8 w-8 mb-2 opacity-50" />
            <p className="text-sm">No open positions</p>
            <p className="text-xs">AI will open trades when patterns are detected</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
