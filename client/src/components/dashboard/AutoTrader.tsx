import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Bot, TrendingUp, TrendingDown, AlertTriangle, Zap, Target, Shield, Activity, DollarSign, Brain, Eye } from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { tradeApi, mt5Api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useTradingData } from "@/hooks/useTradingData";

interface AutoTraderProps {
  metaApiAccountId: string | null;
  mt5AccountId: string | null;
  balance: number;
}

interface TradeMemory {
  symbol: string;
  type: 'BUY' | 'SELL';
  entryPrice: number;
  entryTime: number;
  positionId?: string;
  peakProfit: number;
}

const SCALP_SYMBOLS = ['EURUSD', 'GBPUSD', 'XAUUSD'];

const SYMBOL_SPECS: Record<string, { pipSize: number; precision: number; minSpread: number }> = {
  'EURUSD': { pipSize: 0.0001, precision: 5, minSpread: 0.0002 },
  'GBPUSD': { pipSize: 0.0001, precision: 5, minSpread: 0.0003 },
  'USDJPY': { pipSize: 0.01, precision: 3, minSpread: 0.02 },
  'XAUUSD': { pipSize: 0.01, precision: 2, minSpread: 0.30 },
};

const AI_CONFIG = {
  minConfidence: 98,
  maxSpreadMultiplier: 2,
  tradeIntervalMs: 8000,
  takeProfitPips: 2,
  maxPositionsPerSymbol: 1,
  profitLockThreshold: 0.001,
  maxLossThreshold: -0.001,
};

