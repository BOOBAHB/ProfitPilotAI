import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Bot, TrendingUp, TrendingDown, AlertTriangle, Zap, Target, Shield, Activity, DollarSign, Brain, Eye, Flame, Crosshair, Gauge, Crown } from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { tradeApi, mt5Api, riskApi } from "@/lib/api";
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
  positionId: string | null;
  peakProfit: number;
  originMode: TradingMode;
  mapped: boolean;
}

type TradingMode = 'quantum' | 'trend' | 'pattern' | 'momentum' | 'guardian';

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

// Define all trading symbols before TRADING_MODES
const MAJOR_FOREX = ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'AUDUSD', 'USDCAD', 'NZDUSD'];
const CROSS_PAIRS = ['EURGBP', 'EURJPY', 'GBPJPY', 'AUDJPY', 'EURAUD', 'EURCHF', 'GBPCHF', 'CADJPY', 'CHFJPY', 'NZDJPY', 'AUDCAD', 'AUDNZD', 'GBPAUD', 'GBPCAD', 'GBPNZD', 'EURCAD', 'EURNZD', 'AUDCHF', 'CADCHF', 'NZDCAD', 'NZDCHF'];
const METALS = ['XAUUSD', 'XAGUSD'];
const ALL_SYMBOLS = [...MAJOR_FOREX, ...CROSS_PAIRS, ...METALS];

const TRADING_MODES: Record<TradingMode, ModeConfig> = {
  quantum: {
    name: "Pro Scalper",
    icon: <Zap className="w-4 h-4" />,
    color: "text-foreground",
    bgColor: "bg-muted border-border",
    description: "Trades ALL pairs + XAUUSD with Dynamic TP & Recovery",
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
    risk: {
      riskPercentPerTrade: 1.0,
      rewardRatio: 1.5,
      useATRStops: true,
      atrMultiplier: 1.2,
      maxDailyLossPercent: 5,
      minRiskRewardRatio: 1.0,
    },
    recovery: {
      enabled: true,
      maxRecoveryTrades: 5,
      lotMultiplier: 1.5,
      cooldownMs: 15000,
      maxRecoveryLoss: 10.0,
    },
  },
  trend: {
    name: "Trend Pro",
    icon: <TrendingUp className="w-4 h-4" />,
    color: "text-primary",
    bgColor: "bg-primary/10 border-primary/30",
    description: "All pairs trend following with Recovery Mode",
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
    risk: {
      riskPercentPerTrade: 1.5,
      rewardRatio: 2.0,
      useATRStops: true,
      atrMultiplier: 1.5,
      maxDailyLossPercent: 5,
      minRiskRewardRatio: 1.5,
    },
    recovery: {
      enabled: true,
      maxRecoveryTrades: 4,
      lotMultiplier: 1.4,
      cooldownMs: 30000,
      maxRecoveryLoss: 8.0,
    },
  },
  pattern: {
    name: "Pattern Pro",
    icon: <Crosshair className="w-4 h-4" />,
    color: "text-muted-foreground",
    bgColor: "bg-muted border-border",
    description: "All pairs pattern recognition with Recovery Mode",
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
    risk: {
      riskPercentPerTrade: 1.0,
      rewardRatio: 1.5,
      useATRStops: true,
      atrMultiplier: 1.2,
      maxDailyLossPercent: 4,
      minRiskRewardRatio: 1.0,
    },
    recovery: {
      enabled: true,
      maxRecoveryTrades: 5,
      lotMultiplier: 1.5,
      cooldownMs: 20000,
      maxRecoveryLoss: 8.0,
    },
  },
  momentum: {
    name: "Breakout Pro",
    icon: <Flame className="w-4 h-4" />,
    color: "text-yellow-500",
    bgColor: "bg-yellow-500/10 border-yellow-500/30",
    description: "All pairs breakout strategy with Recovery Mode",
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
    risk: {
      riskPercentPerTrade: 1.2,
      rewardRatio: 1.5,
      useATRStops: true,
      atrMultiplier: 1.2,
      maxDailyLossPercent: 5,
      minRiskRewardRatio: 1.0,
    },
    recovery: {
      enabled: true,
      maxRecoveryTrades: 4,
      lotMultiplier: 1.4,
      cooldownMs: 20000,
      maxRecoveryLoss: 8.0,
    },
  },
  guardian: {
    name: "Capital Guard",
    icon: <Shield className="w-4 h-4" />,
    color: "text-muted-foreground",
    bgColor: "bg-muted border-border",
    description: "Conservative trading on majors + gold with Recovery",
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
    risk: {
      riskPercentPerTrade: 0.5,
      rewardRatio: 1.5,
      useATRStops: true,
      atrMultiplier: 1.2,
      maxDailyLossPercent: 2,
      minRiskRewardRatio: 1.0,
    },
    recovery: {
      enabled: true,
      maxRecoveryTrades: 3,
      lotMultiplier: 1.3,
      cooldownMs: 60000,
      maxRecoveryLoss: 5.0,
    },
  },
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
    case 'aggressive':
      tpIndex = 0;
      break;
    case 'balanced':
      tpIndex = Math.floor(tier.tpPips.length / 2);
      break;
    case 'conservative':
      tpIndex = tier.tpPips.length - 1;
      break;
  }
  
  if (volatility === 'HIGH') {
    tpIndex = Math.max(0, tpIndex - 1);
  } else if (volatility === 'LOW') {
    tpIndex = Math.min(tier.tpPips.length - 1, tpIndex + 1);
  }
  
  return {
    tpPips: tier.tpPips[tpIndex],
    tier: tier.name,
  };
};

