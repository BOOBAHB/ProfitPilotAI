import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wallet, TrendingUp, TrendingDown, DollarSign, Shield, BarChart3, RefreshCw, Zap, Send, Clock, CheckCircle, XCircle, ArrowRight, AlertCircle } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mt5Api, withdrawalApi } from "@/lib/api";
import { useEffect, useState, useCallback, useRef } from "react";
import { useToast } from "@/hooks/use-toast";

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

interface WithdrawalFormData {
  amount: string;
  recipientEmail: string;
  recipientName: string;
  notes: string;
}

export function AccountPanel({ metaApiAccountId, mt5AccountId }: { metaApiAccountId: string | null; mt5AccountId: string | null }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [prevBalance, setPrevBalance] = useState<number>(0);
  const [prevEquity, setPrevEquity] = useState<number>(0);
  const [balanceChange, setBalanceChange] = useState<number>(0);
  const [equityChange, setEquityChange] = useState<number>(0);
  const [isBalanceFlashing, setIsBalanceFlashing] = useState(false);
  const [isEquityFlashing, setIsEquityFlashing] = useState(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [showWithdrawalForm, setShowWithdrawalForm] = useState(false);
  const [withdrawalForm, setWithdrawalForm] = useState<WithdrawalFormData>({
    amount: '',
    recipientEmail: '',
    recipientName: '',
    notes: '',
  });
  const lastUpdateRef = useRef<number>(Date.now());

  const { data: accountInfo, isLoading, refetch, isError } = useQuery({
    queryKey: ['live-account-info', metaApiAccountId],
    queryFn: () => metaApiAccountId ? mt5Api.getLiveAccountInfo(metaApiAccountId) : null,
    enabled: !!metaApiAccountId,
    refetchInterval: 20000,
    refetchIntervalInBackground: false,
    staleTime: 15000,
    retry: (failureCount, error) => {
      if (error?.message === 'RATE_LIMITED') return false;
      return failureCount < 2;
    },
  });

  const isStale = accountInfo?._meta?.isStale;
  const isRateLimited = accountInfo?._meta?.rateLimited;
  const lastUpdatedAt = accountInfo?._meta?.lastUpdatedAt;

  const { data: withdrawals } = useQuery({
    queryKey: ['withdrawals', mt5AccountId],
    queryFn: () => mt5AccountId ? withdrawalApi.getWithdrawals(mt5AccountId) : [],
    enabled: !!mt5AccountId,
    refetchInterval: 30000,
  });

  const withdrawalMutation = useMutation({
    mutationFn: (data: { mt5AccountId: string; amount: number; recipientEmail: string; recipientName: string; notes?: string }) =>
      withdrawalApi.requestWithdrawal(data),
    onSuccess: (response) => {
      toast({
        title: "Withdrawal Requested",
        description: response.message,
        className: "bg-primary/20 border-primary/40",
      });
      setWithdrawalForm({ amount: '', recipientEmail: '', recipientName: '', notes: '' });
      setShowWithdrawalForm(false);
      queryClient.invalidateQueries({ queryKey: ['withdrawals', mt5AccountId] });
    },
    onError: (error: Error) => {
      toast({
        title: "Withdrawal Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleWithdrawalSubmit = () => {
    if (!mt5AccountId) return;
    const amount = parseFloat(withdrawalForm.amount);
    if (isNaN(amount) || amount <= 0) {
      toast({ title: "Invalid Amount", description: "Please enter a valid withdrawal amount.", variant: "destructive" });
      return;
    }
    if (!withdrawalForm.recipientEmail || !withdrawalForm.recipientName) {
      toast({ title: "Missing Information", description: "Please fill in all required fields.", variant: "destructive" });
      return;
    }
    withdrawalMutation.mutate({
      mt5AccountId,
      amount,
      recipientEmail: withdrawalForm.recipientEmail,
      recipientName: withdrawalForm.recipientName,
      notes: withdrawalForm.notes || undefined,
    });
  };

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

  const getStaleTimeAgo = () => {
    if (!lastUpdatedAt) return '';
    const seconds = Math.floor((Date.now() - lastUpdatedAt) / 1000);
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m ago`;
  };

  return (
    <Card className="glass-panel" data-testid="account-panel">
      <CardHeader className="pb-2 border-b border-border">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2 text-foreground">
            <Wallet className="h-4 w-4" />
            LIVE ACCOUNT
            {(isStale || isRateLimited) && (
              <Badge variant="outline" className="bg-yellow-500/10 text-yellow-500 border-yellow-500/30 text-[9px] px-1.5 py-0 gap-1">
                <AlertCircle className="h-2.5 w-2.5" />
                {isRateLimited ? 'Rate Limited' : 'Delayed'} {getStaleTimeAgo()}
              </Badge>
            )}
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

            {/* E-Transfer Withdrawal Section */}
            <div className="border-t border-border pt-4 mt-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Send className="h-4 w-4 text-primary" />
                  <span className="text-sm font-medium text-foreground">E-Transfer Withdrawal</span>
                </div>
                {!showWithdrawalForm && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs h-7"
                    onClick={() => setShowWithdrawalForm(true)}
                    disabled={!mt5AccountId}
                    data-testid="button-request-withdrawal"
                  >
                    Request
                  </Button>
                )}
              </div>

              {showWithdrawalForm && (
                <div className="space-y-3 p-3 rounded border border-border bg-muted/50 mb-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="withdrawal-amount" className="text-xs text-muted-foreground">Amount ($)</Label>
                    <Input
                      id="withdrawal-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={withdrawalForm.amount}
                      onChange={(e) => setWithdrawalForm(prev => ({ ...prev, amount: e.target.value }))}
                      className="h-8 text-sm"
                      data-testid="input-withdrawal-amount"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="recipient-name" className="text-xs text-muted-foreground">Recipient Name</Label>
                    <Input
                      id="recipient-name"
                      type="text"
                      placeholder="John Doe"
                      value={withdrawalForm.recipientName}
                      onChange={(e) => setWithdrawalForm(prev => ({ ...prev, recipientName: e.target.value }))}
                      className="h-8 text-sm"
                      data-testid="input-recipient-name"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="recipient-email" className="text-xs text-muted-foreground">E-Transfer Email</Label>
                    <Input
                      id="recipient-email"
                      type="email"
                      placeholder="email@example.com"
                      value={withdrawalForm.recipientEmail}
                      onChange={(e) => setWithdrawalForm(prev => ({ ...prev, recipientEmail: e.target.value }))}
                      className="h-8 text-sm"
                      data-testid="input-recipient-email"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="withdrawal-notes" className="text-xs text-muted-foreground">Notes (optional)</Label>
                    <Input
                      id="withdrawal-notes"
                      type="text"
                      placeholder="Any special instructions..."
                      value={withdrawalForm.notes}
                      onChange={(e) => setWithdrawalForm(prev => ({ ...prev, notes: e.target.value }))}
                      className="h-8 text-sm"
                      data-testid="input-withdrawal-notes"
                    />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 text-xs h-8"
                      onClick={() => setShowWithdrawalForm(false)}
                      data-testid="button-cancel-withdrawal"
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      className="flex-1 text-xs h-8"
                      onClick={handleWithdrawalSubmit}
                      disabled={withdrawalMutation.isPending}
                      data-testid="button-submit-withdrawal"
                    >
                      {withdrawalMutation.isPending ? 'Submitting...' : 'Submit Request'}
                    </Button>
                  </div>
                </div>
              )}

              {/* Withdrawal History */}
              {withdrawals && withdrawals.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Recent Requests</p>
                  {withdrawals.slice(0, 3).map((w) => (
                    <div key={w.id} className="flex items-center justify-between p-2 rounded border border-border bg-muted/30 text-xs" data-testid={`withdrawal-request-${w.id}`}>
                      <div className="flex items-center gap-2">
                        {w.status === 'pending' && <Clock className="h-3 w-3 text-yellow-500" />}
                        {w.status === 'processing' && <ArrowRight className="h-3 w-3 text-blue-500 animate-pulse" />}
                        {w.status === 'completed' && <CheckCircle className="h-3 w-3 text-primary" />}
                        {w.status === 'rejected' && <XCircle className="h-3 w-3 text-destructive" />}
                        <span className="font-mono text-foreground">${parseFloat(w.amount).toFixed(2)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge 
                          variant="outline" 
                          className={`text-[9px] ${
                            w.status === 'completed' ? 'border-primary/50 text-primary' :
                            w.status === 'rejected' ? 'border-destructive/50 text-destructive' :
                            w.status === 'processing' ? 'border-blue-500/50 text-blue-500' :
                            'border-yellow-500/50 text-yellow-500'
                          }`}
                        >
                          {w.status.toUpperCase()}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground">
                          {new Date(w.requestedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
