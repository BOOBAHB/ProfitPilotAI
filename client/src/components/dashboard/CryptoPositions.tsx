import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { krakenApi } from "@/lib/api";
import { 
  TrendingUp, TrendingDown, Loader2, Bitcoin, 
  History, X, RefreshCw, Clock, Wallet
} from "lucide-react";
import { format } from "date-fns";

interface CryptoPositionsProps {
  krakenAccountId?: string;
}

export function CryptoPositions({ krakenAccountId }: CryptoPositionsProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: orders, isLoading: ordersLoading, refetch: refetchOrders } = useQuery({
    queryKey: ['kraken-orders', krakenAccountId],
    queryFn: () => krakenAccountId ? krakenApi.getOrders(krakenAccountId) : [],
    enabled: !!krakenAccountId,
    refetchInterval: 30000,
  });

  const { data: trades, isLoading: tradesLoading, refetch: refetchTrades } = useQuery({
    queryKey: ['kraken-trades', krakenAccountId],
    queryFn: () => krakenAccountId ? krakenApi.getTrades(krakenAccountId, 20) : [],
    enabled: !!krakenAccountId,
    refetchInterval: 30000,
  });

  const { data: balance } = useQuery({
    queryKey: ['kraken-balance', krakenAccountId],
    queryFn: () => krakenAccountId ? krakenApi.getBalance(krakenAccountId) : null,
    enabled: !!krakenAccountId,
    refetchInterval: 60000,
  });

  const cancelOrder = useMutation({
    mutationFn: (orderId: string) => 
      krakenApi.cancelOrder(krakenAccountId!, orderId),
    onSuccess: () => {
      toast({
        title: "Order Cancelled",
        description: "Your order has been cancelled successfully",
      });
      queryClient.invalidateQueries({ queryKey: ['kraken-orders'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Cancel Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const formatSymbol = (symbol: string) => {
    return symbol.replace('USD', '/USD');
  };

  const openOrders = orders?.filter((o: any) => o.status === 'open') || [];
  const recentTrades = trades || [];

  if (!krakenAccountId) {
    return (
      <Card className="glass-card" data-testid="crypto-positions-card">
        <CardHeader className="py-3 px-4 border-b border-border/50">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <History className="h-4 w-4 text-orange-400" />
            Crypto Activity
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <div className="text-center py-8">
            <Bitcoin className="h-10 w-10 mx-auto mb-3 text-orange-400/30" />
            <p className="text-sm text-muted-foreground">Connect Kraken to view trades</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="glass-card" data-testid="crypto-positions-card">
      <CardHeader className="py-3 px-4 border-b border-border/50">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <History className="h-4 w-4 text-orange-400" />
            Crypto Activity
          </CardTitle>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            onClick={() => {
              refetchOrders();
              refetchTrades();
            }}
            data-testid="refresh-crypto-activity"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </CardHeader>
      
      <CardContent className="p-0">
        <div className="p-3 border-b border-border/50 bg-secondary/30">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-orange-400" />
              <span className="text-xs text-muted-foreground">Portfolio Value</span>
            </div>
            <span className="font-mono font-bold text-lg">
              ${balance?.totalUSD?.toFixed(2) || '0.00'}
            </span>
          </div>
          
          {balance?.balances && Object.keys(balance.balances).length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {Object.entries(balance.balances).slice(0, 6).map(([asset, amount]: [string, any]) => (
                <Badge key={asset} variant="outline" className="text-xs font-mono bg-secondary/50">
                  {asset}: {parseFloat(amount).toFixed(4)}
                </Badge>
              ))}
            </div>
          )}
        </div>
        
        {openOrders.length > 0 && (
          <div className="p-3 border-b border-border/50">
            <div className="flex items-center gap-2 mb-2">
              <Clock className="h-3.5 w-3.5 text-yellow-400" />
              <span className="text-xs font-medium">Open Orders ({openOrders.length})</span>
            </div>
            <ScrollArea className="max-h-32">
              <div className="space-y-2">
                {openOrders.map((order: any) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between p-2 rounded-lg bg-card/50 border border-border/30"
                    data-testid={`order-${order.id}`}
                  >
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className={order.type === 'buy' 
                          ? 'bg-green-500/20 text-green-400 border-green-500/30' 
                          : 'bg-red-500/20 text-red-400 border-red-500/30'
                        }
                      >
                        {order.type?.toUpperCase()}
                      </Badge>
                      <span className="font-mono text-sm">{formatSymbol(order.symbol)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        <div className="font-mono text-xs">{order.volume}</div>
                        <div className="font-mono text-[10px] text-muted-foreground">
                          @ ${order.price}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0 text-red-400 hover:text-red-300 hover:bg-red-500/20"
                        onClick={() => cancelOrder.mutate(order.id)}
                        disabled={cancelOrder.isPending}
                        data-testid={`cancel-order-${order.id}`}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        )}

        <div className="p-3">
          <div className="flex items-center gap-2 mb-2">
            <History className="h-3.5 w-3.5 text-orange-400" />
            <span className="text-xs font-medium">Recent Trades</span>
          </div>
          
          {tradesLoading ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : recentTrades.length === 0 ? (
            <div className="text-center py-6">
              <p className="text-xs text-muted-foreground">No recent trades</p>
            </div>
          ) : (
            <ScrollArea className="h-48">
              <div className="space-y-2">
                {recentTrades.map((trade: any, index: number) => (
                  <div
                    key={trade.id || index}
                    className="flex items-center justify-between p-2 rounded-lg bg-card/30 border border-border/20"
                    data-testid={`trade-${trade.id || index}`}
                  >
                    <div className="flex items-center gap-2">
                      {trade.type === 'buy' ? (
                        <TrendingUp className="h-4 w-4 text-green-400" />
                      ) : (
                        <TrendingDown className="h-4 w-4 text-red-400" />
                      )}
                      <div>
                        <div className="font-mono text-sm">{formatSymbol(trade.symbol)}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {trade.time ? format(new Date(trade.time), 'MMM d, HH:mm') : 'N/A'}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-xs">
                        {trade.volume} @ ${parseFloat(trade.price).toFixed(2)}
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        Fee: ${parseFloat(trade.fee || 0).toFixed(4)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
