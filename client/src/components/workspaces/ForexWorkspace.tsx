import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { TradingChart, type TradeMarker } from '@/components/dashboard/TradingChart';
import { TradePanel } from '@/components/dashboard/TradePanel';
import { AccountPanel } from '@/components/dashboard/AccountPanel';
import { TradesPanel } from '@/components/dashboard/TradesPanel';
import { PatternRecognition } from '@/components/dashboard/PatternRecognition';
import { SignalScanner } from '@/components/dashboard/SignalScanner';
import { AutoTrader } from '@/components/dashboard/AutoTrader';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Activity, Brain, DollarSign, TrendingUp, TrendingDown, Wifi, WifiOff, Clock, LineChart, Wallet, Bot, Settings } from 'lucide-react';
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

  // iOS Mobile View - Professional Trading App Layout
  return (
    <div className="flex flex-col flex-1 h-[calc(100vh-8rem)] overflow-hidden">
      {/* Fixed Top Summary Bar */}
      <div className="shrink-0 bg-gradient-to-b from-card to-background border-b border-primary/20 px-4 py-3 space-y-3">
        {/* Symbol & Session Row */}
        <div className="flex items-center justify-between">
          <Select value={symbol} onValueChange={setSymbol}>
            <SelectTrigger className="w-[130px] h-12 bg-primary/10 border-primary/30 font-mono rounded-xl" data-testid="forex-symbol-select-ios">
              <SelectValue>
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-primary" />
                  <span className="font-bold text-base">{currentSymbolData?.label || symbol}</span>
                </div>
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="bg-card border-border max-h-[300px]">
              <div className="px-2 py-1.5 text-xs text-muted-foreground font-semibold">MAJOR PAIRS</div>
              {FOREX_SYMBOLS.filter(s => s.category === 'Major').map(s => (
                <SelectItem key={s.value} value={s.value} className="font-mono py-3">{s.label}</SelectItem>
              ))}
              <div className="px-2 py-1.5 text-xs text-muted-foreground font-semibold mt-1">METALS</div>
              {FOREX_SYMBOLS.filter(s => s.category === 'Metals').map(s => (
                <SelectItem key={s.value} value={s.value} className="font-mono py-3">{s.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          
          <div className="text-right">
            <Badge 
              variant="outline" 
              className={`text-sm h-8 ${marketStatus.isOpen ? 'bg-green-500/20 text-green-400 border-green-500/30' : 'bg-red-500/20 text-red-400 border-red-500/30'}`}
            >
              <Clock className="h-3 w-3 mr-1" />
              {marketStatus.session}
            </Badge>
          </div>
        </div>

        {/* Quick Stats Row */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex-1 bg-secondary/30 rounded-xl p-3 text-center">
            <p className="text-xs text-muted-foreground mb-0.5">Balance</p>
            <p className="text-lg font-bold font-mono">${balance.toLocaleString()}</p>
          </div>
          <div className="flex-1 bg-secondary/30 rounded-xl p-3 text-center">
            <p className="text-xs text-muted-foreground mb-0.5">P/L</p>
            <p className={`text-lg font-bold font-mono ${dailyPL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {dailyPL >= 0 ? '+' : ''}{dailyPL.toFixed(2)}
            </p>
          </div>
          <div className="flex-1 bg-secondary/30 rounded-xl p-3 text-center">
            <p className="text-xs text-muted-foreground mb-0.5">AI</p>
            <Badge variant="outline" className="text-sm bg-primary/20 text-primary border-primary/30">
              <Bot className="h-3 w-3 mr-1" />
              ON
            </Badge>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        <TabsList className="shrink-0 w-full h-14 bg-card/50 border-b border-border/50 rounded-none grid grid-cols-4 gap-0 p-1">
          <TabsTrigger 
            value="chart" 
            className="h-full rounded-lg data-[state=active]:bg-primary/20 data-[state=active]:text-primary flex flex-col items-center justify-center gap-0.5"
          >
            <LineChart className="h-5 w-5" />
            <span className="text-[10px] font-medium">Chart</span>
          </TabsTrigger>
          <TabsTrigger 
            value="trade" 
            className="h-full rounded-lg data-[state=active]:bg-primary/20 data-[state=active]:text-primary flex flex-col items-center justify-center gap-0.5"
          >
            <Wallet className="h-5 w-5" />
            <span className="text-[10px] font-medium">Trade</span>
          </TabsTrigger>
          <TabsTrigger 
            value="ai" 
            className="h-full rounded-lg data-[state=active]:bg-primary/20 data-[state=active]:text-primary flex flex-col items-center justify-center gap-0.5"
          >
            <Bot className="h-5 w-5" />
            <span className="text-[10px] font-medium">AI</span>
          </TabsTrigger>
          <TabsTrigger 
            value="account" 
            className="h-full rounded-lg data-[state=active]:bg-primary/20 data-[state=active]:text-primary flex flex-col items-center justify-center gap-0.5"
          >
            <Settings className="h-5 w-5" />
            <span className="text-[10px] font-medium">Account</span>
          </TabsTrigger>
        </TabsList>

        {/* Chart Tab */}
        <TabsContent value="chart" className="flex-1 m-0 overflow-hidden">
          <div className="h-full p-2">
            <div className="h-full rounded-xl overflow-hidden border border-border/50">
              <TradingChart 
                metaApiAccountId={account?.metaApiAccountId} 
                selectedSymbol={symbol} 
                tradeMarkers={tradeMarkers} 
              />
            </div>
          </div>
        </TabsContent>

        {/* Trade Tab */}
        <TabsContent value="trade" className="flex-1 m-0 overflow-auto">
          <div className="p-3 space-y-3">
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
        <TabsContent value="ai" className="flex-1 m-0 overflow-auto">
          <div className="p-3">
            <AutoTrader 
              metaApiAccountId={account?.metaApiAccountId || null}
              mt5AccountId={account?.mt5AccountId || null}
              balance={balance}
              onTradeMarkersChange={setTradeMarkers}
            />
          </div>
        </TabsContent>

        {/* Account Tab */}
        <TabsContent value="account" className="flex-1 m-0 overflow-auto">
          <div className="p-3 space-y-3">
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
