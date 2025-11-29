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
import { Bitcoin, Zap, TrendingUp, TrendingDown, Wifi, WifiOff, ChevronDown, ChevronUp, Bot, BarChart3, Activity, Target } from 'lucide-react';
import { krakenApi } from '@/lib/api';
import { useCryptoMarket, CRYPTO_SYMBOLS } from '@/contexts/MarketContext';
import { useTradingData } from '@/hooks/useTradingData';

interface CryptoWorkspaceProps {
  viewMode?: 'desktop' | 'ios';
}

export function CryptoWorkspace({ viewMode = 'desktop' }: CryptoWorkspaceProps) {
  const { symbol, setSymbol, account, setAccount } = useCryptoMarket();
  const { isConnected: wsConnected, getPrice } = useTradingData();
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [showTrader, setShowTrader] = useState(false);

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

  const isConnected = !!account?.krakenAccountId;
  const totalUSD = balanceData?.totalUSD ?? 0;
  const balances = balanceData?.balances ?? {};

  const currentPrice = getPrice(symbol);
  const currentSymbolData = CRYPTO_SYMBOLS.find(s => s.value === symbol);

  if (isDesktop) {
    return (
      <div className="flex flex-1 gap-4 lg:gap-6 overflow-hidden h-[calc(100vh-8rem)]">
        {/* Left Column - Crypto Intelligence */}
        <div className="w-[300px] lg:w-[320px] flex flex-col gap-4 overflow-y-auto scrollbar-thin pr-1">
          {/* Desktop Quick Stats */}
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
                <SelectTrigger className="w-[160px] h-9 bg-secondary/50 border-0 font-mono" data-testid="crypto-symbol-select">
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

  // iOS Mobile View
  return (
    <div className="flex flex-col flex-1 gap-4 overflow-hidden h-[calc(100vh-8rem)] pb-safe">
      {/* iOS Header - Symbol & Price */}
      <div className="flex items-center justify-between px-4 py-3 bg-card/50 rounded-xl border border-orange-500/20 shrink-0">
        <div className="flex items-center gap-3">
          <Select value={symbol} onValueChange={setSymbol}>
            <SelectTrigger className="w-[140px] h-11 min-h-[44px] bg-secondary/50 border-0 font-mono" data-testid="crypto-symbol-select-mobile">
              <SelectValue>
                <div className="flex items-center gap-2">
                  <Bitcoin className="h-4 w-4 text-orange-400" />
                  <span className="font-bold text-sm text-orange-400">{currentSymbolData?.label || symbol}</span>
                </div>
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="bg-card border-border">
              {CRYPTO_SYMBOLS.map(s => (
                <SelectItem key={s.value} value={s.value} className="font-mono min-h-[44px]">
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
        
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-11 min-h-[44px] min-w-[44px] px-3"
            onClick={() => setShowAnalysis(!showAnalysis)}
          >
            <BarChart3 className="h-4 w-4 mr-1.5" />
            <span className="text-xs">Analysis</span>
            {showAnalysis ? <ChevronUp className="h-4 w-4 ml-1" /> : <ChevronDown className="h-4 w-4 ml-1" />}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-11 min-h-[44px] min-w-[44px] px-3"
            onClick={() => setShowTrader(!showTrader)}
          >
            <Bot className="h-4 w-4 mr-1.5" />
            <span className="text-xs">AI</span>
            {showTrader ? <ChevronUp className="h-4 w-4 ml-1" /> : <ChevronDown className="h-4 w-4 ml-1" />}
          </Button>
        </div>
      </div>

      {/* iOS Stats Bar */}
      <div className="grid grid-cols-2 gap-3 shrink-0">
        <div className="stat-card p-3">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="h-9 w-9 rounded-lg bg-orange-500/10 flex items-center justify-center">
              <Bitcoin className="h-5 w-5 text-orange-400" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground uppercase tracking-wider">Portfolio</p>
          <p className="text-xl font-bold font-mono text-orange-400">${totalUSD.toLocaleString()}</p>
        </div>
        <div className="stat-card p-3">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="h-9 w-9 rounded-lg bg-green-500/10 flex items-center justify-center">
              <Zap className="h-5 w-5 text-green-400" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground uppercase tracking-wider">Status</p>
          <Badge variant="outline" className={`text-sm h-7 ${wsConnected ? 'bg-green-500/20 text-green-400 border-green-500/30' : 'bg-muted'}`}>
            {wsConnected ? 'LIVE' : 'OFFLINE'}
          </Badge>
        </div>
      </div>

      {/* iOS Analysis Panel - Collapsible */}
      {showAnalysis && (
        <div className="flex flex-col gap-4 overflow-y-auto scroll-ios pb-4">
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
                <span className="text-sm text-muted-foreground">24h Volume</span>
                <span className="text-sm font-mono text-orange-400">High</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/30">
                <span className="text-sm text-muted-foreground">Volatility</span>
                <Badge variant="outline" className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
                  Moderate
                </Badge>
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/30">
                <span className="text-sm text-muted-foreground">Trend</span>
                <div className="flex items-center gap-1 text-green-400">
                  <TrendingUp className="h-4 w-4" />
                  <span className="text-sm font-medium">Bullish</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* iOS AI Trader Panel - Collapsible */}
      {showTrader && (
        <div className="flex flex-col gap-4 overflow-y-auto scroll-ios pb-4">
          <CryptoAutoTrader 
            krakenAccountId={account?.krakenAccountId || null}
            balance={totalUSD}
          />
        </div>
      )}

      {/* iOS Chart & Trade Panel */}
      {!showAnalysis && !showTrader && (
        <>
          <div className="flex-1 min-h-[250px] rounded-xl overflow-hidden border border-orange-500/20">
            <CryptoChart selectedSymbol={symbol} onSymbolChange={setSymbol} />
          </div>
          
          <div className="flex flex-col gap-4 shrink-0">
            <CryptoTradePanel 
              selectedSymbol={symbol}
              krakenAccountId={account?.krakenAccountId}
            />
            <CryptoPositions krakenAccountId={account?.krakenAccountId} />
          </div>
        </>
      )}
    </div>
  );
}
