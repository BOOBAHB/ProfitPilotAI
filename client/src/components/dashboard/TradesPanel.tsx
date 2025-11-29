import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TrendingUp, TrendingDown, X, RefreshCw, Activity, Loader2, History, BarChart3, Brain, CheckCircle, XCircle, Clock, Target, Zap, FileText } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mt5Api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useState, useCallback, useEffect, useRef } from "react";

interface Position {
  id: string;
  symbol: string;
  type: 'POSITION_TYPE_BUY' | 'POSITION_TYPE_SELL';
  volume: number;
  openPrice: number;
  currentPrice: number;
  profit: number;
  swap: number;
  commission: number;
  stopLoss?: number;
  takeProfit?: number;
  openTime: string;
}

interface ClosedTrade {
  id: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  volume: number;
  openPrice: number;
  closePrice: number;
  profit: number;
  openTime: string;
  closeTime: string;
  duration: string;
  pattern?: string;
  confidence?: number;
  mode?: string;
}

interface TradeAnalysis {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  totalProfit: number;
  totalLoss: number;
  netProfit: number;
  avgWin: number;
  avgLoss: number;
  profitFactor: number;
  bestTrade: ClosedTrade | null;
  worstTrade: ClosedTrade | null;
  mostTradedSymbol: string;
  bestPerformingSymbol: string;
  avgHoldTime: string;
  consecutiveWins: number;
  consecutiveLosses: number;
}

interface TradesPanelProps {
  metaApiAccountId: string | null;
  mt5AccountId: string | null;
}

const STORAGE_KEY = 'quantum-trade-history';

function loadTradeHistory(): ClosedTrade[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      return parsed.map((t: any) => ({
        ...t,
        openTime: t.openTime || new Date().toISOString(),
        closeTime: t.closeTime || new Date().toISOString(),
      }));
    }
  } catch {}
  return [];
}

function saveTradeHistory(trades: ClosedTrade[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trades.slice(0, 100))); // Keep last 100
  } catch {}
}

function calculateDuration(openTime: string, closeTime: string): string {
  const open = new Date(openTime).getTime();
  const close = new Date(closeTime).getTime();
  const diffMs = close - open;
  const minutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  
  if (days > 0) return `${days}d ${hours % 24}h`;
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  return `${minutes}m`;
}

function analyzeTradeHistory(trades: ClosedTrade[]): TradeAnalysis {
  if (trades.length === 0) {
    return {
      totalTrades: 0,
      winningTrades: 0,
      losingTrades: 0,
      winRate: 0,
      totalProfit: 0,
      totalLoss: 0,
      netProfit: 0,
      avgWin: 0,
      avgLoss: 0,
      profitFactor: 0,
      bestTrade: null,
      worstTrade: null,
      mostTradedSymbol: '-',
      bestPerformingSymbol: '-',
      avgHoldTime: '-',
      consecutiveWins: 0,
      consecutiveLosses: 0,
    };
  }

  const wins = trades.filter(t => t.profit >= 0);
  const losses = trades.filter(t => t.profit < 0);
  const totalProfit = wins.reduce((sum, t) => sum + t.profit, 0);
  const totalLoss = Math.abs(losses.reduce((sum, t) => sum + t.profit, 0));

  // Symbol analysis
  const symbolStats: Record<string, { count: number; profit: number }> = {};
  trades.forEach(t => {
    if (!symbolStats[t.symbol]) symbolStats[t.symbol] = { count: 0, profit: 0 };
    symbolStats[t.symbol].count++;
    symbolStats[t.symbol].profit += t.profit;
  });

  const mostTradedSymbol = Object.entries(symbolStats)
    .sort((a, b) => b[1].count - a[1].count)[0]?.[0] || '-';
  const bestPerformingSymbol = Object.entries(symbolStats)
    .sort((a, b) => b[1].profit - a[1].profit)[0]?.[0] || '-';

  // Consecutive wins/losses
  let maxConsecutiveWins = 0;
  let maxConsecutiveLosses = 0;
  let currentWins = 0;
  let currentLosses = 0;
  
  trades.forEach(t => {
    if (t.profit >= 0) {
      currentWins++;
      currentLosses = 0;
      maxConsecutiveWins = Math.max(maxConsecutiveWins, currentWins);
    } else {
      currentLosses++;
      currentWins = 0;
      maxConsecutiveLosses = Math.max(maxConsecutiveLosses, currentLosses);
    }
  });

  // Average hold time
  const totalDurationMs = trades.reduce((sum, t) => {
    return sum + (new Date(t.closeTime).getTime() - new Date(t.openTime).getTime());
  }, 0);
  const avgDurationMs = totalDurationMs / trades.length;
  const avgMinutes = Math.floor(avgDurationMs / 60000);
  const avgHoldTime = avgMinutes > 60 ? `${Math.floor(avgMinutes / 60)}h ${avgMinutes % 60}m` : `${avgMinutes}m`;

  return {
    totalTrades: trades.length,
    winningTrades: wins.length,
    losingTrades: losses.length,
    winRate: (wins.length / trades.length) * 100,
    totalProfit,
    totalLoss,
    netProfit: totalProfit - totalLoss,
    avgWin: wins.length > 0 ? totalProfit / wins.length : 0,
    avgLoss: losses.length > 0 ? totalLoss / losses.length : 0,
    profitFactor: totalLoss > 0 ? totalProfit / totalLoss : totalProfit > 0 ? Infinity : 0,
    bestTrade: trades.reduce((best, t) => (!best || t.profit > best.profit) ? t : best, null as ClosedTrade | null),
    worstTrade: trades.reduce((worst, t) => (!worst || t.profit < worst.profit) ? t : worst, null as ClosedTrade | null),
    mostTradedSymbol,
    bestPerformingSymbol,
    avgHoldTime,
    consecutiveWins: maxConsecutiveWins,
    consecutiveLosses: maxConsecutiveLosses,
  };
}

