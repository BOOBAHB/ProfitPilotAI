import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CheckCircle, Link as LinkIcon, Server, AlertTriangle, Loader2 } from "lucide-react";
import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { mt5Api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

export function MetaTraderConnect() {
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState({
    broker: '',
    login: '',
    password: '',
    server: '',
  });
  const { toast } = useToast();

  const { data: status, isLoading: statusLoading } = useQuery({
    queryKey: ['mt5-status'],
    queryFn: mt5Api.getStatus,
    refetchInterval: 30000,
  });

  const connectMutation = useMutation({
    mutationFn: (data: typeof formData) => mt5Api.connect({
      userId: 'default-user', // In production, use actual user ID
      accountId: `mt5-${data.login}`,
      broker: data.broker,
      login: data.login,
      password: data.password,
      server: data.server,
    }),
    onSuccess: () => {
      toast({
        title: "Connected Successfully",
        description: "Your MT5 account is now linked and ready for trading.",
        className: "border-primary",
      });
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button 
          variant="outline" 
          className={`h-9 border-dashed ${
            isConfigured 
              ? "border-primary/50 text-primary bg-primary/5 hover:bg-primary/10" 
              : "border-yellow-500/50 text-yellow-500 bg-yellow-500/5 hover:bg-yellow-500/10"
          }`}
          data-testid="mt5-connect-button"
        >
          {statusLoading ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : isConfigured ? (
            <CheckCircle className="h-4 w-4 mr-2" />
          ) : (
            <AlertTriangle className="h-4 w-4 mr-2" />
          )}
          {isConfigured ? "MT5 READY" : "SETUP MT5"}
        </Button>
      </DialogTrigger>
      <DialogContent className="glass-panel border-primary/20 sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Server className="h-5 w-5 text-primary" />
            MetaTrader 5 Connection
          </DialogTitle>
          <DialogDescription>
            Connect your MT5 account to enable live trading and real-time market data.
          </DialogDescription>
        </DialogHeader>

        {!isConfigured && (
          <Alert className="border-yellow-500/50 bg-yellow-500/10">
            <AlertTriangle className="h-4 w-4 text-yellow-500" />
            <AlertDescription className="text-yellow-500">
              MetaAPI token not configured. Add your <code className="bg-black/30 px-1 rounded">METAAPI_TOKEN</code> to secrets first.
              Get your free token at <a href="https://metaapi.cloud" target="_blank" rel="noopener noreferrer" className="underline">metaapi.cloud</a>
            </AlertDescription>
          </Alert>
        )}

        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="broker">Broker Name</Label>
            <Input 
              id="broker" 
              placeholder="e.g., ICMarkets, XM, FXCM"
              value={formData.broker}
              onChange={(e) => setFormData(prev => ({ ...prev, broker: e.target.value }))}
              className="bg-black/50 border-white/10" 
              data-testid="input-broker"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="server">Server</Label>
            <Input 
              id="server" 
              placeholder="e.g., ICMarkets-Demo01"
              value={formData.server}
              onChange={(e) => setFormData(prev => ({ ...prev, server: e.target.value }))}
              className="bg-black/50 border-white/10"
              data-testid="input-server"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="login">Login ID</Label>
              <Input 
                id="login" 
                placeholder="Your MT5 login"
                value={formData.login}
                onChange={(e) => setFormData(prev => ({ ...prev, login: e.target.value }))}
                className="bg-black/50 border-white/10"
                data-testid="input-login"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
              <Input 
                id="password" 
                type="password"
                placeholder="Your MT5 password"
                value={formData.password}
                onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                className="bg-black/50 border-white/10"
                data-testid="input-password"
              />
            </div>
          </div>

          {isConfigured && (
            <div className="flex items-center gap-2 text-xs text-primary bg-primary/10 p-2 rounded border border-primary/20">
              <CheckCircle className="h-3 w-3" />
              <span>MetaAPI configured • Ready to connect</span>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button 
            onClick={handleConnect}
            disabled={!isConfigured || connectMutation.isPending}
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
