import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { TradingChart } from "@/components/dashboard/TradingChart";
import { TradePanel } from "@/components/dashboard/TradePanel";
import { SignalScanner } from "@/components/dashboard/SignalScanner";
import { MetaTraderConnect } from "@/components/dashboard/MetaTraderConnect";
import { PatternRecognition } from "@/components/dashboard/PatternRecognition";
import { AccountPanel } from "@/components/dashboard/AccountPanel";
import { TradesPanel } from "@/components/dashboard/TradesPanel";
import { AutoTrader } from "@/components/dashboard/AutoTrader";
import { CryptoMarket } from "@/components/dashboard/CryptoMarket";
import { FloatingPositions } from "@/components/dashboard/FloatingPositions";
import { FloatingTrade } from "@/components/dashboard/FloatingTrade";
import { NotificationCenter } from "@/components/dashboard/NotificationCenter";
import { KrakenExchange } from "@/components/dashboard/KrakenExchange";
import { CryptoChart } from "@/components/dashboard/CryptoChart";
import { CryptoTradePanel } from "@/components/dashboard/CryptoTradePanel";
import { CryptoPositions } from "@/components/dashboard/CryptoPositions";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Zap, Wifi, WifiOff, TrendingUp, TrendingDown, 
  LineChart, Wallet, Bot, Activity, Sun, Moon,
  ChevronDown, Shield, Target, Brain, Sparkles,
  Monitor, Smartphone, Layers, LayoutGrid, Clock,
  Bitcoin, DollarSign
} from "lucide-react";
import { mt5Api, krakenApi } from "@/lib/api";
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
  { value: 'SOLUSD', label: 'SOL/USD', category: 'Crypto' },
  { value: 'XRPUSD', label: 'XRP/USD', category: 'Crypto' },
  { value: 'ADAUSD', label: 'ADA/USD', category: 'Crypto' },
  { value: 'DOGEUSD', label: 'DOGE/USD', category: 'Crypto' },
  { value: 'DOTUSD', label: 'DOT/USD', category: 'Crypto' },
  { value: 'AVAXUSD', label: 'AVAX/USD', category: 'Crypto' },
  { value: 'MATICUSD', label: 'MATIC/USD', category: 'Crypto' },
  { value: 'LINKUSD', label: 'LINK/USD', category: 'Crypto' },
  { value: 'BNBUSD', label: 'BNB/USD', category: 'Crypto' },
  { value: 'LTCUSD', label: 'LTC/USD', category: 'Crypto' },
  { value: 'US30', label: 'US30', category: 'Indices' },
  { value: 'US100', label: 'NASDAQ', category: 'Indices' },
  { value: 'SPX500', label: 'S&P 500', category: 'Indices' },
];

type MobileTab = 'chart' | 'account' | 'positions' | 'ai';
type ViewMode = 'desktop' | 'ios';
type MarketTab = 'forex' | 'crypto';

import { type TradeMarker } from "@/components/dashboard/TradingChart";

const CRYPTO_SYMBOLS = [
  { value: 'BTCUSD', label: 'BTC/USD' },
  { value: 'ETHUSD', label: 'ETH/USD' },
  { value: 'SOLUSD', label: 'SOL/USD' },
  { value: 'XRPUSD', label: 'XRP/USD' },
  { value: 'ADAUSD', label: 'ADA/USD' },
  { value: 'DOGEUSD', label: 'DOGE/USD' },
  { value: 'DOTUSD', label: 'DOT/USD' },
  { value: 'AVAXUSD', label: 'AVAX/USD' },
  { value: 'LINKUSD', label: 'LINK/USD' },
  { value: 'LTCUSD', label: 'LTC/USD' },
  { value: 'BCHUSD', label: 'BCH/USD' },
  { value: 'ATOMUSD', label: 'ATOM/USD' },
];

