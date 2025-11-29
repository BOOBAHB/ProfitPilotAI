import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { TradingChart, type TradeMarker } from '@/components/dashboard/TradingChart';
import { TradePanel } from '@/components/dashboard/TradePanel';
import { AccountPanel } from '@/components/dashboard/AccountPanel';
import { TradesPanel } from '@/components/dashboard/TradesPanel';
import { PatternRecognition } from '@/components/dashboard/PatternRecognition';
import { SignalScanner } from '@/components/dashboard/SignalScanner';
import { AutoTrader } from '@/components/dashboard/AutoTrader';
import { FloatingWindow } from '@/components/ui/FloatingWindow';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { 
  Activity, Brain, DollarSign, TrendingUp, TrendingDown, Wifi, WifiOff, 
  Clock, LineChart, Wallet, Bot, Settings, Shield, Gauge, Globe,
  ArrowUpRight, ArrowDownRight, Zap, Layers, Scan, Shapes, Monitor
} from 'lucide-react';
import { mt5Api } from '@/lib/api';
import { useForexMarket, FOREX_SYMBOLS } from '@/contexts/MarketContext';
import { useTradingData } from '@/hooks/useTradingData';
import type { WindowVisibility } from '@/components/dashboard/ProSidebar';

interface ForexWorkspaceProps {
  viewMode?: 'desktop' | 'ios';
  windowVisibility?: WindowVisibility;
}

