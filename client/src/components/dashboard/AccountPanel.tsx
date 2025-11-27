import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Wallet, TrendingUp, TrendingDown, DollarSign, Shield, BarChart3, RefreshCw } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { mt5Api } from "@/lib/api";
import { useEffect, useState, useCallback } from "react";

interface AccountData {
  balance: number;
  equity: number;
  margin: number;
  freeMargin: number;
  leverage: number;
  currency: string;
  broker: string;
  profit: number;
}

export function AccountPanel({ metaApiAccountId }: { metaApiAccountId: string | null }) {
  const [prevEquity, setPrevEquity] = useState<number>(0);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

  const { data: accountInfo, isLoading, refetch } = useQuery({
    queryKey: ['live-account-info', metaApiAccountId],
    queryFn: () => metaApiAccountId ? mt5Api.getLiveAccountInfo(metaApiAccountId) : null,
    enabled: !!metaApiAccountId,
    refetchInterval: 2000, // Refresh every 2 seconds for real-time updates
    refetchIntervalInBackground: true,
  });

  const handleManualRefresh = useCallback(async () => {
    setIsManualRefreshing(true);
    await refetch();
    setTimeout(() => setIsManualRefreshing(false), 500);
  }, [refetch]);

  useEffect(() => {
    if (accountInfo?.equity && accountInfo.equity !== prevEquity) {
      setPrevEquity(accountInfo.equity);
    }
  }, [accountInfo?.equity]);

  if (!metaApiAccountId) {
    return (
      <Card className="glass-panel border-yellow-500/20" data-testid="account-panel">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Wallet className="h-4 w-4 text-yellow-500" />
            ACCOUNT STATUS
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">
            <p className="text-yellow-500 text-sm">Connect your MT5 account to see live balance</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const profit = accountInfo ? accountInfo.equity - accountInfo.balance : 0;
  const profitPercent = accountInfo?.balance ? (profit / accountInfo.balance) * 100 : 0;
  const isProfit = profit >= 0;
  const equityChange = accountInfo?.equity ? accountInfo.equity - prevEquity : 0;
  const isEquityUp = equityChange >= 0;

  return (
    <Card className="glass-panel border-primary/20" data-testid="account-panel">
      <CardHeader className="pb-2 border-b border-white/5">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" />
            LIVE ACCOUNT
          </CardTitle>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 text-[10px]">
              {accountInfo?.broker || 'FP Markets'}
            </Badge>
            <RefreshCw 
              className={`h-3 w-3 text-primary cursor-pointer hover:text-primary/80 transition-colors ${isManualRefreshing ? 'animate-spin' : ''}`} 
              onClick={handleManualRefresh}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        {isLoading && !accountInfo ? (
          <div className="flex items-center justify-center py-8">
            <div className="flex flex-col items-center gap-2">
              <RefreshCw className="h-6 w-6 text-primary animate-spin" />
              <span className="text-xs text-muted-foreground">Loading account...</span>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Balance */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-muted-foreground text-sm">
                <DollarSign className="h-4 w-4" />
                Balance
              </div>
              <div className="text-right">
                <span className="text-xl font-bold font-mono text-white" data-testid="account-balance">
                  ${accountInfo?.balance?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}
                </span>
                <span className="text-xs text-muted-foreground ml-1">{accountInfo?.currency || 'USD'}</span>
              </div>
            </div>

            {/* Equity */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-muted-foreground text-sm">
                <BarChart3 className="h-4 w-4" />
                Equity
              </div>
              <div className="text-right flex items-center gap-2">
                <span className={`text-lg font-bold font-mono ${isEquityUp ? 'text-primary' : 'text-destructive'}`} data-testid="account-equity">
                  ${accountInfo?.equity?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}
                </span>
                {equityChange !== 0 && (
                  <span className={`text-xs ${isEquityUp ? 'text-primary' : 'text-destructive'}`}>
                    {isEquityUp ? '↑' : '↓'}
                  </span>
                )}
              </div>
            </div>

            {/* Floating P/L */}
            <div className="flex items-center justify-between p-2 rounded bg-black/30 border border-white/5">
              <div className="flex items-center gap-2 text-muted-foreground text-sm">
                {isProfit ? <TrendingUp className="h-4 w-4 text-primary" /> : <TrendingDown className="h-4 w-4 text-destructive" />}
                Floating P/L
              </div>
              <div className="text-right">
                <span className={`text-lg font-bold font-mono ${isProfit ? 'text-primary' : 'text-destructive'}`} data-testid="account-profit">
                  {isProfit ? '+' : ''}{profit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
                <span className={`text-xs ml-1 ${isProfit ? 'text-primary' : 'text-destructive'}`}>
                  ({isProfit ? '+' : ''}{profitPercent.toFixed(2)}%)
                </span>
              </div>
            </div>

            {/* Margin Info */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center justify-between p-2 rounded bg-black/20">
                <span className="text-muted-foreground">Margin</span>
                <span className="font-mono text-white">${accountInfo?.margin?.toFixed(2) || '0.00'}</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-black/20">
                <span className="text-muted-foreground">Free</span>
                <span className="font-mono text-primary">${accountInfo?.freeMargin?.toFixed(2) || '0.00'}</span>
              </div>
            </div>

            {/* Leverage */}
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1 text-muted-foreground">
                <Shield className="h-3 w-3" />
                Leverage
              </div>
              <Badge variant="outline" className="text-[10px]">1:{accountInfo?.leverage || 500}</Badge>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
