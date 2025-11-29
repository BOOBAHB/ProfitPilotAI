import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CryptoChart } from '@/components/dashboard/CryptoChart';
import { CryptoTradePanel } from '@/components/dashboard/CryptoTradePanel';
import { CryptoPositions } from '@/components/dashboard/CryptoPositions';
import { CryptoAutoTrader } from '@/components/dashboard/CryptoAutoTrader';
import { KrakenExchange } from '@/components/dashboard/KrakenExchange';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { 
  Bitcoin, Zap, TrendingUp, TrendingDown, Wifi, WifiOff, Bot, 
  BarChart3, Activity, Target, LineChart, Wallet, Settings,
  ArrowUpRight, ArrowDownRight, Flame, Shield, Gauge, Clock
} from 'lucide-react';
import { krakenApi } from '@/lib/api';
import { useCryptoMarket, CRYPTO_SYMBOLS } from '@/contexts/MarketContext';
import { useTradingData } from '@/hooks/useTradingData';

interface CryptoWorkspaceProps {
  viewMode?: 'desktop' | 'ios';
}

export function CryptoWorkspace({ viewMode = 'desktop' }: CryptoWorkspaceProps) {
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

  if (isDesktop) {
    return (
      <div className="flex flex-1 gap-4 overflow-hidden h-[calc(100vh-7rem)]">
        {/* Left Panel - Intelligence Hub */}
        <div className="w-[320px] flex flex-col gap-3 overflow-y-auto scrollbar-terminal pr-1">
          {/* Portfolio KPI Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="kpi-card kpi-card-crypto">
              <div className="flex items-center justify-between mb-2">
                <div className="h-9 w-9 rounded-lg bg-orange-500/15 flex items-center justify-center border border-orange-500/20">
                  <Bitcoin className="h-4 w-4 text-orange-400" />
                </div>
                <Badge className="text-[9px] font-bold bg-orange-500/10 text-orange-400 border-orange-500/20 px-1.5">
                  USD
                </Badge>
              </div>
              <p className="text-label-sm">Portfolio Value</p>
              <p className="text-data-lg text-orange-400 mt-1">${totalUSD.toLocaleString()}</p>
            </div>
            
            <div className="kpi-card kpi-card-profit">
              <div className="flex items-center justify-between mb-2">
                <div className="h-9 w-9 rounded-lg bg-green-500/15 flex items-center justify-center border border-green-500/20">
                  <Zap className="h-4 w-4 text-green-400" />
                </div>
                <div className="h-2 w-2 rounded-full bg-green-400 pulse-live" />
              </div>
              <p className="text-label-sm">Trading Status</p>
              <p className="text-data-md text-green-400 mt-1">24/7 ACTIVE</p>
            </div>
          </div>

          {/* Kraken Exchange Connection */}
          <KrakenExchange />
          
          {/* Market Intelligence Panel */}
          <div className="terminal-panel">
            <div className="terminal-panel-header">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-orange-400" />
                <span className="text-sm font-semibold text-orange-400">Market Intelligence</span>
              </div>
              <Badge className="text-[9px] bg-green-500/10 text-green-400 border-green-500/20">LIVE</Badge>
            </div>
            <div className="p-3 space-y-2">
              <div className="data-row rounded-lg bg-secondary/30">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">24h Volume</span>
                </div>
                <span className="text-data-sm text-orange-400">HIGH</span>
              </div>
              <div className="data-row rounded-lg bg-secondary/30">
                <div className="flex items-center gap-2">
                  <Gauge className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Volatility</span>
                </div>
                <Badge className="text-[10px] bg-yellow-500/15 text-yellow-400 border-yellow-500/20">
                  MODERATE
                </Badge>
              </div>
              <div className="data-row rounded-lg bg-secondary/30">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Market Trend</span>
                </div>
                <div className="flex items-center gap-1.5 text-green-400">
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  <span className="text-data-sm">BULLISH</span>
                </div>
              </div>
              <div className="data-row rounded-lg bg-secondary/30">
                <div className="flex items-center gap-2">
                  <Shield className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Risk Level</span>
                </div>
                <Badge className="text-[10px] bg-cyan-500/15 text-cyan-400 border-cyan-500/20">
                  MANAGED
                </Badge>
              </div>
            </div>
          </div>
          
          {/* AI Signal Summary */}
          <div className="terminal-panel">
            <div className="terminal-panel-header">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-orange-400" />
                <span className="text-sm font-semibold text-orange-400">Signal Summary</span>
              </div>
              <Zap className="h-4 w-4 text-cyan-400" />
            </div>
            <div className="p-4 text-center">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg gradient-crypto">
                <Bot className="h-4 w-4 text-orange-400" />
                <span className="text-sm font-medium text-orange-400">AI Auto-Analysis Active</span>
              </div>
              <p className="text-xs text-muted-foreground mt-3">
                Crypto AI monitors all signals automatically
              </p>
            </div>
          </div>
        </div>

        {/* Center - Main Trading View */}
        <div className="flex-1 flex flex-col gap-3 min-w-0">
          {/* Trading Header Bar */}
          <div className="terminal-panel px-4 py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <Select value={symbol} onValueChange={setSymbol}>
                  <SelectTrigger className="w-[170px] h-10 bg-secondary/50 border-orange-500/20 font-mono rounded-lg hover:bg-secondary/70 transition-colors [&>svg]:hidden" data-testid="crypto-symbol-select">
                    <SelectValue>
                      <div className="flex items-center gap-2.5">
                        <span className="text-lg">{currentSymbolData?.icon}</span>
                        <span className="font-bold text-orange-400">{currentSymbolData?.label || symbol}</span>
                      </div>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="terminal-panel border-orange-500/20 max-h-[400px]">
                    <div className="px-3 py-2 text-label-sm border-b border-border/50">Select Asset</div>
                    {CRYPTO_SYMBOLS.map(s => (
                      <SelectItem key={s.value} value={s.value} className="font-mono py-3 rounded-lg cursor-pointer hover:bg-orange-500/10">
                        <div className="flex items-center gap-3">
                          <span className="text-lg">{s.icon}</span>
                          <span className="font-medium">{s.label}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                
                {currentPrice && (
                  <div className="flex items-center gap-3">
                    <span className="text-data-lg text-orange-400">
                      ${currentPrice.bid?.toFixed(symbol.includes('SHIB') ? 8 : 2)}
                    </span>
                    <div className="flex items-center gap-1 text-green-400 text-xs font-medium">
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      <span>+2.4%</span>
                    </div>
                  </div>
                )}
              </div>
              
              <div className="flex items-center gap-2">
                <div className={`status-${wsConnected ? 'live' : 'offline'}`}>
                  {wsConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                  <span>{wsConnected ? 'KRAKEN LIVE' : 'OFFLINE'}</span>
                </div>
                <div className="status-live">
                  <Flame className="h-3 w-3" />
                  <span>24/7</span>
                </div>
              </div>
            </div>
          </div>
          
          {/* Chart Area */}
          <div className="flex-1 min-h-[300px] terminal-panel overflow-hidden border-orange-500/20">
            <CryptoChart selectedSymbol={symbol} onSymbolChange={setSymbol} />
          </div>
          
          {/* Trade & Positions */}
          <div className="grid grid-cols-2 gap-3 h-52">
            <CryptoTradePanel 
              selectedSymbol={symbol}
              krakenAccountId={account?.krakenAccountId}
            />
            <CryptoPositions krakenAccountId={account?.krakenAccountId} />
          </div>
        </div>

        {/* Right Panel - AI Trader */}
        <div className="w-[420px] xl:w-[480px] flex flex-col gap-3 overflow-y-auto scrollbar-terminal pl-1">
          <CryptoAutoTrader 
            krakenAccountId={account?.krakenAccountId || null}
            balance={totalUSD}
          />
        </div>
      </div>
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