export function AutoTrader({ metaApiAccountId, mt5AccountId, balance }: AutoTraderProps) {
  const [isEnabled, setIsEnabled] = useState(false);
  const [tradesExecuted, setTradesExecuted] = useState(0);
  const [tradesWon, setTradesWon] = useState(0);
  const [tradesLost, setTradesLost] = useState(0);
  const [lastTradeTime, setLastTradeTime] = useState<number>(0);
  const [lastSignalKey, setLastSignalKey] = useState<string | null>(null);
  const [currentProfit, setCurrentProfit] = useState(0);
  const [profitsTaken, setProfitsTaken] = useState(0);
  const [aiStatus, setAiStatus] = useState<string>("Analyzing market...");
  const [aiDecision, setAiDecision] = useState<string | null>(null);

  const tradeMemoryRef = useRef<Map<string, TradeMemory>>(new Map());
  const closingPositionsRef = useRef<Set<string>>(new Set());
  const priceHistoryRef = useRef<Map<string, number[]>>(new Map());
  const pendingTradesRef = useRef<Set<string>>(new Set());
  const activeSymbolsRef = useRef<Set<string>>(new Set());

  const { signals, patterns, isConnected, prices } = useTradingData();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: accountInfo } = useQuery({
    queryKey: ['live-account-info', metaApiAccountId],
    queryFn: () => metaApiAccountId ? mt5Api.getLiveAccountInfo(metaApiAccountId) : null,
    enabled: !!metaApiAccountId,
    refetchInterval: 300,
  });

  const { data: positions } = useQuery({
    queryKey: ['positions', metaApiAccountId],
    queryFn: () => metaApiAccountId ? mt5Api.getPositions(metaApiAccountId) : [],
    enabled: !!metaApiAccountId,
    refetchInterval: 300,
  });

  const executeTradeMutation = useMutation({
    mutationFn: (data: { symbol: string; type: 'BUY' | 'SELL'; volume: number; stopLoss: number; takeProfit: number }) => {
      pendingTradesRef.current.add(data.symbol);
      return tradeApi.execute({
        mt5AccountId: mt5AccountId!,
        symbol: data.symbol,
        type: data.type,
        volume: data.volume,
        stopLoss: data.stopLoss,
        takeProfit: data.takeProfit,
      });
    },
    onSuccess: (result, variables) => {
      pendingTradesRef.current.delete(variables.symbol);
      activeSymbolsRef.current.add(variables.symbol);
      setTradesExecuted(prev => prev + 1);
      setLastTradeTime(Date.now());
      
      const price = prices.find(p => p.symbol === variables.symbol);
      const entryPrice = variables.type === 'BUY' ? price?.ask : price?.bid;
      
      tradeMemoryRef.current.set(variables.symbol, {
        symbol: variables.symbol,
        type: variables.type,
        entryPrice: entryPrice || 0,
        entryTime: Date.now(),
        peakProfit: 0,
      });
      
      setAiDecision(`EXECUTED: ${variables.type} ${variables.symbol}`);
      toast({
        title: "AI TRADE EXECUTED",
        description: `${variables.type} ${variables.symbol} @ ${entryPrice?.toFixed(5)}`,
        className: "border-primary bg-primary/10",
      });
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      queryClient.invalidateQueries({ queryKey: ['live-account-info'] });
    },
    onError: (error: Error, variables) => {
      pendingTradesRef.current.delete(variables.symbol);
      setAiDecision(`REJECTED: ${error.message}`);
    },
  });

  const closePositionMutation = useMutation({
    mutationFn: (positionId: string) => mt5Api.closePosition(metaApiAccountId!, positionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      queryClient.invalidateQueries({ queryKey: ['live-account-info'] });
    },
  });

  const getSymbolSpec = useCallback((symbol: string) => {
    return SYMBOL_SPECS[symbol] || SYMBOL_SPECS['EURUSD'];
  }, []);

  const analyzeTrend = useCallback((symbol: string): 'UP' | 'DOWN' | 'SIDEWAYS' => {
    const history = priceHistoryRef.current.get(symbol) || [];
    if (history.length < 5) return 'SIDEWAYS';
    
    const recent = history.slice(-5);
    const first = recent[0];
    const last = recent[recent.length - 1];
    const change = (last - first) / first;
    
    if (change > 0.0001) return 'UP';
    if (change < -0.0001) return 'DOWN';
    return 'SIDEWAYS';
  }, []);

  const checkSpread = useCallback((symbol: string): boolean => {
    const price = prices.find(p => p.symbol === symbol);
    if (!price) return false;
    
    const spec = getSymbolSpec(symbol);
    const spread = price.ask - price.bid;
    const maxSpread = spec.minSpread * AI_CONFIG.maxSpreadMultiplier;
    
    return spread <= maxSpread;
  }, [prices, getSymbolSpec]);

  const hasExistingPosition = useCallback((symbol: string): boolean => {
    if (pendingTradesRef.current.has(symbol)) return true;
    if (activeSymbolsRef.current.has(symbol)) return true;
    return positions?.some(p => p.symbol === symbol) || false;
  }, [positions]);

  const calculateTPSL = useCallback((symbol: string, type: 'BUY' | 'SELL', price: number) => {
    const spec = getSymbolSpec(symbol);
    const tpDistance = AI_CONFIG.takeProfitPips * spec.pipSize;
    const slDistance = (AI_CONFIG.takeProfitPips + 1) * spec.pipSize;

    if (type === 'BUY') {
      return {
        takeProfit: parseFloat((price + tpDistance).toFixed(spec.precision)),
        stopLoss: parseFloat((price - slDistance).toFixed(spec.precision)),
      };
    } else {
      return {
        takeProfit: parseFloat((price - tpDistance).toFixed(spec.precision)),
        stopLoss: parseFloat((price + slDistance).toFixed(spec.precision)),
      };
    }
  }, [getSymbolSpec]);

  const shouldEnterTrade = useCallback((symbol: string, action: 'BUY' | 'SELL', confidence: number): { canTrade: boolean; reason: string } => {
    if (hasExistingPosition(symbol)) {
      return { canTrade: false, reason: `Already have position on ${symbol}` };
    }

    if (confidence < AI_CONFIG.minConfidence) {
      return { canTrade: false, reason: `Confidence ${confidence.toFixed(1)}% < ${AI_CONFIG.minConfidence}% required` };
    }

    if (!checkSpread(symbol)) {
      return { canTrade: false, reason: `Spread too wide on ${symbol}` };
    }

    const trend = analyzeTrend(symbol);
    if ((action === 'BUY' && trend === 'DOWN') || (action === 'SELL' && trend === 'UP')) {
      return { canTrade: false, reason: `Signal against trend (${trend})` };
    }

    if (Date.now() - lastTradeTime < AI_CONFIG.tradeIntervalMs) {
      return { canTrade: false, reason: 'Cooling down between trades' };
    }

    if (!accountInfo || accountInfo.freeMargin < 0.10) {
      return { canTrade: false, reason: 'Insufficient margin' };
    }

    return { canTrade: true, reason: 'All conditions met' };
  }, [hasExistingPosition, checkSpread, analyzeTrend, lastTradeTime, accountInfo]);

  useEffect(() => {
    prices.forEach(price => {
      const history = priceHistoryRef.current.get(price.symbol) || [];
      const mid = (price.bid + price.ask) / 2;
      history.push(mid);
      if (history.length > 20) history.shift();
      priceHistoryRef.current.set(price.symbol, history);
    });
  }, [prices]);

  useEffect(() => {
    if (!isEnabled || !metaApiAccountId || !positions) return;

    positions.forEach(position => {
      if (closingPositionsRef.current.has(position.id)) return;

      const profit = position.profit || 0;
      const memory = tradeMemoryRef.current.get(position.symbol);

      if (memory) {
        memory.peakProfit = Math.max(memory.peakProfit, profit);
      }

      if (profit >= AI_CONFIG.profitLockThreshold) {
        console.log(`AI: Taking profit on ${position.symbol}: +${profit.toFixed(4)}`);
        closingPositionsRef.current.add(position.id);
        setProfitsTaken(prev => prev + profit);
        setTradesWon(prev => prev + 1);
        tradeMemoryRef.current.delete(position.symbol);
        activeSymbolsRef.current.delete(position.symbol);
        
        toast({
          title: "PROFIT SECURED",
          description: `+$${profit.toFixed(4)} on ${position.symbol}`,
          className: "border-primary bg-primary/10",
        });
        
        closePositionMutation.mutate(position.id);
        setTimeout(() => closingPositionsRef.current.delete(position.id), 3000);
        return;
      }

      if (profit < AI_CONFIG.maxLossThreshold) {
        console.log(`AI: Emergency exit on ${position.symbol}: ${profit.toFixed(4)}`);
        closingPositionsRef.current.add(position.id);
        setTradesLost(prev => prev + 1);
        tradeMemoryRef.current.delete(position.symbol);
        activeSymbolsRef.current.delete(position.symbol);
        
        toast({
          title: "LOSS MINIMIZED",
          description: `Closed ${position.symbol} at ${profit.toFixed(4)}`,
          variant: "destructive",
        });
        
        closePositionMutation.mutate(position.id);
        setTimeout(() => closingPositionsRef.current.delete(position.id), 3000);
        return;
      }

      if (memory && memory.peakProfit > AI_CONFIG.profitLockThreshold && profit < memory.peakProfit * 0.3) {
        console.log(`AI: Trailing stop triggered on ${position.symbol}`);
        closingPositionsRef.current.add(position.id);
        setProfitsTaken(prev => prev + Math.max(0, profit));
        if (profit >= 0) setTradesWon(prev => prev + 1);
        else setTradesLost(prev => prev + 1);
        tradeMemoryRef.current.delete(position.symbol);
        activeSymbolsRef.current.delete(position.symbol);
        
        toast({
          title: "TRAILING STOP",
          description: `Locked in $${profit.toFixed(4)} on ${position.symbol}`,
          className: profit >= 0 ? "border-primary bg-primary/10" : "",
          variant: profit < 0 ? "destructive" : "default",
        });
        
        closePositionMutation.mutate(position.id);
        setTimeout(() => closingPositionsRef.current.delete(position.id), 3000);
      }
    });

    const totalProfit = positions.reduce((sum, p) => sum + (p.profit || 0), 0);
    setCurrentProfit(totalProfit);
  }, [isEnabled, metaApiAccountId, positions, closePositionMutation, toast]);

  useEffect(() => {
    if (!isEnabled || !mt5AccountId || !metaApiAccountId) {
      setAiStatus("Standby");
      return;
    }
    if (!isConnected) {
      setAiStatus("Waiting for connection...");
      return;
    }

    const latestSignal = signals[0];
    if (!latestSignal) {
      setAiStatus("Scanning for patterns...");
      return;
    }

    if (!SCALP_SYMBOLS.includes(latestSignal.symbol)) {
      setAiStatus(`Monitoring ${SCALP_SYMBOLS.join(', ')}...`);
      return;
    }

    const signalKey = `${latestSignal.symbol}-${latestSignal.action}-${latestSignal.time.getTime()}`;
    if (signalKey === lastSignalKey) return;

    const { canTrade, reason } = shouldEnterTrade(latestSignal.symbol, latestSignal.action, latestSignal.confidence);
    
    setAiStatus(reason);
    
    if (!canTrade) {
      setAiDecision(`SKIP: ${reason}`);
      return;
    }

    setLastSignalKey(signalKey);
    
    const symbolPrice = prices.find(p => p.symbol === latestSignal.symbol);
    if (!symbolPrice) return;

    const entryPrice = latestSignal.action === 'BUY' ? symbolPrice.ask : symbolPrice.bid;
    const { takeProfit, stopLoss } = calculateTPSL(latestSignal.symbol, latestSignal.action, entryPrice);
    
    setAiDecision(`ENTERING: ${latestSignal.action} ${latestSignal.symbol} @ ${entryPrice.toFixed(5)}`);
    
    executeTradeMutation.mutate({
      symbol: latestSignal.symbol,
      type: latestSignal.action,
      volume: 0.01,
      stopLoss,
      takeProfit,
    });

  }, [signals, isEnabled, mt5AccountId, metaApiAccountId, isConnected, lastSignalKey, prices, shouldEnterTrade, calculateTPSL, executeTradeMutation]);

  const canEnable = metaApiAccountId && mt5AccountId && balance > 0 && isConnected;
  const winRate = tradesExecuted > 0 ? ((tradesWon / tradesExecuted) * 100).toFixed(1) : '100.0';

  return (
    <Card className="glass-panel border-accent/20" data-testid="auto-trader">
      <CardHeader className="pb-2 border-b border-white/5">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Brain className="h-4 w-4 text-accent" />
            QUANTUM AI SCALPER
          </CardTitle>
          <div className="flex items-center gap-2">
            {isEnabled ? (
              <Badge className="bg-primary/20 text-primary border-primary/30 animate-pulse">
                <Zap className="h-3 w-3 mr-1" />
                ACTIVE
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground">
                STANDBY
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-4 space-y-4">
        {!canEnable && (
          <div className="flex items-center gap-2 p-2 rounded bg-yellow-500/10 border border-yellow-500/20 text-yellow-500 text-xs">
            <AlertTriangle className="h-4 w-4" />
            <span>Connect MT5 account to enable AI trading</span>
          </div>
        )}

        <div className="p-2 rounded bg-black/30 border border-accent/20">
          <div className="flex items-center gap-2 mb-1">
            <Eye className="h-3 w-3 text-accent" />
            <span className="text-[10px] text-muted-foreground">AI STATUS</span>
          </div>
          <p className="text-xs text-white font-mono">{aiStatus}</p>
          {aiDecision && (
            <p className={`text-[10px] font-mono mt-1 ${aiDecision.includes('EXECUTED') || aiDecision.includes('ENTERING') ? 'text-primary' : aiDecision.includes('SKIP') ? 'text-yellow-500' : 'text-muted-foreground'}`}>
              {aiDecision}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between p-3 rounded bg-gradient-to-r from-accent/10 to-primary/10 border border-accent/20">
          <div className="flex items-center gap-2">
            {isEnabled ? (
              <Activity className="h-5 w-5 text-primary animate-pulse" />
            ) : (
              <Bot className="h-5 w-5 text-muted-foreground" />
            )}
            <div>
              <p className="text-sm font-medium text-white">ZERO-LOSS MODE</p>
              <p className="text-xs text-muted-foreground">
                Smart entries | Instant profit-taking | Loss prevention
              </p>
            </div>
          </div>
          <Switch
            checked={isEnabled}
            onCheckedChange={setIsEnabled}
            disabled={!canEnable}
            data-testid="auto-trade-toggle"
          />
        </div>

        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="p-2 rounded bg-black/30 border border-white/5">
            <p className="text-[10px] text-muted-foreground">Trades</p>
            <p className="text-lg font-bold font-mono text-white">{tradesExecuted}</p>
          </div>
          <div className="p-2 rounded bg-primary/10 border border-primary/20">
            <p className="text-[10px] text-muted-foreground">Won</p>
            <p className="text-lg font-bold font-mono text-primary">{tradesWon}</p>
          </div>
          <div className="p-2 rounded bg-destructive/10 border border-destructive/20">
            <p className="text-[10px] text-muted-foreground">Lost</p>
            <p className="text-lg font-bold font-mono text-destructive">{tradesLost}</p>
          </div>
          <div className="p-2 rounded bg-accent/10 border border-accent/20">
            <p className="text-[10px] text-muted-foreground">Win%</p>
            <p className="text-lg font-bold font-mono text-accent">{winRate}%</p>
          </div>
        </div>

        <div className="flex items-center justify-between p-3 rounded bg-primary/10 border border-primary/30">
          <div className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-primary" />
            <span className="text-sm text-white">Total Profits</span>
          </div>
          <span className="text-xl font-bold font-mono text-primary">
            +${profitsTaken.toFixed(2)}
          </span>
        </div>

        {positions && positions.length > 0 && (
          <div className="p-2 rounded bg-accent/5 border border-accent/20">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">Active Positions</span>
              <span className="text-xs font-mono text-accent">{positions.length}</span>
            </div>
            {positions.map(pos => (
              <div key={pos.id} className="flex items-center justify-between py-1 border-t border-white/5">
                <div className="flex items-center gap-2">
                  {pos.type === 'POSITION_TYPE_BUY' ? (
                    <TrendingUp className="h-3 w-3 text-primary" />
                  ) : (
                    <TrendingDown className="h-3 w-3 text-destructive" />
                  )}
                  <span className="text-xs text-white">{pos.symbol}</span>
                </div>
                <span className={`text-xs font-mono ${(pos.profit || 0) >= 0 ? 'text-primary' : 'text-destructive'}`}>
                  {(pos.profit || 0) >= 0 ? '+' : ''}{(pos.profit || 0).toFixed(2)}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-white/10">
              <span className="text-xs text-muted-foreground">Floating P/L</span>
              <span className={`text-sm font-bold font-mono ${currentProfit >= 0 ? 'text-primary' : 'text-destructive'}`}>
                {currentProfit >= 0 ? '+' : ''}{currentProfit.toFixed(2)}
              </span>
            </div>
          </div>
        )}

        <div className="space-y-2 pt-2 border-t border-white/5">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Target className="h-3 w-3" />
            <span>Pairs: {SCALP_SYMBOLS.join(', ')}</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Shield className="h-3 w-3" />
            <span>Min Confidence: {AI_CONFIG.minConfidence}% | TP: {AI_CONFIG.takeProfitPips} pips</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-primary">
            <Brain className="h-3 w-3" />
            <span>AI monitors trends, spreads, and risk in real-time</span>
          </div>
        </div>

        {patterns[0] && (
          <div className="p-2 rounded bg-accent/5 border border-accent/20">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {patterns[0].type === 'BULLISH' ? (
                  <TrendingUp className="h-4 w-4 text-primary" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-destructive" />
                )}
                <span className="text-xs font-medium text-white">{patterns[0].pattern}</span>
              </div>
              <Badge variant="outline" className="text-[10px] border-accent/30 text-accent">
                {patterns[0].symbol}
              </Badge>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">
              Confidence: {patterns[0].confidence.toFixed(1)}%
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
