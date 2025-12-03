import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CheckCircle, Link as LinkIcon, Server, AlertTriangle, Loader2, ChevronDown, LogOut } from "lucide-react";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mt5Api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

// Supported brokers with their MT5 server names
const BROKERS = [
  {
    name: 'FP Markets',
    servers: [
      'FPMarkets-Live',
      'FPMarkets-Live2',
      'FPMarkets-Live3',
      'FPMarkets-Demo',
      'FPMarkets-Demo2',
    ]
  },
  {
    name: 'FP Markets LLC',
    servers: [
      'FPMarketsLLC-Live',
      'FPMarketsLLC-Live2',
      'FPMarketsLLC-Live3',
      'FPMarketsLLC-Demo',
      'FPMarketsLLC-Demo2',
    ]
  },
  {
    name: 'IC Markets',
    servers: [
      'ICMarketsSC-Live',
      'ICMarketsSC-Live02',
      'ICMarketsSC-Live03',
      'ICMarketsSC-Demo',
      'ICMarketsSC-Demo02',
    ]
  },
  {
    name: 'Pepperstone',
    servers: [
      'Pepperstone-MT5-Live01',
      'Pepperstone-MT5-Live02',
      'Pepperstone-MT5-Demo01',
    ]
  },
  {
    name: 'XM',
    servers: [
      'XMGlobal-MT5',
      'XMGlobal-MT5 2',
      'XMGlobal-MT5 3',
      'XMGlobal-Demo',
    ]
  },
  {
    name: 'FXCM',
    servers: [
      'FXCM-MT5',
      'FXCM-Demo-MT5',
    ]
  },
  {
    name: 'Other',
    servers: []
  }
];

