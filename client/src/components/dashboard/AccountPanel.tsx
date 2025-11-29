import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wallet, TrendingUp, TrendingDown, DollarSign, Shield, BarChart3, RefreshCw, Zap, Send, Clock, CheckCircle, XCircle, ArrowRight, AlertCircle, Sparkles } from "lucide-react";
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
    refetchInterval: 30000, // 30s - reduced to avoid rate limits
    refetchIntervalInBackground: false,
    staleTime: 25000,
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
    refetchInterval: 30000, // 30s - withdrawals don't change often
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
      <div className="glass-panel p-5" data-testid="account-panel">
        <div className="flex items-center gap-3 mb-4">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
            <Wallet className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Account Status</h3>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Not Connected</p>
          </div>
        </div>
        <div className="text-center py-6 px-4 rounded-xl bg-secondary/50 border border-dashed border-border">
          <Sparkles className="h-8 w-8 text-muted-foreground mx-auto mb-3 opacity-50" />
          <p className="text-sm text-muted-foreground">Connect your MT5 account to see live balance</p>
        </div>
      </div>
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
    <div className="glass-panel overflow-hidden" data-testid="account-panel">
      {/* Header */}
      <div className="px-5 py-4 border-b border-border/50 bg-gradient-to-r from-card to-transparent">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
              <Wallet className="h-5 w-5 text-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-foreground">Live Account</h3>
                {(isStale || isRateLimited) && (
                  <Badge variant="outline" className="bg-yellow-500/10 text-yellow-500 border-yellow-500/30 text-[9px] px-1.5 py-0 gap-1">
                    <AlertCircle className="h-2.5 w-2.5" />
                    {isRateLimited ? 'Rate Limited' : 'Delayed'} {getStaleTimeAgo()}
                  </Badge>
                )}
              </div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">{accountInfo?.broker || 'FP Markets'}</p>
            </div>
          </div>
          <button
            onClick={handleManualRefresh}
            className="h-8 w-8 rounded-lg bg-secondary/50 hover:bg-secondary flex items-center justify-center transition-colors"
          >
            <RefreshCw className={`h-4 w-4 text-muted-foreground ${isManualRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="p-5">
        {isLoading && !accountInfo ? (
          <div className="flex items-center justify-center py-8">
            <div className="flex flex-col items-center gap-3">
              <div className="h-12 w-12 rounded-xl bg-secondary/50 flex items-center justify-center">
                <RefreshCw className="h-6 w-6 text-primary animate-spin" />
              </div>
              <span className="text-xs text-muted-foreground">Loading account...</span>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Balance Card */}
            <div className={`relative p-4 rounded-xl transition-all duration-300 ${
              isBalanceFlashing 
                ? (isBalanceUp ? 'bg-primary/10 border border-primary/30 glow-profit' : 'bg-destructive/10 border border-destructive/30 glow-loss') 
                : 'bg-secondary/50 border border-transparent'
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`h-9 w-9 rounded-lg flex items-center justify-center ${
                    isBalanceFlashing 
                      ? (isBalanceUp ? 'bg-primary/20' : 'bg-destructive/20') 
                      : 'bg-secondary'
                  }`}>
                    <DollarSign className={`h-4 w-4 ${isBalanceFlashing ? (isBalanceUp ? 'text-primary' : 'text-destructive') : 'text-muted-foreground'}`} />
                  </div>
                  <span className="text-sm text-muted-foreground">Balance</span>
                </div>
                <div className="text-right">
                  <span className={`text-xl font-bold mono-nums transition-all duration-300 ${
                    isBalanceFlashing ? (isBalanceUp ? 'text-primary' : 'text-destructive') : 'text-foreground'
                  }`} data-testid="account-balance">
                    ${accountInfo?.balance?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}
                  </span>
                  {isBalanceFlashing && balanceChange !== 0 && (
                    <div className={`text-xs mono-nums mt-0.5 ${isBalanceUp ? 'text-primary' : 'text-destructive'}`}>
                      {isBalanceUp ? '+' : ''}{balanceChange.toFixed(2)}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Equity Card */}
            <div className={`relative p-4 rounded-xl transition-all duration-300 ${
              isEquityFlashing 
                ? (isEquityUp ? 'bg-primary/10 border border-primary/30' : 'bg-destructive/10 border border-destructive/30') 
                : 'bg-secondary/50 border border-transparent'
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`h-9 w-9 rounded-lg flex items-center justify-center ${
                    isEquityFlashing 
                      ? (isEquityUp ? 'bg-primary/20' : 'bg-destructive/20') 
                      : 'bg-secondary'
                  }`}>
                    <BarChart3 className={`h-4 w-4 ${isEquityFlashing ? (isEquityUp ? 'text-primary' : 'text-destructive') : 'text-muted-foreground'}`} />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Equity</span>
                    {isEquityFlashing && <Zap className={`h-3 w-3 ${isEquityUp ? 'text-primary' : 'text-destructive'} animate-pulse`} />}
                  </div>
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-2">
                    <span className={`text-lg font-bold mono-nums transition-all duration-300 ${
                      isEquityFlashing 
                        ? (isEquityUp ? 'text-primary' : 'text-destructive') 
                        : (profit >= 0 ? 'text-primary' : 'text-destructive')
                    }`} data-testid="account-equity">
                      ${accountInfo?.equity?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}
                    </span>
                    {equityChange !== 0 && (
                      <span className={`text-xs ${isEquityUp ? 'text-primary' : 'text-destructive'}`}>
                        {isEquityUp ? '↑' : '↓'}
                      </span>
                    )}
                  </div>
                  {isEquityFlashing && equityChange !== 0 && (
                    <span className={`text-[10px] mono-nums ${isEquityUp ? 'text-primary' : 'text-destructive'}`}>
                      {isEquityUp ? '+' : ''}{equityChange.toFixed(2)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Floating P/L */}
            <div className={`p-4 rounded-xl ${isProfit ? 'bg-primary/5 border border-primary/20' : 'bg-destructive/5 border border-destructive/20'}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`h-9 w-9 rounded-lg flex items-center justify-center ${isProfit ? 'bg-primary/10' : 'bg-destructive/10'}`}>
                    {isProfit ? <TrendingUp className="h-4 w-4 text-primary" /> : <TrendingDown className="h-4 w-4 text-destructive" />}
                  </div>
                  <span className="text-sm text-muted-foreground">Floating P/L</span>
                </div>
                <div className="text-right">
                  <span className={`text-lg font-bold mono-nums ${isProfit ? 'text-primary' : 'text-destructive'}`} data-testid="account-profit">
                    {isProfit ? '+' : ''}{profit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                  <span className={`text-xs ml-1.5 ${isProfit ? 'text-primary' : 'text-destructive'}`}>
                    ({isProfit ? '+' : ''}{profitPercent.toFixed(2)}%)
                  </span>
                </div>
              </div>
            </div>

            {/* Margin Info Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-secondary/30 border border-border/50">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Margin Used</p>
                <p className="text-sm font-bold mono-nums">${accountInfo?.margin?.toFixed(2) || '0.00'}</p>
              </div>
              <div className="p-3 rounded-xl bg-secondary/30 border border-border/50">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Free Margin</p>
                <p className="text-sm font-bold mono-nums text-primary">${accountInfo?.freeMargin?.toFixed(2) || '0.00'}</p>
              </div>
            </div>

            {/* Leverage */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-secondary/30 border border-border/50">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Leverage</span>
              </div>
              <Badge className="bg-primary/10 text-primary border-primary/20 text-xs">1:{accountInfo?.leverage || 500}</Badge>
            </div>

            {/* E-Transfer Withdrawal Section */}
            <div className="border-t border-border/50 pt-5 mt-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-chart-2/20 to-chart-2/5 flex items-center justify-center">
                    <Send className="h-4 w-4 text-chart-2" />
                  </div>
                  <div>
                    <span className="text-sm font-medium text-foreground">E-Transfer</span>
                    <p className="text-[10px] text-muted-foreground">Request Withdrawal</p>
                  </div>
                </div>
                {!showWithdrawalForm && (
                  <Button
                    size="sm"
                    className="h-8 px-4 bg-chart-2 hover:bg-chart-2/90 text-white text-xs"
                    onClick={() => setShowWithdrawalForm(true)}
                    disabled={!mt5AccountId}
                    data-testid="button-request-withdrawal"
                  >
                    Request
                  </Button>
                )}
              </div>

              {showWithdrawalForm && (
                <div className="space-y-3 p-4 rounded-xl border border-border bg-secondary/30 mb-4">
                  <div className="space-y-2">
                    <Label htmlFor="withdrawal-amount" className="text-xs text-muted-foreground">Amount ($)</Label>
                    <Input
                      id="withdrawal-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={withdrawalForm.amount}
                      onChange={(e) => setWithdrawalForm(prev => ({ ...prev, amount: e.target.value }))}
                      className="h-9 bg-background/50 border-border/50"
                      data-testid="input-withdrawal-amount"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="recipient-name" className="text-xs text-muted-foreground">Recipient Name</Label>
                    <Input
                      id="recipient-name"
                      type="text"
                      placeholder="John Doe"
                      value={withdrawalForm.recipientName}
                      onChange={(e) => setWithdrawalForm(prev => ({ ...prev, recipientName: e.target.value }))}
                      className="h-9 bg-background/50 border-border/50"
                      data-testid="input-recipient-name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="recipient-email" className="text-xs text-muted-foreground">E-Transfer Email</Label>
                    <Input
                      id="recipient-email"
                      type="email"
                      placeholder="email@example.com"
                      value={withdrawalForm.recipientEmail}
                      onChange={(e) => setWithdrawalForm(prev => ({ ...prev, recipientEmail: e.target.value }))}
                      className="h-9 bg-background/50 border-border/50"
                      data-testid="input-recipient-email"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="withdrawal-notes" className="text-xs text-muted-foreground">Notes (optional)</Label>
                    <Input
                      id="withdrawal-notes"
                      type="text"
                      placeholder="Any special instructions..."
                      value={withdrawalForm.notes}
                      onChange={(e) => setWithdrawalForm(prev => ({ ...prev, notes: e.target.value }))}
                      className="h-9 bg-background/50 border-border/50"
                      data-testid="input-withdrawal-notes"
                    />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 h-9"
                      onClick={() => setShowWithdrawalForm(false)}
                      data-testid="button-cancel-withdrawal"
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      className="flex-1 h-9 bg-chart-2 hover:bg-chart-2/90 text-white"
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
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Recent Requests</p>
                  {withdrawals.slice(0, 3).map((w) => (
                    <div key={w.id} className="flex items-center justify-between p-3 rounded-xl bg-secondary/30 border border-border/50" data-testid={`withdrawal-request-${w.id}`}>
                      <div className="flex items-center gap-3">
                        <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${
                          w.status === 'completed' ? 'bg-primary/10' :
                          w.status === 'rejected' ? 'bg-destructive/10' :
                          w.status === 'processing' ? 'bg-chart-2/10' :
                          'bg-yellow-500/10'
                        }`}>
                          {w.status === 'pending' && <Clock className="h-4 w-4 text-yellow-500" />}
                          {w.status === 'processing' && <ArrowRight className="h-4 w-4 text-chart-2 animate-pulse" />}
                          {w.status === 'completed' && <CheckCircle className="h-4 w-4 text-primary" />}
                          {w.status === 'rejected' && <XCircle className="h-4 w-4 text-destructive" />}
                        </div>
                        <span className="font-bold mono-nums">${parseFloat(w.amount).toFixed(2)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge 
                          variant="outline" 
                          className={`text-[9px] ${
                            w.status === 'completed' ? 'border-primary/50 text-primary bg-primary/10' :
                            w.status === 'rejected' ? 'border-destructive/50 text-destructive bg-destructive/10' :
                            w.status === 'processing' ? 'border-chart-2/50 text-chart-2 bg-chart-2/10' :
                            'border-yellow-500/50 text-yellow-500 bg-yellow-500/10'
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
      </div>
    </div>
  );
}
