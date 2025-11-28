import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { TradingChart } from "@/components/dashboard/TradingChart";
import { TradePanel } from "@/components/dashboard/TradePanel";
import { SignalScanner } from "@/components/dashboard/SignalScanner";
import { MetaTraderConnect } from "@/components/dashboard/MetaTraderConnect";
import { PatternRecognition } from "@/components/dashboard/PatternRecognition";
import { AccountPanel } from "@/components/dashboard/AccountPanel";
import { PositionsPanel } from "@/components/dashboard/PositionsPanel";
import { Button } from "@/components/ui/button";
import { Settings, Wifi, WifiOff, BarChart3, LineChart, Wallet, Bot, Activity, Sun, Moon } from "lucide-react";
import { mt5Api } from "@/lib/api";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTheme } from "@/hooks/useTheme";

const TRADING_SYMBOLS = [
  { value: 'EURUSD', label: 'EUR/USD', category: 'Forex' },
  { value: 'GBPUSD', label: 'GBP/USD', category: 'Forex' },
  { value: 'USDJPY', label: 'USD/JPY', category: 'Forex' },
  { value: 'AUDUSD', label: 'AUD/USD', category: 'Forex' },
  { value: 'USDCAD', label: 'USD/CAD', category: 'Forex' },
  { value: 'XAUUSD', label: 'XAU/USD', category: 'Metals' },
  { value: 'XAGUSD', label: 'XAG/USD', category: 'Metals' },
  { value: 'BTCUSD', label: 'BTC/USD', category: 'Crypto' },
  { value: 'ETHUSD', label: 'ETH/USD', category: 'Crypto' },
  { value: 'US30', label: 'US30', category: 'Indices' },
  { value: 'US100', label: 'NASDAQ', category: 'Indices' },
  { value: 'SPX500', label: 'S&P 500', category: 'Indices' },
];

type MobileTab = 'chart' | 'account' | 'positions' | 'signals';

