import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { TradingChart, type TradeMarker } from '@/components/dashboard/TradingChart';
import { TradePanel } from '@/components/dashboard/TradePanel';
import { AccountPanel } from '@/components/dashboard/AccountPanel';
import { TradesPanel } from '@/components/dashboard/TradesPanel';
import { PatternRecognition } from '@/components/dashboard/PatternRecognition';
import { SignalScanner } from '@/components/dashboard/SignalScanner';
import { AutoTrader } from '@/components/dashboard/AutoTrader';
import { MetaTraderConnect } from '@/components/dashboard/MetaTraderConnect';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Activity, Brain, Shield, Target, DollarSign, TrendingUp, TrendingDown, Wifi, WifiOff, Clock, ChevronDown, ChevronUp, Bot, BarChart3 } from 'lucide-react';
import { mt5Api } from '@/lib/api';
import { useForexMarket, FOREX_SYMBOLS } from '@/contexts/MarketContext';
import { useTradingData } from '@/hooks/useTradingData';

interface ForexWorkspaceProps {
  viewMode?: 'desktop' | 'ios';
}

export function ForexWorkspace({ viewMode = 'desktop' }: ForexWorkspaceProps) {
  const { symbol, setSymbol, account, setAccount } = useForexMarket();
  const [tradeMarkers, setTradeMarkers] = useState<TradeMarker[]>([]);
  const { isConnected: wsConnected } = useTradingData();
  const [showLeftPanel, setShowLeftPanel] = useState(false);
  const [showRightPanel, setShowRightPanel] = useState(false);
  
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

  const isConnected = !!account?.metaApiAccountId;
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
        
        if (utcHour >= 12 && utcHour < 16) session = 'London/NY Overlap';
      }
      
      setMarketStatus({ isOpen, session });
    };
    
    updateMarketStatus();
    const interval = setInterval(updateMarketStatus, 60000);
    return () => clearInterval(interval);
  }, []);

  const currentSymbolData = FOREX_SYMBOLS.find(s => s.value === symbol);

  if (isDesktop) {
    return (
      <div className="flex flex-1 gap-4 lg:gap-6 overflow-hidden h-[calc(100vh-8rem)]">
        {/* Left Column - Forex Intelligence */}
        <div className="w-[300px] lg:w-[320px] flex flex-col gap-4 overflow-y-auto scrollbar-thin pr-1">
          {/* Forex Quick Stats */}
          <div className="grid grid-cols-2 gap-3">
            <div className="stat-card">
              <div className="flex items-center gap-2 mb-2">
                <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <DollarSign className="h-4 w-4 text-primary" />
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Balance</p>
              <p className="text-lg font-bold font-mono">${balance.toLocaleString()}</p>
            </div>
            <div className="stat-card">
              <div className="flex items-center gap-2 mb-2">
                <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${dailyPL >= 0 ? 'bg-green-500/10' : 'bg-red-500/10'}`}>
                  {dailyPL >= 0 ? <TrendingUp className="h-4 w-4 text-green-500" /> : <TrendingDown className="h-4 w-4 text-red-500" />}
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Today P/L</p>
              <p className={`text-lg font-bold font-mono ${dailyPL >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                {dailyPL >= 0 ? '+' : ''}{dailyPL.toFixed(2)}
              </p>
            </div>
          </div>

          <AccountPanel 
            metaApiAccountId={account?.metaApiAccountId || null}
            mt5AccountId={account?.mt5AccountId || null}
          />
          <PatternRecognition />
          <SignalScanner />
        </div>

        {/* Center Column - Forex Trading View */}
        <div className="flex-1 flex flex-col gap-4 min-w-0">
          <div className="flex items-center justify-between px-4 py-3 bg-card/50 rounded-xl border border-border/50">
            <div className="flex items-center gap-4">
              <Select value={symbol} onValueChange={setSymbol}>
                <SelectTrigger className="w-[160px] h-9 bg-secondary/50 border-0 font-mono" data-testid="forex-symbol-select">
                  <SelectValue>
                    <div className="flex items-center gap-2">
                      <Activity className="h-4 w-4 text-primary" />
                      <span className="font-bold">{currentSymbolData?.label || symbol}</span>
                    </div>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="bg-card border-border">
                  <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold tracking-wider">MAJOR PAIRS</div>
                  {FOREX_SYMBOLS.filter(s => s.category === 'Major').map(s => (
                    <SelectItem key={s.value} value={s.value} className="font-mono">{s.label}</SelectItem>
                  ))}
                  <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold tracking-wider mt-1">METALS</div>
                  {FOREX_SYMBOLS.filter(s => s.category === 'Metals').map(s => (
                    <SelectItem key={s.value} value={s.value} className="font-mono">{s.label}</SelectItem>
                  ))}
                  <div className="px-2 py-1.5 text-[10px] text-muted-foreground font-semibold tracking-wider mt-1">INDICES</div>
                  {FOREX_SYMBOLS.filter(s => s.category === 'Indices').map(s => (
                    <SelectItem key={s.value} value={s.value} className="font-mono">{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              <Badge variant="outline" className={marketStatus.isOpen ? 'bg-green-500/20 text-green-400 border-green-500/30' : 'bg-red-500/20 text-red-400 border-red-500/30'}>
                <Clock className="h-3 w-3 mr-1" />
                {marketStatus.session}
              </Badge>
            </div>
            
            <div className="flex items-center gap-3">
              <Badge variant="outline" className={wsConnected ? 'bg-green-500/20 text-green-400' : 'bg-muted'}>
                {wsConnected ? <Wifi className="h-3 w-3 mr-1" /> : <WifiOff className="h-3 w-3 mr-1" />}
                {wsConnected ? 'LIVE' : 'OFFLINE'}
              </Badge>
              <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30">
                <Brain className="h-3 w-3 mr-1" />
                MT5 AI
              </Badge>
            </div>
          </div>
          
          <div className="flex-1 min-h-[300px] rounded-xl overflow-hidden border border-border/50">
            <TradingChart 
              metaApiAccountId={account?.metaApiAccountId} 
              selectedSymbol={symbol} 
              tradeMarkers={tradeMarkers} 
            />
          </div>
          
          <div className="h-52 lg:h-56 shrink-0">
            <TradePanel 
              metaApiAccountId={account?.metaApiAccountId || null}
              mt5AccountId={account?.mt5AccountId || null}
              selectedSymbol={symbol}
            />
          </div>
        </div>

        {/* Right Column - Forex AI Trader & Positions */}
        <div className="w-[380px] lg:w-[420px] xl:w-[480px] flex flex-col gap-4 overflow-y-auto scrollbar-thin pl-1">
          <AutoTrader 
            metaApiAccountId={account?.metaApiAccountId || null}
            mt5AccountId={account?.mt5AccountId || null}
            balance={balance}
            onTradeMarkersChange={setTradeMarkers}
          />
          <TradesPanel 
            metaApiAccountId={account?.metaApiAccountId || null}
            mt5AccountId={account?.mt5AccountId || null}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 gap-4 overflow-hidden h-[calc(100vh-8rem)] pb-safe">
      {/* iOS Mobile Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-card/50 rounded-xl border border-border/50 shrink-0">
        <div className="flex items-center gap-3">
          <Select value={symbol} onValueChange={setSymbol}>
            <SelectTrigger className="w-[140px] h-11 min-h-[44px] bg-secondary/50 border-0 font-mono" data-testid="forex-symbol-select-mobile">
              <SelectValue>
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-primary" />
                  <span className="font-bold text-sm">{currentSymbolData?.label || symbol}</span>
                </div>
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="bg-card border-border">
              <div className="px-2 py-1.5 text-xs text-muted-foreground font-semibold tracking-wider">MAJOR PAIRS</div>
              {FOREX_SYMBOLS.filter(s => s.category === 'Major').map(s => (
                <SelectItem key={s.value} value={s.value} className="font-mono min-h-[44px]">{s.label}</SelectItem>
              ))}
              <div className="px-2 py-1.5 text-xs text-muted-foreground font-semibold tracking-wider mt-1">METALS</div>
              {FOREX_SYMBOLS.filter(s => s.category === 'Metals').map(s => (
                <SelectItem key={s.value} value={s.value} className="font-mono min-h-[44px]">{s.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Badge variant="outline" className={`text-xs h-7 ${marketStatus.isOpen ? 'bg-green-500/20 text-green-400 border-green-500/30' : 'bg-red-500/20 text-red-400 border-red-500/30'}`}>
            <Clock className="h-3 w-3 mr-1" />
            {marketStatus.session}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-11 min-h-[44px] min-w-[44px] px-3"
            onClick={() => setShowLeftPanel(!showLeftPanel)}
          >
            <BarChart3 className="h-4 w-4 mr-1.5" />
            <span className="text-xs">Analysis</span>
            {showLeftPanel ? <ChevronUp className="h-4 w-4 ml-1" /> : <ChevronDown className="h-4 w-4 ml-1" />}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-11 min-h-[44px] min-w-[44px] px-3"
            onClick={() => setShowRightPanel(!showRightPanel)}
          >
            <Bot className="h-4 w-4 mr-1.5" />
            <span className="text-xs">AI</span>
            {showRightPanel ? <ChevronUp className="h-4 w-4 ml-1" /> : <ChevronDown className="h-4 w-4 ml-1" />}
          </Button>
        </div>
      </div>

      {/* iOS Stats Bar */}
      <div className="grid grid-cols-2 gap-3 shrink-0">
        <div className="stat-card p-3">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
              <DollarSign className="h-5 w-5 text-primary" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground uppercase tracking-wider">Balance</p>
          <p className="text-xl font-bold font-mono">${balance.toLocaleString()}</p>
        </div>
        <div className="stat-card p-3">
          <div className="flex items-center gap-2 mb-1.5">
            <div className={`h-9 w-9 rounded-lg flex items-center justify-center ${dailyPL >= 0 ? 'bg-green-500/10' : 'bg-red-500/10'}`}>
              {dailyPL >= 0 ? <TrendingUp className="h-5 w-5 text-green-500" /> : <TrendingDown className="h-5 w-5 text-red-500" />}
            </div>
          </div>
          <p className="text-xs text-muted-foreground uppercase tracking-wider">Today P/L</p>
          <p className={`text-xl font-bold font-mono ${dailyPL >= 0 ? 'text-green-500' : 'text-red-500'}`}>
            {dailyPL >= 0 ? '+' : ''}{dailyPL.toFixed(2)}
          </p>
        </div>
      </div>

      {/* iOS Left Panel (Analysis) - Collapsible */}
      {showLeftPanel && (
        <div className="flex flex-col gap-4 overflow-y-auto scroll-ios pb-4">
          <AccountPanel 
            metaApiAccountId={account?.metaApiAccountId || null}
            mt5AccountId={account?.mt5AccountId || null}
          />
          <PatternRecognition />
          <SignalScanner />
        </div>
      )}

      {/* iOS Right Panel (AI Trader) - Collapsible */}
      {showRightPanel && (
        <div className="flex flex-col gap-4 overflow-y-auto scroll-ios pb-4">
          <AutoTrader 
            metaApiAccountId={account?.metaApiAccountId || null}
            mt5AccountId={account?.mt5AccountId || null}
            balance={balance}
            onTradeMarkersChange={setTradeMarkers}
          />
          <TradesPanel 
            metaApiAccountId={account?.metaApiAccountId || null}
            mt5AccountId={account?.mt5AccountId || null}
          />
        </div>
      )}

      {/* iOS Chart & Trade Panel */}
      {!showLeftPanel && !showRightPanel && (
        <>
          <div className="flex-1 min-h-[250px] rounded-xl overflow-hidden border border-border/50">
            <TradingChart 
              metaApiAccountId={account?.metaApiAccountId} 
              selectedSymbol={symbol} 
              tradeMarkers={tradeMarkers} 
            />
          </div>
          
          <div className="shrink-0">
            <TradePanel 
              metaApiAccountId={account?.metaApiAccountId || null}
              mt5AccountId={account?.mt5AccountId || null}
              selectedSymbol={symbol}
            />
          </div>
        </>
      )}
    </div>
  );
}
