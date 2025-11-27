import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckCircle, Link as LinkIcon, Server } from "lucide-react";
import { useState } from "react";

export function MetaTraderConnect() {
  const [connected, setConnected] = useState(true);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className={`
          h-9 border-dashed
          ${connected 
            ? "border-primary/50 text-primary bg-primary/5 hover:bg-primary/10" 
            : "border-muted-foreground text-muted-foreground"}
        `}>
          {connected ? (
            <>
              <CheckCircle className="h-4 w-4 mr-2" />
              MT5 CONNECTED
            </>
          ) : (
            <>
              <LinkIcon className="h-4 w-4 mr-2" />
              LINK MT5 ACCOUNT
            </>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="glass-panel border-primary/20 sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Server className="h-5 w-5 text-primary" />
            MetaTrader 5 Connection
          </DialogTitle>
          <DialogDescription>
            Securely link your broker account for auto-execution.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="broker">Broker Server</Label>
            <Input id="broker" defaultValue="ICMarkets-Demo01" className="bg-black/50 border-white/10" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="login">Login ID</Label>
            <Input id="login" defaultValue="55029122" className="bg-black/50 border-white/10" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" defaultValue="********" className="bg-black/50 border-white/10" />
          </div>
          <div className="flex items-center gap-2 text-xs text-primary bg-primary/10 p-2 rounded border border-primary/20">
            <CheckCircle className="h-3 w-3" />
            <span>Ping: 1.2ms • Connection Secure • AI Permissions Granted</span>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConnected(false)}>Disconnect</Button>
          <Button onClick={() => setConnected(true)}>Update Connection</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
