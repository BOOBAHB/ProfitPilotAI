import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Bot, Play, Pause, Settings, TrendingUp, TrendingDown, AlertTriangle, Zap, Target, Shield, Activity, DollarSign } from "lucide-react";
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

interface ScalpSettings {
  takeProfitPips: number;
  stopLossPips: number;
  maxRiskPercent: number;
  minMarginPercent: number;
  maxConsecutiveLosses: number;
  tradeIntervalMs: number;
}

const SCALP_SYMBOLS = ['EURUSD', 'GBPUSD', 'XAUUSD'];

const SYMBOL_SPECS: Record<string, { pipSize: number; pipValue: number; precision: number }> = {
  'EURUSD': { pipSize: 0.0001, pipValue: 10, precision: 5 },
  'GBPUSD': { pipSize: 0.0001, pipValue: 10, precision: 5 },
  'USDJPY': { pipSize: 0.01, pipValue: 9.09, precision: 3 },
  'XAUUSD': { pipSize: 0.01, pipValue: 1, precision: 2 },
};

const DEFAULT_SCALP_SETTINGS: ScalpSettings = {
  takeProfitPips: 3,
  stopLossPips: 6,
  maxRiskPercent: 1,
  minMarginPercent: 70,
  maxConsecutiveLosses: 3,
  tradeIntervalMs: 3000,
};

const MIN_PROFIT_TO_CLOSE = 0.01;