export default function Dashboard() {
  const [connectedAccount, setConnectedAccount] = useState<{
    metaApiAccountId: string;
    mt5AccountId: string;
  } | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState('EURUSD');
  const [mobileTab, setMobileTab] = useState<MobileTab>('chart');
  const { theme, toggleTheme } = useTheme();

  // Check for connected accounts - reduced frequency to avoid rate limits
  const { data: accounts } = useQuery({
    queryKey: ['mt5-accounts'],
    queryFn: () => mt5Api.getAccounts('default-user'),
    refetchInterval: 15000, // 15s (was 5s)
    staleTime: 10000,
  });

  // Get live account info for balance - reduced frequency to avoid rate limits
  const { data: accountInfo } = useQuery({
    queryKey: ['live-account-info', connectedAccount?.metaApiAccountId],
    queryFn: () => connectedAccount?.metaApiAccountId 
      ? mt5Api.getLiveAccountInfo(connectedAccount.metaApiAccountId) 
      : null,
    enabled: !!connectedAccount?.metaApiAccountId,
    refetchInterval: 20000, // 20s (was 3s) to reduce API calls
    refetchIntervalInBackground: false, // Don't fetch when tab is hidden
    staleTime: 15000, // Consider data fresh for 15s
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
  const currentSymbolData = TRADING_SYMBOLS.find(s => s.value === selectedSymbol);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col overflow-hidden">
      {/* Top Navigation - Mobile Optimized with Safe Area */}
      <header className="h-14 md:h-16 border-b border-border bg-card flex items-center justify-between px-3 md:px-6 z-50 shrink-0" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="flex items-center gap-2 md:gap-4">
          <div className="flex items-center gap-2">
            <div className="h-10 w-10 md:h-9 md:w-9 rounded bg-white flex items-center justify-center">
              <BarChart3 className="h-5 w-5 md:h-5 md:w-5 text-black" />
            </div>
            <div className="hidden sm:block">
              <h1 className="text-base md:text-lg font-semibold tracking-tight text-white flex items-center gap-1">
                QUANTUM<span className="text-primary font-bold">AI</span>
              </h1>
              <p className="text-[8px] md:text-[9px] text-muted-foreground tracking-wider font-medium">PROFESSIONAL TRADING</p>
            </div>
          </div>
        </div>

        {/* Symbol Switcher - Prominent on Mobile with 44px touch target */}
        <div className="flex-1 flex justify-center px-2 md:px-4">
          <Select value={selectedSymbol} onValueChange={setSelectedSymbol}>
            <SelectTrigger 
              className="w-[140px] md:w-[180px] h-11 md:h-10 bg-white/5 border-white/20 text-white font-mono text-sm md:text-base"
              data-testid="symbol-switcher"
            >
              <SelectValue>
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-primary" />
                  <span>{currentSymbolData?.label || selectedSymbol}</span>
                </div>
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="bg-[#0a0a0a] border-[#1a1a1a]">
              <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-medium">FOREX</div>
              {TRADING_SYMBOLS.filter(s => s.category === 'Forex').map(symbol => (
                <SelectItem 
                  key={symbol.value} 
                  value={symbol.value}
                  className="font-mono"
                  data-testid={`symbol-${symbol.value}`}
                >
                  {symbol.label}
                </SelectItem>
              ))}
              <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-medium mt-1">METALS</div>
              {TRADING_SYMBOLS.filter(s => s.category === 'Metals').map(symbol => (
                <SelectItem 
                  key={symbol.value} 
                  value={symbol.value}
                  className="font-mono"
                  data-testid={`symbol-${symbol.value}`}
                >
                  {symbol.label}
                </SelectItem>
              ))}
              <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-medium mt-1">CRYPTO</div>
              {TRADING_SYMBOLS.filter(s => s.category === 'Crypto').map(symbol => (
                <SelectItem 
                  key={symbol.value} 
                  value={symbol.value}
                  className="font-mono"
                  data-testid={`symbol-${symbol.value}`}
                >
                  {symbol.label}
                </SelectItem>
              ))}
              <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-medium mt-1">INDICES</div>
              {TRADING_SYMBOLS.filter(s => s.category === 'Indices').map(symbol => (
                <SelectItem 
                  key={symbol.value} 
                  value={symbol.value}
                  className="font-mono"
                  data-testid={`symbol-${symbol.value}`}
                >
                  {symbol.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-1 md:gap-3">
          {/* Connection Status - Compact on Mobile */}
          <div className={`hidden sm:flex items-center gap-2 px-2 md:px-3 py-1 md:py-1.5 rounded-full text-[10px] md:text-xs font-medium ${
            isConnected 
              ? 'bg-primary/20 text-primary border border-primary/30' 
              : 'bg-white/10 text-white/50 border border-white/20'
          }`}>
            {isConnected ? (
              <>
                <Wifi className="h-3 w-3" />
                <span className="hidden md:inline">LIVE</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3" />
                <span className="hidden md:inline">OFFLINE</span>
              </>
            )}
          </div>

          {/* Mobile: Just show status dot */}
          <div className={`sm:hidden w-2 h-2 rounded-full ${isConnected ? 'bg-primary' : 'bg-white/30'}`} />

          <div className="hidden md:block">
            <MetaTraderConnect />
          </div>
          
          <Button 
            variant="ghost" 
            size="icon" 
            className="h-11 w-11 md:h-10 md:w-10 text-muted-foreground hover:text-foreground"
            onClick={toggleTheme}
            data-testid="theme-toggle"
          >
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </Button>
        </div>
      </header>

      {/* Desktop Layout */}
      <main className="hidden md:flex flex-1 p-4 md:p-6 gap-4 overflow-hidden">
        {/* Left Column - Account & Patterns */}
        <div className="w-[280px] flex flex-col gap-4 h-[calc(100vh-7rem)] overflow-y-auto pb-10 scrollbar-hide">
          <AccountPanel metaApiAccountId={connectedAccount?.metaApiAccountId || null} mt5AccountId={connectedAccount?.mt5AccountId || null} />
          <PatternRecognition />
          <SignalScanner />
        </div>

        {/* Middle Column - Main Chart & Trade Panel */}
        <div className="flex-1 flex flex-col gap-4 h-[calc(100vh-7rem)]">
          <div className="flex-1 min-h-0">
            <TradingChart metaApiAccountId={connectedAccount?.metaApiAccountId} selectedSymbol={selectedSymbol} />
          </div>
          <div className="h-56 shrink-0">
            <TradePanel 
              metaApiAccountId={connectedAccount?.metaApiAccountId || null}
              mt5AccountId={connectedAccount?.mt5AccountId || null}
              selectedSymbol={selectedSymbol}
            />
          </div>
        </div>

        {/* Right Column - AI Trader & Positions (Combined) */}
        <div className="w-[320px] flex flex-col gap-4 h-[calc(100vh-7rem)] overflow-y-auto pb-10 scrollbar-hide">
          <PositionsPanel 
            metaApiAccountId={connectedAccount?.metaApiAccountId || null}
            mt5AccountId={connectedAccount?.mt5AccountId || null}
            balance={accountInfo?.balance || 0}
          />
        </div>
      </main>

      {/* Mobile Layout with Tabs */}
      <main className="md:hidden flex-1 flex flex-col overflow-hidden">
        {/* Mobile Content Area */}
        <div className="flex-1 overflow-y-auto p-3 pb-20">
          {mobileTab === 'chart' && (
            <div className="space-y-3">
              <div className="h-[300px]">
                <TradingChart metaApiAccountId={connectedAccount?.metaApiAccountId} selectedSymbol={selectedSymbol} />
              </div>
              <TradePanel 
                metaApiAccountId={connectedAccount?.metaApiAccountId || null}
                mt5AccountId={connectedAccount?.mt5AccountId || null}
                selectedSymbol={selectedSymbol}
              />
              <PatternRecognition />
            </div>
          )}
          
          {mobileTab === 'account' && (
            <div className="space-y-3">
              <MetaTraderConnect />
              <AccountPanel metaApiAccountId={connectedAccount?.metaApiAccountId || null} mt5AccountId={connectedAccount?.mt5AccountId || null} />
            </div>
          )}
          
          {mobileTab === 'positions' && (
            <div className="space-y-3">
              <PositionsPanel 
                metaApiAccountId={connectedAccount?.metaApiAccountId || null}
                mt5AccountId={connectedAccount?.mt5AccountId || null}
                balance={accountInfo?.balance || 0}
              />
            </div>
          )}
          
          {mobileTab === 'signals' && (
            <div className="space-y-3">
              <SignalScanner />
              <PatternRecognition />
            </div>
          )}
        </div>

        {/* Mobile Bottom Navigation with Safe Area */}
        <nav className="fixed bottom-0 left-0 right-0 bg-[#0a0a0a] border-t border-[#1a1a1a] flex items-center justify-around px-2 z-50" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
          <button
            onClick={() => setMobileTab('chart')}
            className={`flex flex-col items-center justify-center gap-1 min-h-[56px] min-w-[72px] px-3 rounded-lg transition-colors ${
              mobileTab === 'chart' ? 'text-primary bg-primary/10' : 'text-white/50'
            }`}
            data-testid="mobile-tab-chart"
          >
            <LineChart className="h-6 w-6" />
            <span className="text-[11px] font-medium">Chart</span>
          </button>
          
          <button
            onClick={() => setMobileTab('account')}
            className={`flex flex-col items-center justify-center gap-1 min-h-[56px] min-w-[72px] px-3 rounded-lg transition-colors ${
              mobileTab === 'account' ? 'text-primary bg-primary/10' : 'text-white/50'
            }`}
            data-testid="mobile-tab-account"
          >
            <Wallet className="h-6 w-6" />
            <span className="text-[11px] font-medium">Account</span>
          </button>
          
          <button
            onClick={() => setMobileTab('positions')}
            className={`flex flex-col items-center justify-center gap-1 min-h-[56px] min-w-[72px] px-3 rounded-lg transition-colors ${
              mobileTab === 'positions' ? 'text-primary bg-primary/10' : 'text-white/50'
            }`}
            data-testid="mobile-tab-positions"
          >
            <Activity className="h-6 w-6" />
            <span className="text-[11px] font-medium">Positions</span>
          </button>
          
          <button
            onClick={() => setMobileTab('signals')}
            className={`flex flex-col items-center justify-center gap-1 min-h-[56px] min-w-[72px] px-3 rounded-lg transition-colors ${
              mobileTab === 'signals' ? 'text-primary bg-primary/10' : 'text-white/50'
            }`}
            data-testid="mobile-tab-signals"
          >
            <Bot className="h-6 w-6" />
            <span className="text-[11px] font-medium">Signals</span>
          </button>
        </nav>
      </main>
    </div>
  );
}
