import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { krakenApi } from "@/lib/api";
import { useTradingData } from "@/hooks/useTradingData";
import { 
  TrendingUp, TrendingDown, Loader2, Bitcoin, 
  AlertTriangle, DollarSign, Percent, Target
} from "lucide-react";

interface CryptoTradePanelProps {
  selectedSymbol: string;
  krakenAccountId?: string;
}

export function CryptoTradePanel({ selectedSymbol, krakenAccountId }: CryptoTradePanelProps) {
  const [orderType, setOrderType] = useState<'market' | 'limit'>('market');
  const [tradeType, setTradeType] = useState<'BUY' | 'SELL'>('BUY');
  const [volume, setVolume] = useState('0.001');
  const [limitPrice, setLimitPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { getPrice } = useTradingData();
  const currentPrice = getPrice(selectedSymbol);

  const { data: balance } = useQuery({
    queryKey: ['kraken-balance', krakenAccountId],
    queryFn: () => krakenAccountId ? krakenApi.getBalance(krakenAccountId) : null,
    enabled: !!krakenAccountId,
    refetchInterval: 30000,
  });

  const executeTrade = useMutation({
    mutationFn: (data: {
      krakenAccountId: string;
      symbol: string;
      type: 'BUY' | 'SELL';
      volume: number;
      orderType: 'market' | 'limit';
      price?: number;
      stopLoss?: number;
      takeProfit?: number;
    }) => krakenApi.executeTrade(data),
    onSuccess: (result) => {
      toast({
        title: "Trade Executed",
        description: `${tradeType} order for ${volume} ${selectedSymbol} placed successfully`,
        className: "bg-green-500/10 border-green-500/30",
      });
      queryClient.invalidateQueries({ queryKey: ['kraken-balance'] });
      queryClient.invalidateQueries({ queryKey: ['kraken-orders'] });
      queryClient.invalidateQueries({ queryKey: ['kraken-trades'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Trade Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleTrade = () => {
    if (!krakenAccountId) {
      toast({
        title: "Not Connected",
        description: "Please connect your Kraken account first",
        variant: "destructive",
      });
      return;
    }

    const volumeNum = parseFloat(volume);
    if (isNaN(volumeNum) || volumeNum <= 0) {
      toast({
        title: "Invalid Volume",
        description: "Please enter a valid trade volume",
        variant: "destructive",
      });
      return;
    }

    executeTrade.mutate({
      krakenAccountId,
      symbol: selectedSymbol,
      type: tradeType,
      volume: volumeNum,
      orderType,
      price: orderType === 'limit' ? parseFloat(limitPrice) : undefined,
      stopLoss: stopLoss ? parseFloat(stopLoss) : undefined,
      takeProfit: takeProfit ? parseFloat(takeProfit) : undefined,
    });
  };

  const estimatedCost = currentPrice?.ask && volume 
    ? (parseFloat(volume) * currentPrice.ask).toFixed(2)
    : '0.00';

  const getMinVolume = () => {
    if (selectedSymbol.includes('BTC')) return 0.0001;
    if (selectedSymbol.includes('ETH')) return 0.001;
    return 0.01;
  };

  return (
    <Card className="glass-card" data-testid="crypto-trade-panel">
      <CardHeader className="py-3 px-4 border-b border-border/50">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Bitcoin className="h-4 w-4 text-orange-400" />
            Crypto Trade
          </CardTitle>
          {currentPrice && (
            <Badge variant="outline" className="font-mono text-xs">
              ${currentPrice.bid?.toFixed(2)}
            </Badge>
          )}
        </div>
      </CardHeader>
      
      <CardContent className="p-4 space-y-4">
        {!krakenAccountId ? (
          <div className="text-center py-6">
            <AlertTriangle className="h-10 w-10 mx-auto mb-3 text-yellow-500/50" />
            <p className="text-sm text-muted-foreground">Connect Kraken to trade crypto</p>
          </div>
        ) : (
          <>
            <Tabs value={tradeType} onValueChange={(v) => setTradeType(v as 'BUY' | 'SELL')} className="w-full">
              <TabsList className="w-full grid grid-cols-2">
                <TabsTrigger 
                  value="BUY" 
                  className="data-[state=active]:bg-green-500 data-[state=active]:text-white"
                  data-testid="crypto-buy-tab"
                >
                  <TrendingUp className="h-4 w-4 mr-2" />
                  BUY
                </TabsTrigger>
                <TabsTrigger 
                  value="SELL"
                  className="data-[state=active]:bg-red-500 data-[state=active]:text-white"
                  data-testid="crypto-sell-tab"
                >
                  <TrendingDown className="h-4 w-4 mr-2" />
                  SELL
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <Tabs value={orderType} onValueChange={(v) => setOrderType(v as 'market' | 'limit')} className="w-full">
              <TabsList className="w-full grid grid-cols-2 h-8">
                <TabsTrigger value="market" className="text-xs h-7" data-testid="order-type-market">
                  Market
                </TabsTrigger>
                <TabsTrigger value="limit" className="text-xs h-7" data-testid="order-type-limit">
                  Limit
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="space-y-3">
              <div>
                <Label className="text-xs text-muted-foreground">Volume</Label>
                <div className="relative">
                  <Input
                    type="number"
                    value={volume}
                    onChange={(e) => setVolume(e.target.value)}
                    step={getMinVolume()}
                    min={getMinVolume()}
                    className="font-mono pr-16"
                    data-testid="crypto-volume-input"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    {selectedSymbol.replace('USD', '')}
                  </span>
                </div>
              </div>

              {orderType === 'limit' && (
                <div>
                  <Label className="text-xs text-muted-foreground">Limit Price</Label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      type="number"
                      value={limitPrice}
                      onChange={(e) => setLimitPrice(e.target.value)}
                      placeholder={currentPrice?.bid?.toFixed(2) || '0.00'}
                      className="font-mono pl-9"
                      data-testid="crypto-limit-price-input"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs text-muted-foreground">Stop Loss</Label>
                  <Input
                    type="number"
                    value={stopLoss}
                    onChange={(e) => setStopLoss(e.target.value)}
                    placeholder="Optional"
                    className="font-mono text-sm"
                    data-testid="crypto-sl-input"
                  />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Take Profit</Label>
                  <Input
                    type="number"
                    value={takeProfit}
                    onChange={(e) => setTakeProfit(e.target.value)}
                    placeholder="Optional"
                    className="font-mono text-sm"
                    data-testid="crypto-tp-input"
                  />
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-secondary/50 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Est. Cost</span>
                <span className="font-mono font-bold">${estimatedCost}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Available</span>
                <span className="font-mono">${balance?.totalUSD?.toFixed(2) || '0.00'}</span>
              </div>
            </div>

            <Button
              onClick={handleTrade}
              disabled={executeTrade.isPending}
              className={`w-full h-12 text-lg font-bold ${
                tradeType === 'BUY' 
                  ? 'bg-green-500 hover:bg-green-600' 
                  : 'bg-red-500 hover:bg-red-600'
              }`}
              data-testid="crypto-execute-trade"
            >
              {executeTrade.isPending ? (
                <>
                  <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                  Executing...
                </>
              ) : (
                <>
                  {tradeType === 'BUY' ? <TrendingUp className="h-5 w-5 mr-2" /> : <TrendingDown className="h-5 w-5 mr-2" />}
                  {tradeType} {selectedSymbol.replace('USD', '')}
                </>
              )}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