export function ForexWorkspace({ viewMode = 'desktop', windowVisibility }: ForexWorkspaceProps) {
  const { symbol, setSymbol, account, setAccount } = useForexMarket();
  const [tradeMarkers, setTradeMarkers] = useState<TradeMarker[]>([]);
  const { isConnected: wsConnected } = useTradingData();
  const [activeTab, setActiveTab] = useState<string>('chart');
  
  const isDesktop = viewMode === 'desktop';

  const { data: accounts } = useQuery({
    queryKey: ['mt5-accounts'],
    queryFn: () => mt5Api.getAccounts('default-user'),
    refetchInterval: 10000,
  });

  const { data: accountInfo } = useQuery({
    queryKey: ['live-account-info', account?.metaApiAccountId],
    queryFn: () => account?.metaApiAccountId 
      ? mt5Api.getLiveAccountInfo(account.metaApiAccountId) 
      : null,
    enabled: !!account?.metaApiAccountId,
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (accounts && accounts.length > 0) {
      const connected = accounts.find((a: any) => a.isConnected && a.metaApiAccountId);
      if (connected && !account) {
        setAccount({
          metaApiAccountId: connected.metaApiAccountId,
          mt5AccountId: connected.id,
        });
      }
    }
  }, [accounts, account, setAccount]);

  const balance = accountInfo?.balance ?? 0;
  const equity = accountInfo?.equity ?? 0;
  const dailyPL = equity - balance;
  const dailyPLPercent = balance > 0 ? (dailyPL / balance) * 100 : 0;

  const [marketStatus, setMarketStatus] = useState<{
    isOpen: boolean;
    session: string;
  }>({ isOpen: false, session: 'Closed' });

  useEffect(() => {
    const updateMarketStatus = () => {
      const now = new Date();
      const utcDay = now.getUTCDay();
      const utcHour = now.getUTCHours();
      
      const isWeekend = utcDay === 0 || utcDay === 6;
      const isFridayClose = utcDay === 5 && utcHour >= 22;
      const isSundayOpen = utcDay === 0 && utcHour >= 22;
      
      const isOpen = !isWeekend || isSundayOpen;
      
      let session = 'Closed';
      if (isOpen) {
        if (utcHour >= 0 && utcHour < 9) session = 'Asian';
        else if (utcHour >= 7 && utcHour < 16) session = 'London';
        else if (utcHour >= 12 && utcHour < 21) session = 'New York';
        else session = 'Sydney';
        
        if (utcHour >= 12 && utcHour < 16) session = 'London/NY';
      }
      
      setMarketStatus({ isOpen, session });
    };
    
    updateMarketStatus();
    const interval = setInterval(updateMarketStatus, 60000);
    return () => clearInterval(interval);
  }, []);

  const currentSymbolData = FOREX_SYMBOLS.find(s => s.value === symbol);
  
  const [floatingWindows, setFloatingWindows] = useState<Record<string, { closed: boolean; minimized: boolean; zIndex: number }>>({
    patterns: { closed: false, minimized: false, zIndex: 100 },
    signals: { closed: false, minimized: false, zIndex: 101 },
    aiTrader: { closed: false, minimized: false, zIndex: 102 },
    trades: { closed: false, minimized: false, zIndex: 103 },
    manualExecution: { closed: false, minimized: false, zIndex: 104 },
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
  const showPatterns = windowVisibility?.patterns !== false;
  const showSignals = windowVisibility?.signals !== false;
  const showAiTrader = windowVisibility?.aiTrader !== false;
  const showTrades = windowVisibility?.trades !== false;
  const showManualExecution = windowVisibility?.manualExecution !== false;
  
  useEffect(() => {
    setFloatingWindows(prev => ({
      ...prev,
      patterns: showPatterns ? { ...prev.patterns, closed: false } : prev.patterns,
      signals: showSignals ? { ...prev.signals, closed: false } : prev.signals,
      aiTrader: showAiTrader ? { ...prev.aiTrader, closed: false } : prev.aiTrader,
      trades: showTrades ? { ...prev.trades, closed: false } : prev.trades,
      manualExecution: showManualExecution ? { ...prev.manualExecution, closed: false } : prev.manualExecution,
    }));
  }, [showPatterns, showSignals, showAiTrader, showTrades, showManualExecution]);

  const hasLeftSidebar = showPatterns || showSignals;
  const hasRightSidebar = showAiTrader || showTrades;
  
  const closedFloatingWindows = Object.entries(floatingWindows)
    .filter(([id, state]) => {
      const isHiddenInLayout = 
        (id === 'patterns' && !showPatterns) ||
        (id === 'signals' && !showSignals) ||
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
          {/* Left Sidebar - Compact Intelligence */}
          {hasLeftSidebar && (
            <div className="w-[280px] flex flex-col gap-2 overflow-y-auto scrollbar-terminal">
              {/* Account Summary - Compact */}
              <div className="pro-panel">
                <div className="pro-panel-header">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-md bg-cyan-500/15 flex items-center justify-center">
                      <DollarSign className="h-3.5 w-3.5 text-cyan-400" />
                    </div>
                    <span className="text-xs font-semibold text-foreground">Account</span>
                  </div>
                  <div className={`h-1.5 w-1.5 rounded-full ${account?.metaApiAccountId ? 'bg-green-400' : 'bg-muted'}`} />
                </div>
                <div className="p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-muted-foreground uppercase">Balance</span>
                    <span className="text-data-sm text-cyan-400 font-semibold">${balance.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-muted-foreground uppercase">P/L Today</span>
                    <div className="flex items-center gap-1.5">
                      {dailyPL >= 0 ? <ArrowUpRight className="h-3 w-3 text-green-400" /> : <ArrowDownRight className="h-3 w-3 text-red-400" />}
                      <span className={`text-data-sm font-semibold ${dailyPL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {dailyPL >= 0 ? '+' : ''}${dailyPL.toFixed(2)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-border/30">
                    <span className="text-[10px] text-muted-foreground uppercase">Equity</span>
                    <span className="text-data-sm text-foreground">${equity.toLocaleString()}</span>
                  </div>
                </div>
              </div>

              {/* Pattern Recognition - Compact List */}
              {showPatterns && (
                <div className="flex-1 min-h-0">
                  <PatternRecognition />
                </div>
              )}
              
              {/* Signal Scanner - Compact */}
              {showSignals && (
                <div className="flex-1 min-h-0">
                  <SignalScanner />
                </div>
              )}
            </div>
          )}

          {/* Center - Professional Trading View */}
          <div className="flex-1 flex flex-col gap-2 min-w-0">
            {/* Professional Toolbar */}
            <div className="pro-panel h-12 flex items-center px-3 gap-3">
              {/* Symbol Selector */}
              <Select value={symbol} onValueChange={setSymbol}>
                <SelectTrigger className="w-[140px] h-9 bg-secondary/30 border-cyan-500/20 font-mono text-sm rounded-md" data-testid="forex-symbol-select">
                  <SelectValue>
                    <div className="flex items-center gap-2">
                      <Activity className="h-3.5 w-3.5 text-cyan-400" />
                      <span className="font-bold text-cyan-400">{currentSymbolData?.label || symbol}</span>
                    </div>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="pro-panel border-border/50 max-h-[350px]">
                  <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold uppercase tracking-wider border-b border-border/30">Major Pairs</div>
                  {FOREX_SYMBOLS.filter(s => s.category === 'Major').map(s => (
                    <SelectItem key={s.value} value={s.value} className="font-mono text-sm py-2 rounded cursor-pointer hover:bg-cyan-500/10">{s.label}</SelectItem>
                  ))}
                  <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold uppercase tracking-wider border-b border-border/30 mt-1">Metals</div>
                  {FOREX_SYMBOLS.filter(s => s.category === 'Metals').map(s => (
                    <SelectItem key={s.value} value={s.value} className="font-mono text-sm py-2 rounded cursor-pointer hover:bg-cyan-500/10">{s.label}</SelectItem>
                  ))}
                  <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold uppercase tracking-wider border-b border-border/30 mt-1">Indices</div>
                  {FOREX_SYMBOLS.filter(s => s.category === 'Indices').map(s => (
                    <SelectItem key={s.value} value={s.value} className="font-mono text-sm py-2 rounded cursor-pointer hover:bg-cyan-500/10">{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              {/* Divider */}
              <div className="h-5 w-px bg-border/50" />
              
              {/* Session Indicator */}
              <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold ${marketStatus.isOpen ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'}`}>
                <Globe className="h-3 w-3" />
                <span>{marketStatus.session}</span>
              </div>
              
              {/* Spacer */}
              <div className="flex-1" />
              
              {/* Status Badges */}
              <div className="flex items-center gap-2">
                <div className={`flex items-center gap-1.5 px-2 py-1 rounded text-[10px] font-semibold ${wsConnected ? 'bg-green-500/10 text-green-400' : 'bg-muted/50 text-muted-foreground'}`}>
                  {wsConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                  <span>{wsConnected ? 'LIVE' : 'OFF'}</span>
                </div>
                <div className="flex items-center gap-1.5 px-2 py-1 rounded text-[10px] font-semibold bg-cyan-500/10 text-cyan-400">
                  <Brain className="h-3 w-3" />
                  <span>MT5</span>
                </div>
              </div>
            </div>
            
            {/* Main Chart - Maximum Space */}
            {showChart && (
              <div className="flex-1 min-h-[400px] pro-panel overflow-hidden chart-container">
                <TradingChart 
                  metaApiAccountId={account?.metaApiAccountId} 
                  selectedSymbol={symbol} 
                  tradeMarkers={tradeMarkers} 
                />
              </div>
            )}
            
            {/* Trade Execution Panel - Compact */}
            {showManualExecution && (
              <div className="h-44 shrink-0">
                <TradePanel 
                  metaApiAccountId={account?.metaApiAccountId || null}
                  mt5AccountId={account?.mt5AccountId || null}
                  selectedSymbol={symbol}
                />
              </div>
            )}
          </div>

          {/* Right Sidebar - AI & Positions */}
          {hasRightSidebar && (
            <div className="w-[360px] xl:w-[400px] flex flex-col gap-2 overflow-hidden">
              {/* AI Trader - Takes Priority */}
              {showAiTrader && (
                <div className={`${aiTraderMinimized ? 'shrink-0' : 'flex-1'} min-h-0 overflow-hidden transition-all duration-300`}>
                  <AutoTrader 
                    metaApiAccountId={account?.metaApiAccountId || null}
                    mt5AccountId={account?.mt5AccountId || null}
                    balance={balance}
                    onTradeMarkersChange={setTradeMarkers}
                    isMinimized={aiTraderMinimized}
                    onMinimizeChange={setAiTraderMinimized}
                  />
                </div>
              )}
              
              {/* Active Positions - Expands when AI Trader is minimized */}
              {showTrades && (
                <div className={`${showAiTrader && !aiTraderMinimized ? 'h-[200px]' : 'flex-1'} shrink-0 overflow-hidden transition-all duration-300`}>
                  <TradesPanel 
                    metaApiAccountId={account?.metaApiAccountId || null}
                    mt5AccountId={account?.mt5AccountId || null}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Floating Windows for hidden panels - appear when panel is hidden in layout */}
        {!showPatterns && !floatingWindows.patterns?.closed && (
          <FloatingWindow
            id="patterns"
            title="Pattern Recognition"
            icon={<Shapes className="h-4 w-4 text-purple-400" />}
            defaultPosition={{ x: 100, y: 100 }}
            defaultSize={{ width: 350, height: 400 }}
            isVisible={true}
            isMinimized={floatingWindows.patterns?.minimized}
            zIndex={floatingWindows.patterns?.zIndex}
            onFocus={() => focusWindow('patterns')}
            onMinimize={() => minimizeWindow('patterns')}
            onClose={() => closeWindow('patterns')}
            accentColor="purple"
          >
            <PatternRecognition />
          </FloatingWindow>
        )}

        {!showSignals && !floatingWindows.signals?.closed && (
          <FloatingWindow
            id="signals"
            title="Signal Scanner"
            icon={<Scan className="h-4 w-4 text-amber-400" />}
            defaultPosition={{ x: 150, y: 150 }}
            defaultSize={{ width: 350, height: 400 }}
            isVisible={true}
            isMinimized={floatingWindows.signals?.minimized}
            zIndex={floatingWindows.signals?.zIndex}
            onFocus={() => focusWindow('signals')}
            onMinimize={() => minimizeWindow('signals')}
            onClose={() => closeWindow('signals')}
            accentColor="amber"
          >
            <SignalScanner />
          </FloatingWindow>
        )}

        {!showAiTrader && !floatingWindows.aiTrader?.closed && (
          <FloatingWindow
            id="aiTrader"
            title="AI Trading System"
            icon={<Bot className="h-4 w-4 text-cyan-400" />}
            defaultPosition={{ x: 200, y: 100 }}
            defaultSize={{ width: 400, height: 500 }}
            isVisible={true}
            isMinimized={floatingWindows.aiTrader?.minimized}
            zIndex={floatingWindows.aiTrader?.zIndex}
            onFocus={() => focusWindow('aiTrader')}
            onMinimize={() => minimizeWindow('aiTrader')}
            onClose={() => closeWindow('aiTrader')}
            accentColor="cyan"
          >
            <AutoTrader 
              metaApiAccountId={account?.metaApiAccountId || null}
              mt5AccountId={account?.mt5AccountId || null}
              balance={balance}
              onTradeMarkersChange={setTradeMarkers}
            />
          </FloatingWindow>
        )}

        {!showTrades && !floatingWindows.trades?.closed && (
          <FloatingWindow
            id="trades"
            title="Trades & Positions"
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
            <TradesPanel 
              metaApiAccountId={account?.metaApiAccountId || null}
              mt5AccountId={account?.mt5AccountId || null}
            />
          </FloatingWindow>
        )}

        {!showManualExecution && !floatingWindows.manualExecution?.closed && (
          <FloatingWindow
            id="manualExecution"
            title="Manual Execution"
            icon={<Monitor className="h-4 w-4 text-blue-400" />}
            defaultPosition={{ x: 300, y: 250 }}
            defaultSize={{ width: 450, height: 220 }}
            isVisible={true}
            isMinimized={floatingWindows.manualExecution?.minimized}
            zIndex={floatingWindows.manualExecution?.zIndex}
            onFocus={() => focusWindow('manualExecution')}
            onMinimize={() => minimizeWindow('manualExecution')}
            onClose={() => closeWindow('manualExecution')}
            accentColor="blue"
          >
            <TradePanel 
              metaApiAccountId={account?.metaApiAccountId || null}
              mt5AccountId={account?.mt5AccountId || null}
              selectedSymbol={symbol}
            />
          </FloatingWindow>
        )}
        
        {/* Closed Windows Bar - shows buttons to reopen closed floating windows */}
        {closedFloatingWindows.length > 0 && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-3 py-2 rounded-lg bg-secondary/80 backdrop-blur-xl border border-border/50 shadow-xl" data-testid="closed-windows-bar-forex">
            <span className="text-[10px] text-muted-foreground uppercase tracking-wide mr-1">Closed:</span>
            {closedFloatingWindows.includes('patterns') && (
              <button onClick={() => reopenWindow('patterns')} className="flex items-center gap-1.5 px-2 py-1 rounded bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/30 text-purple-400 text-xs font-medium transition-colors" data-testid="button-reopen-patterns">
                <Shapes className="h-3 w-3" /> Patterns
              </button>
            )}
            {closedFloatingWindows.includes('signals') && (
              <button onClick={() => reopenWindow('signals')} className="flex items-center gap-1.5 px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-400 text-xs font-medium transition-colors" data-testid="button-reopen-signals">
                <Scan className="h-3 w-3" /> Signals
              </button>
            )}
            {closedFloatingWindows.includes('aiTrader') && (
              <button onClick={() => reopenWindow('aiTrader')} className="flex items-center gap-1.5 px-2 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/30 text-cyan-400 text-xs font-medium transition-colors" data-testid="button-reopen-ai-trader">
                <Bot className="h-3 w-3" /> AI Trader
              </button>
            )}
            {closedFloatingWindows.includes('trades') && (
              <button onClick={() => reopenWindow('trades')} className="flex items-center gap-1.5 px-2 py-1 rounded bg-green-500/20 hover:bg-green-500/30 border border-green-500/30 text-green-400 text-xs font-medium transition-colors" data-testid="button-reopen-trades">
                <Layers className="h-3 w-3" /> Trades
              </button>
            )}
            {closedFloatingWindows.includes('manualExecution') && (
              <button onClick={() => reopenWindow('manualExecution')} className="flex items-center gap-1.5 px-2 py-1 rounded bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/30 text-blue-400 text-xs font-medium transition-colors" data-testid="button-reopen-manual-execution">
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
      <div className="shrink-0 glass-ultra border-b border-cyan-500/20">
        {/* Symbol & Session Row */}
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <Select value={symbol} onValueChange={setSymbol}>
            <SelectTrigger className="w-[140px] h-14 bg-cyan-500/10 border-cyan-500/30 font-mono rounded-xl" data-testid="forex-symbol-select-ios">
              <SelectValue>
                <div className="flex items-center gap-2.5">
                  <Activity className="h-5 w-5 text-cyan-400" />
                  <span className="font-bold text-lg text-cyan-400">{currentSymbolData?.label || symbol}</span>
                </div>
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="glass-ultra border-cyan-500/30 max-h-[350px] rounded-2xl">
              <div className="px-3 py-2 text-xs text-muted-foreground font-semibold uppercase tracking-wider">Major Pairs</div>
              {FOREX_SYMBOLS.filter(s => s.category === 'Major').map(s => (
                <SelectItem key={s.value} value={s.value} className="font-mono py-4 text-base rounded-xl">{s.label}</SelectItem>
              ))}
              <div className="px-3 py-2 text-xs text-muted-foreground font-semibold uppercase tracking-wider mt-1">Metals</div>
              {FOREX_SYMBOLS.filter(s => s.category === 'Metals').map(s => (
                <SelectItem key={s.value} value={s.value} className="font-mono py-4 text-base rounded-xl">{s.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          
          <div className="text-right">
            <div className={`
              inline-flex items-center gap-2 px-4 py-2 rounded-xl
              ${marketStatus.isOpen ? 'gradient-forex' : 'gradient-loss'}
            `}>
              <Clock className="h-4 w-4" />
              <span className={`text-sm font-bold ${marketStatus.isOpen ? 'text-cyan-400' : 'text-red-400'}`}>
                {marketStatus.session}
              </span>
            </div>
          </div>
        </div>

        {/* Quick Stats Row */}
        <div className="flex items-center gap-2 px-3 pb-3">
          <div className="flex-1 kpi-card kpi-card-forex text-center py-2">
            <p className="text-label-sm">Balance</p>
            <p className="text-data-md text-cyan-400">${balance.toLocaleString()}</p>
          </div>
          <div className={`flex-1 kpi-card ${dailyPL >= 0 ? 'kpi-card-profit' : 'kpi-card-loss'} text-center py-2`}>
            <p className="text-label-sm">P/L</p>
            <p className={`text-data-md ${dailyPL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {dailyPL >= 0 ? '+' : ''}{dailyPL.toFixed(2)}
            </p>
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
              className="h-full rounded-xl data-[state=active]:gradient-forex data-[state=active]:text-cyan-400 flex flex-col items-center justify-center gap-0.5 touch-target"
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
              className="h-full rounded-xl data-[state=active]:bg-cyan-500/20 data-[state=active]:border-cyan-500/30 data-[state=active]:text-cyan-400 flex flex-col items-center justify-center gap-0.5 touch-target"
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

        {/* Chart Tab */}
        <TabsContent value="chart" className="flex-1 m-0 overflow-hidden">
          <div className="h-full p-2 pt-1">
            <div className="h-full rounded-2xl overflow-hidden border border-cyan-500/30">
              <TradingChart 
                metaApiAccountId={account?.metaApiAccountId} 
                selectedSymbol={symbol} 
                tradeMarkers={tradeMarkers} 
              />
            </div>
          </div>
        </TabsContent>

        {/* Trade Tab */}
        <TabsContent value="trade" className="flex-1 m-0 overflow-auto scrollbar-terminal">
          <div className="p-3 pt-1 space-y-3">
            <TradePanel 
              metaApiAccountId={account?.metaApiAccountId || null}
              mt5AccountId={account?.mt5AccountId || null}
              selectedSymbol={symbol}
            />
            <TradesPanel 
              metaApiAccountId={account?.metaApiAccountId || null}
              mt5AccountId={account?.mt5AccountId || null}
            />
          </div>
        </TabsContent>

        {/* AI Tab */}
        <TabsContent value="ai" className="flex-1 m-0 overflow-auto scrollbar-terminal">
          <div className="p-3 pt-1">
            <AutoTrader 
              metaApiAccountId={account?.metaApiAccountId || null}
              mt5AccountId={account?.mt5AccountId || null}
              balance={balance}
              onTradeMarkersChange={setTradeMarkers}
            />
          </div>
        </TabsContent>

        {/* Account Tab */}
        <TabsContent value="account" className="flex-1 m-0 overflow-auto scrollbar-terminal">
          <div className="p-3 pt-1 space-y-3">
            <AccountPanel 
              metaApiAccountId={account?.metaApiAccountId || null}
              mt5AccountId={account?.mt5AccountId || null}
            />
            <PatternRecognition />
            <SignalScanner />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