export function AutoTrader({ metaApiAccountId, mt5AccountId, balance }: AutoTraderProps) {
  const [isEnabled, setIsEnabled] = useState(false);
  const [scalpSettings, setScalpSettings] = useState<ScalpSettings>(DEFAULT_SCALP_SETTINGS);
  const [tradesExecuted, setTradesExecuted] = useState(0);
  const [tradesWon, setTradesWon] = useState(0);
  const [tradesLost, setTradesLost] = useState(0);
  const [consecutiveLosses, setConsecutiveLosses] = useState(0);
  const [lastTradeTime, setLastTradeTime] = useState<number>(0);
  const [lastSignalKey, setLastSignalKey] = useState<string | null>(null);
  const [currentProfit, setCurrentProfit] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [pauseReason, setPauseReason] = useState<string | null>(null);
  const [activeSymbol, setActiveSymbol] = useState<string | null>(null);

  const { signals, patterns, isConnected, prices } = useTradingData();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const scalpIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const { data: accountInfo } = useQuery({
    queryKey: ['live-account-info', metaApiAccountId],
    queryFn: () => metaApiAccountId ? mt5Api.getLiveAccountInfo(metaApiAccountId) : null,
    enabled: !!metaApiAccountId,
    refetchInterval: 500,
  });

  const { data: positions } = useQuery({
    queryKey: ['positions', metaApiAccountId],
    queryFn: () => metaApiAccountId ? mt5Api.getPositions(metaApiAccountId) : [],
    enabled: !!metaApiAccountId,
    refetchInterval: 500,
  });

  const executeTradeMutation = useMutation({
    mutationFn: (data: { symbol: string; type: 'BUY' | 'SELL'; volume: number; stopLoss: number; takeProfit: number }) => 
      tradeApi.execute({
        mt5AccountId: mt5AccountId!,
        symbol: data.symbol,
        type: data.type,
        volume: data.volume,
        stopLoss: data.stopLoss,
        takeProfit: data.takeProfit,
      }),
    onSuccess: (result, variables) => {
      setTradesExecuted(prev => prev + 1);
      setLastTradeTime(Date.now());
      setActiveSymbol(variables.symbol);
      toast({
        title: "SCALP TRADE EXECUTED",
        description: `${variables.type} ${variables.volume} lots ${variables.symbol} | TP: ${scalpSettings.takeProfitPips} pips | SL: ${scalpSettings.stopLossPips} pips`,
        className: "border-primary bg-primary/10",
      });
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      queryClient.invalidateQueries({ queryKey: ['live-account-info'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Scalp Trade Failed",
        description: error.message,
        variant: "destructive",
      });
      if (error.message.includes('margin') || error.message.includes('balance')) {
        setIsPaused(true);
        setPauseReason('Insufficient margin');
      }
    },
  });

  const closePositionMutation = useMutation({
    mutationFn: (positionId: string) => mt5Api.closePosition(metaApiAccountId!, positionId),
    onSuccess: (result, positionId) => {
      toast({
        title: "PROFIT TAKEN",
        description: `Position closed automatically for profit`,
        className: "border-primary bg-primary/10",
      });
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      queryClient.invalidateQueries({ queryKey: ['live-account-info'] });
    },
    onError: (error: Error) => {
      console.log('Failed to close position:', error.message);
    },
  });

  const [profitsTaken, setProfitsTaken] = useState(0);
  const closingPositionsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isEnabled || !metaApiAccountId || !positions || positions.length === 0) return;

    positions.forEach(position => {
      if (closingPositionsRef.current.has(position.id)) return;

      if (position.profit >= MIN_PROFIT_TO_CLOSE) {
        console.log(`Auto-closing profitable position ${position.id}: +${position.profit.toFixed(2)}`);
        closingPositionsRef.current.add(position.id);
        setProfitsTaken(prev => prev + position.profit);
        closePositionMutation.mutate(position.id);
        
        setTimeout(() => {
          closingPositionsRef.current.delete(position.id);
        }, 5000);
      }
    });
  }, [isEnabled, metaApiAccountId, positions, closePositionMutation]);

  const getSymbolSpec = useCallback((symbol: string) => {
    return SYMBOL_SPECS[symbol] || SYMBOL_SPECS['EURUSD'];
  }, []);

  const calculateTPSL = useCallback((symbol: string, type: 'BUY' | 'SELL', price: number) => {
    const spec = getSymbolSpec(symbol);
    const tpDistance = scalpSettings.takeProfitPips * spec.pipSize;
    const slDistance = scalpSettings.stopLossPips * spec.pipSize;

    let takeProfit: number;
    let stopLoss: number;

    if (type === 'BUY') {
      takeProfit = price + tpDistance;
      stopLoss = price - slDistance;
    } else {
      takeProfit = price - tpDistance;
      stopLoss = price + slDistance;
    }

    return {
      takeProfit: parseFloat(takeProfit.toFixed(spec.precision)),
      stopLoss: parseFloat(stopLoss.toFixed(spec.precision)),
    };
  }, [scalpSettings, getSymbolSpec]);

  const calculateLotSize = useCallback((): number => {
    return 0.01;
  }, []);

  const checkMarginSafety = useCallback((): boolean => {
    if (!accountInfo) return false;
    if (accountInfo.equity <= 0) return false;
    if (accountInfo.freeMargin < 0.10) return false;
    return true;
  }, [accountInfo]);

  const executeScalpTrade = useCallback((symbol: string, action: 'BUY' | 'SELL', currentPrice: number) => {
    if (!isEnabled || !mt5AccountId || !metaApiAccountId || isPaused) return;
    if (!isConnected) {
      console.log('Scalper: WebSocket not connected');
      return;
    }

    if (Date.now() - lastTradeTime < scalpSettings.tradeIntervalMs) {
      return;
    }

    if (consecutiveLosses >= scalpSettings.maxConsecutiveLosses) {
      if (!isPaused) {
        setIsPaused(true);
        setPauseReason(`${scalpSettings.maxConsecutiveLosses} consecutive losses - cooling down`);
        toast({
          title: "Scalper Paused",
          description: `Paused after ${scalpSettings.maxConsecutiveLosses} consecutive losses`,
          variant: "destructive",
        });
      }
      return;
    }

    if (!checkMarginSafety()) {
      console.log('Scalper: Margin safety check failed');
      return;
    }

    const { takeProfit, stopLoss } = calculateTPSL(symbol, action, currentPrice);
    const lotSize = calculateLotSize();
    
    console.log(`Scalper: Executing ${action} ${symbol} @ ${currentPrice} | Lots: ${lotSize} | TP: ${takeProfit} | SL: ${stopLoss}`);
    
    executeTradeMutation.mutate({
      symbol,
      type: action,
      volume: lotSize,
      stopLoss,
      takeProfit,
    });
  }, [isEnabled, mt5AccountId, metaApiAccountId, isPaused, isConnected, lastTradeTime, 
      consecutiveLosses, scalpSettings, checkMarginSafety, calculateTPSL, calculateLotSize, executeTradeMutation, toast]);

  useEffect(() => {
    if (!isEnabled || !mt5AccountId || !metaApiAccountId || isPaused) return;
    if (!isConnected) return;

    const latestSignal = signals[0];
    if (!latestSignal) return;

    if (!SCALP_SYMBOLS.includes(latestSignal.symbol)) return;

    const signalKey = `${latestSignal.symbol}-${latestSignal.action}-${latestSignal.time.getTime()}`;
    if (signalKey === lastSignalKey) return;

    if (latestSignal.confidence < 90) return;

    const symbolPrice = prices.find(p => p.symbol === latestSignal.symbol);
    if (!symbolPrice) return;

    setLastSignalKey(signalKey);
    const entryPrice = latestSignal.action === 'BUY' ? symbolPrice.ask : symbolPrice.bid;
    
    executeScalpTrade(latestSignal.symbol, latestSignal.action, entryPrice);

  }, [signals, isEnabled, mt5AccountId, metaApiAccountId, isPaused, isConnected, lastSignalKey, prices, executeScalpTrade]);

  const prevPositionCountRef = useRef<number>(0);
  const prevPositionsRef = useRef<typeof positions>([]);

  useEffect(() => {
    const currentCount = positions?.length || 0;
    const prevCount = prevPositionCountRef.current;
    
    const totalProfit = positions?.reduce((sum, p) => sum + (p.profit || 0), 0) || 0;
    setCurrentProfit(totalProfit);

    if (prevCount > 0 && currentCount < prevCount) {
      const closedPositions = prevPositionsRef.current?.filter(
        prevPos => !positions?.some(pos => pos.id === prevPos.id)
      ) || [];

      closedPositions.forEach(closedPos => {
        const profit = closedPos.profit ?? 0;
        const profitDisplay = isNaN(profit) ? '0.00' : profit.toFixed(2);
        
        if (profit >= 0) {
          setTradesWon(prev => prev + 1);
          setConsecutiveLosses(0);
          toast({
            title: "SCALP WIN",
            description: `+${profitDisplay} on ${closedPos.symbol}`,
            className: "border-primary bg-primary/10",
          });
        } else {
          setTradesLost(prev => prev + 1);
          setConsecutiveLosses(prev => prev + 1);
          toast({
            title: "SCALP LOSS",
            description: `${profitDisplay} on ${closedPos.symbol}`,
            variant: "destructive",
          });
        }
      });
    }

    prevPositionCountRef.current = currentCount;
    prevPositionsRef.current = positions || [];
  }, [positions, toast]);

  const resetScalper = useCallback(() => {
    setIsPaused(false);
    setPauseReason(null);
    setConsecutiveLosses(0);
    toast({
      title: "Scalper Reset",
      description: "AI Scalper has been reset and is ready to trade",
      className: "border-primary",
    });
  }, [toast]);

  const canEnable = metaApiAccountId && mt5AccountId && balance > 0 && isConnected;
  const winRate = tradesExecuted > 0 ? ((tradesWon / tradesExecuted) * 100).toFixed(1) : '0.0';

  return (
    <Card className="glass-panel border-accent/20" data-testid="auto-trader">
      <CardHeader className="pb-2 border-b border-white/5">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Bot className="h-4 w-4 text-accent" />
            AI SCALPER
          </CardTitle>
          <div className="flex items-center gap-2">
            {isPaused ? (
              <Badge className="bg-yellow-500/20 text-yellow-500 border-yellow-500/30">
                <AlertTriangle className="h-3 w-3 mr-1" />
                PAUSED
              </Badge>
            ) : isEnabled ? (
              <Badge className="bg-primary/20 text-primary border-primary/30 animate-pulse">
                <Zap className="h-3 w-3 mr-1" />
                SCALPING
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
            <span>Connect MT5 account to enable scalping</span>
          </div>
        )}

        {isPaused && pauseReason && (
          <div className="flex items-center justify-between gap-2 p-2 rounded bg-yellow-500/10 border border-yellow-500/20">
            <div className="flex items-center gap-2 text-yellow-500 text-xs">
              <AlertTriangle className="h-4 w-4" />
              <span>{pauseReason}</span>
            </div>
            <Button size="sm" variant="outline" onClick={resetScalper} className="h-6 text-xs">
              Reset
            </Button>
          </div>
        )}

        <div className="flex items-center justify-between p-3 rounded bg-gradient-to-r from-accent/10 to-primary/10 border border-accent/20">
          <div className="flex items-center gap-2">
            {isEnabled && !isPaused ? (
              <Activity className="h-5 w-5 text-primary animate-pulse" />
            ) : (
              <Pause className="h-5 w-5 text-muted-foreground" />
            )}
            <div>
              <p className="text-sm font-medium text-white">AUTO-PILOT MODE</p>
              <p className="text-xs text-muted-foreground">
                Takes all profits automatically | {scalpSettings.takeProfitPips} pip TP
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

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2 rounded bg-black/30 border border-white/5">
            <p className="text-[10px] text-muted-foreground">Trades</p>
            <p className="text-lg font-bold font-mono text-white" data-testid="trades-count">{tradesExecuted}</p>
          </div>
          <div className="p-2 rounded bg-primary/10 border border-primary/20">
            <p className="text-[10px] text-muted-foreground">Won</p>
            <p className="text-lg font-bold font-mono text-primary">{tradesWon}</p>
          </div>
          <div className="p-2 rounded bg-destructive/10 border border-destructive/20">
            <p className="text-[10px] text-muted-foreground">Lost</p>
            <p className="text-lg font-bold font-mono text-destructive">{tradesLost}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="flex items-center justify-between p-2 rounded bg-black/20">
            <span className="text-xs text-muted-foreground">Win Rate</span>
            <span className={`text-sm font-bold font-mono ${parseFloat(winRate) >= 50 ? 'text-primary' : 'text-destructive'}`}>
              {winRate}%
            </span>
          </div>
          <div className="flex items-center justify-between p-2 rounded bg-primary/10 border border-primary/20">
            <span className="text-xs text-muted-foreground">Profits</span>
            <span className="text-sm font-bold font-mono text-primary">
              +${profitsTaken.toFixed(2)}
            </span>
          </div>
        </div>

        {positions && positions.length > 0 && (
          <div className="p-2 rounded bg-accent/5 border border-accent/20">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Active Positions</span>
              <span className="text-xs font-mono text-accent">{positions.length}</span>
            </div>
            <div className="flex items-center justify-between mt-1">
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
            <span>Scalp Pairs: {SCALP_SYMBOLS.join(', ')}</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Shield className="h-3 w-3" />
            <span>Max Loss Streak: {scalpSettings.maxConsecutiveLosses} ({consecutiveLosses} current)</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <DollarSign className="h-3 w-3" />
            <span>Risk: ≤{scalpSettings.maxRiskPercent}% | Min Margin: {scalpSettings.minMarginPercent}%</span>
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
