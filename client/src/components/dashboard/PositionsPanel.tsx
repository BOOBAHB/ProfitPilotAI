import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TrendingUp, TrendingDown, X, RefreshCw, Activity, Loader2, Bot, Zap, Shield, Target, Crosshair, Flame, Brain, Eye, DollarSign } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mt5Api, tradeApi, riskApi } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useState, useCallback, useEffect, useRef } from "react";
import { useTradingData } from "@/hooks/useTradingData";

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

type TradingMode = 'quantum' | 'trend' | 'pattern' | 'momentum' | 'guardian';

interface TradeMemory {
  symbol: string;
  type: 'BUY' | 'SELL';
  entryPrice: number;
  entryTime: number;
  positionId: string | null;
  peakProfit: number;
  originMode: TradingMode;
  mapped: boolean;
}

interface RiskConfig {
  riskPercentPerTrade: number;
  rewardRatio: number;
  useATRStops: boolean;
  atrMultiplier: number;
  maxDailyLossPercent: number;
  minRiskRewardRatio: number;
}

interface RecoveryConfig {
  enabled: boolean;
  maxRecoveryTrades: number;
  lotMultiplier: number;
  cooldownMs: number;
  maxRecoveryLoss: number;
}

interface RecoveryState {
  isActive: boolean;
  consecutiveLosses: number;
  totalLossToRecover: number;
  recoveryTradesExecuted: number;
  currentMultiplier: number;
  lastLossTime: number;
}

interface ModeConfig {
  name: string;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
  description: string;
  minConfidence: number;
  maxSpreadMultiplier: number;
  tradeIntervalMs: number;
  takeProfitPips: number;
  maxPositionsPerSymbol: number;
  profitLockThreshold: number;
  maxLossThreshold: number;
  trailingStopPercent: number;
  requireTrendConfirm: boolean;
  symbols: string[];
  aggression: 'aggressive' | 'balanced' | 'conservative';
  risk: RiskConfig;
  recovery: RecoveryConfig;
}

const MAJOR_FOREX = ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'AUDUSD', 'USDCAD', 'NZDUSD'];
const CROSS_PAIRS = ['EURGBP', 'EURJPY', 'GBPJPY', 'AUDJPY', 'EURAUD', 'EURCHF', 'GBPCHF', 'CADJPY', 'CHFJPY', 'NZDJPY', 'AUDCAD', 'AUDNZD', 'GBPAUD', 'GBPCAD', 'GBPNZD', 'EURCAD', 'EURNZD', 'AUDCHF', 'CADCHF', 'NZDCAD', 'NZDCHF'];
const METALS = ['XAUUSD', 'XAGUSD'];
const ALL_SYMBOLS = [...MAJOR_FOREX, ...CROSS_PAIRS, ...METALS];

const TRADING_MODES: Record<TradingMode, ModeConfig> = {
  quantum: {
    name: "Pro Scalper",
    icon: <Zap className="w-3.5 h-3.5" />,
    color: "text-foreground",
    bgColor: "bg-muted border-border",
    description: "All pairs + XAUUSD with Dynamic TP",
    minConfidence: 97,
    maxSpreadMultiplier: 1.5,
    tradeIntervalMs: 30000,
    takeProfitPips: 4,
    maxPositionsPerSymbol: 1,
    profitLockThreshold: 0.25,
    maxLossThreshold: -1.50,
    trailingStopPercent: 0.60,
    requireTrendConfirm: false,
    symbols: ALL_SYMBOLS,
    aggression: 'aggressive' as const,
    risk: { riskPercentPerTrade: 1.0, rewardRatio: 1.5, useATRStops: true, atrMultiplier: 1.2, maxDailyLossPercent: 5, minRiskRewardRatio: 1.0 },
    recovery: { enabled: true, maxRecoveryTrades: 5, lotMultiplier: 1.5, cooldownMs: 15000, maxRecoveryLoss: 10.0 },
  },
  trend: {
    name: "Trend Pro",
    icon: <TrendingUp className="w-3.5 h-3.5" />,
    color: "text-primary",
    bgColor: "bg-primary/10 border-primary/30",
    description: "Trend following with Recovery",
    minConfidence: 96,
    maxSpreadMultiplier: 1.8,
    tradeIntervalMs: 60000,
    takeProfitPips: 8,
    maxPositionsPerSymbol: 1,
    profitLockThreshold: 0.40,
    maxLossThreshold: -2.00,
    trailingStopPercent: 0.50,
    requireTrendConfirm: true,
    symbols: ALL_SYMBOLS,
    aggression: 'balanced' as const,
    risk: { riskPercentPerTrade: 1.5, rewardRatio: 2.0, useATRStops: true, atrMultiplier: 1.5, maxDailyLossPercent: 5, minRiskRewardRatio: 1.5 },
    recovery: { enabled: true, maxRecoveryTrades: 4, lotMultiplier: 1.4, cooldownMs: 30000, maxRecoveryLoss: 8.0 },
  },
  pattern: {
    name: "Pattern Pro",
    icon: <Crosshair className="w-3.5 h-3.5" />,
    color: "text-muted-foreground",
    bgColor: "bg-muted border-border",
    description: "Pattern recognition trading",
    minConfidence: 97,
    maxSpreadMultiplier: 1.5,
    tradeIntervalMs: 45000,
    takeProfitPips: 5,
    maxPositionsPerSymbol: 1,
    profitLockThreshold: 0.25,
    maxLossThreshold: -1.50,
    trailingStopPercent: 0.55,
    requireTrendConfirm: false,
    symbols: ALL_SYMBOLS,
    aggression: 'aggressive' as const,
    risk: { riskPercentPerTrade: 1.0, rewardRatio: 1.5, useATRStops: true, atrMultiplier: 1.2, maxDailyLossPercent: 4, minRiskRewardRatio: 1.0 },
    recovery: { enabled: true, maxRecoveryTrades: 5, lotMultiplier: 1.5, cooldownMs: 20000, maxRecoveryLoss: 8.0 },
  },
  momentum: {
    name: "Breakout Pro",
    icon: <Flame className="w-3.5 h-3.5" />,
    color: "text-yellow-500",
    bgColor: "bg-yellow-500/10 border-yellow-500/30",
    description: "Breakout strategy trading",
    minConfidence: 96,
    maxSpreadMultiplier: 1.8,
    tradeIntervalMs: 45000,
    takeProfitPips: 6,
    maxPositionsPerSymbol: 1,
    profitLockThreshold: 0.35,
    maxLossThreshold: -1.50,
    trailingStopPercent: 0.50,
    requireTrendConfirm: false,
    symbols: ALL_SYMBOLS,
    aggression: 'balanced' as const,
    risk: { riskPercentPerTrade: 1.2, rewardRatio: 1.5, useATRStops: true, atrMultiplier: 1.2, maxDailyLossPercent: 5, minRiskRewardRatio: 1.0 },
    recovery: { enabled: true, maxRecoveryTrades: 4, lotMultiplier: 1.4, cooldownMs: 20000, maxRecoveryLoss: 8.0 },
  },
  guardian: {
    name: "Capital Guard",
    icon: <Shield className="w-3.5 h-3.5" />,
    color: "text-muted-foreground",
    bgColor: "bg-muted border-border",
    description: "Conservative majors + gold",
    minConfidence: 98,
    maxSpreadMultiplier: 1.2,
    tradeIntervalMs: 120000,
    takeProfitPips: 5,
    maxPositionsPerSymbol: 1,
    profitLockThreshold: 0.30,
    maxLossThreshold: -1.00,
    trailingStopPercent: 0.70,
    requireTrendConfirm: false,
    symbols: [...MAJOR_FOREX, 'XAUUSD'],
    aggression: 'conservative' as const,
    risk: { riskPercentPerTrade: 0.5, rewardRatio: 1.5, useATRStops: true, atrMultiplier: 1.2, maxDailyLossPercent: 2, minRiskRewardRatio: 1.0 },
    recovery: { enabled: true, maxRecoveryTrades: 3, lotMultiplier: 1.3, cooldownMs: 60000, maxRecoveryLoss: 5.0 },
  },
};