const SYMBOL_SPECS: Record<string, { pipSize: number; precision: number; minSpread: number; tickValue: number; contractSize: number }> = {
  // Major Forex Pairs
  'EURUSD': { pipSize: 0.0001, precision: 5, minSpread: 0.0002, tickValue: 10, contractSize: 100000 },
  'GBPUSD': { pipSize: 0.0001, precision: 5, minSpread: 0.0003, tickValue: 10, contractSize: 100000 },
  'USDJPY': { pipSize: 0.01, precision: 3, minSpread: 0.02, tickValue: 6.67, contractSize: 100000 },
  'USDCHF': { pipSize: 0.0001, precision: 5, minSpread: 0.0003, tickValue: 10, contractSize: 100000 },
  'AUDUSD': { pipSize: 0.0001, precision: 5, minSpread: 0.0003, tickValue: 10, contractSize: 100000 },
  'USDCAD': { pipSize: 0.0001, precision: 5, minSpread: 0.0003, tickValue: 10, contractSize: 100000 },
  'NZDUSD': { pipSize: 0.0001, precision: 5, minSpread: 0.0004, tickValue: 10, contractSize: 100000 },
  // Cross Pairs
  'EURGBP': { pipSize: 0.0001, precision: 5, minSpread: 0.0003, tickValue: 10, contractSize: 100000 },
  'EURJPY': { pipSize: 0.01, precision: 3, minSpread: 0.03, tickValue: 6.67, contractSize: 100000 },
  'GBPJPY': { pipSize: 0.01, precision: 3, minSpread: 0.04, tickValue: 6.67, contractSize: 100000 },
  'AUDJPY': { pipSize: 0.01, precision: 3, minSpread: 0.03, tickValue: 6.67, contractSize: 100000 },
  'EURAUD': { pipSize: 0.0001, precision: 5, minSpread: 0.0004, tickValue: 10, contractSize: 100000 },
  'EURCHF': { pipSize: 0.0001, precision: 5, minSpread: 0.0003, tickValue: 10, contractSize: 100000 },
  'GBPCHF': { pipSize: 0.0001, precision: 5, minSpread: 0.0004, tickValue: 10, contractSize: 100000 },
  'CADJPY': { pipSize: 0.01, precision: 3, minSpread: 0.03, tickValue: 6.67, contractSize: 100000 },
  'CHFJPY': { pipSize: 0.01, precision: 3, minSpread: 0.03, tickValue: 6.67, contractSize: 100000 },
  'NZDJPY': { pipSize: 0.01, precision: 3, minSpread: 0.03, tickValue: 6.67, contractSize: 100000 },
  'AUDCAD': { pipSize: 0.0001, precision: 5, minSpread: 0.0004, tickValue: 10, contractSize: 100000 },
  'AUDNZD': { pipSize: 0.0001, precision: 5, minSpread: 0.0004, tickValue: 10, contractSize: 100000 },
  'GBPAUD': { pipSize: 0.0001, precision: 5, minSpread: 0.0005, tickValue: 10, contractSize: 100000 },
  'GBPCAD': { pipSize: 0.0001, precision: 5, minSpread: 0.0005, tickValue: 10, contractSize: 100000 },
  'GBPNZD': { pipSize: 0.0001, precision: 5, minSpread: 0.0006, tickValue: 10, contractSize: 100000 },
  'EURCAD': { pipSize: 0.0001, precision: 5, minSpread: 0.0004, tickValue: 10, contractSize: 100000 },
  'EURNZD': { pipSize: 0.0001, precision: 5, minSpread: 0.0005, tickValue: 10, contractSize: 100000 },
  'AUDCHF': { pipSize: 0.0001, precision: 5, minSpread: 0.0004, tickValue: 10, contractSize: 100000 },
  'CADCHF': { pipSize: 0.0001, precision: 5, minSpread: 0.0004, tickValue: 10, contractSize: 100000 },
  'NZDCAD': { pipSize: 0.0001, precision: 5, minSpread: 0.0005, tickValue: 10, contractSize: 100000 },
  'NZDCHF': { pipSize: 0.0001, precision: 5, minSpread: 0.0004, tickValue: 10, contractSize: 100000 },
  // Metals
  'XAUUSD': { pipSize: 0.01, precision: 2, minSpread: 0.30, tickValue: 1, contractSize: 100 },
  'XAGUSD': { pipSize: 0.001, precision: 3, minSpread: 0.03, tickValue: 5, contractSize: 5000 },
  // Crypto (if available)
  'BTCUSD': { pipSize: 1, precision: 2, minSpread: 50, tickValue: 1, contractSize: 1 },
  'ETHUSD': { pipSize: 0.1, precision: 2, minSpread: 5, tickValue: 1, contractSize: 1 },
};

// All available trading symbols
const ALL_TRADING_SYMBOLS = Object.keys(SYMBOL_SPECS);

interface RiskAnalysisData {
  symbol: string;
  atr: number;
  volatility: 'HIGH' | 'MEDIUM' | 'LOW';
  stopLossDistance: number;
  takeProfitDistance: number;
}

