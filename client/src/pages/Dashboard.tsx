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
import { FloatingPositions } from "@/components/dashboard/FloatingPositions";
import { FloatingTrade } from "@/components/dashboard/FloatingTrade";
import { NotificationCenter } from "@/components/dashboard/NotificationCenter";
import { Button } from "@/components/ui/button";
import { 
  Zap, Wifi, WifiOff, TrendingUp, TrendingDown, 
  LineChart, Wallet, Bot, Activity, Sun, Moon,
  ChevronDown, Shield, Target, Brain, Sparkles,
  Monitor, Smartphone, Layers, LayoutGrid
} from "lucide-react";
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

type MobileTab = 'chart' | 'account' | 'positions' | 'ai';
type ViewMode = 'desktop' | 'ios';

import { type TradeMarker } from "@/components/dashboard/TradingChart";

export default function Dashboard() {
  const [connectedAccount, setConnectedAccount] = useState<{
    metaApiAccountId: string;
    mt5AccountId: string;
  } | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState('EURUSD');
  const [mobileTab, setMobileTab] = useState<MobileTab>('chart');
  const [viewMode, setViewMode] = useState<ViewMode>('desktop');
  const [showFloatingPositions, setShowFloatingPositions] = useState(false);
  const [showFloatingTrade, setShowFloatingTrade] = useState(false);
  const [tradeMarkers, setTradeMarkers] = useState<TradeMarker[]>([]);
  const { theme, toggleTheme } = useTheme();

  const { data: accounts } = useQuery({
    queryKey: ['mt5-accounts'],
    queryFn: () => mt5Api.getAccounts('default-user'),
    refetchInterval: 10000, // 10s - accounts don't change often
    staleTime: 5000,
  });

  const { data: accountInfo } = useQuery({
    queryKey: ['live-account-info', connectedAccount?.metaApiAccountId],
    queryFn: () => connectedAccount?.metaApiAccountId 
      ? mt5Api.getLiveAccountInfo(connectedAccount.metaApiAccountId) 
      : null,
    enabled: !!connectedAccount?.metaApiAccountId,
    refetchInterval: 30000, // 30s - reduced to avoid rate limits
    refetchIntervalInBackground: false,
    staleTime: 25000,
  });

  // Centralized positions query - shared across all components
  const { data: positionsData } = useQuery({
    queryKey: ['positions', connectedAccount?.metaApiAccountId],
    queryFn: async () => {
      if (!connectedAccount?.metaApiAccountId) return { positions: [] };
      return mt5Api.getPositions(connectedAccount.metaApiAccountId);
    },
    enabled: !!connectedAccount?.metaApiAccountId,
    refetchInterval: 20000, // 20s
    staleTime: 15000,
  });

  const positions = positionsData?.positions || [];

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
  const isRateLimited = accountInfo?._meta?.rateLimited === true;
  const balance = accountInfo?.balance ?? null;
  const equity = accountInfo?.equity ?? null;
  const dailyPL = (equity !== null && balance !== null) ? equity - balance : null;
  const dailyPLPercent = (balance !== null && balance > 0 && dailyPL !== null) ? (dailyPL / balance) * 100 : null;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col overflow-hidden">
      {/* Premium Header Bar */}
      <header className="h-16 md:h-18 border-b border-border/50 bg-card/80 backdrop-blur-xl flex items-center justify-between px-4 md:px-6 z-50 shrink-0 safe-top">
        {/* Logo & Brand */}
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center shadow-lg glow-primary">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <div className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-primary animate-pulse" />
          </div>
          <div className="hidden sm:block">
            <h1 className="text-lg font-bold tracking-tight flex items-center gap-1">
              <span className="text-gradient">QUANTUM</span>
              <span className="text-foreground">AI</span>
            </h1>
            <p className="text-[10px] text-muted-foreground tracking-widest font-medium uppercase">Professional Trading</p>
          </div>
        </div>

        {/* Center: Live Stats Bar */}
        <div className="hidden lg:flex items-center gap-6 px-6 py-2 rounded-2xl bg-secondary/50 border border-border/50">
          {/* Balance */}
          <div className="text-center">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Balance</p>
            <p className="text-sm font-bold mono-nums">
              {!isConnected ? '---' : balance !== null ? `$${balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : (
                <span className="text-muted-foreground animate-pulse">Loading...</span>
              )}
            </p>
          </div>
          
          <div className="w-px h-8 bg-border/50" />
          
          {/* Equity */}
          <div className="text-center">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Equity</p>
            <p className="text-sm font-bold mono-nums">
              {!isConnected ? '---' : equity !== null ? `$${equity.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : (
                <span className="text-muted-foreground animate-pulse">Loading...</span>
              )}
            </p>
          </div>
          
          <div className="w-px h-8 bg-border/50" />
          
          {/* Daily P/L */}
          <div className="text-center">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Daily P/L</p>
            <div className="flex items-center gap-1">
              {dailyPL !== null && dailyPL >= 0 ? (
                <TrendingUp className="h-3.5 w-3.5 text-primary" />
              ) : dailyPL !== null ? (
                <TrendingDown className="h-3.5 w-3.5 text-destructive" />
              ) : null}
              <p className={`text-sm font-bold mono-nums ${dailyPL !== null && dailyPL >= 0 ? 'text-primary' : dailyPL !== null ? 'text-destructive' : 'text-muted-foreground'}`}>
                {!isConnected ? '---' : dailyPL !== null && dailyPLPercent !== null ? `${dailyPL >= 0 ? '+' : ''}$${dailyPL.toFixed(2)} (${dailyPLPercent.toFixed(1)}%)` : (
                  <span className="animate-pulse">Loading...</span>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Symbol Switcher */}
        <div className="flex lg:hidden flex-1 justify-center px-2">
          <Select value={selectedSymbol} onValueChange={setSelectedSymbol}>
            <SelectTrigger 
              className="w-[130px] h-10 bg-secondary/50 border-border/50 font-mono text-sm"
              data-testid="symbol-switcher"
            >
              <SelectValue>
                <div className="flex items-center gap-2">
                  <Activity className="h-3.5 w-3.5 text-primary" />
                  <span>{currentSymbolData?.label || selectedSymbol}</span>
                </div>
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="bg-card border-border">
              <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold tracking-wider">FOREX</div>
              {TRADING_SYMBOLS.filter(s => s.category === 'Forex').map(symbol => (
                <SelectItem key={symbol.value} value={symbol.value} className="font-mono" data-testid={`symbol-${symbol.value}`}>
                  {symbol.label}
                </SelectItem>
              ))}
              <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold tracking-wider mt-1">METALS</div>
              {TRADING_SYMBOLS.filter(s => s.category === 'Metals').map(symbol => (
                <SelectItem key={symbol.value} value={symbol.value} className="font-mono" data-testid={`symbol-${symbol.value}`}>
                  {symbol.label}
                </SelectItem>
              ))}
              <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold tracking-wider mt-1">CRYPTO</div>
              {TRADING_SYMBOLS.filter(s => s.category === 'Crypto').map(symbol => (
                <SelectItem key={symbol.value} value={symbol.value} className="font-mono" data-testid={`symbol-${symbol.value}`}>
                  {symbol.label}
                </SelectItem>
              ))}
              <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold tracking-wider mt-1">INDICES</div>
              {TRADING_SYMBOLS.filter(s => s.category === 'Indices').map(symbol => (
                <SelectItem key={symbol.value} value={symbol.value} className="font-mono" data-testid={`symbol-${symbol.value}`}>
                  {symbol.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 md:gap-3">
          {/* Connection Status */}
          {isConnected ? (
            <div className="badge-live">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
              </span>
              <span className="hidden sm:inline">LIVE</span>
            </div>
          ) : (
            <div className="badge-offline">
              <WifiOff className="h-3 w-3" />
              <span className="hidden sm:inline">OFFLINE</span>
            </div>
          )}

          <div className="hidden md:block">
            <MetaTraderConnect />
          </div>

          {/* Floating Panel Toggles */}
          <div className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-secondary/50 border border-border/50">
            <Button
              variant={showFloatingPositions ? 'default' : 'ghost'}
              size="sm"
              className={`h-8 px-3 rounded-lg ${showFloatingPositions ? 'bg-primary text-primary-foreground' : ''}`}
              onClick={() => setShowFloatingPositions(!showFloatingPositions)}
              data-testid="toggle-positions"
            >
              <Layers className="h-4 w-4 mr-1" />
              <span className="text-xs">Positions</span>
            </Button>
            <Button
              variant={showFloatingTrade ? 'default' : 'ghost'}
              size="sm"
              className={`h-8 px-3 rounded-lg ${showFloatingTrade ? 'bg-chart-4 text-white' : ''}`}
              onClick={() => setShowFloatingTrade(!showFloatingTrade)}
              data-testid="toggle-trade"
            >
              <Target className="h-4 w-4 mr-1" />
              <span className="text-xs">Trade</span>
            </Button>
          </div>

          {/* View Mode Toggle */}
          <div className="hidden lg:flex items-center gap-1 p-1 rounded-xl bg-secondary/50 border border-border/50">
            <Button
              variant={viewMode === 'desktop' ? 'default' : 'ghost'}
              size="sm"
              className={`h-8 px-2 rounded-lg ${viewMode === 'desktop' ? 'bg-primary text-primary-foreground' : ''}`}
              onClick={() => setViewMode('desktop')}
              data-testid="view-desktop"
            >
              <Monitor className="h-4 w-4" />
            </Button>
            <Button
              variant={viewMode === 'ios' ? 'default' : 'ghost'}
              size="sm"
              className={`h-8 px-2 rounded-lg ${viewMode === 'ios' ? 'bg-primary text-primary-foreground' : ''}`}
              onClick={() => setViewMode('ios')}
              data-testid="view-ios"
            >
              <Smartphone className="h-4 w-4" />
            </Button>
          </div>

          {/* Notification Center */}
          <NotificationCenter metaApiAccountId={connectedAccount?.metaApiAccountId} />
          
          <Button 
            variant="ghost" 
            size="icon" 
            className="h-10 w-10 rounded-xl hover:bg-secondary"
            onClick={toggleTheme}
            data-testid="theme-toggle"
          >
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </Button>
        </div>
      </header>

      {/* Desktop Layout - Optimized Command Center */}
      <main className={`hidden md:flex flex-1 p-4 lg:p-6 gap-4 lg:gap-6 overflow-hidden ${viewMode === 'ios' ? 'flex-col' : ''}`}>
        {/* Left Column - Intelligence Hub (hidden in iOS mode) */}
        <div className={`${viewMode === 'ios' ? 'hidden' : 'w-[300px] lg:w-[320px]'} flex flex-col gap-4 h-[calc(100vh-6rem)] overflow-y-auto scrollbar-thin pr-1`}>
          {/* Quick Stats Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="stat-card">
              <div className="flex items-center gap-2 mb-2">
                <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Shield className="h-4 w-4 text-primary" />
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Risk Level</p>
              <p className="text-lg font-bold text-primary">LOW</p>
            </div>
            <div className="stat-card">
              <div className="flex items-center gap-2 mb-2">
                <div className="h-8 w-8 rounded-lg bg-chart-2/10 flex items-center justify-center">
                  <Target className="h-4 w-4 text-chart-2" />
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Win Rate</p>
              <p className="text-lg font-bold">72.5%</p>
            </div>
          </div>

          {/* Account Panel */}
          <AccountPanel 
            metaApiAccountId={connectedAccount?.metaApiAccountId || null} 
            mt5AccountId={connectedAccount?.mt5AccountId || null} 
          />
          
          {/* Pattern Recognition */}
          <PatternRecognition />
          
          {/* Signal Scanner */}
          <SignalScanner />
        </div>

        {/* Center Column - Main Trading View */}
        <div className={`flex-1 flex flex-col gap-4 ${viewMode === 'ios' ? 'h-auto' : 'h-[calc(100vh-6rem)]'} min-w-0`}>
          {/* Symbol Bar for Desktop */}
          <div className="hidden lg:flex items-center justify-between px-4 py-3 bg-card/50 rounded-xl border border-border/50">
            <div className="flex items-center gap-4">
              <Select value={selectedSymbol} onValueChange={setSelectedSymbol}>
                <SelectTrigger className="w-[160px] h-9 bg-secondary/50 border-0 font-mono" data-testid="symbol-switcher-desktop">
                  <SelectValue>
                    <div className="flex items-center gap-2">
                      <Activity className="h-4 w-4 text-primary" />
                      <span className="font-bold">{currentSymbolData?.label || selectedSymbol}</span>
                    </div>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="bg-card border-border">
                  <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold tracking-wider">FOREX</div>
                  {TRADING_SYMBOLS.filter(s => s.category === 'Forex').map(symbol => (
                    <SelectItem key={symbol.value} value={symbol.value} className="font-mono" data-testid={`desktop-symbol-${symbol.value}`}>
                      {symbol.label}
                    </SelectItem>
                  ))}
                  <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold tracking-wider mt-1">METALS</div>
                  {TRADING_SYMBOLS.filter(s => s.category === 'Metals').map(symbol => (
                    <SelectItem key={symbol.value} value={symbol.value} className="font-mono" data-testid={`desktop-symbol-${symbol.value}`}>
                      {symbol.label}
                    </SelectItem>
                  ))}
                  <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold tracking-wider mt-1">CRYPTO</div>
                  {TRADING_SYMBOLS.filter(s => s.category === 'Crypto').map(symbol => (
                    <SelectItem key={symbol.value} value={symbol.value} className="font-mono" data-testid={`desktop-symbol-${symbol.value}`}>
                      {symbol.label}
                    </SelectItem>
                  ))}
                  <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold tracking-wider mt-1">INDICES</div>
                  {TRADING_SYMBOLS.filter(s => s.category === 'Indices').map(symbol => (
                    <SelectItem key={symbol.value} value={symbol.value} className="font-mono" data-testid={`desktop-symbol-${symbol.value}`}>
                      {symbol.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Spread:</span>
                <span className="font-mono font-medium">1.2</span>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20">
                <Brain className="h-4 w-4 text-primary" />
                <span className="text-xs font-medium text-primary">AI Active</span>
              </div>
            </div>
          </div>
          
          {/* Chart */}
          <div className="flex-1 min-h-[300px] rounded-xl overflow-hidden border border-border/50">
            <TradingChart metaApiAccountId={connectedAccount?.metaApiAccountId} selectedSymbol={selectedSymbol} tradeMarkers={tradeMarkers} />
          </div>
          
          {/* Trade Panel */}
          <div className="h-52 lg:h-56 shrink-0">
            <TradePanel 
              metaApiAccountId={connectedAccount?.metaApiAccountId || null}
              mt5AccountId={connectedAccount?.mt5AccountId || null}
              selectedSymbol={selectedSymbol}
            />
          </div>
        </div>

        {/* Right Column - AI Trader & Positions */}
        <div className={`${viewMode === 'ios' ? 'w-full' : 'w-[380px] lg:w-[420px] xl:w-[480px]'} flex flex-col gap-4 h-[calc(100vh-6rem)] overflow-y-auto scrollbar-thin pl-1`}>
          {/* AutoTrader - THE MAIN AI TRADING COMPONENT */}
          <AutoTrader 
            metaApiAccountId={connectedAccount?.metaApiAccountId || null}
            mt5AccountId={connectedAccount?.mt5AccountId || null}
            balance={accountInfo?.balance || 0}
            onTradeMarkersChange={setTradeMarkers}
          />
          
          <PositionsPanel 
            metaApiAccountId={connectedAccount?.metaApiAccountId || null}
            mt5AccountId={connectedAccount?.mt5AccountId || null}
            balance={accountInfo?.balance || 0}
          />
        </div>
      </main>

      {/* Mobile Layout */}
      <main className="md:hidden flex-1 flex flex-col overflow-hidden">
        {/* Mobile Stats Bar */}
        {isConnected && (
          <div className="flex items-center justify-around px-4 py-3 bg-card/50 border-b border-border/30">
            <div className="text-center">
              <p className="text-[9px] text-muted-foreground uppercase">Balance</p>
              <p className="text-sm font-bold mono-nums">
                {balance !== null ? `$${balance.toFixed(2)}` : <span className="animate-pulse">...</span>}
              </p>
            </div>
            <div className="w-px h-8 bg-border/30" />
            <div className="text-center">
              <p className="text-[9px] text-muted-foreground uppercase">Equity</p>
              <p className="text-sm font-bold mono-nums">
                {equity !== null ? `$${equity.toFixed(2)}` : <span className="animate-pulse">...</span>}
              </p>
            </div>
            <div className="w-px h-8 bg-border/30" />
            <div className="text-center">
              <p className="text-[9px] text-muted-foreground uppercase">P/L</p>
              <p className={`text-sm font-bold mono-nums ${dailyPL !== null && dailyPL >= 0 ? 'text-primary' : dailyPL !== null ? 'text-destructive' : 'text-muted-foreground'}`}>
                {dailyPL !== null ? `${dailyPL >= 0 ? '+' : ''}$${dailyPL.toFixed(2)}` : <span className="animate-pulse">...</span>}
              </p>
            </div>
          </div>
        )}

        {/* Mobile Content */}
        <div className="flex-1 overflow-y-auto p-3 pb-24 scrollbar-hide">
          {mobileTab === 'chart' && (
            <div className="space-y-4">
              <div className="h-[280px] rounded-xl overflow-hidden border border-border/50">
                <TradingChart metaApiAccountId={connectedAccount?.metaApiAccountId} selectedSymbol={selectedSymbol} tradeMarkers={tradeMarkers} />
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
            <div className="space-y-4">
              <MetaTraderConnect />
              <AccountPanel 
                metaApiAccountId={connectedAccount?.metaApiAccountId || null} 
                mt5AccountId={connectedAccount?.mt5AccountId || null} 
              />
            </div>
          )}
          
          {mobileTab === 'positions' && (
            <PositionsPanel 
              metaApiAccountId={connectedAccount?.metaApiAccountId || null}
              mt5AccountId={connectedAccount?.mt5AccountId || null}
              balance={accountInfo?.balance || 0}
            />
          )}
          
          {mobileTab === 'ai' && (
            <div className="space-y-4">
              <AutoTrader 
                metaApiAccountId={connectedAccount?.metaApiAccountId || null}
                mt5AccountId={connectedAccount?.mt5AccountId || null}
                balance={accountInfo?.balance || 0}
                onTradeMarkersChange={setTradeMarkers}
              />
              <SignalScanner />
              <PatternRecognition />
            </div>
          )}
        </div>

        {/* Mobile Bottom Navigation */}
        <nav className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur-xl border-t border-border/50 z-50 safe-bottom">
          <div className="flex items-center justify-around px-2 py-2">
            <button
              onClick={() => setMobileTab('chart')}
              className={`flex flex-col items-center justify-center gap-1 min-h-[52px] min-w-[64px] px-3 rounded-xl transition-all ${
                mobileTab === 'chart' 
                  ? 'text-primary bg-primary/10' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              data-testid="mobile-tab-chart"
            >
              <LineChart className="h-5 w-5" />
              <span className="text-[10px] font-medium">Chart</span>
            </button>
            
            <button
              onClick={() => setMobileTab('account')}
              className={`flex flex-col items-center justify-center gap-1 min-h-[52px] min-w-[64px] px-3 rounded-xl transition-all ${
                mobileTab === 'account' 
                  ? 'text-primary bg-primary/10' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              data-testid="mobile-tab-account"
            >
              <Wallet className="h-5 w-5" />
              <span className="text-[10px] font-medium">Account</span>
            </button>
            
            <button
              onClick={() => setMobileTab('positions')}
              className={`flex flex-col items-center justify-center gap-1 min-h-[52px] min-w-[64px] px-3 rounded-xl transition-all ${
                mobileTab === 'positions' 
                  ? 'text-primary bg-primary/10' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              data-testid="mobile-tab-positions"
            >
              <Activity className="h-5 w-5" />
              <span className="text-[10px] font-medium">Trades</span>
            </button>
            
            <button
              onClick={() => setMobileTab('ai')}
              className={`flex flex-col items-center justify-center gap-1 min-h-[52px] min-w-[64px] px-3 rounded-xl transition-all ${
                mobileTab === 'ai' 
                  ? 'text-primary bg-primary/10' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              data-testid="mobile-tab-ai"
            >
              <Sparkles className="h-5 w-5" />
              <span className="text-[10px] font-medium">AI</span>
            </button>
          </div>
        </nav>
      </main>

      {/* Floating Panels */}
      <FloatingPositions
        metaApiAccountId={connectedAccount?.metaApiAccountId || null}
        mt5AccountId={connectedAccount?.mt5AccountId || null}
        isOpen={showFloatingPositions}
        onClose={() => setShowFloatingPositions(false)}
        defaultPosition={{ x: window.innerWidth - 450, y: 90 }}
      />
      
      <FloatingTrade
        metaApiAccountId={connectedAccount?.metaApiAccountId || null}
        mt5AccountId={connectedAccount?.mt5AccountId || null}
        selectedSymbol={selectedSymbol}
        isOpen={showFloatingTrade}
        onClose={() => setShowFloatingTrade(false)}
        defaultPosition={{ x: 80, y: 200 }}
      />
    </div>
  );
}
