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
import { 
  Activity, Brain, DollarSign, TrendingUp, TrendingDown, Wifi, WifiOff, 
  Clock, LineChart, Wallet, Bot, Settings, Shield, Gauge, Globe,
  ArrowUpRight, ArrowDownRight, Zap
} from 'lucide-react';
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
        
        if (utcHour >= 12 && utcHour < 16) session = 'London/NY';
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
      <div className="flex flex-1 gap-4 overflow-hidden h-[calc(100vh-7rem)]">
        {/* Left Panel - Intelligence Hub */}
        <div className="w-[320px] flex flex-col gap-3 overflow-y-auto scrollbar-terminal pr-1">
          {/* Portfolio KPI Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="kpi-card kpi-card-forex">
              <div className="flex items-center justify-between mb-2">
                <div className="h-9 w-9 rounded-lg bg-cyan-500/15 flex items-center justify-center border border-cyan-500/20">
                  <DollarSign className="h-4 w-4 text-cyan-400" />
                </div>
                <Badge className="text-[9px] font-bold bg-cyan-500/10 text-cyan-400 border-cyan-500/20 px-1.5">
                  USD
                </Badge>
              </div>
              <p className="text-label-sm">Account Balance</p>
              <p className="text-data-lg text-cyan-400 mt-1">${balance.toLocaleString()}</p>
            </div>
            
            <div className={`kpi-card ${dailyPL >= 0 ? 'kpi-card-profit' : 'kpi-card-loss'}`}>
              <div className="flex items-center justify-between mb-2">
                <div className={`h-9 w-9 rounded-lg flex items-center justify-center border ${dailyPL >= 0 ? 'bg-green-500/15 border-green-500/20' : 'bg-red-500/15 border-red-500/20'}`}>
                  {dailyPL >= 0 ? <TrendingUp className="h-4 w-4 text-green-400" /> : <TrendingDown className="h-4 w-4 text-red-400" />}
                </div>
                <div className="flex items-center gap-1">
                  {dailyPL >= 0 ? (
                    <ArrowUpRight className="h-3.5 w-3.5 text-green-400" />
                  ) : (
                    <ArrowDownRight className="h-3.5 w-3.5 text-red-400" />
                  )}
                  <span className={`text-[10px] font-bold ${dailyPL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {dailyPLPercent >= 0 ? '+' : ''}{dailyPLPercent.toFixed(2)}%
                  </span>
                </div>
              </div>
              <p className="text-label-sm">Today's P/L</p>
              <p className={`text-data-lg mt-1 ${dailyPL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                {dailyPL >= 0 ? '+' : ''}${dailyPL.toFixed(2)}
              </p>
            </div>
          </div>

          {/* MT5 Account Panel */}
          <AccountPanel 
            metaApiAccountId={account?.metaApiAccountId || null}
            mt5AccountId={account?.mt5AccountId || null}
          />
          
          {/* Pattern Recognition */}
          <PatternRecognition />
          
          {/* Signal Scanner */}
          <SignalScanner />
        </div>

        {/* Center - Main Trading View */}
        <div className="flex-1 flex flex-col gap-3 min-w-0">
          {/* Trading Header Bar */}
          <div className="terminal-panel px-4 py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <Select value={symbol} onValueChange={setSymbol}>
                  <SelectTrigger className="w-[170px] h-10 bg-secondary/50 border-cyan-500/20 font-mono rounded-lg hover:bg-secondary/70 transition-colors" data-testid="forex-symbol-select">
                    <SelectValue>
                      <div className="flex items-center gap-2.5">
                        <Activity className="h-4 w-4 text-cyan-400" />
                        <span className="font-bold text-cyan-400">{currentSymbolData?.label || symbol}</span>
                      </div>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="terminal-panel border-cyan-500/20 max-h-[400px]">
                    <div className="px-3 py-2 text-label-sm border-b border-border/50">Major Pairs</div>
                    {FOREX_SYMBOLS.filter(s => s.category === 'Major').map(s => (
                      <SelectItem key={s.value} value={s.value} className="font-mono py-2.5 rounded-lg cursor-pointer hover:bg-cyan-500/10">
                        {s.label}
                      </SelectItem>
                    ))}
                    <div className="px-3 py-2 text-label-sm border-b border-border/50 mt-1">Metals</div>
                    {FOREX_SYMBOLS.filter(s => s.category === 'Metals').map(s => (
                      <SelectItem key={s.value} value={s.value} className="font-mono py-2.5 rounded-lg cursor-pointer hover:bg-cyan-500/10">
                        {s.label}
                      </SelectItem>
                    ))}
                    <div className="px-3 py-2 text-label-sm border-b border-border/50 mt-1">Indices</div>
                    {FOREX_SYMBOLS.filter(s => s.category === 'Indices').map(s => (
                      <SelectItem key={s.value} value={s.value} className="font-mono py-2.5 rounded-lg cursor-pointer hover:bg-cyan-500/10">
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                
                {/* Session Status */}
                <div className={`
                  flex items-center gap-2 px-3 py-1.5 rounded-lg
                  ${marketStatus.isOpen ? 'gradient-forex' : 'gradient-loss'}
                `}>
                  <Globe className="h-3.5 w-3.5" />
                  <span className={`text-xs font-semibold ${marketStatus.isOpen ? 'text-cyan-400' : 'text-red-400'}`}>
                    {marketStatus.session}
                  </span>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <div className={`status-${wsConnected ? 'live' : 'offline'}`}>
                  {wsConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                  <span>{wsConnected ? 'LIVE' : 'OFFLINE'}</span>
                </div>
                <div className="status-live">
                  <Brain className="h-3 w-3" />
                  <span>MT5 AI</span>
                </div>
              </div>
            </div>
          </div>
          
          {/* Chart Area */}
          <div className="flex-1 min-h-[300px] terminal-panel overflow-hidden border-cyan-500/20">
            <TradingChart 
              metaApiAccountId={account?.metaApiAccountId} 
              selectedSymbol={symbol} 
              tradeMarkers={tradeMarkers} 
            />
          </div>
          
          {/* Trade Panel */}
          <div className="h-52 lg:h-56 shrink-0">
            <TradePanel 
              metaApiAccountId={account?.metaApiAccountId || null}
              mt5AccountId={account?.mt5AccountId || null}
              selectedSymbol={symbol}
            />
          </div>
        </div>

        {/* Right Panel - AI Trader & Positions */}
        <div className="w-[420px] xl:w-[480px] flex flex-col gap-3 overflow-y-auto scrollbar-terminal pl-1">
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