export function AutoTrader({ metaApiAccountId, mt5AccountId, balance }: AutoTraderProps) {
  const [isEnabled, setIsEnabled] = useState(false);
  const [activeMode, setActiveMode] = useState<TradingMode>('quantum');
  const [tradesExecuted, setTradesExecuted] = useState(0);
  const [tradesWon, setTradesWon] = useState(0);
  const [tradesLost, setTradesLost] = useState(0);
  const [lastTradeTime, setLastTradeTime] = useState<number>(0);
  const [lastSignalKey, setLastSignalKey] = useState<string | null>(null);
  const [currentProfit, setCurrentProfit] = useState(0);
  const [profitsTaken, setProfitsTaken] = useState(0);
  const [aiStatus, setAiStatus] = useState<string>("Analyzing market...");
  const [aiDecision, setAiDecision] = useState<string | null>(null);
  const [dailyLoss, setDailyLoss] = useState(0);
  const [riskAnalysisCache, setRiskAnalysisCache] = useState<Map<string, RiskAnalysisData>>(new Map());
  const [modeStats, setModeStats] = useState<Record<TradingMode, { trades: number; profit: number }>>({
    quantum: { trades: 0, profit: 0 },
    trend: { trades: 0, profit: 0 },
    pattern: { trades: 0, profit: 0 },
    momentum: { trades: 0, profit: 0 },
    guardian: { trades: 0, profit: 0 },
  });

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

  const { signals, patterns, isConnected, prices } = useTradingData();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: accountInfo } = useQuery({
    queryKey: ['live-account-info', metaApiAccountId],
    queryFn: () => metaApiAccountId ? mt5Api.getLiveAccountInfo(metaApiAccountId) : null,
    enabled: !!metaApiAccountId,
    refetchInterval: 3000, // 3s - AI trader needs fast updates
    staleTime: 2000,
  });

  const { data: positions } = useQuery({
    queryKey: ['positions', metaApiAccountId],
    queryFn: () => metaApiAccountId ? mt5Api.getPositions(metaApiAccountId) : [],
    enabled: !!metaApiAccountId,
    refetchInterval: 2000, // 2s - need to track positions for exits
    staleTime: 1500,
  });

  const { data: dailyLossData } = useQuery({
    queryKey: ['daily-loss', mt5AccountId],
    queryFn: () => mt5AccountId ? riskApi.getDailyLoss(mt5AccountId) : null,
    enabled: !!mt5AccountId,
    refetchInterval: 5000, // 5s - risk tracking
  });

  const { data: dailyPnLData } = useQuery({
    queryKey: ['daily-profit', mt5AccountId],
    queryFn: () => mt5AccountId ? riskApi.getDailyProfit(mt5AccountId) : null,
    enabled: !!mt5AccountId,
    refetchInterval: 5000, // 5s - P&L tracking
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
      
      const modeConfig = TRADING_MODES[activeMode];
      setAiDecision(`[${modeConfig.name}] EXECUTED: ${variables.type} ${variables.symbol}`);
      toast({
        title: `${modeConfig.name.toUpperCase()}: TRADE OPENED`,
        description: `${variables.type} ${variables.symbol} @ ${entryPrice?.toFixed(5)}`,
        className: modeConfig.bgColor,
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
    if (history.length < 10) return 'SIDEWAYS';
    
    const recent = history.slice(-10);
    const first = recent[0];
    const last = recent[recent.length - 1];
    const change = (last - first) / first;
    
    if (change > 0.0005) return 'UP';
    if (change < -0.0005) return 'DOWN';
    return 'SIDEWAYS';
  }, []);

  const checkMomentumConfirmation = useCallback((symbol: string, action: 'BUY' | 'SELL'): { confirmed: boolean; strength: number; reason: string } => {
    const history = priceHistoryRef.current.get(symbol) || [];
    if (history.length < 15) return { confirmed: true, strength: 50, reason: 'Building price history' };
    
    const recent5 = history.slice(-5);
    const recent15 = history.slice(-15);
    
    const roc5 = ((recent5[recent5.length - 1] - recent5[0]) / recent5[0]) * 100;
    const roc15 = ((recent15[recent15.length - 1] - recent15[0]) / recent15[0]) * 100;
    
    const calcEMA = (data: number[], period: number): number => {
      const alpha = 2 / (period + 1);
      return data.reduce((ema, price, i) => i === 0 ? price : alpha * price + (1 - alpha) * ema, data[0]);
    };
    
    const ema5 = calcEMA(recent5, 5);
    const ema15 = calcEMA(recent15, 15);
    
    const currentPrice = history[history.length - 1];
    const priceAboveEMA = currentPrice > ema15;
    const emaAlignment = ema5 > ema15;
    
    const spec = getSymbolSpec(symbol);
    const roc5Pips = (recent5[recent5.length - 1] - recent5[0]) / spec.pipSize;
    
    const momentumAligned = action === 'BUY' 
      ? (roc5Pips > -0.3)
      : (roc5Pips < 0.3);
    
    const emaConfirmed = action === 'BUY' 
      ? (priceAboveEMA || emaAlignment || roc5 > 0)
      : (!priceAboveEMA || !emaAlignment || roc5 < 0);
    
    const strength = Math.abs(roc5Pips) * 10 + (momentumAligned ? 30 : 0) + (emaConfirmed ? 20 : 0);
    
    if (!momentumAligned && Math.abs(roc5Pips) > 1) {
      return { confirmed: false, strength, reason: `Strong counter-momentum: ${roc5Pips.toFixed(1)}p` };
    }
    
    return { confirmed: true, strength, reason: `Momentum OK: ${roc5Pips.toFixed(1)}p` };
  }, [getSymbolSpec]);

  const checkPriceDisplacement = useCallback((symbol: string, action: 'BUY' | 'SELL'): { valid: boolean; displacement: number } => {
    const history = priceHistoryRef.current.get(symbol) || [];
    if (history.length < 3) return { valid: true, displacement: 0 };
    
    const spec = getSymbolSpec(symbol);
    const recent = history.slice(-3);
    const displacement = Math.abs(recent[recent.length - 1] - recent[0]);
    const displacementPips = displacement / spec.pipSize;
    
    const maxDisplacement = 20;
    
    const valid = displacementPips <= maxDisplacement;
    
    return { valid, displacement: displacementPips };
  }, [getSymbolSpec]);

  const getTotalPositionCount = useCallback((symbol: string): number => {
    const pendingCount = pendingTradesRef.current.has(symbol) ? 1 : 0;
    const positionCount = positions?.filter(p => p.symbol === symbol).length || 0;
    return pendingCount + positionCount;
  }, [positions]);

  const checkSpread = useCallback((symbol: string): boolean => {
    const price = prices.find(p => p.symbol === symbol);
    if (!price) return false;
    
    const spec = getSymbolSpec(symbol);
    const spread = price.ask - price.bid;
    const maxSpread = spec.minSpread * config.maxSpreadMultiplier;
    
    return spread <= maxSpread;
  }, [prices, getSymbolSpec, config]);

  const countSymbolPositions = useCallback((symbol: string): number => {
    const pendingCount = pendingTradesRef.current.has(symbol) ? 1 : 0;
    const positionCount = positions?.filter(p => p.symbol === symbol).length || 0;
    return pendingCount + positionCount;
  }, [positions]);

  const hasExistingPosition = useCallback((symbol: string): boolean => {
    const currentCount = countSymbolPositions(symbol);
    return currentCount >= config.maxPositionsPerSymbol;
  }, [countSymbolPositions, config]);

  const fetchRiskAnalysis = useCallback(async (symbol: string): Promise<RiskAnalysisData | null> => {
    if (!metaApiAccountId) return null;
    
    const cacheKey = `${symbol}-${activeMode}-${config.risk.atrMultiplier}`;
    const cached = riskAnalysisCache.get(cacheKey);
    if (cached) return cached;
    
    try {
      const analysis = await mt5Api.getRiskAnalysis(
        metaApiAccountId, 
        symbol, 
        config.risk.riskPercentPerTrade, 
        config.risk.rewardRatio
      );
      
      const data: RiskAnalysisData = {
        symbol,
        atr: analysis.atr,
        volatility: analysis.volatility,
        stopLossDistance: analysis.stopLossDistance * config.risk.atrMultiplier,
        takeProfitDistance: analysis.takeProfitDistance * config.risk.atrMultiplier,
      };
      
      setRiskAnalysisCache(prev => new Map(prev).set(cacheKey, data));
      return data;
    } catch (error) {
      console.error('Risk analysis fetch failed:', error);
      return null;
    }
  }, [metaApiAccountId, config.risk, riskAnalysisCache, activeMode]);

  const triggerRecoveryMode = useCallback((mode: TradingMode, lossAmount: number) => {
    const modeConfig = TRADING_MODES[mode];
    if (!modeConfig.recovery.enabled) return;

    setRecoveryState(prev => {
      const current = prev[mode];
      const newLosses = current.consecutiveLosses + 1;
      const newTotalLoss = current.totalLossToRecover + Math.abs(lossAmount);
      
      if (newTotalLoss > modeConfig.recovery.maxRecoveryLoss) {
        console.log(`[Recovery] ${modeConfig.name}: Max recovery loss reached ($${modeConfig.recovery.maxRecoveryLoss}). Resetting.`);
        return {
          ...prev,
          [mode]: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: Date.now() },
        };
      }
      
      const multiplier = Math.pow(modeConfig.recovery.lotMultiplier, Math.min(newLosses, modeConfig.recovery.maxRecoveryTrades));
      
      console.log(`[Recovery] ${modeConfig.name}: ACTIVATED - Losses: ${newLosses}, To recover: $${newTotalLoss.toFixed(2)}, Multiplier: ${multiplier.toFixed(2)}x`);
      
      return {
        ...prev,
        [mode]: {
          isActive: true,
          consecutiveLosses: newLosses,
          totalLossToRecover: newTotalLoss,
          recoveryTradesExecuted: current.recoveryTradesExecuted,
          currentMultiplier: multiplier,
          lastLossTime: Date.now(),
        },
      };
    });
  }, []);

  const resetRecoveryMode = useCallback((mode: TradingMode, profitAmount: number) => {
    const modeConfig = TRADING_MODES[mode];
    
    setRecoveryState(prev => {
      const current = prev[mode];
      if (!current.isActive) return prev;
      
      const remainingLoss = current.totalLossToRecover - profitAmount;
      
      if (remainingLoss <= 0) {
        console.log(`[Recovery] ${modeConfig.name}: RECOVERED! Total loss recovered: $${current.totalLossToRecover.toFixed(2)}`);
        return {
          ...prev,
          [mode]: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
        };
      }
      
      console.log(`[Recovery] ${modeConfig.name}: Partial recovery - Remaining: $${remainingLoss.toFixed(2)}`);
      return {
        ...prev,
        [mode]: {
          ...current,
          totalLossToRecover: remainingLoss,
          consecutiveLosses: 0,
          recoveryTradesExecuted: current.recoveryTradesExecuted + 1,
        },
      };
    });
  }, []);

  const calculatePositionSize = useCallback((
    symbol: string, 
    stopLossDistance: number,
    accountBalance: number,
    mode: TradingMode = activeMode
  ): number => {
    const modeConfig = TRADING_MODES[mode];
    const recovery = recoveryState[mode];
    
    let riskPercent = modeConfig.risk.riskPercentPerTrade;
    let multiplier = 1;
    
    if (recovery.isActive && modeConfig.recovery.enabled) {
      multiplier = recovery.currentMultiplier;
      console.log(`[Recovery Position] Applying ${multiplier.toFixed(2)}x multiplier for ${modeConfig.name}`);
    }
    
    const riskAmount = accountBalance * (riskPercent / 100) * multiplier;
    const spec = getSymbolSpec(symbol);
    
    const stopLossPips = stopLossDistance / spec.pipSize;
    
    const pipValuePerLot = spec.tickValue;
    const riskPerLot = stopLossPips * pipValuePerLot;
    
    let volume = riskAmount / riskPerLot;
    
    const minVolume = 0.01;
    const recoveryMaxVolume = recovery.isActive ? 0.20 : 0.10;
    const maxVolume = Math.min(recoveryMaxVolume, accountBalance / (spec.contractSize * 0.001));
    volume = Math.max(minVolume, Math.min(maxVolume, Math.round(volume * 100) / 100));
    
    console.log(`[Position Size] ${symbol}: Risk $${riskAmount.toFixed(2)} / SL ${stopLossPips.toFixed(1)} pips / PipValue $${pipValuePerLot} = ${volume} lots ${recovery.isActive ? `(Recovery ${multiplier.toFixed(2)}x)` : ''}`);
    
    return volume;
  }, [getSymbolSpec, activeMode, recoveryState]);

  const calculateTPSL = useCallback((
    symbol: string, 
    type: 'BUY' | 'SELL', 
    price: number,
    riskData?: RiskAnalysisData | null
  ) => {
    const spec = getSymbolSpec(symbol);
    
    let slDistance: number;
    let tpDistance: number;
    let dynamicTpInfo: { tpPips: number; tier: string } | null = null;
    
    if (config.risk.useATRStops && riskData) {
      const atrPips = riskData.atr / spec.pipSize;
      
      dynamicTpInfo = selectDynamicTpPips(atrPips, riskData.volatility, config.aggression);
      
      tpDistance = dynamicTpInfo.tpPips * spec.pipSize;
      slDistance = tpDistance / config.risk.rewardRatio;
      
      console.log(`[Dynamic TP] ${symbol} | Volatility: ${riskData.volatility} | ATR: ${atrPips.toFixed(1)} pips | Tier: ${dynamicTpInfo.tier} | TP: ${dynamicTpInfo.tpPips} pips | Mode: ${config.aggression}`);
    } else {
      tpDistance = config.takeProfitPips * spec.pipSize;
      slDistance = tpDistance / config.risk.rewardRatio;
    }
    
    const currentPrice = prices.find(p => p.symbol === symbol);
    const spreadCost = currentPrice ? (currentPrice.ask - currentPrice.bid) : spec.minSpread * spec.pipSize;
    const spreadPips = spreadCost / spec.pipSize;
    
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
    
    const effectiveRR = tpDistance / slDistance;
    if (effectiveRR < minRRRatio) {
      tpDistance = slDistance * minRRRatio;
    }
    
    const finalRR = tpDistance / slDistance;
    console.log(`[TP/SL] ${symbol} | SL: ${(slDistance / spec.pipSize).toFixed(1)}p | TP: ${(tpDistance / spec.pipSize).toFixed(1)}p | R:R: 1:${finalRR.toFixed(2)} | Spread: ${spreadPips.toFixed(1)}p`);

    if (type === 'BUY') {
      return {
        takeProfit: parseFloat((price + tpDistance).toFixed(spec.precision)),
        stopLoss: parseFloat((price - slDistance).toFixed(spec.precision)),
        slPips: slDistance / spec.pipSize,
        tpPips: tpDistance / spec.pipSize,
        tier: dynamicTpInfo?.tier || 'STATIC',
      };
    } else {
      return {
        takeProfit: parseFloat((price - tpDistance).toFixed(spec.precision)),
        stopLoss: parseFloat((price + slDistance).toFixed(spec.precision)),
        slPips: slDistance / spec.pipSize,
        tpPips: tpDistance / spec.pipSize,
        tier: dynamicTpInfo?.tier || 'STATIC',
      };
    }
  }, [getSymbolSpec, config]);

  const shouldEnterTrade = useCallback((symbol: string, action: 'BUY' | 'SELL', confidence: number): { canTrade: boolean; reason: string } => {
    const recovery = currentRecoveryRef.current;
    const isRecovering = recovery.isActive && config.recovery.enabled;
    
    if (!config.symbols.includes(symbol)) {
      return { canTrade: false, reason: `${symbol} not in ${config.name} symbol list` };
    }

    const totalPositions = getTotalPositionCount(symbol);
    const maxPositionsAllowed = isRecovering ? config.maxPositionsPerSymbol + 2 : config.maxPositionsPerSymbol;
    
    if (totalPositions >= maxPositionsAllowed) {
      return { canTrade: false, reason: `Max positions (${maxPositionsAllowed}) reached on ${symbol}` };
    }

    const minConfidenceRequired = isRecovering ? config.minConfidence - 5 : config.minConfidence;
    if (confidence < minConfidenceRequired) {
      return { canTrade: false, reason: `Confidence ${confidence.toFixed(1)}% < ${minConfidenceRequired}% required` };
    }

    if (!checkSpread(symbol)) {
      return { canTrade: false, reason: `Spread too wide on ${symbol}` };
    }

    const momentum = checkMomentumConfirmation(symbol, action);
    if (!momentum.confirmed) {
      return { canTrade: false, reason: `No momentum: ${momentum.reason}` };
    }

    const displacement = checkPriceDisplacement(symbol, action);
    if (!displacement.valid) {
      return { canTrade: false, reason: `Price move too large: ${displacement.displacement.toFixed(1)}p (max 20p)` };
    }

    const trend = analyzeTrend(symbol);
    if (!isRecovering && config.requireTrendConfirm && ((action === 'BUY' && trend === 'DOWN') || (action === 'SELL' && trend === 'UP'))) {
      return { canTrade: false, reason: `Signal against trend (${trend})` };
    }

    const normalCooldown = config.tradeIntervalMs;
    const recoveryCooldown = Math.min(config.tradeIntervalMs / 3, 10000);
    const timeSinceLastTrade = Date.now() - lastTradeTime;
    
    if (isRecovering) {
      if (timeSinceLastTrade < recoveryCooldown) {
        return { canTrade: false, reason: `Recovery cooldown: ${((recoveryCooldown - timeSinceLastTrade) / 1000).toFixed(0)}s` };
      }
    } else {
      if (timeSinceLastTrade < normalCooldown) {
        return { canTrade: false, reason: `Cooldown: ${((normalCooldown - timeSinceLastTrade) / 1000).toFixed(0)}s` };
      }
    }

    if (!accountInfo || accountInfo.freeMargin < 0.10) {
      return { canTrade: false, reason: 'Insufficient margin' };
    }

    if (dailyLossData?.isLocked) {
      return { canTrade: false, reason: `Daily loss limit reached ($${dailyLossData.currentLoss.toFixed(2)}/${dailyLossData.maxLoss.toFixed(2)})` };
    }

    const recoveryInfo = isRecovering ? ` | RECOVERY: ${recovery.currentMultiplier.toFixed(1)}x lot` : '';
    const momentumInfo = ` | MOM:${momentum.strength.toFixed(0)}`;
    return { canTrade: true, reason: `Risk: ${config.risk.riskPercentPerTrade}% | R:R 1:${config.risk.rewardRatio}${recoveryInfo}${momentumInfo}` };
  }, [getTotalPositionCount, checkSpread, analyzeTrend, checkMomentumConfirmation, checkPriceDisplacement, lastTradeTime, accountInfo, config, dailyLossData]);

  useEffect(() => {
    prices.forEach(price => {
      const history = priceHistoryRef.current.get(price.symbol) || [];
      const mid = (price.bid + price.ask) / 2;
      history.push(mid);
      if (history.length > 20) history.shift();
      priceHistoryRef.current.set(price.symbol, history);
    });
  }, [prices]);

  const findOrMapTradeMemory = useCallback((
    positionId: string, 
    symbol: string, 
    positionType: string,
    openPrice: number
  ): { key: string; memory: TradeMemory } | null => {
    const entries = Array.from(tradeMemoryRef.current.entries());
    
    for (let i = 0; i < entries.length; i++) {
      const [key, memory] = entries[i];
      if (memory.positionId === positionId) {
        return { key, memory };
      }
    }
    
    const isBuy = positionType.includes('BUY');
    const memoryType = isBuy ? 'BUY' : 'SELL';
    
    let bestMatch: { key: string; memory: TradeMemory; priceDiff: number } | null = null;
    
    for (let i = 0; i < entries.length; i++) {
      const [key, memory] = entries[i];
      if (memory.symbol === symbol && 
          memory.type === memoryType && 
          !memory.mapped && 
          memory.positionId === null) {
        const priceDiff = Math.abs(memory.entryPrice - openPrice);
        if (!bestMatch || priceDiff < bestMatch.priceDiff) {
          bestMatch = { key, memory, priceDiff };
        }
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
      const tradeData = findOrMapTradeMemory(
        position.id, 
        position.symbol, 
        position.type || 'BUY',
        position.openPrice || 0
      );
      const memory = tradeData?.memory;
      const memoryKey = tradeData?.key;
      
      const originMode = memory?.originMode || activeMode;
      const originConfig = TRADING_MODES[originMode];

      if (memory) {
        memory.peakProfit = Math.max(memory.peakProfit, profit);
      }

      if (profit >= originConfig.profitLockThreshold) {
        console.log(`AI [${originConfig.name}]: Taking profit on ${position.symbol}: +${profit.toFixed(4)}`);
        closingPositionsRef.current.add(position.id);
        setProfitsTaken(prev => prev + profit);
        setTradesWon(prev => prev + 1);
        setModeStats(prev => ({
          ...prev,
          [originMode]: { trades: prev[originMode].trades + 1, profit: prev[originMode].profit + profit }
        }));
        if (memoryKey) tradeMemoryRef.current.delete(memoryKey);
        
        resetRecoveryMode(originMode, profit);
        
        if (mt5AccountId) {
          riskApi.recordProfit(mt5AccountId, profit, true)
            .then(() => queryClient.invalidateQueries({ queryKey: ['daily-profit'] }))
            .catch(err => console.error('Failed to record profit:', err));
        }
        
        const recoveryInfo = recoveryState[originMode];
        toast({
          title: `${originConfig.name.toUpperCase()}: PROFIT SECURED${recoveryInfo.isActive ? ' (RECOVERY)' : ''}`,
          description: `+$${profit.toFixed(4)} on ${position.symbol}${recoveryInfo.isActive ? ` | Recovering $${recoveryInfo.totalLossToRecover.toFixed(2)}` : ''}`,
          className: originConfig.bgColor,
        });
        
        closePositionMutation.mutate(position.id);
        setTimeout(() => closingPositionsRef.current.delete(position.id), 3000);
        return;
      }

      if (profit < originConfig.maxLossThreshold) {
        console.log(`AI [${originConfig.name}]: Emergency exit on ${position.symbol}: ${profit.toFixed(4)}`);
        closingPositionsRef.current.add(position.id);
        setTradesLost(prev => prev + 1);
        setDailyLoss(prev => prev + Math.abs(profit));
        setModeStats(prev => ({
          ...prev,
          [originMode]: { trades: prev[originMode].trades + 1, profit: prev[originMode].profit + profit }
        }));
        if (memoryKey) tradeMemoryRef.current.delete(memoryKey);
        
        triggerRecoveryMode(originMode, profit);
        
        if (mt5AccountId) {
          riskApi.recordLoss(mt5AccountId, Math.abs(profit))
            .then(() => queryClient.invalidateQueries({ queryKey: ['daily-loss'] }))
            .catch(err => console.error('Failed to record loss:', err));
          riskApi.recordProfit(mt5AccountId, 0, false)
            .then(() => queryClient.invalidateQueries({ queryKey: ['daily-profit'] }))
            .catch(err => console.error('Failed to record loss trade:', err));
        }
        
        const recoveryInfo = recoveryState[originMode];
        toast({
          title: `${originConfig.name.toUpperCase()}: LOSS - RECOVERY ACTIVATED`,
          description: `${profit.toFixed(4)} on ${position.symbol} | Recovery ${recoveryInfo.currentMultiplier.toFixed(1)}x`,
          variant: "destructive",
        });
        
        closePositionMutation.mutate(position.id);
        setTimeout(() => closingPositionsRef.current.delete(position.id), 3000);
        return;
      }

      if (memory && memory.peakProfit > originConfig.profitLockThreshold && profit < memory.peakProfit * originConfig.trailingStopPercent) {
        console.log(`AI [${originConfig.name}]: Trailing stop triggered on ${position.symbol}`);
        closingPositionsRef.current.add(position.id);
        
        if (profit < 0) {
          triggerRecoveryMode(originMode, profit);
        } else {
          resetRecoveryMode(originMode, profit);
        }
        
        if (mt5AccountId) {
          if (profit < 0) {
            riskApi.recordLoss(mt5AccountId, Math.abs(profit))
              .then(() => queryClient.invalidateQueries({ queryKey: ['daily-loss'] }))
              .catch(err => console.error('Failed to record loss:', err));
            riskApi.recordProfit(mt5AccountId, 0, false)
              .then(() => queryClient.invalidateQueries({ queryKey: ['daily-profit'] }))
              .catch(err => console.error('Failed to record loss trade:', err));
          } else {
            riskApi.recordProfit(mt5AccountId, profit, true)
              .then(() => queryClient.invalidateQueries({ queryKey: ['daily-profit'] }))
              .catch(err => console.error('Failed to record profit:', err));
          }
        }
        setProfitsTaken(prev => prev + Math.max(0, profit));
        if (profit >= 0) setTradesWon(prev => prev + 1);
        else setTradesLost(prev => prev + 1);
        setModeStats(prev => ({
          ...prev,
          [originMode]: { trades: prev[originMode].trades + 1, profit: prev[originMode].profit + profit }
        }));
        if (memoryKey) tradeMemoryRef.current.delete(memoryKey);
        
        const recoveryInfo = recoveryState[originMode];
        toast({
          title: `${originConfig.name.toUpperCase()}: TRAILING STOP${profit < 0 && recoveryInfo.isActive ? ' - RECOVERY' : ''}`,
          description: `${profit >= 0 ? '+' : ''}$${profit.toFixed(4)} on ${position.symbol}${profit < 0 && recoveryInfo.isActive ? ` | ${recoveryInfo.currentMultiplier.toFixed(1)}x` : ''}`,
          className: profit >= 0 ? originConfig.bgColor : "",
          variant: profit < 0 ? "destructive" : "default",
        });
        
        closePositionMutation.mutate(position.id);
        setTimeout(() => closingPositionsRef.current.delete(position.id), 3000);
      }
    });

    const totalProfit = positions.reduce((sum, p) => sum + (p.profit || 0), 0);
    setCurrentProfit(totalProfit);
  }, [isEnabled, metaApiAccountId, positions, closePositionMutation, toast, activeMode, findOrMapTradeMemory, triggerRecoveryMode, resetRecoveryMode, recoveryState]);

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
      setAiStatus(`[${config.name}] Scanning for patterns...`);
      return;
    }

    if (!config.symbols.includes(latestSignal.symbol)) {
      setAiStatus(`[${config.name}] Monitoring ${config.symbols.join(', ')}...`);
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
    
    const executeWithRiskManagement = async () => {
      const riskData = await fetchRiskAnalysis(latestSignal.symbol);
      
      const { takeProfit, stopLoss, slPips, tpPips } = calculateTPSL(
        latestSignal.symbol, 
        latestSignal.action, 
        entryPrice,
        riskData
      );
      
      const spec = getSymbolSpec(latestSignal.symbol);
      const slDistance = Math.abs(entryPrice - stopLoss);
      const volume = calculatePositionSize(latestSignal.symbol, slDistance, accountInfo?.balance || balance);
      
      const volatilityLabel = riskData?.volatility || 'N/A';
      setAiDecision(`ENTERING: ${latestSignal.action} ${latestSignal.symbol} @ ${entryPrice.toFixed(5)} | SL:${slPips?.toFixed(0)}p TP:${tpPips?.toFixed(0)}p Vol:${volatilityLabel}`);
      
      console.log(`[Trade Execution] ${latestSignal.action} ${latestSignal.symbol}`);
      console.log(`  Risk: ${config.risk.riskPercentPerTrade}% of $${(accountInfo?.balance || balance).toFixed(2)}`);
      console.log(`  R:R Ratio: 1:${config.risk.rewardRatio}`);
      console.log(`  SL: ${slPips?.toFixed(1)} pips, TP: ${tpPips?.toFixed(1)} pips`);
      console.log(`  Volume: ${volume} lots`);
      console.log(`  Volatility: ${volatilityLabel}`);
      
      executeTradeMutation.mutate({
        symbol: latestSignal.symbol,
        type: latestSignal.action,
        volume,
        stopLoss,
        takeProfit,
      });
    };
    
    executeWithRiskManagement();

  }, [signals, isEnabled, mt5AccountId, metaApiAccountId, isConnected, lastSignalKey, prices, shouldEnterTrade, calculateTPSL, executeTradeMutation, fetchRiskAnalysis, calculatePositionSize, getSymbolSpec, accountInfo, balance, config.risk]);

  const canEnable = metaApiAccountId && mt5AccountId && balance > 0 && isConnected;
  const winRate = tradesExecuted > 0 ? ((tradesWon / tradesExecuted) * 100).toFixed(1) : '100.0';

  return (
    <Card className="glass-panel" data-testid="auto-trader">
      <CardHeader className="pb-2 border-b border-border">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2 text-foreground">
            <Brain className="h-4 w-4" />
            AI TRADING SYSTEM
          </CardTitle>
          <div className="flex items-center gap-2">
            {isEnabled ? (
              <Badge className="bg-primary/20 text-primary border border-primary/30 animate-pulse">
                {config.icon}
                <span className="ml-1">ACTIVE</span>
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground border-border">
                STANDBY
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-4 space-y-4">
        {!canEnable && (
          <div className="flex items-center gap-2 p-2 rounded bg-muted border border-border text-muted-foreground text-xs">
            <AlertTriangle className="h-4 w-4" />
            <span>Connect MT5 account to enable AI trading</span>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center gap-2 mb-2">
            <Crown className="h-3 w-3 text-muted-foreground" />
            <span className="text-[10px] text-muted-foreground uppercase">Select Trading Mode</span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {(Object.keys(TRADING_MODES) as TradingMode[]).map((mode) => {
              const modeConfig = TRADING_MODES[mode];
              const stats = modeStats[mode];
              return (
                <button
                  key={mode}
                  onClick={() => !isEnabled && setActiveMode(mode)}
                  disabled={isEnabled}
                  className={`relative p-2 rounded-lg border transition-all duration-300 ${
                    activeMode === mode
                      ? `${modeConfig.bgColor} border-2`
                      : 'bg-muted border-border hover:border-muted-foreground'
                  } ${isEnabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                  data-testid={`mode-${mode}`}
                >
                  <div className={`flex flex-col items-center gap-1 ${modeConfig.color}`}>
                    {modeConfig.icon}
                    <span className="text-[8px] font-medium truncate w-full text-center">
                      {modeConfig.name.split(' ')[0]}
                    </span>
                  </div>
                  {activeMode === mode && (
                    <div className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-primary animate-pulse" />
                  )}
                </button>
              );
            })}
          </div>
          <div className={`p-2 rounded-lg ${config.bgColor} border`}>
            <div className="flex items-center gap-2 mb-1">
              <span className={`${config.color}`}>{config.icon}</span>
              <span className={`text-xs font-bold ${config.color}`}>{config.name}</span>
            </div>
            <p className="text-[10px] text-muted-foreground">{config.description}</p>
            <div className="grid grid-cols-4 gap-2 mt-2 text-[9px]">
              <div>
                <span className="text-muted-foreground">Risk:</span>
                <span className="text-foreground ml-1">{config.risk.riskPercentPerTrade}%</span>
              </div>
              <div>
                <span className="text-muted-foreground">R:R:</span>
                <span className="text-primary ml-1">1:{config.risk.rewardRatio}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Conf:</span>
                <span className="text-foreground ml-1">{config.minConfidence}%</span>
              </div>
              <div>
                <span className="text-muted-foreground">ATR:</span>
                <span className={`ml-1 ${config.risk.useATRStops ? 'text-primary' : 'text-muted-foreground'}`}>
                  {config.risk.useATRStops ? 'ON' : 'OFF'}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-1 text-[9px]">
              <div>
                <span className="text-muted-foreground">Max Daily Loss:</span>
                <span className="text-destructive ml-1">{config.risk.maxDailyLossPercent}%</span>
              </div>
              <div>
                <span className="text-muted-foreground">Min R:R:</span>
                <span className="text-foreground ml-1">{config.risk.minRiskRewardRatio}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Symbols:</span>
                <span className="text-foreground ml-1">{config.symbols.length}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="p-2 rounded bg-muted border border-accent/20">
          <div className="flex items-center gap-2 mb-1">
            <Eye className="h-3 w-3 text-accent" />
            <span className="text-[10px] text-muted-foreground">AI STATUS</span>
          </div>
          <p className="text-xs text-foreground font-mono">{aiStatus}</p>
          {aiDecision && (
            <p className={`text-[10px] font-mono mt-1 ${aiDecision.includes('EXECUTED') || aiDecision.includes('ENTERING') ? 'text-primary' : aiDecision.includes('SKIP') ? 'text-yellow-500' : 'text-muted-foreground'}`}>
              {aiDecision}
            </p>
          )}
        </div>

        {currentRecovery.isActive && (
          <div className="p-2 rounded bg-orange-500/10 border border-orange-500/30 animate-pulse">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <Target className="h-3 w-3 text-orange-500" />
                <span className="text-[10px] font-bold text-orange-500">RECOVERY MODE ACTIVE</span>
              </div>
              <Badge variant="outline" className="text-[9px] text-orange-500 border-orange-500/50">
                {currentRecovery.currentMultiplier.toFixed(1)}x LOT
              </Badge>
            </div>
            <div className="grid grid-cols-3 gap-2 text-[9px] mt-1">
              <div>
                <span className="text-muted-foreground">To Recover:</span>
                <span className="text-orange-400 ml-1 font-mono">${currentRecovery.totalLossToRecover.toFixed(2)}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Losses:</span>
                <span className="text-destructive ml-1 font-mono">{currentRecovery.consecutiveLosses}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Max Trades:</span>
                <span className="text-foreground ml-1 font-mono">{config.recovery.maxRecoveryTrades}</span>
              </div>
            </div>
            <p className="text-[8px] text-muted-foreground mt-1">
              Increased lot size to recover losses faster. Max loss: ${config.recovery.maxRecoveryLoss.toFixed(2)}
            </p>
          </div>
        )}

        <div className={`flex items-center justify-between p-3 rounded ${config.bgColor} border`}>
          <div className="flex items-center gap-2">
            {isEnabled ? (
              <Activity className={`h-5 w-5 ${config.color} animate-pulse`} />
            ) : (
              <Bot className="h-5 w-5 text-muted-foreground" />
            )}
            <div>
              <p className={`text-sm font-medium ${config.color}`}>{config.name.toUpperCase()}</p>
              <p className="text-xs text-muted-foreground">
                {config.requireTrendConfirm ? 'Trend-Confirmed' : 'Fast-Entry'} | {config.maxPositionsPerSymbol} pos/symbol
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

        <div className="grid grid-cols-4 gap-2 text-center mb-2">
          <div className="p-2 rounded bg-muted border border-border">
            <p className="text-[10px] text-muted-foreground">Trades</p>
            <p className="text-lg font-bold font-mono text-foreground">{tradesExecuted}</p>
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
            <p className="text-lg font-bold font-mono text-accent">{dailyPnLData?.winRate?.toFixed(1) || winRate}%</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2 rounded bg-primary/10 border border-primary/20">
            <p className="text-[10px] text-muted-foreground">Day Profit</p>
            <p className="text-sm font-bold font-mono text-primary">
              +${(dailyPnLData?.totalProfit || 0).toFixed(2)}
            </p>
          </div>
          <div className="p-2 rounded bg-yellow-500/10 border border-yellow-500/20">
            <p className="text-[10px] text-muted-foreground">Day Loss</p>
            <p className={`text-sm font-bold font-mono ${dailyLossData?.lossPercent && dailyLossData.lossPercent > config.risk.maxDailyLossPercent * 0.8 ? 'text-destructive' : 'text-yellow-500'}`}>
              -${(dailyLossData?.currentLoss || 0).toFixed(2)}
            </p>
            {dailyLossData?.isLocked && (
              <p className="text-[8px] text-destructive animate-pulse">LOCKED</p>
            )}
          </div>
          <div className={`p-2 rounded border ${(dailyPnLData?.netPnL || 0) >= 0 ? 'bg-primary/20 border-primary/30' : 'bg-destructive/20 border-destructive/30'}`}>
            <p className="text-[10px] text-muted-foreground">Net P&L</p>
            <p className={`text-sm font-bold font-mono ${(dailyPnLData?.netPnL || 0) >= 0 ? 'text-primary' : 'text-destructive'}`}>
              {(dailyPnLData?.netPnL || 0) >= 0 ? '+' : ''}${(dailyPnLData?.netPnL || 0).toFixed(2)}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between p-3 rounded bg-primary/10 border border-primary/30">
          <div className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-primary" />
            <span className="text-sm text-foreground">Total Profits</span>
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
              <div key={pos.id} className="flex items-center justify-between py-1 border-t border-border">
                <div className="flex items-center gap-2">
                  {pos.type === 'POSITION_TYPE_BUY' ? (
                    <TrendingUp className="h-3 w-3 text-primary" />
                  ) : (
                    <TrendingDown className="h-3 w-3 text-destructive" />
                  )}
                  <span className="text-xs text-foreground">{pos.symbol}</span>
                </div>
                <span className={`text-xs font-mono ${(pos.profit || 0) >= 0 ? 'text-primary' : 'text-destructive'}`}>
                  {(pos.profit || 0) >= 0 ? '+' : ''}{(pos.profit || 0).toFixed(2)}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-border">
              <span className="text-xs text-muted-foreground">Floating P/L</span>
              <span className={`text-sm font-bold font-mono ${currentProfit >= 0 ? 'text-primary' : 'text-destructive'}`}>
                {currentProfit >= 0 ? '+' : ''}{currentProfit.toFixed(2)}
              </span>
            </div>
          </div>
        )}

        <div className="space-y-2 pt-2 border-t border-border">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Target className="h-3 w-3" />
            <span>Active Pairs: {config.symbols.join(', ')}</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Shield className="h-3 w-3" />
            <span>Min Confidence: {config.minConfidence}% | TP: {config.takeProfitPips} pips | Max Loss: ${Math.abs(config.maxLossThreshold).toFixed(3)}</span>
          </div>
          <div className={`flex items-center gap-2 text-xs ${config.color}`}>
            <Brain className="h-3 w-3" />
            <span>{config.name} - {config.description}</span>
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
                <span className="text-xs font-medium text-foreground">{patterns[0].pattern}</span>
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
