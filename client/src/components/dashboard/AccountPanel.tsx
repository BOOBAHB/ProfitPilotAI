import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Wallet, TrendingUp, TrendingDown, DollarSign, Shield, BarChart3, RefreshCw, Zap } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { mt5Api } from "@/lib/api";
import { useEffect, useState, useCallback, useRef } from "react";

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
  const [prevBalance, setPrevBalance] = useState<number>(0);
  const [prevEquity, setPrevEquity] = useState<number>(0);
  const [balanceChange, setBalanceChange] = useState<number>(0);
  const [equityChange, setEquityChange] = useState<number>(0);
  const [isBalanceFlashing, setIsBalanceFlashing] = useState(false);
  const [isEquityFlashing, setIsEquityFlashing] = useState(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const lastUpdateRef = useRef<number>(Date.now());

  const { data: accountInfo, isLoading, refetch } = useQuery({
    queryKey: ['live-account-info', metaApiAccountId],
    queryFn: () => metaApiAccountId ? mt5Api.getLiveAccountInfo(metaApiAccountId) : null,
    enabled: !!metaApiAccountId,
    refetchInterval: 3000, // Refresh every 3s (reduced for API rate limiting)
    refetchIntervalInBackground: true,
    staleTime: 2000,
  });

  const handleManualRefresh = useCallback(async () => {
    setIsManualRefreshing(true);
    await refetch();
    setTimeout(() => setIsManualRefreshing(false), 500);
  }, [refetch]);

  // Track balance changes with visual feedback
  useEffect(() => {
    if (accountInfo?.balance !== undefined && prevBalance !== 0) {
      const change = accountInfo.balance - prevBalance;
      if (Math.abs(change) > 0.001) {
        setBalanceChange(change);
        setIsBalanceFlashing(true);
        setTimeout(() => setIsBalanceFlashing(false), 2000);
      }
    }
    if (accountInfo?.balance !== undefined) {
      setPrevBalance(accountInfo.balance);
    }
  }, [accountInfo?.balance]);

  // Track equity changes with visual feedback
  useEffect(() => {
    if (accountInfo?.equity !== undefined && prevEquity !== 0) {
      const change = accountInfo.equity - prevEquity;
      if (Math.abs(change) > 0.001) {
        setEquityChange(change);
        setIsEquityFlashing(true);
        setTimeout(() => setIsEquityFlashing(false), 1500);
      }
    }
    if (accountInfo?.equity !== undefined) {
      setPrevEquity(accountInfo.equity);
    }
  }, [accountInfo?.equity]);

  if (!metaApiAccountId) {
    return (
      <Card className="glass-panel" data-testid="account-panel">
        <CardHeader className="pb-2 border-b border-border">
          <CardTitle className="text-sm font-medium flex items-center gap-2 text-foreground">
            <Wallet className="h-4 w-4" />
            ACCOUNT STATUS
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">
            <p className="text-muted-foreground text-sm">Connect your MT5 account to see live balance</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const profit = accountInfo ? accountInfo.equity - accountInfo.balance : 0;
  const profitPercent = accountInfo?.balance ? (profit / accountInfo.balance) * 100 : 0;
  const isProfit = profit >= 0;
  const isEquityUp = equityChange >= 0;
  const isBalanceUp = balanceChange >= 0;

  return (
    <Card className="glass-panel" data-testid="account-panel">
      <CardHeader className="pb-2 border-b border-border">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2 text-foreground">
            <Wallet className="h-4 w-4" />
            LIVE ACCOUNT
          </CardTitle>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="bg-muted text-muted-foreground border-border text-[10px]">
              {accountInfo?.broker || 'FP Markets'}
            </Badge>
            <RefreshCw 
              className={`h-3 w-3 text-muted-foreground cursor-pointer hover:text-foreground transition-colors ${isManualRefreshing ? 'animate-spin' : ''}`} 
              onClick={handleManualRefresh}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        {isLoading && !accountInfo ? (
          <div className="flex items-center justify-center py-8">
            <div className="flex flex-col items-center gap-2">
              <RefreshCw className="h-6 w-6 text-muted-foreground animate-spin" />
              <span className="text-xs text-muted-foreground">Loading account...</span>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Balance */}
            <div className={`flex items-center justify-between p-2 rounded transition-all duration-300 ${isBalanceFlashing ? (isBalanceUp ? 'bg-primary/20 border border-primary/40' : 'bg-destructive/20 border border-destructive/40') : ''}`}>
              <div className="flex items-center gap-2 text-muted-foreground text-sm">
                <DollarSign className={`h-4 w-4 ${isBalanceFlashing ? (isBalanceUp ? 'text-primary' : 'text-destructive') : ''}`} />
                Balance
              </div>
              <div className="text-right">
                <span className={`text-xl font-bold font-mono transition-all duration-300 ${isBalanceFlashing ? (isBalanceUp ? 'text-primary scale-110' : 'text-destructive scale-110') : 'text-foreground'}`} data-testid="account-balance">
                  ${accountInfo?.balance?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}
                </span>
                <span className="text-xs text-muted-foreground ml-1">{accountInfo?.currency || 'USD'}</span>
                {isBalanceFlashing && balanceChange !== 0 && (
                  <div className={`text-xs font-mono mt-1 ${isBalanceUp ? 'text-primary' : 'text-destructive'}`}>
                    {isBalanceUp ? '+' : ''}{balanceChange.toFixed(2)}
                  </div>
                )}
              </div>
            </div>

            {/* Equity */}
            <div className={`flex items-center justify-between p-2 rounded transition-all duration-300 ${isEquityFlashing ? (isEquityUp ? 'bg-primary/10 border border-primary/30' : 'bg-destructive/10 border border-destructive/30') : ''}`}>
              <div className="flex items-center gap-2 text-muted-foreground text-sm">
                <BarChart3 className={`h-4 w-4 ${isEquityFlashing ? (isEquityUp ? 'text-primary' : 'text-destructive') : ''}`} />
                Equity
                {isEquityFlashing && <Zap className={`h-3 w-3 ${isEquityUp ? 'text-primary' : 'text-destructive'} animate-pulse`} />}
              </div>
              <div className="text-right flex flex-col items-end">
                <div className="flex items-center gap-2">
                  <span className={`text-lg font-bold font-mono transition-all duration-300 ${isEquityFlashing ? (isEquityUp ? 'text-primary scale-105' : 'text-destructive scale-105') : (isEquityUp ? 'text-primary' : 'text-destructive')}`} data-testid="account-equity">
                    ${accountInfo?.equity?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}
                  </span>
                  {equityChange !== 0 && (
                    <span className={`text-xs ${isEquityUp ? 'text-primary' : 'text-destructive'}`}>
                      {isEquityUp ? '↑' : '↓'}
                    </span>
                  )}
                </div>
                {isEquityFlashing && equityChange !== 0 && (
                  <span className={`text-[10px] font-mono ${isEquityUp ? 'text-primary' : 'text-destructive'}`}>
                    {isEquityUp ? '+' : ''}{equityChange.toFixed(2)}
                  </span>
                )}
              </div>
            </div>

            {/* Floating P/L */}
            <div className="flex items-center justify-between p-2 rounded bg-muted border border-border">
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
              <div className="flex items-center justify-between p-2 rounded bg-muted">
                <span className="text-muted-foreground">Margin</span>
                <span className="font-mono text-foreground">${accountInfo?.margin?.toFixed(2) || '0.00'}</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-muted">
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
