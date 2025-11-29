import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CryptoChart } from '@/components/dashboard/CryptoChart';
import { CryptoTradePanel } from '@/components/dashboard/CryptoTradePanel';
import { CryptoPositions } from '@/components/dashboard/CryptoPositions';
import { CryptoAutoTrader } from '@/components/dashboard/CryptoAutoTrader';
import { KrakenExchange } from '@/components/dashboard/KrakenExchange';
import { FloatingWindow } from '@/components/ui/FloatingWindow';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { 
  Bitcoin, Zap, TrendingUp, TrendingDown, Wifi, WifiOff, Bot, 
  BarChart3, Activity, Target, LineChart, Wallet, Settings,
  ArrowUpRight, ArrowDownRight, Flame, Shield, Gauge, Clock, Layers, Scan, Shapes, Monitor
} from 'lucide-react';
import { krakenApi } from '@/lib/api';
import { useCryptoMarket, CRYPTO_SYMBOLS } from '@/contexts/MarketContext';
import { useTradingData } from '@/hooks/useTradingData';
import type { WindowVisibility } from '@/components/dashboard/ProSidebar';

interface CryptoWorkspaceProps {
  viewMode?: 'desktop' | 'ios';
  windowVisibility?: WindowVisibility;
}

export function CryptoWorkspace({ viewMode = 'desktop', windowVisibility }: CryptoWorkspaceProps) {
  const { symbol, setSymbol, account, setAccount } = useCryptoMarket();
  const { isConnected: wsConnected, getPrice } = useTradingData();
  const [activeTab, setActiveTab] = useState<string>('chart');

  const isDesktop = viewMode === 'desktop';

  const { data: krakenAccounts } = useQuery({
    queryKey: ['kraken-accounts'],
    queryFn: () => krakenApi.getAccounts('default-user'),
    refetchInterval: 30000,
  });

  const { data: balanceData } = useQuery({
    queryKey: ['kraken-balance', account?.krakenAccountId],
    queryFn: () => account?.krakenAccountId 
      ? krakenApi.getBalance(account.krakenAccountId) 
      : null,
    enabled: !!account?.krakenAccountId,
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (krakenAccounts && krakenAccounts.length > 0 && !account) {
      const connected = krakenAccounts.find((a: any) => a.isConnected);
      if (connected) {
        setAccount({
          krakenAccountId: connected.id,
          nickname: connected.nickname || 'Kraken',
        });
      }
    }
  }, [krakenAccounts, account, setAccount]);

  const totalUSD = balanceData?.totalUSD ?? 0;
  const currentPrice = getPrice(symbol);
  const currentSymbolData = CRYPTO_SYMBOLS.find(s => s.value === symbol);

  const [floatingWindows, setFloatingWindows] = useState<Record<string, { closed: boolean; minimized: boolean; zIndex: number }>>({
    aiTrader: { closed: false, minimized: false, zIndex: 100 },
    trades: { closed: false, minimized: false, zIndex: 101 },
    manualExecution: { closed: false, minimized: false, zIndex: 102 },
  });
  
  const [topZIndex, setTopZIndex] = useState(110);
  
  const [aiTraderMinimized, setAiTraderMinimized] = useState(false);

  const focusWindow = (id: string) => {
    setTopZIndex(prev => prev + 1);
    setFloatingWindows(prev => ({
      ...prev,
      [id]: { ...prev[id], zIndex: topZIndex + 1 }
    }));
  };

  const minimizeWindow = (id: string) => {
    setFloatingWindows(prev => ({
      ...prev,
      [id]: { ...prev[id], minimized: !prev[id].minimized }
    }));
  };

  const closeWindow = (id: string) => {
    setFloatingWindows(prev => ({
      ...prev,
      [id]: { ...prev[id], closed: true }
    }));
  };
  
  const reopenWindow = (id: string) => {
    setFloatingWindows(prev => ({
      ...prev,
      [id]: { ...prev[id], closed: false, minimized: false }
    }));
  };

  const showChart = windowVisibility?.chart !== false;
  const showAiTrader = windowVisibility?.aiTrader !== false;
  const showTrades = windowVisibility?.trades !== false;
  const showManualExecution = windowVisibility?.manualExecution !== false;
  
  useEffect(() => {
    setFloatingWindows(prev => ({
      ...prev,
      aiTrader: showAiTrader ? { ...prev.aiTrader, closed: false } : prev.aiTrader,
      trades: showTrades ? { ...prev.trades, closed: false } : prev.trades,
      manualExecution: showManualExecution ? { ...prev.manualExecution, closed: false } : prev.manualExecution,
    }));
  }, [showAiTrader, showTrades, showManualExecution]);
  
  const closedFloatingWindows = Object.entries(floatingWindows)
    .filter(([id, state]) => {
      const isHiddenInLayout = 
        (id === 'aiTrader' && !showAiTrader) ||
        (id === 'trades' && !showTrades) ||
        (id === 'manualExecution' && !showManualExecution);
      return isHiddenInLayout && state.closed;
    })
    .map(([id]) => id);

  if (isDesktop) {
    return (
      <>
      <div className="flex flex-1 gap-2 overflow-hidden h-[calc(100vh-6rem)]">
        {/* Left Sidebar - Compact Portfolio & Intelligence */}
        <div className="w-[280px] flex flex-col gap-2 overflow-y-auto scrollbar-terminal">
          {/* Portfolio Summary - Compact */}
          <div className="pro-panel">
            <div className="pro-panel-header">
              <div className="flex items-center gap-2">
                <div className="h-7 w-7 rounded-md bg-orange-500/15 flex items-center justify-center">
                  <Bitcoin className="h-3.5 w-3.5 text-orange-400" />
                </div>
                <span className="text-xs font-semibold text-foreground">Portfolio</span>
              </div>
              <div className={`h-1.5 w-1.5 rounded-full ${account?.krakenAccountId ? 'bg-green-400' : 'bg-muted'}`} />
            </div>
            <div className="p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground uppercase">Value (USD)</span>
                <span className="text-data-sm text-orange-400 font-semibold">${totalUSD.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground uppercase">Status</span>
                <div className="flex items-center gap-1.5">
                  <div className="h-1.5 w-1.5 rounded-full bg-green-400" />
                  <span className="text-data-xs text-green-400 font-semibold">24/7 ACTIVE</span>
                </div>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-border/30">
                <span className="text-[10px] text-muted-foreground uppercase">Exchange</span>
                <span className="text-data-xs text-foreground">Kraken</span>
              </div>
            </div>
          </div>

          {/* Kraken Exchange Connection */}
          <KrakenExchange />
          
          {/* Market Intelligence - Compact */}
          <div className="pro-panel">
            <div className="pro-panel-header">
              <div className="flex items-center gap-2">
                <Activity className="h-3.5 w-3.5 text-orange-400" />
                <span className="text-xs font-semibold">Market Intel</span>
              </div>
              <div className="text-[9px] font-semibold text-green-400 bg-green-500/10 px-1.5 py-0.5 rounded">LIVE</div>
            </div>
            <div className="p-2 space-y-1">
              <div className="flex items-center justify-between py-1.5 px-2 rounded bg-secondary/20">
                <span className="text-[10px] text-muted-foreground">24h Vol</span>
                <span className="text-data-xs text-orange-400 font-semibold">HIGH</span>
              </div>
              <div className="flex items-center justify-between py-1.5 px-2 rounded bg-secondary/20">
                <span className="text-[10px] text-muted-foreground">Volatility</span>
                <span className="text-data-xs text-yellow-400 font-semibold">MOD</span>
              </div>
              <div className="flex items-center justify-between py-1.5 px-2 rounded bg-secondary/20">
                <span className="text-[10px] text-muted-foreground">Trend</span>
                <div className="flex items-center gap-1 text-green-400">
                  <ArrowUpRight className="h-3 w-3" />
                  <span className="text-data-xs font-semibold">BULL</span>
                </div>
              </div>
            </div>
          </div>
          
          {/* AI Status Card */}
          <div className="pro-panel">
            <div className="pro-panel-header">
              <div className="flex items-center gap-2">
                <Target className="h-3.5 w-3.5 text-orange-400" />
                <span className="text-xs font-semibold">AI Status</span>
              </div>
              <Zap className="h-3.5 w-3.5 text-cyan-400" />
            </div>
            <div className="p-3 text-center">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-orange-500/10 border border-orange-500/20">
                <Bot className="h-3.5 w-3.5 text-orange-400" />
                <span className="text-xs font-medium text-orange-400">Auto-Analysis ON</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center - Professional Trading View */}
        <div className="flex-1 flex flex-col gap-2 min-w-0">
          {/* Professional Toolbar */}
          <div className="pro-panel h-12 flex items-center px-3 gap-3">
            {/* Symbol Selector */}
            <Select value={symbol} onValueChange={setSymbol}>
              <SelectTrigger className="w-[150px] h-9 bg-secondary/30 border-orange-500/20 font-mono text-sm rounded-md [&>svg]:hidden" data-testid="crypto-symbol-select">
                <SelectValue>
                  <div className="flex items-center gap-2">
                    <span className="text-base">{currentSymbolData?.icon}</span>
                    <span className="font-bold text-orange-400">{currentSymbolData?.label || symbol}</span>
                  </div>
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="pro-panel border-border/50 max-h-[350px]">
                <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold uppercase tracking-wider border-b border-border/30">Select Asset</div>
                {CRYPTO_SYMBOLS.map(s => (
                  <SelectItem key={s.value} value={s.value} className="font-mono text-sm py-2 rounded cursor-pointer hover:bg-orange-500/10">
                    <div className="flex items-center gap-2">
                      <span className="text-base">{s.icon}</span>
                      <span className="font-medium">{s.label}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            
            {/* Divider */}
            <div className="h-5 w-px bg-border/50" />
            
            {/* Live Price */}
            {currentPrice && (
              <div className="flex items-center gap-2">
                <span className="text-data-md text-orange-400 font-semibold">
                  ${currentPrice.bid?.toFixed(symbol.includes('SHIB') ? 6 : 2)}
                </span>
                <div className="flex items-center gap-0.5 text-green-400 text-[10px] font-semibold">
                  <ArrowUpRight className="h-3 w-3" />
                  <span>+2.4%</span>
                </div>
              </div>
            )}
            
            {/* Spacer */}
            <div className="flex-1" />
            
            {/* Status Badges */}
            <div className="flex items-center gap-2">
              <div className={`flex items-center gap-1.5 px-2 py-1 rounded text-[10px] font-semibold ${wsConnected ? 'bg-green-500/10 text-green-400' : 'bg-muted/50 text-muted-foreground'}`}>
                {wsConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                <span>{wsConnected ? 'LIVE' : 'OFF'}</span>
              </div>
              <div className="flex items-center gap-1.5 px-2 py-1 rounded text-[10px] font-semibold bg-orange-500/10 text-orange-400">
                <Flame className="h-3 w-3" />
                <span>24/7</span>
              </div>
            </div>
          </div>
          
          {/* Main Chart - Maximum Space */}
          {showChart && (
            <div className="flex-1 min-h-[400px] pro-panel overflow-hidden chart-container-crypto">
              <CryptoChart selectedSymbol={symbol} onSymbolChange={setSymbol} />
            </div>
          )}
          
          {/* Trade & Positions Row - Compact */}
          {(showManualExecution || showTrades) && (
            <div className={`grid ${showManualExecution && showTrades ? 'grid-cols-2' : 'grid-cols-1'} gap-2 h-40`}>
              {showManualExecution && (
                <CryptoTradePanel 
                  selectedSymbol={symbol}
                  krakenAccountId={account?.krakenAccountId}
                />
              )}
              {showTrades && (
                <CryptoPositions krakenAccountId={account?.krakenAccountId} />
              )}
            </div>
          )}
        </div>

        {/* Right Sidebar - AI Trader */}
        {showAiTrader && (
          <div className={`w-[360px] xl:w-[400px] flex flex-col gap-2 overflow-hidden transition-all duration-300 ${aiTraderMinimized ? 'w-auto' : ''}`}>
            <CryptoAutoTrader 
              krakenAccountId={account?.krakenAccountId || null}
              balance={totalUSD}
              isMinimized={aiTraderMinimized}
              onMinimizeChange={setAiTraderMinimized}
            />
          </div>
        )}
      </div>

      {/* Floating Windows for hidden panels - appear when panel is hidden in layout */}
      {!showAiTrader && !floatingWindows.aiTrader?.closed && (
        <FloatingWindow
          id="cryptoAiTrader"
          title="Crypto AI Trader"
          icon={<Bot className="h-4 w-4 text-orange-400" />}
          defaultPosition={{ x: 200, y: 100 }}
          defaultSize={{ width: 400, height: 500 }}
          isVisible={true}
          isMinimized={floatingWindows.aiTrader?.minimized}
          zIndex={floatingWindows.aiTrader?.zIndex}
          onFocus={() => focusWindow('aiTrader')}
          onMinimize={() => minimizeWindow('aiTrader')}
          onClose={() => closeWindow('aiTrader')}
          accentColor="orange"
        >
          <CryptoAutoTrader 
            krakenAccountId={account?.krakenAccountId || null}
            balance={totalUSD}
          />
        </FloatingWindow>
      )}

      {!showTrades && !floatingWindows.trades?.closed && (
        <FloatingWindow
          id="cryptoTrades"
          title="Crypto Positions"
          icon={<Layers className="h-4 w-4 text-green-400" />}
          defaultPosition={{ x: 250, y: 200 }}
          defaultSize={{ width: 400, height: 350 }}
          isVisible={true}
          isMinimized={floatingWindows.trades?.minimized}
          zIndex={floatingWindows.trades?.zIndex}
          onFocus={() => focusWindow('trades')}
          onMinimize={() => minimizeWindow('trades')}
          onClose={() => closeWindow('trades')}
          accentColor="green"
        >
          <CryptoPositions krakenAccountId={account?.krakenAccountId} />
        </FloatingWindow>
      )}

      {!showManualExecution && !floatingWindows.manualExecution?.closed && (
        <FloatingWindow
          id="cryptoManualExecution"
          title="Crypto Trade Panel"
          icon={<Monitor className="h-4 w-4 text-blue-400" />}
          defaultPosition={{ x: 300, y: 250 }}
          defaultSize={{ width: 350, height: 200 }}
          isVisible={true}
          isMinimized={floatingWindows.manualExecution?.minimized}
          zIndex={floatingWindows.manualExecution?.zIndex}
          onFocus={() => focusWindow('manualExecution')}
          onMinimize={() => minimizeWindow('manualExecution')}
          onClose={() => closeWindow('manualExecution')}
          accentColor="blue"
        >
          <CryptoTradePanel 
            selectedSymbol={symbol}
            krakenAccountId={account?.krakenAccountId}
          />
        </FloatingWindow>
      )}
      
      {/* Closed Windows Bar - shows buttons to reopen closed floating windows */}
      {closedFloatingWindows.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-3 py-2 rounded-lg bg-secondary/80 backdrop-blur-xl border border-border/50 shadow-xl" data-testid="closed-windows-bar-crypto">
          <span className="text-[10px] text-muted-foreground uppercase tracking-wide mr-1">Closed:</span>
          {closedFloatingWindows.includes('aiTrader') && (
            <button onClick={() => reopenWindow('aiTrader')} className="flex items-center gap-1.5 px-2 py-1 rounded bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/30 text-orange-400 text-xs font-medium transition-colors" data-testid="button-reopen-crypto-ai-trader">
              <Bot className="h-3 w-3" /> AI Trader
            </button>
          )}
          {closedFloatingWindows.includes('trades') && (
            <button onClick={() => reopenWindow('trades')} className="flex items-center gap-1.5 px-2 py-1 rounded bg-green-500/20 hover:bg-green-500/30 border border-green-500/30 text-green-400 text-xs font-medium transition-colors" data-testid="button-reopen-crypto-trades">
              <Layers className="h-3 w-3" /> Positions
            </button>
          )}
          {closedFloatingWindows.includes('manualExecution') && (
            <button onClick={() => reopenWindow('manualExecution')} className="flex items-center gap-1.5 px-2 py-1 rounded bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/30 text-blue-400 text-xs font-medium transition-colors" data-testid="button-reopen-crypto-manual-execution">
              <Monitor className="h-3 w-3" /> Trade Panel
            </button>
          )}
        </div>
      )}
    </>
    );
  }

  // iOS Mobile View
  return (
    <div className="flex flex-col flex-1 h-[calc(100vh-8rem)] overflow-hidden">
      {/* Fixed Top Summary */}
      <div className="shrink-0 glass-ultra border-b border-orange-500/20">
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <Select value={symbol} onValueChange={setSymbol}>
            <SelectTrigger className="w-[140px] h-14 bg-orange-500/10 border-orange-500/30 font-mono rounded-xl [&>svg]:hidden" data-testid="crypto-symbol-select-ios">
              <SelectValue>
                <div className="flex items-center gap-2.5">
                  <span className="text-xl">{currentSymbolData?.icon}</span>
                  <span className="font-bold text-lg text-orange-400">{currentSymbolData?.label || symbol}</span>
                </div>
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="glass-ultra border-orange-500/30 max-h-[350px] rounded-2xl">
              {CRYPTO_SYMBOLS.map(s => (
                <SelectItem key={s.value} value={s.value} className="font-mono py-4 text-base rounded-xl">
                  <span className="mr-3 text-xl">{s.icon}</span>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          
          <div className="text-right">
            <p className="text-data-xl text-orange-400">
              ${currentPrice?.bid?.toFixed(symbol.includes('SHIB') ? 6 : 2) || '---'}
            </p>
            <div className="flex items-center justify-end gap-1.5 text-green-400 mt-0.5">
              <TrendingUp className="h-4 w-4" />
              <span className="text-sm font-semibold">+2.4%</span>
            </div>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="flex items-center gap-2 px-3 pb-3">
          <div className="flex-1 kpi-card kpi-card-crypto text-center py-2">
            <p className="text-label-sm">Portfolio</p>
            <p className="text-data-md text-orange-400">${totalUSD.toLocaleString()}</p>
          </div>
          <div className="flex-1 kpi-card kpi-card-profit text-center py-2">
            <p className="text-label-sm">Status</p>
            <div className="flex items-center justify-center gap-1.5">
              <div className={`h-2 w-2 rounded-full ${wsConnected ? 'bg-green-400 pulse-live' : 'bg-muted'}`} />
              <span className="text-data-sm text-green-400">{wsConnected ? 'LIVE' : 'OFF'}</span>
            </div>
          </div>
          <div className="flex-1 kpi-card text-center py-2" style={{borderColor: 'hsla(var(--neon-cyan), 0.3)'}}>
            <p className="text-label-sm">AI Bot</p>
            <div className="flex items-center justify-center gap-1.5">
              <Bot className="h-4 w-4 text-cyan-400" />
              <span className="text-data-sm text-cyan-400">ON</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        <div className="shrink-0 px-3 pt-2 pb-1">
          <TabsList className="w-full h-14 glass-ultra rounded-2xl grid grid-cols-4 gap-1 p-1.5">
            <TabsTrigger 
              value="chart" 
              className="h-full rounded-xl data-[state=active]:gradient-crypto data-[state=active]:text-orange-400 flex flex-col items-center justify-center gap-0.5 touch-target"
            >
              <LineChart className="h-5 w-5" />
              <span className="text-[10px] font-semibold">Chart</span>
            </TabsTrigger>
            <TabsTrigger 
              value="trade" 
              className="h-full rounded-xl data-[state=active]:gradient-profit data-[state=active]:text-green-400 flex flex-col items-center justify-center gap-0.5 touch-target"
            >
              <Wallet className="h-5 w-5" />
              <span className="text-[10px] font-semibold">Trade</span>
            </TabsTrigger>
            <TabsTrigger 
              value="ai" 
              className="h-full rounded-xl data-[state=active]:gradient-forex data-[state=active]:text-cyan-400 flex flex-col items-center justify-center gap-0.5 touch-target"
            >
              <Bot className="h-5 w-5" />
              <span className="text-[10px] font-semibold">AI</span>
            </TabsTrigger>
            <TabsTrigger 
              value="account" 
              className="h-full rounded-xl data-[state=active]:bg-purple-500/20 data-[state=active]:border-purple-500/30 data-[state=active]:text-purple-400 flex flex-col items-center justify-center gap-0.5 touch-target"
            >
              <Settings className="h-5 w-5" />
              <span className="text-[10px] font-semibold">Account</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="chart" className="flex-1 m-0 overflow-hidden">
          <div className="h-full p-2 pt-1">
            <div className="h-full rounded-2xl overflow-hidden border border-orange-500/30">
              <CryptoChart selectedSymbol={symbol} onSymbolChange={setSymbol} />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="trade" className="flex-1 m-0 overflow-auto scrollbar-terminal">
          <div className="p-3 pt-1 space-y-3">
            <CryptoTradePanel 
              selectedSymbol={symbol}
              krakenAccountId={account?.krakenAccountId}
            />
            <CryptoPositions krakenAccountId={account?.krakenAccountId} />
          </div>
        </TabsContent>

        <TabsContent value="ai" className="flex-1 m-0 overflow-auto scrollbar-terminal">
          <div className="p-3 pt-1">
            <CryptoAutoTrader 
              krakenAccountId={account?.krakenAccountId || null}
              balance={totalUSD}
            />
          </div>
        </TabsContent>

        <TabsContent value="account" className="flex-1 m-0 overflow-auto scrollbar-terminal">
          <div className="p-3 space-y-3">
            <KrakenExchange />
            <div className="terminal-panel">
              <div className="terminal-panel-header">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-orange-400" />
                  <span className="text-sm font-semibold text-orange-400">Market Analysis</span>
                </div>
              </div>
              <div className="p-4 space-y-3">
                <div className="data-row rounded-xl bg-secondary/30 px-4 py-3">
                  <span className="text-sm text-muted-foreground">24h Volume</span>
                  <span className="text-data-sm text-orange-400">HIGH</span>
                </div>
                <div className="data-row rounded-xl bg-secondary/30 px-4 py-3">
                  <span className="text-sm text-muted-foreground">Volatility</span>
                  <Badge className="bg-yellow-500/15 text-yellow-400 border-yellow-500/20">MODERATE</Badge>
                </div>
                <div className="data-row rounded-xl bg-secondary/30 px-4 py-3">
                  <span className="text-sm text-muted-foreground">Trend</span>
                  <div className="flex items-center gap-2 text-green-400">
                    <TrendingUp className="h-4 w-4" />
                    <span className="text-data-sm">BULLISH</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
