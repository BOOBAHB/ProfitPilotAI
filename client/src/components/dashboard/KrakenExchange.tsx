import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { 
  Wallet, Link as LinkIcon, LogOut, Loader2, 
  ArrowRightLeft, TrendingUp, TrendingDown, Clock,
  CheckCircle, XCircle, AlertTriangle, Zap, RefreshCw,
  Bitcoin, DollarSign, Shield
} from "lucide-react";
import { krakenApi, exchangeApi } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

interface KrakenAccount {
  id: string;
  nickname: string;
  isConnected: boolean;
  lastBalance: string | null;
}

interface ExchangeStatus {
  forexOpen: boolean;
  krakenAvailable: boolean;
  metaApiAvailable: boolean;
  preferredExchange: string | null;
  autoRouting: boolean;
  marketSession: {
    name: string;
    isOpen: boolean;
  };
}

interface RoutingResult {
  exchange: 'metaapi' | 'kraken';
  reason: string;
  isFallback: boolean;
}

export function KrakenExchange() {
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState({
    apiKey: '',
    apiSecret: '',
    nickname: 'Kraken Account'
  });
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: exchangeStatus, isLoading: statusLoading } = useQuery<ExchangeStatus>({
    queryKey: ['exchange-status'],
    queryFn: exchangeApi.getStatus,
    refetchInterval: 30000,
  });

  const { data: krakenAccounts, isLoading: accountsLoading } = useQuery<KrakenAccount[]>({
    queryKey: ['kraken-accounts'],
    queryFn: () => krakenApi.getAccounts('default-user'),
    refetchInterval: 60000,
  });

  const connectedAccount = krakenAccounts?.find(a => a.isConnected);

  const { data: balance, refetch: refetchBalance } = useQuery({
    queryKey: ['kraken-balance', connectedAccount?.id],
    queryFn: () => connectedAccount ? krakenApi.getBalance(connectedAccount.id) : null,
    enabled: !!connectedAccount?.id,
    refetchInterval: 60000,
  });

  const { data: routingTable } = useQuery({
    queryKey: ['routing-table'],
    queryFn: () => exchangeApi.getRoutingTable(['BTCUSD', 'ETHUSD', 'EURUSD', 'GBPUSD', 'SOLUSD', 'ADAUSD']),
    refetchInterval: 60000,
  });

  const connectMutation = useMutation({
    mutationFn: (data: typeof formData) => krakenApi.connect({
      userId: 'default-user',
      apiKey: data.apiKey,
      apiSecret: data.apiSecret,
      nickname: data.nickname
    }),
    onSuccess: () => {
      toast({
        title: "Kraken Connected",
        description: "Your Kraken account has been connected successfully.",
        className: "bg-primary/10 border-primary/30",
      });
      queryClient.invalidateQueries({ queryKey: ['kraken-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['exchange-status'] });
      setOpen(false);
      setFormData({ apiKey: '', apiSecret: '', nickname: 'Kraken Account' });
    },
    onError: (error: Error) => {
      toast({
        title: "Connection Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (accountId: string) => krakenApi.disconnect(accountId),
    onSuccess: () => {
      toast({
        title: "Kraken Disconnected",
        description: "Your Kraken account has been disconnected.",
      });
      queryClient.invalidateQueries({ queryKey: ['kraken-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['exchange-status'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Disconnect Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleConnect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.apiKey || !formData.apiSecret) {
      toast({
        title: "Missing Credentials",
        description: "Please enter your Kraken API key and secret.",
        variant: "destructive",
      });
      return;
    }
    connectMutation.mutate(formData);
  };

  const getSessionColor = (session: string) => {
    switch (session) {
      case 'LONDON_NY_OVERLAP': return 'text-green-400 bg-green-500/20';
      case 'LONDON': return 'text-blue-400 bg-blue-500/20';
      case 'NEW_YORK': return 'text-purple-400 bg-purple-500/20';
      case 'ASIAN': return 'text-yellow-400 bg-yellow-500/20';
      default: return 'text-gray-400 bg-gray-500/20';
    }
  };

  const formatSession = (session: string) => {
    switch (session) {
      case 'LONDON_NY_OVERLAP': return 'London/NY';
      case 'LONDON': return 'London';
      case 'NEW_YORK': return 'New York';
      case 'ASIAN': return 'Asian';
      default: return session;
    }
  };

  return (
    <Card className="glass-panel border-border/50" data-testid="kraken-exchange-panel">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-lg">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-primary" />
            <span>Exchange Router</span>
          </div>
          <div className="flex items-center gap-2">
            {connectedAccount ? (
              <Badge variant="outline" className="bg-green-500/20 text-green-400 border-green-500/30">
                <CheckCircle className="h-3 w-3 mr-1" />
                Kraken
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
                <AlertTriangle className="h-3 w-3 mr-1" />
                MT5 Only
              </Badge>
            )}
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {statusLoading ? (
          <div className="flex items-center justify-center py-4">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-card/50 border border-border/50">
                <div className="flex items-center gap-2 mb-1">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Forex Market</span>
                </div>
                <div className="flex items-center gap-2">
                  {exchangeStatus?.forexOpen ? (
                    <>
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute h-full w-full rounded-full bg-green-400 opacity-75" />
                        <span className="relative rounded-full h-2 w-2 bg-green-500" />
                      </span>
                      <span className="text-sm font-medium text-green-400">Open</span>
                    </>
                  ) : (
                    <>
                      <span className="relative flex h-2 w-2">
                        <span className="relative rounded-full h-2 w-2 bg-red-500" />
                      </span>
                      <span className="text-sm font-medium text-red-400">Closed</span>
                    </>
                  )}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-card/50 border border-border/50">
                <div className="flex items-center gap-2 mb-1">
                  <Zap className="h-4 w-4 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Session</span>
                </div>
                <Badge className={`${getSessionColor(exchangeStatus?.marketSession?.name || '')} border-none`}>
                  {formatSession(exchangeStatus?.marketSession?.name || 'Unknown')}
                </Badge>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-card/50 border border-border/50">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Bitcoin className="h-4 w-4 text-orange-400" />
                  <span className="text-sm font-medium">Kraken Exchange</span>
                </div>
                {connectedAccount ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10"
                    onClick={() => disconnectMutation.mutate(connectedAccount.id)}
                    disabled={disconnectMutation.isPending}
                    data-testid="button-disconnect-kraken"
                  >
                    {disconnectMutation.isPending ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <>
                        <LogOut className="h-3 w-3 mr-1" />
                        Disconnect
                      </>
                    )}
                  </Button>
                ) : (
                  <Dialog open={open} onOpenChange={setOpen}>
                    <DialogTrigger asChild>
                      <Button variant="outline" size="sm" className="h-7 text-xs" data-testid="button-connect-kraken">
                        <LinkIcon className="h-3 w-3 mr-1" />
                        Connect
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                      <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                          <Bitcoin className="h-5 w-5 text-orange-400" />
                          Connect Kraken Exchange
                        </DialogTitle>
                        <DialogDescription>
                          Enter your Kraken API credentials to enable weekend crypto trading.
                        </DialogDescription>
                      </DialogHeader>
                      <form onSubmit={handleConnect} className="space-y-4">
                        <Alert className="bg-blue-500/10 border-blue-500/30">
                          <Shield className="h-4 w-4 text-blue-400" />
                          <AlertDescription className="text-xs text-blue-300">
                            Your API credentials are encrypted before storage. Create a Kraken API key with trade permissions at kraken.com/u/security/api.
                          </AlertDescription>
                        </Alert>
                        
                        <div className="space-y-2">
                          <Label htmlFor="nickname">Account Nickname</Label>
                          <Input
                            id="nickname"
                            value={formData.nickname}
                            onChange={(e) => setFormData({ ...formData, nickname: e.target.value })}
                            placeholder="My Kraken Account"
                            data-testid="input-kraken-nickname"
                          />
                        </div>
                        
                        <div className="space-y-2">
                          <Label htmlFor="apiKey">API Key</Label>
                          <Input
                            id="apiKey"
                            value={formData.apiKey}
                            onChange={(e) => setFormData({ ...formData, apiKey: e.target.value })}
                            placeholder="Enter your Kraken API key"
                            data-testid="input-kraken-api-key"
                          />
                        </div>
                        
                        <div className="space-y-2">
                          <Label htmlFor="apiSecret">API Secret</Label>
                          <Input
                            id="apiSecret"
                            type="password"
                            value={formData.apiSecret}
                            onChange={(e) => setFormData({ ...formData, apiSecret: e.target.value })}
                            placeholder="Enter your Kraken API secret"
                            data-testid="input-kraken-api-secret"
                          />
                        </div>
                        
                        <Button 
                          type="submit" 
                          className="w-full" 
                          disabled={connectMutation.isPending}
                          data-testid="button-submit-kraken-connect"
                        >
                          {connectMutation.isPending ? (
                            <>
                              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                              Connecting...
                            </>
                          ) : (
                            <>
                              <LinkIcon className="h-4 w-4 mr-2" />
                              Connect Kraken
                            </>
                          )}
                        </Button>
                      </form>
                    </DialogContent>
                  </Dialog>
                )}
              </div>
              
              {connectedAccount && balance && (
                <div className="mt-3 pt-3 border-t border-border/50">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Wallet className="h-4 w-4 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">Balance</span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0"
                      onClick={() => refetchBalance()}
                      data-testid="button-refresh-kraken-balance"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </Button>
                  </div>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-xl font-bold font-mono">
                      ${balance.totalUSD?.toFixed(2) || '0.00'}
                    </span>
                    <span className="text-xs text-muted-foreground">USD</span>
                  </div>
                  {balance.balances && Object.keys(balance.balances).length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {Object.entries(balance.balances).slice(0, 5).map(([asset, amount]: [string, any]) => (
                        <Badge key={asset} variant="outline" className="text-xs">
                          {asset}: {parseFloat(amount).toFixed(4)}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {routingTable && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <ArrowRightLeft className="h-3 w-3" />
                  <span>Trade Routing</span>
                </div>
                <ScrollArea className="h-24">
                  <div className="space-y-1">
                    {routingTable.map((item) => (
                      <div 
                        key={item.symbol} 
                        className="flex items-center justify-between p-2 rounded bg-card/30 border border-border/30"
                        data-testid={`routing-${item.symbol}`}
                      >
                        <span className="text-sm font-mono">{item.symbol}</span>
                        <div className="flex items-center gap-2">
                          <Badge 
                            variant="outline" 
                            className={
                              item.decision.exchange === 'kraken' 
                                ? 'bg-orange-500/20 text-orange-400 border-orange-500/30' 
                                : 'bg-blue-500/20 text-blue-400 border-blue-500/30'
                            }
                          >
                            {item.decision.exchange === 'kraken' ? 'Kraken' : 'MT5'}
                          </Badge>
                          {item.decision.reason?.includes('BLOCKED') && (
                            <XCircle className="h-3 w-3 text-red-400" />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