export default function Dashboard() {
  const [connectedAccount, setConnectedAccount] = useState<{
    metaApiAccountId: string;
    mt5AccountId: string;
  } | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState('EURUSD');
  const [selectedCryptoSymbol, setSelectedCryptoSymbol] = useState('BTCUSD');
  const [mobileTab, setMobileTab] = useState<MobileTab>('chart');
  const [viewMode, setViewMode] = useState<ViewMode>('desktop');
  const [marketTab, setMarketTab] = useState<MarketTab>('forex');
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

  const { data: krakenAccounts } = useQuery({
    queryKey: ['kraken-accounts'],
    queryFn: () => krakenApi.getAccounts('default-user'),
    refetchInterval: 30000,
  });

  const connectedKrakenAccount = krakenAccounts?.find((a: any) => a.isConnected);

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

  // Market Status - Forex markets open Sunday 5PM ET to Friday 5PM ET
  const [marketStatus, setMarketStatus] = useState<{
    isOpen: boolean;
    session: string;
    nextEvent: string;
    timeUntil: string;
  }>({ isOpen: false, session: 'Closed', nextEvent: 'Market Opens', timeUntil: '' });

  useEffect(() => {
    const updateMarketStatus = () => {
      const now = new Date();
      const utcDay = now.getUTCDay();
      const utcHour = now.getUTCHours();
      const utcMinute = now.getUTCMinutes();
      const utcTime = utcHour + utcMinute / 60;
      
      // Forex market hours (UTC):
      // Opens: Sunday 22:00 UTC (5PM ET)
      // Closes: Friday 22:00 UTC (5PM ET)
      // Sessions (UTC):
      // Sydney: 21:00-06:00 (overlaps with Tokyo)
      // Tokyo: 00:00-09:00 (major Asian session)
      // London: 07:00-16:00 (major European session)
      // New York: 12:00-21:00 (major US session)
      
      let isOpen = false;
      let session = 'Closed';
      let nextEvent = 'Opens';
      let timeUntil = '';
      
      const formatTime = (hours: number) => {
        const h = Math.floor(hours);
        const m = Math.floor((hours - h) * 60);
        if (h === 0) return `${m}m`;
        return m > 0 ? `${h}h ${m}m` : `${h}h`;
      };
      
      // Determine if market is open and current session
      const getSessionAndNext = (utcTime: number) => {
        // Sessions with overlaps - show primary session
        if (utcTime >= 0 && utcTime < 6) {
          // Early morning: Tokyo/Sydney overlap
          return { session: 'Tokyo', nextEvent: 'London', nextTime: 7 };
        } else if (utcTime >= 6 && utcTime < 7) {
          // Sydney closing, Tokyo still active
          return { session: 'Tokyo', nextEvent: 'London', nextTime: 7 };
        } else if (utcTime >= 7 && utcTime < 9) {
          // Tokyo/London overlap
          return { session: 'London', nextEvent: 'Tokyo Close', nextTime: 9 };
        } else if (utcTime >= 9 && utcTime < 12) {
          // London session
          return { session: 'London', nextEvent: 'New York', nextTime: 12 };
        } else if (utcTime >= 12 && utcTime < 16) {
          // London/NY overlap - highest liquidity
          return { session: 'London/NY', nextEvent: 'London Close', nextTime: 16 };
        } else if (utcTime >= 16 && utcTime < 21) {
          // NY session
          return { session: 'New York', nextEvent: 'NY Close', nextTime: 21 };
        } else if (utcTime >= 21 && utcTime < 24) {
          // NY closing, Sydney opening
          return { session: 'Sydney', nextEvent: 'Tokyo', nextTime: 24 };
        }
        return { session: 'Sydney', nextEvent: 'Tokyo', nextTime: 0 };
      };
      
      // Check if market is open based on day and time
      if (utcDay === 0) {
        // Sunday - opens at 22:00 UTC
        if (utcTime >= 22) {
          isOpen = true;
          session = 'Sydney';
          nextEvent = 'Tokyo';
          timeUntil = formatTime(24 - utcTime); // Time until Tokyo at 00:00
        } else {
          // Market closed - calculate time until open
          timeUntil = formatTime(22 - utcTime);
        }
      } else if (utcDay === 6) {
        // Saturday - market closed all day
        // Time until Sunday 22:00 UTC (24h until midnight + 22h)
        timeUntil = formatTime(24 - utcTime + 22);
      } else if (utcDay === 5) {
        // Friday - closes at 22:00 UTC
        if (utcTime < 22) {
          isOpen = true;
          const { session: s, nextEvent: ne, nextTime } = getSessionAndNext(utcTime);
          session = s;
          // Show normal session transitions, but if close is coming soon (< 2h), show close time
          if (22 - utcTime < 2) {
            nextEvent = 'Closes';
            timeUntil = formatTime(22 - utcTime);
          } else {
            nextEvent = ne;
            let hoursUntil = nextTime - utcTime;
            if (hoursUntil < 0 || nextTime > 22) {
              // If next session is after market close, show close time
              nextEvent = 'Closes';
              hoursUntil = 22 - utcTime;
            }
            timeUntil = formatTime(hoursUntil);
          }
        } else {
          // After Friday close - time until Sunday 22:00
          timeUntil = formatTime(24 - utcTime + 24 + 22);
        }
      } else {
        // Monday-Thursday - market open 24h
        isOpen = true;
        const { session: s, nextEvent: ne, nextTime } = getSessionAndNext(utcTime);
        session = s;
        nextEvent = ne;
        // Calculate time until next session
        let hoursUntil = nextTime - utcTime;
        if (hoursUntil < 0) hoursUntil += 24;
        timeUntil = formatTime(hoursUntil);
      }
      
      setMarketStatus({ isOpen, session, nextEvent, timeUntil });
    };
    
    updateMarketStatus();
    const interval = setInterval(updateMarketStatus, 30000); // Update every 30 seconds
    return () => clearInterval(interval);
  }, []);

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
          {/* Market Status Indicator */}
          <div 
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
              marketStatus.isOpen 
                ? 'bg-primary/10 border-primary/30 text-primary' 
                : 'bg-orange-500/10 border-orange-500/30 text-orange-500'
            }`}
            data-testid="market-status-indicator"
            title={marketStatus.isOpen 
              ? `${marketStatus.session} Session | ${marketStatus.nextEvent} in ${marketStatus.timeUntil}`
              : `Market Closed | Opens in ${marketStatus.timeUntil}`
            }
          >
            <div className="relative flex-shrink-0">
              <Clock className="h-3.5 w-3.5" />
              {marketStatus.isOpen && (
                <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-primary animate-pulse" />
              )}
            </div>
            {marketStatus.isOpen ? (
              <div className="hidden sm:flex items-center gap-2">
                <div className="flex flex-col leading-none">
                  <span className="font-bold text-[10px] tracking-wider">OPEN</span>
                  <span className="text-[9px] opacity-80">{marketStatus.session}</span>
                </div>
                <div className="w-px h-6 bg-current opacity-20" />
                <div className="flex flex-col leading-none text-right">
                  <span className="text-[9px] opacity-70">{marketStatus.nextEvent}</span>
                  <span className="font-mono text-[10px]">{marketStatus.timeUntil}</span>
                </div>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <div className="flex flex-col leading-none">
                  <span className="font-bold text-[10px] tracking-wider">CLOSED</span>
                  <span className="text-[9px] opacity-80">Weekend</span>
                </div>
                <div className="w-px h-6 bg-current opacity-20" />
                <div className="flex flex-col leading-none text-right">
                  <span className="text-[9px] opacity-70">Opens in</span>
                  <span className="font-mono text-[10px]">{marketStatus.timeUntil}</span>
                </div>
              </div>
            )}
            {/* Mobile view - shows status and countdown */}
            <div className="sm:hidden flex flex-col leading-none">
              <span className="font-bold text-[10px]">
                {marketStatus.isOpen ? 'OPEN' : 'CLOSED'}
              </span>
              <span className="font-mono text-[8px] opacity-80">
                {marketStatus.timeUntil}
              </span>
            </div>
          </div>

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
          
          {/* Kraken Exchange Router */}
          <KrakenExchange />
          
          {/* Pattern Recognition */}
          <PatternRecognition />
          
          {/* Signal Scanner */}
          <SignalScanner />
        </div>

        {/* Center Column - Main Trading View */}
        <div className={`flex-1 flex flex-col gap-4 ${viewMode === 'ios' ? 'h-auto' : 'h-[calc(100vh-6rem)]'} min-w-0`}>
          {/* Market Tabs - Forex/Crypto Switch */}
          <div className="flex items-center justify-between px-4 py-3 bg-card/50 rounded-xl border border-border/50">
            <div className="flex items-center gap-4">
              <Tabs value={marketTab} onValueChange={(v) => setMarketTab(v as MarketTab)}>
                <TabsList className="h-9 bg-secondary/50">
                  <TabsTrigger 
                    value="forex" 
                    className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground px-4"
                    data-testid="tab-forex"
                  >
                    <DollarSign className="h-4 w-4 mr-2" />
                    Forex
                  </TabsTrigger>
                  <TabsTrigger 
                    value="crypto"
                    className="data-[state=active]:bg-orange-500 data-[state=active]:text-white px-4"
                    data-testid="tab-crypto"
                  >
                    <Bitcoin className="h-4 w-4 mr-2" />
                    Crypto
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              
              {marketTab === 'forex' ? (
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
                    <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold tracking-wider mt-1">INDICES</div>
                    {TRADING_SYMBOLS.filter(s => s.category === 'Indices').map(symbol => (
                      <SelectItem key={symbol.value} value={symbol.value} className="font-mono" data-testid={`desktop-symbol-${symbol.value}`}>
                        {symbol.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Select value={selectedCryptoSymbol} onValueChange={setSelectedCryptoSymbol}>
                  <SelectTrigger className="w-[160px] h-9 bg-secondary/50 border-0 font-mono" data-testid="crypto-symbol-switcher">
                    <SelectValue>
                      <div className="flex items-center gap-2">
                        <Bitcoin className="h-4 w-4 text-orange-400" />
                        <span className="font-bold">{CRYPTO_SYMBOLS.find(s => s.value === selectedCryptoSymbol)?.label || selectedCryptoSymbol}</span>
                      </div>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border">
                    {CRYPTO_SYMBOLS.map(symbol => (
                      <SelectItem key={symbol.value} value={symbol.value} className="font-mono" data-testid={`crypto-symbol-${symbol.value}`}>
                        {symbol.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            
            <div className="flex items-center gap-4">
              {marketTab === 'forex' ? (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20">
                  <Brain className="h-4 w-4 text-primary" />
                  <span className="text-xs font-medium text-primary">MT5 AI Active</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-orange-500/10 border border-orange-500/20">
                  <Zap className="h-4 w-4 text-orange-400" />
                  <span className="text-xs font-medium text-orange-400">Kraken 24/7</span>
                </div>
              )}
            </div>
          </div>
          
          {/* Chart - switches based on market tab */}
          <div className="flex-1 min-h-[300px] rounded-xl overflow-hidden border border-border/50">
            {marketTab === 'forex' ? (
              <TradingChart metaApiAccountId={connectedAccount?.metaApiAccountId} selectedSymbol={selectedSymbol} tradeMarkers={tradeMarkers} />
            ) : (
              <CryptoChart selectedSymbol={selectedCryptoSymbol} onSymbolChange={setSelectedCryptoSymbol} />
            )}
          </div>
          
          {/* Trade Panel - switches based on market tab */}
          <div className="h-52 lg:h-56 shrink-0">
            {marketTab === 'forex' ? (
              <TradePanel 
                metaApiAccountId={connectedAccount?.metaApiAccountId || null}
                mt5AccountId={connectedAccount?.mt5AccountId || null}
                selectedSymbol={selectedSymbol}
              />
            ) : (
              <div className="grid grid-cols-2 gap-4 h-full">
                <CryptoTradePanel 
                  selectedSymbol={selectedCryptoSymbol}
                  krakenAccountId={connectedKrakenAccount?.id}
                />
                <CryptoPositions krakenAccountId={connectedKrakenAccount?.id} />
              </div>
            )}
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
          
          <TradesPanel 
            metaApiAccountId={connectedAccount?.metaApiAccountId || null}
            mt5AccountId={connectedAccount?.mt5AccountId || null}
          />
          
          <CryptoMarket 
            metaApiAccountId={connectedAccount?.metaApiAccountId}
            onSelectSymbol={(symbol) => setSelectedSymbol(symbol)}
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
              <KrakenExchange />
            </div>
          )}
          
          {mobileTab === 'positions' && (
            <TradesPanel 
              metaApiAccountId={connectedAccount?.metaApiAccountId || null}
              mt5AccountId={connectedAccount?.mt5AccountId || null}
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
              <CryptoMarket 
                metaApiAccountId={connectedAccount?.metaApiAccountId}
                onSelectSymbol={(symbol) => setSelectedSymbol(symbol)}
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