export function MetaTraderConnect() {
  const [open, setOpen] = useState(false);
  const [selectedBroker, setSelectedBroker] = useState<string>('');
  const [formData, setFormData] = useState({
    broker: '',
    login: '',
    password: '',
    server: '',
  });
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: status, isLoading: statusLoading } = useQuery({
    queryKey: ['mt5-status'],
    queryFn: mt5Api.getStatus,
    refetchInterval: 10000,
  });

  const { data: accounts } = useQuery({
    queryKey: ['mt5-accounts', 'default-user'],
    queryFn: () => mt5Api.getAccounts('default-user'),
    enabled: !!status?.configured,
  });

  const connectMutation = useMutation({
    mutationFn: (data: typeof formData) => mt5Api.connect({
      userId: 'default-user',
      accountId: `mt5-${data.login}`,
      broker: data.broker,
      login: data.login,
      password: data.password,
      server: data.server,
    }),
    onSuccess: (result) => {
      toast({
        title: "Connected Successfully",
        description: "Your MT5 account is now linked and ready for trading.",
        className: "border-primary",
      });
      queryClient.invalidateQueries({ queryKey: ['mt5-status'] });
      queryClient.invalidateQueries({ queryKey: ['mt5-accounts'] });
      setOpen(false);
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
    mutationFn: async (accountId: string) => {
      console.log('Making disconnect API call for:', accountId);
      try {
        const url = `/api/mt5/disconnect/${accountId}`;
        console.log('Fetching URL:', url);
        const response = await fetch(url, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
        });
        console.log('Disconnect response status:', response.status);
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
          console.error('Disconnect error response:', errorData);
          throw new Error(errorData.error || `Request failed: ${response.status}`);
        }
        const result = await response.json();
        console.log('Disconnect API result:', result);
        return result;
      } catch (error: any) {
        console.error('Disconnect API error message:', error?.message || 'No message');
        console.error('Disconnect API error name:', error?.name || 'No name');
        console.error('Disconnect API error stack:', error?.stack || 'No stack');
        throw error;
      }
    },
    onSuccess: () => {
      console.log('Disconnect mutation succeeded');
      toast({
        title: "Disconnected Successfully",
        description: "Your MT5 account has been disconnected. You can now log in with a different account.",
        className: "border-primary",
      });
      queryClient.invalidateQueries({ queryKey: ['mt5-status'] });
      queryClient.invalidateQueries({ queryKey: ['mt5-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      queryClient.invalidateQueries({ queryKey: ['live-account-info'] });
      localStorage.removeItem('quantum-ai-trader-state');
      setSelectedBroker('');
      setFormData({ broker: '', login: '', password: '', server: '' });
    },
    onError: (error: Error) => {
      console.error('Disconnect mutation error:', error);
      toast({
        title: "Disconnect Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleDisconnect = () => {
    if (accounts && accounts.length > 0) {
      const confirmed = window.confirm('Are you sure you want to logout from your MT5 account? This will disconnect your trading account.');
      if (confirmed) {
        console.log('Disconnecting account:', accounts[0].id);
        disconnectMutation.mutate(accounts[0].id);
      }
    } else {
      console.log('No accounts to disconnect');
      toast({
        title: "No Account Found",
        description: "No connected account to disconnect.",
        variant: "destructive",
      });
    }
  };

  const hasConnectedAccount = accounts && accounts.length > 0;

  const handleBrokerSelect = (brokerName: string) => {
    setSelectedBroker(brokerName);
    setFormData(prev => ({ 
      ...prev, 
      broker: brokerName,
      server: '' // Reset server when broker changes
    }));
  };

  const handleConnect = () => {
    if (!formData.broker || !formData.login || !formData.password || !formData.server) {
      toast({
        title: "Missing Fields",
        description: "Please fill in all connection details.",
        variant: "destructive",
      });
      return;
    }
    connectMutation.mutate(formData);
  };

  const isConfigured = status?.configured;
  const selectedBrokerData = BROKERS.find(b => b.name === selectedBroker);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button 
          variant="outline" 
          className={`h-9 rounded-xl transition-all ${
            isConfigured 
              ? "border-primary/30 text-primary bg-primary/10 hover:bg-primary/20" 
              : "border-border text-muted-foreground bg-secondary/50 hover:bg-secondary"
          }`}
          data-testid="mt5-connect-button"
        >
          {statusLoading ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : isConfigured ? (
            <CheckCircle className="h-4 w-4 mr-2 text-primary" />
          ) : (
            <AlertTriangle className="h-4 w-4 mr-2" />
          )}
          {isConfigured ? "MT5 Ready" : "Setup MT5"}
        </Button>
      </DialogTrigger>
      <DialogContent className="glass-panel border-border/50 sm:max-w-[500px] rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground">
            <Server className="h-5 w-5" />
            MetaTrader 5 Connection
          </DialogTitle>
          <DialogDescription>
            Connect your MT5 account to enable live trading and real-time market data.
          </DialogDescription>
        </DialogHeader>

        {!isConfigured && (
          <Alert className="border-border bg-muted">
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
            <AlertDescription className="text-muted-foreground">
              MetaAPI token not configured. Add your <code className="bg-card px-1 rounded">METAAPI_TOKEN</code> to secrets first.
              Get your free token at <a href="https://metaapi.cloud" target="_blank" rel="noopener noreferrer" className="underline text-foreground">metaapi.cloud</a>
            </AlertDescription>
          </Alert>
        )}

        {hasConnectedAccount && (
          <div className="border border-primary/30 rounded-lg p-4 bg-primary/5">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center">
                  <CheckCircle className="h-5 w-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-foreground truncate">{accounts[0].broker}</p>
                  <p className="text-sm text-muted-foreground truncate">Login: {accounts[0].login}</p>
                  <p className="text-xs text-muted-foreground/70 truncate">{accounts[0].server}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleDisconnect}
                  disabled={disconnectMutation.isPending}
                  className="flex-1"
                  data-testid="button-disconnect"
                >
                  {disconnectMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <LogOut className="h-4 w-4 mr-1" />
                      Disconnect & Switch Account
                    </>
                  )}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground text-center">
                Disconnect to login to a different broker or demo account
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-4 py-4">
          {/* Broker Selection */}
          <div className="grid gap-2">
            <Label>Select Broker</Label>
            <div className="grid grid-cols-2 gap-2">
              {BROKERS.map((broker) => (
                <Button
                  key={broker.name}
                  type="button"
                  variant={selectedBroker === broker.name ? "default" : "outline"}
                  className={`text-xs h-10 ${
                    selectedBroker === broker.name 
                      ? "bg-primary text-primary-foreground" 
                      : "bg-muted border-border hover:bg-muted/80"
                  }`}
                  onClick={() => handleBrokerSelect(broker.name)}
                  data-testid={`broker-${broker.name.toLowerCase().replace(/\s+/g, '-')}`}
                >
                  {broker.name}
                </Button>
              ))}
            </div>
          </div>

          {/* Server Selection */}
          {selectedBroker && (
            <div className="grid gap-2">
              <Label htmlFor="server">Server</Label>
              {selectedBrokerData && selectedBrokerData.servers.length > 0 ? (
                <div className="grid grid-cols-2 gap-2">
                  {selectedBrokerData.servers.map((server) => (
                    <Button
                      key={server}
                      type="button"
                      variant={formData.server === server ? "default" : "outline"}
                      className={`text-xs h-8 ${
                        formData.server === server 
                          ? "bg-accent text-accent-foreground" 
                          : "bg-muted border-border hover:bg-muted/80"
                      }`}
                      onClick={() => setFormData(prev => ({ ...prev, server }))}
                      data-testid={`server-${server}`}
                    >
                      {server}
                    </Button>
                  ))}
                </div>
              ) : (
                <Input 
                  id="server" 
                  placeholder="Enter your MT5 server name"
                  value={formData.server}
                  onChange={(e) => setFormData(prev => ({ ...prev, server: e.target.value }))}
                  className="bg-muted border-border"
                  data-testid="input-server"
                />
              )}
            </div>
          )}

          {/* Login Credentials */}
          {selectedBroker && formData.server && (
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="login">MT5 Login ID</Label>
                <Input 
                  id="login" 
                  placeholder="e.g., 12345678"
                  value={formData.login}
                  onChange={(e) => setFormData(prev => ({ ...prev, login: e.target.value }))}
                  className="bg-muted border-border"
                  data-testid="input-login"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="password">MT5 Password</Label>
                <Input 
                  id="password" 
                  type="password"
                  placeholder="Your trading password"
                  value={formData.password}
                  onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                  className="bg-muted border-border"
                  data-testid="input-password"
                />
              </div>
            </div>
          )}

          {isConfigured && formData.login && formData.password && formData.server && (
            <div className="flex items-center gap-2 text-xs text-primary bg-primary/10 p-2 rounded border border-primary/20">
              <CheckCircle className="h-3 w-3" />
              <span>Ready to connect to {formData.broker} • {formData.server}</span>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button 
            onClick={handleConnect}
            disabled={!isConfigured || connectMutation.isPending || !formData.login || !formData.password || !formData.server}
            data-testid="button-connect"
          >
            {connectMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Connecting...
              </>
            ) : (
              <>
                <LinkIcon className="h-4 w-4 mr-2" />
                Connect Account
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