const SYMBOL_SPECS: Record<string, { pipSize: number; precision: number; minSpread: number; tickValue: number; contractSize: number }> = {
  'EURUSD': { pipSize: 0.0001, precision: 5, minSpread: 0.0002, tickValue: 10, contractSize: 100000 },
  'GBPUSD': { pipSize: 0.0001, precision: 5, minSpread: 0.0003, tickValue: 10, contractSize: 100000 },
  'USDJPY': { pipSize: 0.01, precision: 3, minSpread: 0.02, tickValue: 6.67, contractSize: 100000 },
  'USDCHF': { pipSize: 0.0001, precision: 5, minSpread: 0.0003, tickValue: 10, contractSize: 100000 },
  'AUDUSD': { pipSize: 0.0001, precision: 5, minSpread: 0.0003, tickValue: 10, contractSize: 100000 },
  'USDCAD': { pipSize: 0.0001, precision: 5, minSpread: 0.0003, tickValue: 10, contractSize: 100000 },
  'NZDUSD': { pipSize: 0.0001, precision: 5, minSpread: 0.0004, tickValue: 10, contractSize: 100000 },
  'EURGBP': { pipSize: 0.0001, precision: 5, minSpread: 0.0003, tickValue: 10, contractSize: 100000 },
  'EURJPY': { pipSize: 0.01, precision: 3, minSpread: 0.03, tickValue: 6.67, contractSize: 100000 },
  'GBPJPY': { pipSize: 0.01, precision: 3, minSpread: 0.04, tickValue: 6.67, contractSize: 100000 },
  'XAUUSD': { pipSize: 0.01, precision: 2, minSpread: 0.30, tickValue: 1, contractSize: 100 },
  'XAGUSD': { pipSize: 0.001, precision: 3, minSpread: 0.03, tickValue: 5, contractSize: 5000 },
};

const VOLATILITY_TP_TIERS = [
  { name: 'ULTRA_HIGH', atrPipsMin: 15, tpPips: [0.5, 1.0] },
  { name: 'VERY_HIGH', atrPipsMin: 10, tpPips: [1.0, 1.5, 2.0] },
  { name: 'HIGH', atrPipsMin: 7, tpPips: [2.0, 2.5, 3.0, 3.5] },
  { name: 'MODERATE', atrPipsMin: 4, tpPips: [4.0, 4.5, 5.0, 5.5, 6.0] },
  { name: 'LOW', atrPipsMin: 2, tpPips: [6.0, 7.0, 8.0, 9.0] },
  { name: 'ULTRA_LOW', atrPipsMin: 0, tpPips: [9.0, 10.0, 12.0, 15.0] },
];