export function TradesPanel({ metaApiAccountId, mt5AccountId }: TradesPanelProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'open' | 'closed' | 'analysis'>('open');
  const [tradeHistory, setTradeHistory] = useState<ClosedTrade[]>(() => loadTradeHistory());
  const previousPositionIdsRef = useRef<Set<string>>(new Set());

  const { data: positionsData, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['positions', metaApiAccountId],
    queryFn: async () => {
      if (!metaApiAccountId) return { positions: [] };
      return mt5Api.getPositions(metaApiAccountId);
    },
    enabled: !!metaApiAccountId,
    refetchInterval: 15000,
    staleTime: 10000,
  });

  const positions: Position[] = positionsData?.positions || [];

  // Track closed positions and add to history
  useEffect(() => {
    if (!positions) return;
    
    const currentIds = new Set(positions.map(p => p.id));
    const previousIds = previousPositionIdsRef.current;
    
    // Find positions that were closed (in previous but not in current)
    if (previousIds.size > 0) {
      previousIds.forEach(prevId => {
        if (!currentIds.has(prevId)) {
          // Position was closed - we need to record it
          // In a real implementation, we'd fetch the closed trade details from MT5
          console.log(`[TradesPanel] Position ${prevId} was closed`);
        }
      });
    }
    
    previousPositionIdsRef.current = currentIds;
  }, [positions]);

  const closePositionMutation = useMutation({
    mutationFn: async (positionId: string) => {
      if (!metaApiAccountId) throw new Error('No account connected');
      return mt5Api.closePosition(metaApiAccountId, positionId);
    },
    onSuccess: (_, positionId) => {
      // Find the closed position to add to history
      const closedPosition = positions.find(p => p.id === positionId);
      if (closedPosition) {
        const closedTrade: ClosedTrade = {
          id: positionId,
          symbol: closedPosition.symbol,
          type: closedPosition.type === 'POSITION_TYPE_BUY' ? 'BUY' : 'SELL',
          volume: closedPosition.volume,
          openPrice: closedPosition.openPrice,
          closePrice: closedPosition.currentPrice,
          profit: closedPosition.profit,
          openTime: closedPosition.openTime,
          closeTime: new Date().toISOString(),
          duration: calculateDuration(closedPosition.openTime, new Date().toISOString()),
        };
        setTradeHistory(prev => {
          const updated = [closedTrade, ...prev];
          saveTradeHistory(updated);
          return updated;
        });
      }
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      toast({ title: "Position Closed", description: `Closed position successfully` });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const handleManualRefresh = useCallback(async () => {
    setIsManualRefreshing(true);
    await refetch();
    setTimeout(() => setIsManualRefreshing(false), 500);
  }, [refetch]);

  const totalProfit = positions?.reduce((sum, p) => sum + (p.profit || 0), 0) || 0;
  const isProfit = totalProfit >= 0;
  const analysis = analyzeTradeHistory(tradeHistory);

  // AI Learning Insights - patterns that lead to wins
  const generateAIInsights = () => {
    if (tradeHistory.length < 5) return [];
    
    const insights: string[] = [];
    
    if (analysis.winRate > 60) {
      insights.push(`Strong win rate of ${analysis.winRate.toFixed(1)}% - current strategy is effective`);
    } else if (analysis.winRate < 40) {
      insights.push(`Win rate of ${analysis.winRate.toFixed(1)}% is below optimal - consider tightening entry criteria`);
    }
    
    if (analysis.profitFactor > 1.5) {
      insights.push(`Profit factor of ${analysis.profitFactor.toFixed(2)} indicates good risk management`);
    }
    
    if (analysis.consecutiveLosses > 3) {
      insights.push(`Max ${analysis.consecutiveLosses} consecutive losses detected - implement cooling period after 3 losses`);
    }
    
    if (analysis.bestPerformingSymbol !== '-') {
      insights.push(`${analysis.bestPerformingSymbol} is the most profitable symbol - consider focusing on it`);
    }
    
    return insights;
  };

  if (!metaApiAccountId) {
    return (
      <div className="glass-panel h-full" data-testid="trades-panel">
        <div className="px-5 py-4 border-b border-border/50">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-chart-2/20 to-chart-2/5 flex items-center justify-center">
              <Activity className="h-5 w-5 text-chart-2" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Trades & Analysis</h3>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Not Connected</p>
            </div>
          </div>
        </div>
        <div className="p-5">
          <div className="text-center py-8 px-4 rounded-xl bg-secondary/50 border border-dashed border-border">
            <Activity className="h-10 w-10 text-muted-foreground mx-auto mb-3 opacity-50" />
            <p className="text-sm text-muted-foreground">Connect your MT5 account to view trades</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="glass-panel h-full flex flex-col overflow-hidden" data-testid="trades-panel">
      {/* Header */}
      <div className="px-5 py-4 border-b border-border/50 bg-gradient-to-r from-card to-transparent">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
              <Activity className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Trades & Analysis</h3>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                {analysis.winRate > 0 ? `${analysis.winRate.toFixed(0)}% Win Rate` : 'Trading History'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge className={`text-[10px] ${isProfit ? 'bg-primary/10 text-primary border-primary/30' : 'bg-destructive/10 text-destructive border-destructive/30'}`}>
              {isProfit ? '+' : ''}{totalProfit.toFixed(2)}
            </Badge>
            <button
              onClick={handleManualRefresh}
              className="h-8 w-8 rounded-lg bg-secondary/50 hover:bg-secondary flex items-center justify-center transition-colors"
            >
              <RefreshCw className={`h-4 w-4 text-muted-foreground ${isManualRefreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)} className="flex-1 flex flex-col overflow-hidden">
        <TabsList className="mx-4 mt-4 grid grid-cols-3 bg-secondary/50">
          <TabsTrigger value="open" className="text-xs gap-1.5" data-testid="tab-open">
            <Activity className="h-3.5 w-3.5" />
            Open ({positions.length})
          </TabsTrigger>
          <TabsTrigger value="closed" className="text-xs gap-1.5" data-testid="tab-closed">
            <History className="h-3.5 w-3.5" />
            History ({tradeHistory.length})
          </TabsTrigger>
          <TabsTrigger value="analysis" className="text-xs gap-1.5" data-testid="tab-analysis">
            <BarChart3 className="h-3.5 w-3.5" />
            Analysis
          </TabsTrigger>
        </TabsList>

        {/* Open Positions */}
        <TabsContent value="open" className="flex-1 overflow-hidden m-0 p-4">
          <ScrollArea className="h-full">
            {isLoading && !positions ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-8 w-8 text-primary animate-spin" />
              </div>
            ) : positions.length > 0 ? (
              <div className="space-y-2">
                {positions.map((position) => {
                  const isBuy = position.type === 'POSITION_TYPE_BUY';
                  const isPositive = position.profit >= 0;
                  return (
                    <div
                      key={position.id}
                      className={`p-3 rounded-xl border transition-all ${
                        isPositive 
                          ? 'bg-primary/5 border-primary/20' 
                          : 'bg-destructive/5 border-destructive/20'
                      }`}
                      data-testid={`position-${position.id}`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <Badge className={`text-[10px] ${isBuy ? 'bg-primary/20 text-primary' : 'bg-destructive/20 text-destructive'}`}>
                            {isBuy ? 'BUY' : 'SELL'}
                          </Badge>
                          <span className="font-mono font-semibold text-sm">{position.symbol}</span>
                          <span className="text-[10px] text-muted-foreground">{position.volume} lots</span>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 w-7 p-0 hover:bg-destructive/20 hover:text-destructive"
                          onClick={() => closePositionMutation.mutate(position.id)}
                          disabled={closePositionMutation.isPending}
                          data-testid={`close-position-${position.id}`}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <span className="text-muted-foreground">Entry:</span>
                          <span className="ml-1 font-mono">{position.openPrice.toFixed(5)}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Current:</span>
                          <span className="ml-1 font-mono">{position.currentPrice.toFixed(5)}</span>
                        </div>
                        <div className="text-right">
                          <span className={`font-bold font-mono ${isPositive ? 'text-primary' : 'text-destructive'}`}>
                            {isPositive ? '+' : ''}{position.profit.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-12">
                <Activity className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">No open positions</p>
                <p className="text-xs text-muted-foreground/70 mt-1">AI will open trades when patterns are detected</p>
              </div>
            )}
          </ScrollArea>
        </TabsContent>

        {/* Trade History */}
        <TabsContent value="closed" className="flex-1 overflow-hidden m-0 p-4">
          <ScrollArea className="h-full">
            {tradeHistory.length > 0 ? (
              <div className="space-y-2">
                {/* Stats Summary */}
                <div className="grid grid-cols-4 gap-2 mb-4">
                  <div className="p-2.5 rounded-lg bg-secondary/50 text-center">
                    <p className="text-[9px] text-muted-foreground uppercase">Total</p>
                    <p className="text-sm font-bold">{analysis.totalTrades}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-primary/10 text-center">
                    <p className="text-[9px] text-muted-foreground uppercase">Won</p>
                    <p className="text-sm font-bold text-primary">{analysis.winningTrades}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-destructive/10 text-center">
                    <p className="text-[9px] text-muted-foreground uppercase">Lost</p>
                    <p className="text-sm font-bold text-destructive">{analysis.losingTrades}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-primary/10 text-center">
                    <p className="text-[9px] text-muted-foreground uppercase">Win%</p>
                    <p className="text-sm font-bold text-primary">{analysis.winRate.toFixed(0)}%</p>
                  </div>
                </div>

                {/* Trade List */}
                {tradeHistory.map((trade) => {
                  const isWin = trade.profit >= 0;
                  return (
                    <div
                      key={trade.id}
                      className={`p-3 rounded-xl border ${
                        isWin 
                          ? 'bg-primary/5 border-primary/20' 
                          : 'bg-destructive/5 border-destructive/20'
                      }`}
                      data-testid={`closed-trade-${trade.id}`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          {isWin ? (
                            <CheckCircle className="h-4 w-4 text-primary" />
                          ) : (
                            <XCircle className="h-4 w-4 text-destructive" />
                          )}
                          <Badge className={`text-[10px] ${trade.type === 'BUY' ? 'bg-primary/20 text-primary' : 'bg-destructive/20 text-destructive'}`}>
                            {trade.type}
                          </Badge>
                          <span className="font-mono font-semibold text-sm">{trade.symbol}</span>
                        </div>
                        <span className={`font-bold font-mono text-sm ${isWin ? 'text-primary' : 'text-destructive'}`}>
                          {isWin ? '+' : ''}{trade.profit.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                        <div className="flex items-center gap-3">
                          <span>{trade.openPrice.toFixed(5)} → {trade.closePrice.toFixed(5)}</span>
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {trade.duration}
                          </span>
                        </div>
                        <span>{new Date(trade.closeTime).toLocaleDateString()}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-12">
                <History className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">No trade history yet</p>
                <p className="text-xs text-muted-foreground/70 mt-1">Closed trades will appear here</p>
              </div>
            )}
          </ScrollArea>
        </TabsContent>

        {/* Analysis Tab */}
        <TabsContent value="analysis" className="flex-1 overflow-hidden m-0 p-4">
          <ScrollArea className="h-full">
            <div className="space-y-4">
              {/* Performance Metrics */}
              <div className="p-4 rounded-xl bg-secondary/30 border border-border/50">
                <h4 className="text-xs font-semibold text-foreground mb-3 flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  Performance Metrics
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-card/50">
                    <p className="text-[9px] text-muted-foreground uppercase">Net Profit</p>
                    <p className={`text-lg font-bold font-mono ${analysis.netProfit >= 0 ? 'text-primary' : 'text-destructive'}`}>
                      {analysis.netProfit >= 0 ? '+' : ''}${analysis.netProfit.toFixed(2)}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-card/50">
                    <p className="text-[9px] text-muted-foreground uppercase">Profit Factor</p>
                    <p className="text-lg font-bold font-mono text-foreground">
                      {analysis.profitFactor === Infinity ? '∞' : analysis.profitFactor.toFixed(2)}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-card/50">
                    <p className="text-[9px] text-muted-foreground uppercase">Avg Win</p>
                    <p className="text-lg font-bold font-mono text-primary">+${analysis.avgWin.toFixed(2)}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-card/50">
                    <p className="text-[9px] text-muted-foreground uppercase">Avg Loss</p>
                    <p className="text-lg font-bold font-mono text-destructive">-${analysis.avgLoss.toFixed(2)}</p>
                  </div>
                </div>
              </div>

              {/* Trading Stats */}
              <div className="p-4 rounded-xl bg-secondary/30 border border-border/50">
                <h4 className="text-xs font-semibold text-foreground mb-3 flex items-center gap-2">
                  <Target className="h-4 w-4 text-primary" />
                  Trading Statistics
                </h4>
                <div className="space-y-2">
                  <div className="flex justify-between items-center py-2 border-b border-border/30">
                    <span className="text-xs text-muted-foreground">Best Symbol</span>
                    <span className="text-xs font-mono font-semibold">{analysis.bestPerformingSymbol}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-border/30">
                    <span className="text-xs text-muted-foreground">Most Traded</span>
                    <span className="text-xs font-mono font-semibold">{analysis.mostTradedSymbol}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-border/30">
                    <span className="text-xs text-muted-foreground">Avg Hold Time</span>
                    <span className="text-xs font-mono font-semibold">{analysis.avgHoldTime}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-border/30">
                    <span className="text-xs text-muted-foreground">Max Win Streak</span>
                    <span className="text-xs font-mono font-semibold text-primary">{analysis.consecutiveWins}</span>
                  </div>
                  <div className="flex justify-between items-center py-2">
                    <span className="text-xs text-muted-foreground">Max Loss Streak</span>
                    <span className="text-xs font-mono font-semibold text-destructive">{analysis.consecutiveLosses}</span>
                  </div>
                </div>
              </div>

              {/* AI Learning Insights */}
              <div className="p-4 rounded-xl bg-primary/5 border border-primary/20">
                <h4 className="text-xs font-semibold text-foreground mb-3 flex items-center gap-2">
                  <Brain className="h-4 w-4 text-primary" />
                  AI Learning Insights
                </h4>
                {generateAIInsights().length > 0 ? (
                  <div className="space-y-2">
                    {generateAIInsights().map((insight, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs">
                        <Zap className="h-3.5 w-3.5 text-primary mt-0.5 flex-shrink-0" />
                        <span className="text-muted-foreground">{insight}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Need at least 5 trades to generate insights. Keep trading to unlock AI learning.
                  </p>
                )}
              </div>

              {/* Reporting Log */}
              <div className="p-4 rounded-xl bg-secondary/30 border border-border/50">
                <h4 className="text-xs font-semibold text-foreground mb-3 flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  Trade Report Log
                </h4>
                <div className="text-xs text-muted-foreground space-y-1">
                  <p>Total Trades: {analysis.totalTrades}</p>
                  <p>Win Rate: {analysis.winRate.toFixed(1)}%</p>
                  <p>Net P/L: ${analysis.netProfit.toFixed(2)}</p>
                  <p>Profit Factor: {analysis.profitFactor === Infinity ? '∞' : analysis.profitFactor.toFixed(2)}</p>
                  <p className="text-[10px] text-muted-foreground/70 mt-2">
                    Last updated: {new Date().toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </div>
  );
}
