import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CryptoChart } from '@/components/dashboard/CryptoChart';
import { CryptoTradePanel } from '@/components/dashboard/CryptoTradePanel';
import { CryptoPositions } from '@/components/dashboard/CryptoPositions';
import { CryptoAutoTrader } from '@/components/dashboard/CryptoAutoTrader';
import { CryptoPatternRecognition } from '@/components/dashboard/CryptoPatternRecognition';
import { CryptoSignalScanner } from '@/components/dashboard/CryptoSignalScanner';
import { KrakenExchange } from '@/components/dashboard/KrakenExchange';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Bitcoin, Zap, TrendingUp, TrendingDown, Wifi, WifiOff } from 'lucide-react';
import { krakenApi } from '@/lib/api';
import { useCryptoMarket, CRYPTO_SYMBOLS } from '@/contexts/MarketContext';
import { useTradingData } from '@/hooks/useTradingData';

export function CryptoWorkspace() {
  const { symbol, setSymbol, account, setAccount } = useCryptoMarket();
  const { isConnected: wsConnected, getPrice } = useTradingData();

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

  return (
    <div className="flex flex-1 gap-4 lg:gap-6 overflow-hidden h-[calc(100vh-8rem)]">
      {/* Left Column - Crypto Intelligence */}
      <div className="w-[300px] lg:w-[320px] flex flex-col gap-4 overflow-y-auto scrollbar-thin pr-1">
        {/* Crypto Quick Stats */}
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

        {/* Kraken Exchange Panel */}
        <KrakenExchange />
        
        {/* Crypto Pattern Recognition */}
        <CryptoPatternRecognition symbol={symbol} />
        
        {/* Crypto Signal Scanner */}
        <CryptoSignalScanner />
      </div>

      {/* Center Column - Crypto Trading View */}
      <div className="flex-1 flex flex-col gap-4 min-w-0">
        {/* Crypto Symbol Bar */}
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
              <div className="flex items-center gap-2">
                <span className="font-mono text-lg font-bold text-orange-400">
                  ${currentPrice.bid?.toFixed(symbol.includes('SHIB') ? 8 : 2)}
                </span>
              </div>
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
        
        {/* Crypto Chart */}
        <div className="flex-1 min-h-[300px] rounded-xl overflow-hidden border border-orange-500/20">
          <CryptoChart selectedSymbol={symbol} onSymbolChange={setSymbol} />
        </div>
        
        {/* Crypto Trade Panel & Positions */}
        <div className="h-52 lg:h-56 shrink-0 grid grid-cols-2 gap-4">
          <CryptoTradePanel 
            selectedSymbol={symbol}
            krakenAccountId={account?.krakenAccountId}
          />
          <CryptoPositions krakenAccountId={account?.krakenAccountId} />
        </div>
      </div>

      {/* Right Column - Crypto AI Trader */}
      <div className="w-[380px] lg:w-[420px] xl:w-[480px] flex flex-col gap-4 overflow-y-auto scrollbar-thin pl-1">
        {/* Crypto AutoTrader */}
        <CryptoAutoTrader 
          krakenAccountId={account?.krakenAccountId || null}
          balance={totalUSD}
        />
      </div>
    </div>
  );
}
