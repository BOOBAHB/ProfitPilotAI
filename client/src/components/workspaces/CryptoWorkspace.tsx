import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CryptoChart } from '@/components/dashboard/CryptoChart';
import { CryptoTradePanel } from '@/components/dashboard/CryptoTradePanel';
import { CryptoPositions } from '@/components/dashboard/CryptoPositions';
import { CryptoAutoTrader } from '@/components/dashboard/CryptoAutoTrader';
import { KrakenExchange } from '@/components/dashboard/KrakenExchange';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Bitcoin, Zap, TrendingUp, TrendingDown, Wifi, WifiOff, Bot, BarChart3, Activity, Target, LineChart, Wallet, Settings } from 'lucide-react';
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
      <div className="flex flex-1 gap-4 lg:gap-6 overflow-hidden h-[calc(100vh-8rem)]">
        {/* Left Column - Crypto Intelligence */}
        <div className="w-[300px] lg:w-[320px] flex flex-col gap-4 overflow-y-auto scrollbar-thin pr-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="stat-card">
              <div className="flex items-center gap-2 mb-2">
                <div className="h-8 w-8 rounded-lg bg-orange-500/10 flex items-center justify-center">
                  <Bitcoin className="h-4 w-4 text-orange-400" />
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Portfolio</p>
              <p className="text-lg font-bold font-mono text-orange-400">${totalUSD.toLocaleString()}</p>
            </div>
            <div className="stat-card">
              <div className="flex items-center gap-2 mb-2">
                <div className="h-8 w-8 rounded-lg bg-green-500/10 flex items-center justify-center">
                  <Zap className="h-4 w-4 text-green-400" />
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">24/7 Trading</p>
              <p className="text-lg font-bold text-green-400">ACTIVE</p>
            </div>
          </div>

          <KrakenExchange />
          
          <Card className="glass-card border-orange-500/20">
            <CardHeader className="py-3 px-4 border-b border-orange-500/20">
              <CardTitle className="text-sm flex items-center gap-2">
                <Activity className="h-4 w-4 text-orange-400" />
                <span className="text-orange-400">Market Analysis</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/30">
                <span className="text-xs text-muted-foreground">24h Volume</span>
                <span className="text-sm font-mono text-orange-400">High</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/30">
                <span className="text-xs text-muted-foreground">Volatility</span>
                <Badge variant="outline" className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
                  Moderate
                </Badge>
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/30">
                <span className="text-xs text-muted-foreground">Trend</span>
                <div className="flex items-center gap-1 text-green-400">
                  <TrendingUp className="h-3 w-3" />
                  <span className="text-sm font-medium">Bullish</span>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card className="glass-card border-orange-500/20">
            <CardHeader className="py-3 px-4 border-b border-orange-500/20">
              <CardTitle className="text-sm flex items-center gap-2">
                <Target className="h-4 w-4 text-orange-400" />
                <span className="text-orange-400">Signal Summary</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <div className="text-center py-4">
                <p className="text-xs text-muted-foreground mb-2">AI Trader handles all signals</p>
                <Badge variant="outline" className="bg-orange-500/20 text-orange-400 border-orange-500/30">
                  <Zap className="h-3 w-3 mr-1" />
                  Auto-Analysis Active
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Center Column - Crypto Trading View */}
        <div className="flex-1 flex flex-col gap-4 min-w-0">
          <div className="flex items-center justify-between px-4 py-3 bg-card/50 rounded-xl border border-orange-500/20">
            <div className="flex items-center gap-4">
              <Select value={symbol} onValueChange={setSymbol}>
                <SelectTrigger className="w-[160px] h-9 bg-secondary/50 border-0 font-mono [&>svg]:hidden" data-testid="crypto-symbol-select">
                  <SelectValue>
                    <div className="flex items-center gap-2">
                      <Bitcoin className="h-4 w-4 text-orange-400" />
                      <span className="font-bold text-orange-400">{currentSymbolData?.label || symbol}</span>
                    </div>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="bg-card border-border">
                  {CRYPTO_SYMBOLS.map(s => (
                    <SelectItem key={s.value} value={s.value} className="font-mono">
                      <span className="mr-2">{s.icon}</span>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              {currentPrice && (
                <span className="font-mono text-lg font-bold text-orange-400">
                  ${currentPrice.bid?.toFixed(symbol.includes('SHIB') ? 8 : 2)}
                </span>
              )}
            </div>
            
            <div className="flex items-center gap-3">
              <Badge variant="outline" className={wsConnected ? 'bg-orange-500/20 text-orange-400 border-orange-500/30' : 'bg-muted'}>
                {wsConnected ? <Wifi className="h-3 w-3 mr-1" /> : <WifiOff className="h-3 w-3 mr-1" />}
                {wsConnected ? 'KRAKEN LIVE' : 'OFFLINE'}
              </Badge>
              <Badge variant="outline" className="bg-orange-500/10 text-orange-400 border-orange-500/30">
                <Zap className="h-3 w-3 mr-1" />
                24/7 Market
              </Badge>
            </div>
          </div>
          
          <div className="flex-1 min-h-[300px] rounded-xl overflow-hidden border border-orange-500/20">
            <CryptoChart selectedSymbol={symbol} onSymbolChange={setSymbol} />
          </div>
          
          <div className="flex h-52 lg:h-56 gap-4">
            <div className="flex-1">
              <CryptoTradePanel 
                selectedSymbol={symbol}
                krakenAccountId={account?.krakenAccountId}
              />
            </div>
            <div className="flex-1">
              <CryptoPositions krakenAccountId={account?.krakenAccountId} />
            </div>
          </div>
        </div>

        {/* Right Column - Crypto AI Trader */}
        <div className="w-[380px] lg:w-[420px] xl:w-[480px] flex flex-col gap-4 overflow-y-auto scrollbar-thin pl-1">
          <CryptoAutoTrader 
            krakenAccountId={account?.krakenAccountId || null}
            balance={totalUSD}
          />
        </div>
      </div>
    );
  }

  // iOS Mobile View - Professional Trading App Layout
  return (
    <div className="flex flex-col flex-1 h-[calc(100vh-8rem)] overflow-hidden bg-gradient-to-b from-background via-background to-orange-950/5">
      {/* Fixed Top Summary Bar - Glass Effect */}
      <div className="shrink-0 backdrop-blur-xl bg-card/80 border-b border-orange-500/30 shadow-lg shadow-orange-500/5">
        {/* Symbol & Price Row */}
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <Select value={symbol} onValueChange={setSymbol}>
            <SelectTrigger className="w-[140px] h-14 bg-orange-500/10 border-orange-500/30 font-mono rounded-2xl shadow-inner [&>svg]:hidden" data-testid="crypto-symbol-select-ios">
              <SelectValue>
                <div className="flex items-center gap-2.5">
                  <span className="text-xl">{currentSymbolData?.icon}</span>
                  <span className="font-bold text-lg text-orange-400">{currentSymbolData?.label || symbol}</span>
                </div>
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="bg-card/95 backdrop-blur-xl border-orange-500/30 max-h-[350px] rounded-2xl">
              {CRYPTO_SYMBOLS.map(s => (
                <SelectItem key={s.value} value={s.value} className="font-mono py-4 text-base rounded-xl">
                  <span className="mr-3 text-xl">{s.icon}</span>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          
          <div className="text-right">
            <p className="font-mono text-3xl font-black text-orange-400 tracking-tight">
              ${currentPrice?.bid?.toFixed(symbol.includes('SHIB') ? 6 : 2) || '---'}
            </p>
            <div className="flex items-center justify-end gap-1.5 text-green-400 mt-0.5">
              <TrendingUp className="h-4 w-4" />
              <span className="text-sm font-semibold">+2.4%</span>
            </div>
          </div>
        </div>

        {/* Quick Stats Row */}
        <div className="flex items-center gap-2 px-3 pb-3">
          <div className="flex-1 bg-gradient-to-br from-orange-500/10 to-orange-600/5 rounded-2xl p-3 text-center border border-orange-500/20">
            <p className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">Portfolio</p>
            <p className="text-xl font-black font-mono text-orange-400 mt-0.5">${totalUSD.toLocaleString()}</p>
          </div>
          <div className="flex-1 bg-gradient-to-br from-green-500/10 to-green-600/5 rounded-2xl p-3 text-center border border-green-500/20">
            <p className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">Status</p>
            <div className="flex items-center justify-center gap-1.5 mt-1">
              <div className={`h-2.5 w-2.5 rounded-full ${wsConnected ? 'bg-green-400 animate-pulse' : 'bg-muted'}`} />
              <span className={`text-base font-bold ${wsConnected ? 'text-green-400' : 'text-muted-foreground'}`}>
                {wsConnected ? 'LIVE' : 'OFF'}
              </span>
            </div>
          </div>
          <div className="flex-1 bg-gradient-to-br from-cyan-500/10 to-blue-600/5 rounded-2xl p-3 text-center border border-cyan-500/20">
            <p className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">AI Bot</p>
            <div className="flex items-center justify-center gap-1.5 mt-1">
              <Bot className="h-4 w-4 text-cyan-400" />
              <span className="text-base font-bold text-cyan-400">ON</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tab Navigation - Floating Pill Design */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        <div className="shrink-0 px-3 pt-2 pb-1 bg-gradient-to-b from-transparent to-card/30">
          <TabsList className="w-full h-[52px] bg-card/90 backdrop-blur-lg border border-border/50 rounded-2xl grid grid-cols-4 gap-1 p-1.5 shadow-lg">
            <TabsTrigger 
              value="chart" 
              className="h-full rounded-xl data-[state=active]:bg-gradient-to-br data-[state=active]:from-orange-500/30 data-[state=active]:to-orange-600/20 data-[state=active]:text-orange-400 data-[state=active]:shadow-md data-[state=active]:shadow-orange-500/20 flex flex-col items-center justify-center gap-0.5 transition-all duration-200"
            >
              <LineChart className="h-5 w-5" />
              <span className="text-[10px] font-semibold">Chart</span>
            </TabsTrigger>
            <TabsTrigger 
              value="trade" 
              className="h-full rounded-xl data-[state=active]:bg-gradient-to-br data-[state=active]:from-green-500/30 data-[state=active]:to-green-600/20 data-[state=active]:text-green-400 data-[state=active]:shadow-md data-[state=active]:shadow-green-500/20 flex flex-col items-center justify-center gap-0.5 transition-all duration-200"
            >
              <Wallet className="h-5 w-5" />
              <span className="text-[10px] font-semibold">Trade</span>
            </TabsTrigger>
            <TabsTrigger 
              value="ai" 
              className="h-full rounded-xl data-[state=active]:bg-gradient-to-br data-[state=active]:from-cyan-500/30 data-[state=active]:to-blue-600/20 data-[state=active]:text-cyan-400 data-[state=active]:shadow-md data-[state=active]:shadow-cyan-500/20 flex flex-col items-center justify-center gap-0.5 transition-all duration-200"
            >
              <Bot className="h-5 w-5" />
              <span className="text-[10px] font-semibold">AI</span>
            </TabsTrigger>
            <TabsTrigger 
              value="account" 
              className="h-full rounded-xl data-[state=active]:bg-gradient-to-br data-[state=active]:from-purple-500/30 data-[state=active]:to-purple-600/20 data-[state=active]:text-purple-400 data-[state=active]:shadow-md data-[state=active]:shadow-purple-500/20 flex flex-col items-center justify-center gap-0.5 transition-all duration-200"
            >
              <Settings className="h-5 w-5" />
              <span className="text-[10px] font-semibold">Account</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Chart Tab */}
        <TabsContent value="chart" className="flex-1 m-0 overflow-hidden">
          <div className="h-full p-2 pt-1">
            <div className="h-full rounded-2xl overflow-hidden border border-orange-500/30 shadow-xl shadow-orange-500/5">
              <CryptoChart selectedSymbol={symbol} onSymbolChange={setSymbol} />
            </div>
          </div>
        </TabsContent>

        {/* Trade Tab */}
        <TabsContent value="trade" className="flex-1 m-0 overflow-auto">
          <div className="p-3 pt-1 space-y-3">
            <CryptoTradePanel 
              selectedSymbol={symbol}
              krakenAccountId={account?.krakenAccountId}
            />
            <CryptoPositions krakenAccountId={account?.krakenAccountId} />
          </div>
        </TabsContent>

        {/* AI Tab */}
        <TabsContent value="ai" className="flex-1 m-0 overflow-auto">
          <div className="p-3 pt-1">
            <CryptoAutoTrader 
              krakenAccountId={account?.krakenAccountId || null}
              balance={totalUSD}
            />
          </div>
        </TabsContent>

        {/* Account Tab */}
        <TabsContent value="account" className="flex-1 m-0 overflow-auto">
          <div className="p-3 space-y-3">
            <KrakenExchange />
            <Card className="glass-card border-orange-500/20">
              <CardHeader className="py-3 px-4 border-b border-orange-500/20">
                <CardTitle className="text-base flex items-center gap-2">
                  <Activity className="h-5 w-5 text-orange-400" />
                  <span className="text-orange-400">Market Analysis</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/30">
                  <span className="text-sm text-muted-foreground">24h Volume</span>
                  <span className="text-base font-mono text-orange-400">High</span>
                </div>
                <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/30">
                  <span className="text-sm text-muted-foreground">Volatility</span>
                  <Badge variant="outline" className="text-sm bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
                    Moderate
                  </Badge>
                </div>
                <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/30">
                  <span className="text-sm text-muted-foreground">Trend</span>
                  <div className="flex items-center gap-2 text-green-400">
                    <TrendingUp className="h-4 w-4" />
                    <span className="text-base font-medium">Bullish</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