const selectDynamicTpPips = (
  atrPips: number, 
  volatility: 'HIGH' | 'MEDIUM' | 'LOW',
  modeAggression: 'aggressive' | 'balanced' | 'conservative'
): { tpPips: number; tier: string } => {
  const tier = VOLATILITY_TP_TIERS.find(t => atrPips >= t.atrPipsMin) || VOLATILITY_TP_TIERS[VOLATILITY_TP_TIERS.length - 1];
  let tpIndex: number;
  switch (modeAggression) {
    case 'aggressive': tpIndex = 0; break;
    case 'balanced': tpIndex = Math.floor(tier.tpPips.length / 2); break;
    case 'conservative': tpIndex = tier.tpPips.length - 1; break;
  }
  if (volatility === 'HIGH') tpIndex = Math.max(0, tpIndex - 1);
  else if (volatility === 'LOW') tpIndex = Math.min(tier.tpPips.length - 1, tpIndex + 1);
  return { tpPips: tier.tpPips[tpIndex], tier: tier.name };
};

interface PositionsPanelProps {
  metaApiAccountId: string | null;
  mt5AccountId?: string | null;
  balance?: number;
}

const AI_TRADER_STORAGE_KEY = 'quantum-ai-trader-state';

interface StoredTraderState {
  isEnabled: boolean;
  activeMode: TradingMode;
  tradesExecuted: number;
  tradesWon: number;
  tradesLost: number;
  profitsTaken: number;
}

