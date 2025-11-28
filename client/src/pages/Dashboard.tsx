import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { TradingChart } from "@/components/dashboard/TradingChart";
import { TradePanel } from "@/components/dashboard/TradePanel";
import { SignalScanner } from "@/components/dashboard/SignalScanner";
import { MetaTraderConnect } from "@/components/dashboard/MetaTraderConnect";
import { PatternRecognition } from "@/components/dashboard/PatternRecognition";
import { AccountPanel } from "@/components/dashboard/AccountPanel";
import { PositionsPanel } from "@/components/dashboard/PositionsPanel";
import { AutoTrader } from "@/components/dashboard/AutoTrader";
import { Button } from "@/components/ui/button";
import { Bell, Settings, TrendingUp, Wifi, WifiOff, BarChart3 } from "lucide-react";
import { mt5Api } from "@/lib/api";

export default function Dashboard() {
  const [connectedAccount, setConnectedAccount] = useState<{
    metaApiAccountId: string;
    mt5AccountId: string;
  } | null>(null);

  // Check for connected accounts
  const { data: accounts } = useQuery({
    queryKey: ['mt5-accounts'],
    queryFn: () => mt5Api.getAccounts('default-user'),
    refetchInterval: 5000,
  });

  // Get live account info for balance
  const { data: accountInfo } = useQuery({
    queryKey: ['live-account-info', connectedAccount?.metaApiAccountId],
    queryFn: () => connectedAccount?.metaApiAccountId 
      ? mt5Api.getLiveAccountInfo(connectedAccount.metaApiAccountId) 
      : null,
    enabled: !!connectedAccount?.metaApiAccountId,
    refetchInterval: 3000, // Reduced from 250ms for API rate limiting
    refetchIntervalInBackground: true,
    staleTime: 2000,
  });

  // Set connected account when accounts are loaded
  useEffect(() => {
    if (accounts && accounts.length > 0) {
      const connected = accounts.find((a: any) => a.isConnected && a.metaApiAccountId);
      if (connected) {
        setConnectedAccount({
          metaApiAccountId: connected.metaApiAccountId,
          mt5AccountId: connected.id,
        });
      }
    }
  }, [accounts]);

  const isConnected = !!connectedAccount?.metaApiAccountId;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col overflow-hidden">
      {/* Top Navigation */}
      <header className="h-16 border-b border-border bg-card flex items-center justify-between px-6 z-50">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded bg-white flex items-center justify-center">
              <BarChart3 className="h-5 w-5 text-black" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-white flex items-center gap-1.5">
                QUANTUM<span className="text-primary font-bold">AI</span>
              </h1>
              <p className="text-[9px] text-muted-foreground tracking-wider font-medium">PROFESSIONAL TRADING</p>
            </div>
          </div>
          <div className="h-8 w-px bg-border ml-2" />
        </div>

        <div className="flex items-center gap-4">
          {/* Connection Status */}
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium ${
            isConnected 
              ? 'bg-primary/20 text-primary border border-primary/30' 
              : 'bg-yellow-500/20 text-yellow-500 border border-yellow-500/30'
          }`}>
            {isConnected ? (
              <>
                <Wifi className="h-3 w-3" />
                <span>LIVE</span>
                {accountInfo?.broker && <span className="opacity-70">• {accountInfo.broker}</span>}
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3" />
                <span>DISCONNECTED</span>
              </>
            )}
          </div>

          <MetaTraderConnect />
          
          <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-white">
            <Bell className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-white">
            <Settings className="h-5 w-5" />
          </Button>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-6 grid grid-cols-12 gap-4 overflow-hidden">
        {/* Left Column - Account & AI Controls */}
        <div className="col-span-12 md:col-span-3 flex flex-col gap-4 h-[calc(100vh-7rem)] overflow-y-auto pb-10 scrollbar-hide">
          <AccountPanel metaApiAccountId={connectedAccount?.metaApiAccountId || null} />
          <AutoTrader 
            metaApiAccountId={connectedAccount?.metaApiAccountId || null}
            mt5AccountId={connectedAccount?.mt5AccountId || null}
            balance={accountInfo?.balance || 0}
          />
          <PatternRecognition />
        </div>

        {/* Middle Column - Main Chart & Trade Panel */}
        <div className="col-span-12 md:col-span-6 flex flex-col gap-4 h-[calc(100vh-7rem)]">
          <div className="flex-1 min-h-0">
            <TradingChart metaApiAccountId={connectedAccount?.metaApiAccountId} />
          </div>
          <div className="h-56 shrink-0">
            <TradePanel 
              metaApiAccountId={connectedAccount?.metaApiAccountId || null}
              mt5AccountId={connectedAccount?.mt5AccountId || null}
            />
          </div>
        </div>

        {/* Right Column - Positions & Signals */}
        <div className="col-span-12 md:col-span-3 flex flex-col gap-4 h-[calc(100vh-7rem)] overflow-y-auto pb-10 scrollbar-hide">
          <PositionsPanel metaApiAccountId={connectedAccount?.metaApiAccountId || null} />
          <SignalScanner />
        </div>
      </main>
    </div>
  );
}