const loadStoredState = (): Partial<StoredTraderState> => {
  try {
    const stored = localStorage.getItem(AI_TRADER_STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    console.error('Failed to load AI trader state:', e);
  }
  return {};
};

const saveStoredState = (state: StoredTraderState) => {
  try {
    localStorage.setItem(AI_TRADER_STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error('Failed to save AI trader state:', e);
  }
};

export function PositionsPanel({ metaApiAccountId, mt5AccountId, balance = 0 }: PositionsPanelProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [pendingTrade, setPendingTrade] = useState<string | null>(null);
  const [newPositionIds, setNewPositionIds] = useState<Set<string>>(new Set());
  const previousPositionIdsRef = useRef<Set<string>>(new Set());
  
  const storedState = loadStoredState();
  const [isEnabled, setIsEnabled] = useState(storedState.isEnabled ?? false);
  const [activeMode, setActiveMode] = useState<TradingMode>(storedState.activeMode ?? 'quantum');
  const [tradesExecuted, setTradesExecuted] = useState(storedState.tradesExecuted ?? 0);
  const [tradesWon, setTradesWon] = useState(storedState.tradesWon ?? 0);
  const [tradesLost, setTradesLost] = useState(storedState.tradesLost ?? 0);
  const [lastTradeTime, setLastTradeTime] = useState<number>(0);
  const [lastSignalKey, setLastSignalKey] = useState<string | null>(null);
  const [profitsTaken, setProfitsTaken] = useState(storedState.profitsTaken ?? 0);
  const [aiStatus, setAiStatus] = useState<string>("Analyzing...");
  const [aiDecision, setAiDecision] = useState<string | null>(null);
  
  useEffect(() => {
    saveStoredState({ isEnabled, activeMode, tradesExecuted, tradesWon, tradesLost, profitsTaken });
  }, [isEnabled, activeMode, tradesExecuted, tradesWon, tradesLost, profitsTaken]);

  const [recoveryState, setRecoveryState] = useState<Record<TradingMode, RecoveryState>>({
    quantum: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    trend: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    pattern: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    momentum: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    guardian: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
  });

  const config = TRADING_MODES[activeMode];
  const currentRecovery = recoveryState[activeMode];
  const currentRecoveryRef = useRef<RecoveryState>(currentRecovery);
  currentRecoveryRef.current = currentRecovery;
  const tradeMemoryRef = useRef<Map<string, TradeMemory>>(new Map());
  const closingPositionsRef = useRef<Set<string>>(new Set());
  const priceHistoryRef = useRef<Map<string, number[]>>(new Map());
  const pendingTradesRef = useRef<Set<string>>(new Set());
  const riskAnalysisCacheRef = useRef<Map<string, any>>(new Map());

  const { tradeExecuted, clearTradeExecuted, signals, patterns, isConnected, prices } = useTradingData();

  const { data: positionsData, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['positions', metaApiAccountId],
    queryFn: async () => {
      if (!metaApiAccountId) return { positions: [], _meta: undefined };
      try {
        const response = await mt5Api.getPositions(metaApiAccountId);
        return response;
      } catch (error) {
        return { positions: [], _meta: { isStale: true, rateLimited: true } };
      }
    },
    enabled: !!metaApiAccountId,
    refetchInterval: 15000,
    refetchIntervalInBackground: false,
    staleTime: 10000,
    retry: (failureCount, error) => {
      if (error?.message === 'RATE_LIMITED') return false;
      return failureCount < 2;
    },
  });
  
  const positions = Array.isArray(positionsData?.positions) ? positionsData.positions : [];
  const positionsIsStale = positionsData?._meta?.isStale;
  const positionsRateLimited = positionsData?._meta?.rateLimited;

  const { data: accountInfo } = useQuery({
    queryKey: ['live-account-info', metaApiAccountId],
    queryFn: () => metaApiAccountId ? mt5Api.getLiveAccountInfo(metaApiAccountId) : null,
    enabled: !!metaApiAccountId,
    refetchInterval: 20000, // 20s (was 3s) to reduce rate limiting
    staleTime: 15000,
  });

  const { data: dailyLossData } = useQuery({
    queryKey: ['daily-loss', mt5AccountId],
    queryFn: () => mt5AccountId ? riskApi.getDailyLoss(mt5AccountId) : null,
    enabled: !!mt5AccountId,
    refetchInterval: 30000, // 30s (was 2s) to reduce rate limiting
  });

  const { data: dailyPnLData } = useQuery({
    queryKey: ['daily-profit', mt5AccountId],
    queryFn: () => mt5AccountId ? riskApi.getDailyProfit(mt5AccountId) : null,
    enabled: !!mt5AccountId,
    refetchInterval: 30000, // 30s (was 2s) to reduce rate limiting
  });

  useEffect(() => {
    if (tradeExecuted) {
      setPendingTrade(tradeExecuted.trade.symbol);
      refetch();
      const timeout = setTimeout(() => {
        setPendingTrade(null);
        clearTradeExecuted();
      }, 5000);
      return () => clearTimeout(timeout);
    }
  }, [tradeExecuted, refetch, clearTradeExecuted]);

  useEffect(() => {
    if (positions) {
      const currentIds = new Set(positions.map(p => p.id));
      const prevIds = previousPositionIdsRef.current;
      const newIds = new Set<string>();
      currentIds.forEach(id => { if (!prevIds.has(id)) newIds.add(id); });
      if (newIds.size > 0) {
        setNewPositionIds(newIds);
        setPendingTrade(null);
        setTimeout(() => setNewPositionIds(new Set()), 3000);
      }
      previousPositionIdsRef.current = currentIds;
    }
  }, [positions]);

  const handleManualRefresh = useCallback(async () => {
    setIsManualRefreshing(true);
    await refetch();
    setTimeout(() => setIsManualRefreshing(false), 500);
  }, [refetch]);

  const closeMutation = useMutation({
    mutationFn: (positionId: string) => mt5Api.closePosition(metaApiAccountId!, positionId),
    onSuccess: () => {
      toast({ title: "Position Closed", description: "Trade closed successfully", className: "border-primary" });
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      queryClient.invalidateQueries({ queryKey: ['live-account-info'] });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to Close", description: error.message, variant: "destructive" });
    },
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
      setTradesExecuted(prev => prev + 1);
      setLastTradeTime(Date.now());
      const price = prices.find(p => p.symbol === variables.symbol);
      const entryPrice = variables.type === 'BUY' ? price?.ask : price?.bid;
      const tradeId = `pending-${variables.symbol}-${Date.now()}`;
      tradeMemoryRef.current.set(tradeId, {
        symbol: variables.symbol,
        type: variables.type,
        entryPrice: entryPrice || 0,
        entryTime: Date.now(),
        positionId: null,
        peakProfit: 0,
        originMode: activeMode,
        mapped: false,
      });
      setAiDecision(`EXECUTED: ${variables.type} ${variables.symbol}`);
      toast({
        title: `${config.name.toUpperCase()}: TRADE OPENED`,
        description: `${variables.type} ${variables.symbol} @ ${entryPrice?.toFixed(5)}`,
        className: config.bgColor,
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

  const getSymbolSpec = useCallback((symbol: string) => SYMBOL_SPECS[symbol] || SYMBOL_SPECS['EURUSD'], []);

  const analyzeTrend = useCallback((symbol: string): 'UP' | 'DOWN' | 'SIDEWAYS' => {
    const history = priceHistoryRef.current.get(symbol) || [];
    if (history.length < 10) return 'SIDEWAYS';
    const recent = history.slice(-10);
    const change = (recent[recent.length - 1] - recent[0]) / recent[0];
    if (change > 0.0005) return 'UP';
    if (change < -0.0005) return 'DOWN';
    return 'SIDEWAYS';
  }, []);

  const checkSpread = useCallback((symbol: string): boolean => {
    const price = prices.find(p => p.symbol === symbol);
    if (!price) return false;
    const spec = getSymbolSpec(symbol);
    const spread = price.ask - price.bid;
    return spread <= spec.minSpread * config.maxSpreadMultiplier;
  }, [prices, getSymbolSpec, config]);

  const getTotalPositionCount = useCallback((symbol: string): number => {
    const pendingCount = pendingTradesRef.current.has(symbol) ? 1 : 0;
    const positionCount = positions?.filter(p => p.symbol === symbol).length || 0;
    return pendingCount + positionCount;
  }, [positions]);

  const triggerRecoveryMode = useCallback((mode: TradingMode, lossAmount: number) => {
    const modeConfig = TRADING_MODES[mode];
    if (!modeConfig.recovery.enabled) return;
    setRecoveryState(prev => {
      const current = prev[mode];
      const newLosses = current.consecutiveLosses + 1;
      const newTotalLoss = current.totalLossToRecover + Math.abs(lossAmount);
      if (newTotalLoss > modeConfig.recovery.maxRecoveryLoss) {
        return { ...prev, [mode]: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: Date.now() } };
      }
      const multiplier = Math.pow(modeConfig.recovery.lotMultiplier, Math.min(newLosses, modeConfig.recovery.maxRecoveryTrades));
      return { ...prev, [mode]: { isActive: true, consecutiveLosses: newLosses, totalLossToRecover: newTotalLoss, recoveryTradesExecuted: current.recoveryTradesExecuted, currentMultiplier: multiplier, lastLossTime: Date.now() } };
    });
  }, []);

  const resetRecoveryMode = useCallback((mode: TradingMode, profitAmount: number) => {
    setRecoveryState(prev => {
      const current = prev[mode];
      if (!current.isActive) return prev;
      const remainingLoss = current.totalLossToRecover - profitAmount;
      if (remainingLoss <= 0) {
        return { ...prev, [mode]: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 } };
      }
      return { ...prev, [mode]: { ...current, totalLossToRecover: remainingLoss, consecutiveLosses: 0, recoveryTradesExecuted: current.recoveryTradesExecuted + 1 } };
    });
  }, []);

  const calculatePositionSize = useCallback((symbol: string, stopLossDistance: number, accountBalance: number, mode: TradingMode = activeMode): number => {
    const modeConfig = TRADING_MODES[mode];
    const recovery = recoveryState[mode];
    let riskPercent = modeConfig.risk.riskPercentPerTrade;
    let multiplier = recovery.isActive && modeConfig.recovery.enabled ? recovery.currentMultiplier : 1;
    const riskAmount = accountBalance * (riskPercent / 100) * multiplier;
    const spec = getSymbolSpec(symbol);
    const stopLossPips = stopLossDistance / spec.pipSize;
    const riskPerLot = stopLossPips * spec.tickValue;
    let volume = riskAmount / riskPerLot;
    const minVolume = 0.01;
    const recoveryMaxVolume = recovery.isActive ? 0.20 : 0.10;
    const maxVolume = Math.min(recoveryMaxVolume, accountBalance / (spec.contractSize * 0.001));
    return Math.max(minVolume, Math.min(maxVolume, Math.round(volume * 100) / 100));
  }, [getSymbolSpec, activeMode, recoveryState]);

  const calculateTPSL = useCallback((symbol: string, type: 'BUY' | 'SELL', price: number, riskData?: any) => {
    const spec = getSymbolSpec(symbol);
    let slDistance: number;
    let tpDistance: number;
    let dynamicTpInfo: { tpPips: number; tier: string } | null = null;
    if (config.risk.useATRStops && riskData) {
      const atrPips = riskData.atr / spec.pipSize;
      dynamicTpInfo = selectDynamicTpPips(atrPips, riskData.volatility, config.aggression);
      tpDistance = dynamicTpInfo.tpPips * spec.pipSize;
      slDistance = tpDistance / config.risk.rewardRatio;
    } else {
      tpDistance = config.takeProfitPips * spec.pipSize;
      slDistance = tpDistance / config.risk.rewardRatio;
    }
    const currentPrice = prices.find(p => p.symbol === symbol);
    const spreadCost = currentPrice ? (currentPrice.ask - currentPrice.bid) : spec.minSpread * spec.pipSize;
    const minSlDistance = Math.max(2 * spec.pipSize, spreadCost * 2.5);
    const maxSlDistance = 50 * spec.pipSize;
    slDistance = Math.max(minSlDistance, Math.min(maxSlDistance, slDistance));
    const recovery = currentRecoveryRef.current;
    const isRecovering = recovery.isActive && config.recovery.enabled;
    const minRRRatio = isRecovering ? 1.3 : 1.8;
    const minTpFromRR = slDistance * minRRRatio;
    const minTpFromSpread = spreadCost * 3;
    const minTpDistance = Math.max(0.5 * spec.pipSize, minTpFromRR, minTpFromSpread);
    const maxTpDistance = 15 * spec.pipSize;
    tpDistance = Math.max(minTpDistance, Math.min(maxTpDistance, tpDistance));
    if (tpDistance / slDistance < minRRRatio) tpDistance = slDistance * minRRRatio;
    if (type === 'BUY') {
      return { takeProfit: parseFloat((price + tpDistance).toFixed(spec.precision)), stopLoss: parseFloat((price - slDistance).toFixed(spec.precision)), slPips: slDistance / spec.pipSize, tpPips: tpDistance / spec.pipSize, tier: dynamicTpInfo?.tier || 'STATIC' };
    } else {
      return { takeProfit: parseFloat((price - tpDistance).toFixed(spec.precision)), stopLoss: parseFloat((price + slDistance).toFixed(spec.precision)), slPips: slDistance / spec.pipSize, tpPips: tpDistance / spec.pipSize, tier: dynamicTpInfo?.tier || 'STATIC' };
    }
  }, [getSymbolSpec, config, prices]);

  const shouldEnterTrade = useCallback((symbol: string, action: 'BUY' | 'SELL', confidence: number): { canTrade: boolean; reason: string } => {
    const recovery = currentRecoveryRef.current;
    const isRecovering = recovery.isActive && config.recovery.enabled;
    if (!config.symbols.includes(symbol)) return { canTrade: false, reason: `${symbol} not in list` };
    const totalPositions = getTotalPositionCount(symbol);
    const maxPositionsAllowed = isRecovering ? config.maxPositionsPerSymbol + 2 : config.maxPositionsPerSymbol;
    if (totalPositions >= maxPositionsAllowed) return { canTrade: false, reason: `Max positions reached` };
    const minConfidenceRequired = isRecovering ? config.minConfidence - 5 : config.minConfidence;
    if (confidence < minConfidenceRequired) return { canTrade: false, reason: `Low confidence: ${confidence.toFixed(0)}%` };
    if (!checkSpread(symbol)) return { canTrade: false, reason: `Spread too wide` };
    const trend = analyzeTrend(symbol);
    if (!isRecovering && config.requireTrendConfirm && ((action === 'BUY' && trend === 'DOWN') || (action === 'SELL' && trend === 'UP'))) {
      return { canTrade: false, reason: `Against trend` };
    }
    const normalCooldown = config.tradeIntervalMs;
    const recoveryCooldown = Math.min(config.tradeIntervalMs / 3, 10000);
    const timeSinceLastTrade = Date.now() - lastTradeTime;
    if (isRecovering) {
      if (timeSinceLastTrade < recoveryCooldown) return { canTrade: false, reason: `Cooldown` };
    } else {
      if (timeSinceLastTrade < normalCooldown) return { canTrade: false, reason: `Cooldown` };
    }
    if (!accountInfo || accountInfo.freeMargin < 0.10) return { canTrade: false, reason: 'Low margin' };
    if (dailyLossData?.isLocked) return { canTrade: false, reason: `Daily limit` };
    return { canTrade: true, reason: `Ready` };
  }, [getTotalPositionCount, checkSpread, analyzeTrend, lastTradeTime, accountInfo, config, dailyLossData]);

  useEffect(() => {
    prices.forEach(price => {
      const history = priceHistoryRef.current.get(price.symbol) || [];
      const mid = (price.bid + price.ask) / 2;
      history.push(mid);
      if (history.length > 20) history.shift();
      priceHistoryRef.current.set(price.symbol, history);
    });
  }, [prices]);

  const findOrMapTradeMemory = useCallback((positionId: string, symbol: string, positionType: string, openPrice: number): { key: string; memory: TradeMemory } | null => {
    const entries = Array.from(tradeMemoryRef.current.entries());
    for (let i = 0; i < entries.length; i++) {
      const [key, memory] = entries[i];
      if (memory.positionId === positionId) return { key, memory };
    }
    const isBuy = positionType.includes('BUY');
    const memoryType = isBuy ? 'BUY' : 'SELL';
    let bestMatch: { key: string; memory: TradeMemory; priceDiff: number } | null = null;
    for (let i = 0; i < entries.length; i++) {
      const [key, memory] = entries[i];
      if (memory.symbol === symbol && memory.type === memoryType && !memory.mapped && memory.positionId === null) {
        const priceDiff = Math.abs(memory.entryPrice - openPrice);
        if (!bestMatch || priceDiff < bestMatch.priceDiff) bestMatch = { key, memory, priceDiff };
      }
    }
    if (bestMatch) {
      bestMatch.memory.positionId = positionId;
      bestMatch.memory.mapped = true;
      const newKey = `pos-${positionId}`;
      tradeMemoryRef.current.delete(bestMatch.key);
      tradeMemoryRef.current.set(newKey, bestMatch.memory);
      return { key: newKey, memory: bestMatch.memory };
    }
    return null;
  }, []);

  useEffect(() => {
    if (!isEnabled || !metaApiAccountId || !positions) return;
    positions.forEach(position => {
      if (closingPositionsRef.current.has(position.id)) return;
      const profit = position.profit || 0;
      const tradeData = findOrMapTradeMemory(position.id, position.symbol, position.type || 'BUY', position.openPrice || 0);
      const memory = tradeData?.memory;
      const memoryKey = tradeData?.key;
      const originMode = memory?.originMode || activeMode;
      const originConfig = TRADING_MODES[originMode];
      if (memory) memory.peakProfit = Math.max(memory.peakProfit, profit);
      if (profit >= originConfig.profitLockThreshold) {
        closingPositionsRef.current.add(position.id);
        setProfitsTaken(prev => prev + profit);
        setTradesWon(prev => prev + 1);
        if (memoryKey) tradeMemoryRef.current.delete(memoryKey);
        resetRecoveryMode(originMode, profit);
        if (mt5AccountId) {
          riskApi.recordProfit(mt5AccountId, profit, true).then(() => queryClient.invalidateQueries({ queryKey: ['daily-profit'] })).catch(() => {});
        }
        toast({ title: `${originConfig.name}: PROFIT`, description: `+$${profit.toFixed(4)} on ${position.symbol}`, className: originConfig.bgColor });
        closePositionMutation.mutate(position.id);
        setTimeout(() => closingPositionsRef.current.delete(position.id), 3000);
        return;
      }
      if (profit < originConfig.maxLossThreshold) {
        closingPositionsRef.current.add(position.id);
        setTradesLost(prev => prev + 1);
        if (memoryKey) tradeMemoryRef.current.delete(memoryKey);
        triggerRecoveryMode(originMode, profit);
        if (mt5AccountId) {
          riskApi.recordLoss(mt5AccountId, Math.abs(profit)).then(() => queryClient.invalidateQueries({ queryKey: ['daily-loss'] })).catch(() => {});
          riskApi.recordProfit(mt5AccountId, 0, false).then(() => queryClient.invalidateQueries({ queryKey: ['daily-profit'] })).catch(() => {});
        }
        toast({ title: `${originConfig.name}: LOSS`, description: `${profit.toFixed(4)} on ${position.symbol}`, variant: "destructive" });
        closePositionMutation.mutate(position.id);
        setTimeout(() => closingPositionsRef.current.delete(position.id), 3000);
        return;
      }
      if (memory && memory.peakProfit > originConfig.profitLockThreshold && profit < memory.peakProfit * originConfig.trailingStopPercent) {
        closingPositionsRef.current.add(position.id);
        if (profit < 0) triggerRecoveryMode(originMode, profit);
        else resetRecoveryMode(originMode, profit);
        if (mt5AccountId) {
          if (profit < 0) {
            riskApi.recordLoss(mt5AccountId, Math.abs(profit)).catch(() => {});
            riskApi.recordProfit(mt5AccountId, 0, false).catch(() => {});
          } else {
            riskApi.recordProfit(mt5AccountId, profit, true).catch(() => {});
          }
        }
        setProfitsTaken(prev => prev + Math.max(0, profit));
        if (profit >= 0) setTradesWon(prev => prev + 1);
        else setTradesLost(prev => prev + 1);
        if (memoryKey) tradeMemoryRef.current.delete(memoryKey);
        toast({ title: `${originConfig.name}: TRAILING STOP`, description: `${profit >= 0 ? '+' : ''}${profit.toFixed(4)} on ${position.symbol}`, className: originConfig.bgColor });
        closePositionMutation.mutate(position.id);
        setTimeout(() => closingPositionsRef.current.delete(position.id), 3000);
      }
    });
  }, [isEnabled, metaApiAccountId, positions, activeMode, findOrMapTradeMemory, resetRecoveryMode, triggerRecoveryMode, mt5AccountId, queryClient, toast, closePositionMutation]);

  useEffect(() => {
    if (!isEnabled || !metaApiAccountId || !mt5AccountId || signals.length === 0) {
      if (isEnabled && metaApiAccountId) setAiStatus("Scanning for signals...");
      return;
    }
    const validSignals = signals.filter(s => config.symbols.includes(s.symbol) && s.confidence >= config.minConfidence - 5);
    if (validSignals.length === 0) {
      setAiStatus(`Monitoring ${config.symbols.length} pairs...`);
      return;
    }
    const topSignal = validSignals.sort((a, b) => b.confidence - a.confidence)[0];
    const signalKey = `${topSignal.symbol}-${topSignal.action}-${Math.floor(topSignal.confidence)}`;
    if (signalKey === lastSignalKey) return;
    setLastSignalKey(signalKey);
    setAiStatus(`Found: ${topSignal.symbol} ${topSignal.action}`);
    const check = shouldEnterTrade(topSignal.symbol, topSignal.action, topSignal.confidence);
    if (!check.canTrade) {
      setAiDecision(`SKIP: ${check.reason}`);
      return;
    }
    const price = prices.find(p => p.symbol === topSignal.symbol);
    if (!price) return;
    const entryPrice = topSignal.action === 'BUY' ? price.ask : price.bid;
    const tpsl = calculateTPSL(topSignal.symbol, topSignal.action, entryPrice);
    const accountBalance = accountInfo?.balance || balance || 1000;
    const volume = calculatePositionSize(topSignal.symbol, Math.abs(entryPrice - tpsl.stopLoss), accountBalance);
    setAiDecision(`ENTERING: ${topSignal.action} ${topSignal.symbol}`);
    executeTradeMutation.mutate({
      symbol: topSignal.symbol,
      type: topSignal.action,
      volume,
      stopLoss: tpsl.stopLoss,
      takeProfit: tpsl.takeProfit,
    });
  }, [isEnabled, metaApiAccountId, mt5AccountId, signals, config, lastSignalKey, shouldEnterTrade, prices, calculateTPSL, calculatePositionSize, accountInfo, balance, executeTradeMutation]);

  const totalProfit = positions?.reduce((sum, p) => sum + (p.profit || 0), 0) || 0;
  const isProfit = totalProfit >= 0;
  const canEnable = !!metaApiAccountId && !!mt5AccountId && isConnected;
  const winRate = tradesExecuted > 0 ? (tradesWon / tradesExecuted) * 100 : 0;

  if (!metaApiAccountId) {
    return (
      <Card className="glass-panel h-full" data-testid="positions-panel">
        <CardHeader className="pb-2 border-b border-border">
          <CardTitle className="text-sm font-medium flex items-center gap-2 text-foreground">
            <Activity className="h-4 w-4" />
            AI TRADER & POSITIONS
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <p className="text-muted-foreground text-sm">Connect your MT5 account to start trading</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="glass-panel h-full flex flex-col" data-testid="positions-panel">
      <CardHeader className="pb-2 border-b border-border">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2 text-foreground">
            <Bot className="h-4 w-4" />
            AI TRADER
          </CardTitle>
          <div className="flex items-center gap-2">
            <Switch
              checked={isEnabled}
              onCheckedChange={setIsEnabled}
              disabled={!canEnable}
              data-testid="auto-trade-toggle"
            />
            {isEnabled && <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-3 flex-1 flex flex-col gap-3 overflow-hidden">
        <div className="flex gap-1">
          {(Object.keys(TRADING_MODES) as TradingMode[]).map(mode => {
            const modeConfig = TRADING_MODES[mode];
            return (
              <button
                key={mode}
                onClick={() => setActiveMode(mode)}
                className={`flex-1 p-1.5 rounded text-[10px] font-medium transition-all ${
                  activeMode === mode ? `${modeConfig.bgColor} ${modeConfig.color} border` : 'bg-muted/50 text-muted-foreground hover:bg-muted'
                }`}
                data-testid={`mode-${mode}`}
              >
                <div className="flex items-center justify-center gap-1">
                  {modeConfig.icon}
                  <span className="hidden sm:inline">{modeConfig.name.split(' ')[0]}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className={`p-2 rounded ${config.bgColor} border`}>
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-1.5">
              <Eye className="h-3 w-3 text-muted-foreground" />
              <span className="text-[10px] text-muted-foreground">STATUS</span>
            </div>
            {currentRecovery.isActive && (
              <Badge variant="outline" className="text-[8px] text-orange-500 border-orange-500/50">
                RECOVERY {currentRecovery.currentMultiplier.toFixed(1)}x
              </Badge>
            )}
          </div>
          <p className="text-xs text-foreground font-mono truncate">{aiStatus}</p>
          {aiDecision && (
            <p className={`text-[10px] font-mono truncate ${aiDecision.includes('EXECUTED') || aiDecision.includes('ENTERING') ? 'text-primary' : aiDecision.includes('SKIP') ? 'text-yellow-500' : 'text-muted-foreground'}`}>
              {aiDecision}
            </p>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-center">
          <div className="p-1.5 rounded bg-muted border border-border">
            <p className="text-[9px] text-muted-foreground">Trades</p>
            <p className="text-sm font-bold font-mono text-foreground">{tradesExecuted}</p>
          </div>
          <div className="p-1.5 rounded bg-primary/10 border border-primary/20">
            <p className="text-[9px] text-muted-foreground">Won</p>
            <p className="text-sm font-bold font-mono text-primary">{tradesWon}</p>
          </div>
          <div className="p-1.5 rounded bg-destructive/10 border border-destructive/20">
            <p className="text-[9px] text-muted-foreground">Lost</p>
            <p className="text-sm font-bold font-mono text-destructive">{tradesLost}</p>
          </div>
          <div className="p-1.5 rounded bg-primary/10 border border-primary/20">
            <p className="text-[9px] text-muted-foreground">Profit</p>
            <p className="text-sm font-bold font-mono text-primary">+${profitsTaken.toFixed(2)}</p>
          </div>
        </div>

        <div className="flex items-center justify-between px-2 py-1.5 rounded bg-muted/50 border border-border">
          <span className="text-xs text-muted-foreground">Day P&L</span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-primary">+${(dailyPnLData?.totalProfit || 0).toFixed(2)}</span>
            <span className="text-xs font-mono text-destructive">-${(dailyLossData?.currentLoss || 0).toFixed(2)}</span>
            <span className={`text-xs font-bold font-mono ${(dailyPnLData?.netPnL || 0) >= 0 ? 'text-primary' : 'text-destructive'}`}>
              Net: {(dailyPnLData?.netPnL || 0) >= 0 ? '+' : ''}${(dailyPnLData?.netPnL || 0).toFixed(2)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border pt-2">
          <div className="flex items-center gap-2">
            <Activity className="h-3.5 w-3.5 text-foreground" />
            <span className="text-xs font-medium text-foreground">POSITIONS</span>
            {positions && positions.length > 0 && (
              <Badge variant="outline" className="text-[10px] border-border">{positions.length}</Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isFetching && !isManualRefreshing && (
              <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            )}
            <span className={`text-xs font-mono font-bold ${isProfit ? 'text-primary' : 'text-destructive'}`}>
              {isProfit ? '+' : ''}{totalProfit.toFixed(2)}
            </span>
            <RefreshCw 
              className={`h-3 w-3 text-muted-foreground cursor-pointer hover:text-foreground ${isManualRefreshing ? 'animate-spin' : ''}`}
              onClick={handleManualRefresh}
            />
          </div>
        </div>

        <ScrollArea className="flex-1 min-h-0">
          {isLoading && !positions ? (
            <div className="flex items-center justify-center py-6">
              <RefreshCw className="h-5 w-5 text-muted-foreground animate-spin" />
            </div>
          ) : positions && positions.length > 0 ? (
            <div className="space-y-1">
              {pendingTrade && (
                <div className="p-2 bg-primary/10 border border-primary/30 rounded animate-pulse">
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-3 w-3 text-primary animate-spin" />
                    <span className="text-[10px] text-primary">Opening {pendingTrade}...</span>
                  </div>
                </div>
              )}
              {positions.map((position) => {
                const isBuy = position.type === 'POSITION_TYPE_BUY';
                const isPositionProfit = position.profit >= 0;
                const pips = isBuy 
                  ? (position.currentPrice - position.openPrice) * 10000
                  : (position.openPrice - position.currentPrice) * 10000;
                const isNew = newPositionIds.has(position.id);

                return (
                  <div 
                    key={position.id} 
                    className={`p-2 rounded border hover:bg-muted/50 transition-all group ${
                      isNew ? 'bg-primary/20 border-primary animate-pulse' : 'border-border'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        {isBuy ? (
                          <TrendingUp className="h-3.5 w-3.5 text-primary" />
                        ) : (
                          <TrendingDown className="h-3.5 w-3.5 text-destructive" />
                        )}
                        <span className="text-xs font-bold font-mono text-foreground">{position.symbol}</span>
                        <Badge className={`text-[8px] px-1 py-0 ${isBuy ? 'bg-primary/20 text-primary' : 'bg-destructive/20 text-destructive'}`}>
                          {isBuy ? 'B' : 'S'}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground">{position.volume}L</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-mono font-bold ${isPositionProfit ? 'text-primary' : 'text-destructive'}`}>
                          {isPositionProfit ? '+' : ''}{position.profit.toFixed(2)}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-5 w-5 p-0 opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => closeMutation.mutate(position.id)}
                          disabled={closeMutation.isPending}
                          data-testid={`close-position-${position.id}`}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between mt-1 text-[10px] text-muted-foreground">
                      <span>@ {position.openPrice.toFixed(5)}</span>
                      <span className={isPositionProfit ? 'text-primary' : 'text-destructive'}>
                        {pips.toFixed(1)}p
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : pendingTrade ? (
            <div className="flex flex-col items-center justify-center py-6">
              <Loader2 className="h-5 w-5 text-primary animate-spin mb-2" />
              <p className="text-xs text-primary">Opening {pendingTrade}...</p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-6 text-muted-foreground">
              <Activity className="h-6 w-6 mb-2 opacity-50" />
              <p className="text-xs">No open positions</p>
              <p className="text-[10px]">AI will trade when patterns detected</p>
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
