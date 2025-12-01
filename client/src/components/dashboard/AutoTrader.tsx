import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Bot, TrendingUp, TrendingDown, AlertTriangle, Zap, Target, Shield, Activity, DollarSign, Brain, Eye, Flame, Crosshair, Gauge, Crown, Sparkles, Lock, Layers, BarChart3, Radar, Minimize2, Maximize2, ChevronDown, ChevronUp } from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { tradeApi, mt5Api, riskApi } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useTradingData } from "@/hooks/useTradingData";
import { useForexMarket } from "@/contexts/MarketContext";

// ============ PROFESSIONAL EA STRATEGY KNOWLEDGE ============
// Smart Money Concepts (SMC) - Institutional Trading Logic
interface SMCAnalysis {
  orderBlocks: { type: 'BULLISH' | 'BEARISH'; price: number; strength: number }[];
  fairValueGaps: { type: 'BULLISH' | 'BEARISH'; high: number; low: number }[];
  liquidityPools: { above: number[]; below: number[] };
  marketStructure: 'BULLISH_BOS' | 'BEARISH_BOS' | 'BULLISH_CHOCH' | 'BEARISH_CHOCH' | 'RANGING';
  premiumDiscount: 'PREMIUM' | 'DISCOUNT' | 'EQUILIBRIUM';
  score: number;
}

// ICT (Inner Circle Trader) Concepts
interface ICTAnalysis {
  asianSessionHigh: number;
  asianSessionLow: number;
  londonSweep: boolean;
  nySweep: boolean;
  pdArrays: { type: string; price: number }[];
  killZone: 'ASIAN' | 'LONDON' | 'NY' | 'DEAD';
  optimalTradeEntry: boolean;
  score: number;
}

// Wyckoff Method Analysis
interface WyckoffAnalysis {
  phase: 'ACCUMULATION' | 'MARKUP' | 'DISTRIBUTION' | 'MARKDOWN' | 'RANGING';
  volumeConfirmation: boolean;
  springTest: boolean;
  upthrust: boolean;
  compositeMan: 'BUYING' | 'SELLING' | 'NEUTRAL';
  score: number;
}

// Elliott Wave Structure
interface ElliottWaveAnalysis {
  currentWave: 1 | 2 | 3 | 4 | 5 | 'A' | 'B' | 'C';
  waveDirection: 'IMPULSE' | 'CORRECTIVE';
  fibConfluence: number[];
  targetPrice: number;
  invalidationLevel: number;
  score: number;
}

// Multi-Layer Trade Validation System
interface TradeValidation {
  layer1_MarketRegime: { passed: boolean; reason: string; score: number };
  layer2_SMC: { passed: boolean; reason: string; score: number };
  layer3_ICT: { passed: boolean; reason: string; score: number };
  layer4_Confluence: { passed: boolean; reason: string; score: number };
  layer5_RiskReward: { passed: boolean; reason: string; score: number };
  layer6_Timing: { passed: boolean; reason: string; score: number };
  layer7_Flaw: { passed: boolean; flaws: string[]; score: number };
  totalScore: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';
  shouldTrade: boolean;
}

// Flaw Detection System
interface FlawDetection {
  hasFlaws: boolean;
  flaws: {
    type: 'STRUCTURE' | 'MOMENTUM' | 'VOLUME' | 'TIMING' | 'RISK' | 'CONFLUENCE';
    severity: 'CRITICAL' | 'WARNING' | 'MINOR';
    description: string;
  }[];
  riskScore: number;
  recommendation: 'AVOID' | 'REDUCE_SIZE' | 'PROCEED' | 'OPTIMAL';
}

// Advanced Recovery System with Hedging
interface AdvancedRecoveryState {
  mode: 'NORMAL' | 'RECOVERY' | 'HEDGING' | 'GRID';
  hedgePositions: { symbol: string; type: 'BUY' | 'SELL'; volume: number }[];
  gridLevels: number[];
  totalExposure: number;
  maxDrawdownReached: number;
  equityCurveSlope: number;
  isProtected: boolean;
}

import { type TradeMarker } from "./TradingChart";

interface AutoTraderProps {
  metaApiAccountId: string | null;
  mt5AccountId: string | null;
  balance: number;
  onTradeMarkersChange?: (markers: TradeMarker[]) => void;
  isMinimized?: boolean;
  onMinimizeChange?: (minimized: boolean) => void;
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

type TradingMode = 'ultimate' | 'quantum' | 'trend' | 'pattern' | 'momentum' | 'guardian' | 'buysell';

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
// FOREX/CFD ONLY - No cryptocurrency trading
const MAJOR_FOREX = ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'AUDUSD', 'USDCAD', 'NZDUSD'];
const CROSS_PAIRS = ['EURGBP', 'EURJPY', 'GBPJPY', 'AUDJPY', 'EURAUD', 'EURCHF', 'GBPCHF', 'CADJPY', 'CHFJPY', 'NZDJPY', 'AUDCAD', 'AUDNZD', 'GBPAUD', 'GBPCAD', 'GBPNZD', 'EURCAD', 'EURNZD', 'AUDCHF', 'CADCHF', 'NZDCAD', 'NZDCHF'];
const METALS = ['XAUUSD', 'XAGUSD'];

const ALL_FOREX = [...MAJOR_FOREX, ...CROSS_PAIRS, ...METALS];
const ALL_SYMBOLS = ALL_FOREX; // Forex/CFD only - crypto removed

const TRADING_MODES: Record<TradingMode, ModeConfig> = {
  ultimate: {
    name: "ULTIMATE AI",
    icon: <Sparkles className="w-4 h-4" />,
    color: "text-yellow-400",
    bgColor: "bg-gradient-to-r from-yellow-500/20 via-amber-500/20 to-orange-500/20 border-yellow-500/50",
    description: "World's Best Traders EA: SMC + ICT + Wyckoff + Elliott Wave + 7-Layer Validation",
    minConfidence: 94,
    maxSpreadMultiplier: 2.0,
    tradeIntervalMs: 15000,
    takeProfitPips: 5,
    maxPositionsPerSymbol: 2,
    profitLockThreshold: 0.20,
    maxLossThreshold: -0.75,
    trailingStopPercent: 0.50,
    requireTrendConfirm: false,
    symbols: ALL_SYMBOLS,
    aggression: 'aggressive' as const,
    risk: {
      riskPercentPerTrade: 1.5,
      rewardRatio: 2.5,
      useATRStops: true,
      atrMultiplier: 1.0,
      maxDailyLossPercent: 3,
      minRiskRewardRatio: 2.0,
    },
    recovery: {
      enabled: true,
      maxRecoveryTrades: 7,
      lotMultiplier: 1.3,
      cooldownMs: 8000,
      maxRecoveryLoss: 15.0,
    },
  },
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
  buysell: {
    name: "Buy Sell Method",
    icon: <Layers className="w-4 h-4" />,
    color: "text-cyan-400",
    bgColor: "bg-gradient-to-r from-cyan-500/20 via-blue-500/20 to-purple-500/20 border-cyan-500/50",
    description: "Super Smart TP: ATR-based targets, partial profit taking, adaptive trailing stops, momentum detection",
    minConfidence: 90,
    maxSpreadMultiplier: 2.5,
    tradeIntervalMs: 8000,
    takeProfitPips: 3,
    maxPositionsPerSymbol: 8,
    profitLockThreshold: 0.15,
    maxLossThreshold: -3.00,
    trailingStopPercent: 0.30,
    requireTrendConfirm: false,
    symbols: ALL_SYMBOLS,
    aggression: 'aggressive' as const,
    risk: {
      riskPercentPerTrade: 0.5,
      rewardRatio: 1.5,
      useATRStops: true,
      atrMultiplier: 0.8,
      maxDailyLossPercent: 8,
      minRiskRewardRatio: 1.0,
    },
    recovery: {
      enabled: true,
      maxRecoveryTrades: 10,
      lotMultiplier: 1.2,
      cooldownMs: 5000,
      maxRecoveryLoss: 25.0,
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

export function AutoTrader({ metaApiAccountId, mt5AccountId, balance, onTradeMarkersChange, isMinimized: externalMinimized, onMinimizeChange }: AutoTraderProps) {
  const { aiEnabled: isEnabled, setAiEnabled: setIsEnabled } = useForexMarket();
  const [activeMode, setActiveMode] = useState<TradingMode>('ultimate');
  const [internalMinimized, setInternalMinimized] = useState(false);
  
  const isMinimized = externalMinimized !== undefined ? externalMinimized : internalMinimized;
  const toggleMinimize = () => {
    const newState = !isMinimized;
    if (onMinimizeChange) {
      onMinimizeChange(newState);
    } else {
      setInternalMinimized(newState);
    }
  };
  const [tradesExecuted, setTradesExecuted] = useState(0);
  const [tradeMarkers, setTradeMarkers] = useState<TradeMarker[]>([]);
  const [tradesWon, setTradesWon] = useState(0);
  const [tradesLost, setTradesLost] = useState(0);
  const [lastTradeTime, setLastTradeTime] = useState<number>(0);
  const [lastSignalKey, setLastSignalKey] = useState<string | null>(null);
  const [currentProfit, setCurrentProfit] = useState(0);
  const [profitsTaken, setProfitsTaken] = useState(0);
  const [aiStatus, setAiStatus] = useState<string>("Analyzing market...");
  const [aiDecision, setAiDecision] = useState<string | null>(null);
  const [dailyLoss, setDailyLoss] = useState(0);
  const [modeStats, setModeStats] = useState<Record<TradingMode, { trades: number; profit: number }>>({
    ultimate: { trades: 0, profit: 0 },
    quantum: { trades: 0, profit: 0 },
    trend: { trades: 0, profit: 0 },
    pattern: { trades: 0, profit: 0 },
    momentum: { trades: 0, profit: 0 },
    guardian: { trades: 0, profit: 0 },
    buysell: { trades: 0, profit: 0 },
  });
  const [xauusdMode, setXauusdMode] = useState(false);
  
  const toggleXauusdMode = async (enabled: boolean) => {
    try {
      const response = await fetch('/api/ai-scanner/xauusd-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled })
      });
      const data = await response.json();
      if (data.success) {
        setXauusdMode(enabled);
        console.log('[AutoTrader] XAUUSD Mode:', enabled ? 'ON - Gold Only' : 'OFF - All Symbols');
      }
    } catch (error) {
      console.error('[AutoTrader] Failed to toggle XAUUSD mode:', error);
    }
  };

  // ============ TAB VISIBILITY HANDLING - KEEP TRADING WHEN TAB SWITCHES ============
  const isEnabledRef = useRef(isEnabled);
  const activeModeRef = useRef(activeMode);
  const isTabHiddenRef = useRef(false);
  
  useEffect(() => {
    isEnabledRef.current = isEnabled;
  }, [isEnabled]);
  
  useEffect(() => {
    activeModeRef.current = activeMode;
  }, [activeMode]);
  
  useEffect(() => {
    const handleVisibilityChange = () => {
      const isHidden = document.hidden;
      isTabHiddenRef.current = isHidden;
      
      if (isHidden) {
        console.log('[AutoTrader] Tab hidden - Trading continues in background');
      } else {
        console.log('[AutoTrader] Tab visible - Trading system active');
      }
    };
    
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);
  
  // ============ BACKGROUND KEEPALIVE - PREVENT BROWSER THROTTLING ============
  const lastActivityRef = useRef(Date.now());
  const tradingActivityRef = useRef<{ scanning: boolean; lastScan: number; scansPerformed: number }>({
    scanning: false,
    lastScan: 0,
    scansPerformed: 0,
  });
  const backgroundScanTrigger = useRef(0);
  const [forceScanCounter, setForceScanCounter] = useState(0);
  
  useEffect(() => {
    if (!isEnabled) return;
    
    // Keepalive heartbeat - runs every 5 seconds even in background tabs
    // Also triggers data refetches and trading scans
    const keepaliveInterval = setInterval(() => {
      lastActivityRef.current = Date.now();
      tradingActivityRef.current.scansPerformed += 1;
      backgroundScanTrigger.current += 1;
      
      // Force a state update to trigger React re-render and trading logic
      // This ensures trading continues even when tab is in background
      setForceScanCounter(prev => prev + 1);
      
      // Log activity every 30 seconds to confirm system is running
      if (tradingActivityRef.current.scansPerformed % 6 === 0) {
        console.log(`[AutoTrader Keepalive] Active | Mode: ${activeModeRef.current} | Scans: ${tradingActivityRef.current.scansPerformed} | Tab hidden: ${isTabHiddenRef.current}`);
      }
    }, 5000);
    
    return () => clearInterval(keepaliveInterval);
  }, [isEnabled]);

  const [recoveryState, setRecoveryState] = useState<Record<TradingMode, RecoveryState>>({
    ultimate: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    quantum: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    trend: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    pattern: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    momentum: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    guardian: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    buysell: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
  });

  // ============ BUY SELL METHOD - GRID TRADING STATE ============
  interface GridLevel {
    price: number;
    type: 'BUY' | 'SELL';
    positionId: string | null;
    status: 'PENDING' | 'ACTIVE' | 'CLOSED';
    profit: number;
    volume: number;
    entryTime: number;
  }

  interface GridState {
    symbol: string;
    gridLevels: GridLevel[];
    basePrice: number;
    gridSpacing: number;
    totalProfit: number;
    averageEntryPrice: number;
    isActive: boolean;
    lastGridUpdate: number;
  }

  const [gridStates, setGridStates] = useState<Map<string, GridState>>(new Map());
  const [buySellStats, setBuySellStats] = useState({
    totalGridTrades: 0,
    successfulRecoveries: 0,
    averageRecoveryTime: 0,
    maxDrawdown: 0,
    profitFactor: 0,
    gridsClosed: 0,
    smartTpHits: 0,
    partialProfits: 0,
    trailingStopSaves: 0,
  });
  
  const gridStateRef = useRef<Map<string, GridState>>(new Map());

  // ============ SUPER SMART TAKE PROFIT ENGINE ============
  interface SmartTPLevel {
    percentage: number;
    closeRatio: number;
    trailing: boolean;
    trailingDistance: number;
  }

  interface SmartTPState {
    symbol: string;
    positionId: string;
    entryPrice: number;
    entryTime: number;
    type: 'BUY' | 'SELL';
    volume: number;
    currentVolume: number;
    atrValue: number;
    volatilityTier: 'LOW' | 'MEDIUM' | 'HIGH' | 'EXTREME';
    marketRegime: 'TRENDING' | 'RANGING' | 'VOLATILE' | 'QUIET';
    tpLevels: SmartTPLevel[];
    levelsHit: number[];
    peakProfit: number;
    peakPrice: number;
    trailingActive: boolean;
    trailingPrice: number;
    momentumScore: number;
    lastUpdate: number;
  }

  const [smartTPStates, setSmartTPStates] = useState<Map<string, SmartTPState>>(new Map());
  const smartTPRef = useRef<Map<string, SmartTPState>>(new Map());

  // ULTIMATE AI - Professional EA Knowledge State
  const [ultimateAnalysis, setUltimateAnalysis] = useState<{
    smc: SMCAnalysis | null;
    ict: ICTAnalysis | null;
    wyckoff: WyckoffAnalysis | null;
    elliott: ElliottWaveAnalysis | null;
    validation: TradeValidation | null;
    flawDetection: FlawDetection | null;
  }>({
    smc: null,
    ict: null,
    wyckoff: null,
    elliott: null,
    validation: null,
    flawDetection: null,
  });

  const [ultimateStats, setUltimateStats] = useState({
    totalAnalyzed: 0,
    flawsDetected: 0,
    flawsAvoided: 0,
    perfectTrades: 0,
    recoveredLosses: 0,
    consecutiveWins: 0,
    maxConsecutiveWins: 0,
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
    refetchInterval: 30000, // 30s - reduced for rate limits
    staleTime: 25000,
  });

  const { data: positionsData } = useQuery({
    queryKey: ['positions', metaApiAccountId],
    queryFn: () => metaApiAccountId ? mt5Api.getPositions(metaApiAccountId) : { positions: [] },
    enabled: !!metaApiAccountId,
    refetchInterval: 20000, // 20s - reduced for rate limits
    staleTime: 15000,
  });
  
  const positions = positionsData?.positions || [];

  const { data: dailyLossData } = useQuery({
    queryKey: ['daily-loss', mt5AccountId],
    queryFn: () => mt5AccountId ? riskApi.getDailyLoss(mt5AccountId) : null,
    enabled: !!mt5AccountId,
    refetchInterval: 60000, // 60s - risk tracking
  });

  const { data: dailyPnLData } = useQuery({
    queryKey: ['daily-profit', mt5AccountId],
    queryFn: () => mt5AccountId ? riskApi.getDailyProfit(mt5AccountId) : null,
    enabled: !!mt5AccountId,
    refetchInterval: 60000, // 60s - P&L tracking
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
      const tradeTime = Date.now();
      
      const tradeId = `pending-${variables.symbol}-${tradeTime}`;
      tradeMemoryRef.current.set(tradeId, {
        symbol: variables.symbol,
        type: variables.type,
        entryPrice: entryPrice || 0,
        entryTime: tradeTime,
        positionId: null,
        peakProfit: 0,
        originMode: activeMode,
        mapped: false,
      });
      
      // Add trade marker for chart visualization
      const newMarker: TradeMarker = {
        type: variables.type,
        price: entryPrice || 0,
        time: tradeTime,
        symbol: variables.symbol,
        status: 'ENTRY',
      };
      setTradeMarkers(prev => [...prev.slice(-50), newMarker]); // Keep last 50 markers
      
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

  // ============ ULTIMATE AI - PROFESSIONAL EA STRATEGY ENGINES ============

  // Smart Money Concepts (SMC) Analysis Engine
  const analyzeSMC = useCallback((symbol: string, priceHistory: number[]): SMCAnalysis => {
    if (priceHistory.length < 20) {
      return { orderBlocks: [], fairValueGaps: [], liquidityPools: { above: [], below: [] }, marketStructure: 'RANGING', premiumDiscount: 'EQUILIBRIUM', score: 0 };
    }

    const current = priceHistory[priceHistory.length - 1];
    const highest = Math.max(...priceHistory.slice(-20));
    const lowest = Math.min(...priceHistory.slice(-20));
    const range = highest - lowest;
    const midpoint = lowest + range / 2;

    // Detect Order Blocks (areas where smart money placed orders)
    const orderBlocks: SMCAnalysis['orderBlocks'] = [];
    for (let i = 3; i < priceHistory.length - 1; i++) {
      const prev2 = priceHistory[i - 2];
      const prev1 = priceHistory[i - 1];
      const curr = priceHistory[i];
      const next = priceHistory[i + 1];
      
      // Bullish Order Block: strong rejection from lows
      if (prev1 < prev2 && curr > prev1 && next > curr) {
        orderBlocks.push({ type: 'BULLISH', price: prev1, strength: Math.abs(curr - prev1) / range * 100 });
      }
      // Bearish Order Block: strong rejection from highs
      if (prev1 > prev2 && curr < prev1 && next < curr) {
        orderBlocks.push({ type: 'BEARISH', price: prev1, strength: Math.abs(prev1 - curr) / range * 100 });
      }
    }

    // Detect Fair Value Gaps (imbalances)
    const fairValueGaps: SMCAnalysis['fairValueGaps'] = [];
    for (let i = 2; i < priceHistory.length; i++) {
      const candle1High = Math.max(priceHistory[i - 2], priceHistory[i - 1]);
      const candle3Low = Math.min(priceHistory[i], priceHistory[i - 1]);
      if (candle3Low > candle1High) {
        fairValueGaps.push({ type: 'BULLISH', high: candle3Low, low: candle1High });
      }
      const candle1Low = Math.min(priceHistory[i - 2], priceHistory[i - 1]);
      const candle3High = Math.max(priceHistory[i], priceHistory[i - 1]);
      if (candle1Low > candle3High) {
        fairValueGaps.push({ type: 'BEARISH', high: candle1Low, low: candle3High });
      }
    }

    // Identify Liquidity Pools (stop loss clusters)
    const liquidityAbove = priceHistory.filter(p => p > current * 1.001).slice(-5);
    const liquidityBelow = priceHistory.filter(p => p < current * 0.999).slice(-5);

    // Determine Market Structure (BOS = Break of Structure, CHOCH = Change of Character)
    const recent5 = priceHistory.slice(-5);
    const recent10 = priceHistory.slice(-10);
    const shortTrend = recent5[recent5.length - 1] - recent5[0];
    const longTrend = recent10[recent10.length - 1] - recent10[0];
    
    let marketStructure: SMCAnalysis['marketStructure'] = 'RANGING';
    if (shortTrend > 0 && longTrend > 0) marketStructure = 'BULLISH_BOS';
    else if (shortTrend < 0 && longTrend < 0) marketStructure = 'BEARISH_BOS';
    else if (shortTrend > 0 && longTrend < 0) marketStructure = 'BULLISH_CHOCH';
    else if (shortTrend < 0 && longTrend > 0) marketStructure = 'BEARISH_CHOCH';

    // Premium/Discount Zone
    let premiumDiscount: SMCAnalysis['premiumDiscount'] = 'EQUILIBRIUM';
    if (current > midpoint + range * 0.2) premiumDiscount = 'PREMIUM';
    else if (current < midpoint - range * 0.2) premiumDiscount = 'DISCOUNT';

    // Calculate SMC Score (0-100)
    let score = 50;
    if (orderBlocks.length > 0) score += 15;
    if (fairValueGaps.length > 0) score += 10;
    if (marketStructure.includes('BOS')) score += 15;
    if (marketStructure.includes('CHOCH')) score += 10;

    return { orderBlocks, fairValueGaps, liquidityPools: { above: liquidityAbove, below: liquidityBelow }, marketStructure, premiumDiscount, score: Math.min(100, score) };
  }, []);

  // ICT (Inner Circle Trader) Analysis Engine
  const analyzeICT = useCallback((symbol: string, priceHistory: number[]): ICTAnalysis => {
    if (priceHistory.length < 10) {
      return { asianSessionHigh: 0, asianSessionLow: 0, londonSweep: false, nySweep: false, pdArrays: [], killZone: 'DEAD', optimalTradeEntry: false, score: 0 };
    }

    const now = new Date();
    const hour = now.getUTCHours();
    
    // Identify Kill Zones (optimal trading times)
    let killZone: ICTAnalysis['killZone'] = 'DEAD';
    if (hour >= 0 && hour < 8) killZone = 'ASIAN';
    else if (hour >= 8 && hour < 12) killZone = 'LONDON';
    else if (hour >= 13 && hour < 17) killZone = 'NY';

    // Simulate Asian session high/low from price history
    const asianPrices = priceHistory.slice(0, Math.floor(priceHistory.length / 3));
    const asianSessionHigh = Math.max(...asianPrices);
    const asianSessionLow = Math.min(...asianPrices);

    const current = priceHistory[priceHistory.length - 1];
    
    // Detect Liquidity Sweeps (price taking out stops then reversing)
    const londonSweep = current < asianSessionLow && priceHistory[priceHistory.length - 2] > asianSessionLow;
    const nySweep = current > asianSessionHigh && priceHistory[priceHistory.length - 2] < asianSessionHigh;

    // PD Arrays (Premium/Discount Arrays - key reversal zones)
    const range = asianSessionHigh - asianSessionLow;
    const pdArrays = [
      { type: 'OTE_BUY', price: asianSessionLow + range * 0.62 },  // 62% Fib - Optimal Trade Entry
      { type: 'OTE_SELL', price: asianSessionHigh - range * 0.62 },
      { type: 'EQ', price: (asianSessionHigh + asianSessionLow) / 2 }, // Equilibrium
    ];

    // Optimal Trade Entry check
    const inOTEZone = (current >= asianSessionLow + range * 0.5 && current <= asianSessionLow + range * 0.79);
    const optimalTradeEntry = inOTEZone && (killZone === 'LONDON' || killZone === 'NY');

    // ICT Score
    let score = 40;
    if (killZone !== 'DEAD') score += 20;
    if (londonSweep || nySweep) score += 25;
    if (optimalTradeEntry) score += 15;

    return { asianSessionHigh, asianSessionLow, londonSweep, nySweep, pdArrays, killZone, optimalTradeEntry, score: Math.min(100, score) };
  }, []);

  // Wyckoff Method Analysis Engine
  const analyzeWyckoff = useCallback((symbol: string, priceHistory: number[]): WyckoffAnalysis => {
    if (priceHistory.length < 15) {
      return { phase: 'RANGING', volumeConfirmation: false, springTest: false, upthrust: false, compositeMan: 'NEUTRAL', score: 0 };
    }

    const current = priceHistory[priceHistory.length - 1];
    const highest = Math.max(...priceHistory);
    const lowest = Math.min(...priceHistory);
    const range = highest - lowest;

    // Detect Wyckoff Phases
    const first5Avg = priceHistory.slice(0, 5).reduce((a, b) => a + b, 0) / 5;
    const last5Avg = priceHistory.slice(-5).reduce((a, b) => a + b, 0) / 5;
    const middle5Avg = priceHistory.slice(5, 10).reduce((a, b) => a + b, 0) / 5;

    let phase: WyckoffAnalysis['phase'] = 'RANGING';
    if (last5Avg > middle5Avg && middle5Avg > first5Avg) phase = 'MARKUP';
    else if (last5Avg < middle5Avg && middle5Avg < first5Avg) phase = 'MARKDOWN';
    else if (last5Avg > first5Avg && Math.abs(middle5Avg - first5Avg) < range * 0.1) phase = 'ACCUMULATION';
    else if (last5Avg < first5Avg && Math.abs(middle5Avg - highest) < range * 0.1) phase = 'DISTRIBUTION';

    // Spring Test (false breakdown below support that quickly reverses)
    const recentLow = Math.min(...priceHistory.slice(-5));
    const priorLow = Math.min(...priceHistory.slice(-10, -5));
    const springTest = recentLow < priorLow && current > priorLow;

    // Upthrust (false breakout above resistance that quickly reverses)
    const recentHigh = Math.max(...priceHistory.slice(-5));
    const priorHigh = Math.max(...priceHistory.slice(-10, -5));
    const upthrust = recentHigh > priorHigh && current < priorHigh;

    // Composite Man Direction (institutional intent)
    let compositeMan: WyckoffAnalysis['compositeMan'] = 'NEUTRAL';
    if (phase === 'ACCUMULATION' || phase === 'MARKUP') compositeMan = 'BUYING';
    else if (phase === 'DISTRIBUTION' || phase === 'MARKDOWN') compositeMan = 'SELLING';

    // Volume confirmation (simulated - would use real volume if available)
    const volumeConfirmation = (phase === 'MARKUP' && current > middle5Avg) || (phase === 'MARKDOWN' && current < middle5Avg);

    // Wyckoff Score
    let score = 35;
    if (phase !== 'RANGING') score += 20;
    if (springTest) score += 25;
    if (upthrust) score += 10;
    if (volumeConfirmation) score += 10;

    return { phase, volumeConfirmation, springTest, upthrust, compositeMan, score: Math.min(100, score) };
  }, []);

  // Elliott Wave Analysis Engine
  const analyzeElliottWave = useCallback((symbol: string, priceHistory: number[]): ElliottWaveAnalysis => {
    if (priceHistory.length < 10) {
      return { currentWave: 1, waveDirection: 'IMPULSE', fibConfluence: [], targetPrice: 0, invalidationLevel: 0, score: 0 };
    }

    const current = priceHistory[priceHistory.length - 1];
    const highest = Math.max(...priceHistory);
    const lowest = Math.min(...priceHistory);
    const range = highest - lowest;

    // Count waves by detecting swing highs and lows
    let swings: { price: number; type: 'HIGH' | 'LOW' }[] = [];
    for (let i = 2; i < priceHistory.length - 2; i++) {
      const isHigh = priceHistory[i] > priceHistory[i - 1] && priceHistory[i] > priceHistory[i - 2] && 
                     priceHistory[i] > priceHistory[i + 1] && priceHistory[i] > priceHistory[i + 2];
      const isLow = priceHistory[i] < priceHistory[i - 1] && priceHistory[i] < priceHistory[i - 2] && 
                    priceHistory[i] < priceHistory[i + 1] && priceHistory[i] < priceHistory[i + 2];
      if (isHigh) swings.push({ price: priceHistory[i], type: 'HIGH' });
      if (isLow) swings.push({ price: priceHistory[i], type: 'LOW' });
    }

    // Determine current wave based on swing count (simplified)
    const waveCount = swings.length % 8;
    let currentWave: ElliottWaveAnalysis['currentWave'] = 1;
    if (waveCount <= 1) currentWave = 1;
    else if (waveCount === 2) currentWave = 2;
    else if (waveCount === 3) currentWave = 3;
    else if (waveCount === 4) currentWave = 4;
    else if (waveCount === 5) currentWave = 5;
    else if (waveCount === 6) currentWave = 'A';
    else if (waveCount === 7) currentWave = 'B';
    else currentWave = 'C';

    const isImpulse = typeof currentWave === 'number';
    const waveDirection: ElliottWaveAnalysis['waveDirection'] = isImpulse ? 'IMPULSE' : 'CORRECTIVE';

    // Fibonacci levels for targets
    const fibConfluence = [
      lowest + range * 0.236,  // 23.6%
      lowest + range * 0.382,  // 38.2%
      lowest + range * 0.5,    // 50%
      lowest + range * 0.618,  // 61.8% - Golden Ratio
      lowest + range * 0.786,  // 78.6%
      lowest + range * 1.0,    // 100%
      lowest + range * 1.618,  // 161.8% Extension
    ];

    // Target price based on current wave
    let targetPrice = current;
    let invalidationLevel = lowest;
    if (currentWave === 3 || currentWave === 'C') {
      targetPrice = lowest + range * 1.618; // Wave 3 targets 161.8%
      invalidationLevel = lowest;
    } else if (currentWave === 5) {
      targetPrice = lowest + range * 2.0; // Wave 5 targets 200%
      invalidationLevel = lowest + range * 0.382;
    }

    // Elliott Wave Score
    let score = 30;
    if (currentWave === 3) score += 35; // Wave 3 is the most powerful
    if (currentWave === 5) score += 20;
    if (waveDirection === 'IMPULSE') score += 15;
    if (fibConfluence.some(f => Math.abs(current - f) < range * 0.02)) score += 10;

    return { currentWave, waveDirection, fibConfluence, targetPrice, invalidationLevel, score: Math.min(100, score) };
  }, []);

  // 7-Layer Trade Validation System
  const performMultiLayerValidation = useCallback((
    symbol: string,
    action: 'BUY' | 'SELL',
    confidence: number,
    priceHistory: number[]
  ): TradeValidation => {
    const smc = analyzeSMC(symbol, priceHistory);
    const ict = analyzeICT(symbol, priceHistory);
    const wyckoff = analyzeWyckoff(symbol, priceHistory);
    const elliott = analyzeElliottWave(symbol, priceHistory);

    // Layer 1: Market Regime
    const layer1 = {
      passed: smc.marketStructure !== 'RANGING' || wyckoff.phase !== 'RANGING',
      reason: smc.marketStructure !== 'RANGING' ? `Structure: ${smc.marketStructure}` : 'Market ranging',
      score: smc.marketStructure !== 'RANGING' ? 15 : 5,
    };

    // Layer 2: SMC Validation
    const smcAligned = (action === 'BUY' && (smc.marketStructure.includes('BULLISH') || smc.premiumDiscount === 'DISCOUNT')) ||
                       (action === 'SELL' && (smc.marketStructure.includes('BEARISH') || smc.premiumDiscount === 'PREMIUM'));
    const layer2 = {
      passed: smcAligned,
      reason: smcAligned ? `SMC aligned (${smc.premiumDiscount})` : 'SMC conflict',
      score: smcAligned ? 20 : 5,
    };

    // Layer 3: ICT Validation
    const ictAligned = ict.killZone !== 'DEAD' && 
                       ((action === 'BUY' && (ict.londonSweep || ict.optimalTradeEntry)) ||
                        (action === 'SELL' && (ict.nySweep || ict.optimalTradeEntry)));
    const layer3 = {
      passed: ict.killZone !== 'DEAD',
      reason: ict.killZone !== 'DEAD' ? `Kill Zone: ${ict.killZone}` : 'Dead zone',
      score: ictAligned ? 20 : (ict.killZone !== 'DEAD' ? 10 : 2),
    };

    // Layer 4: Confluence Check
    const confluenceCount = [smc.score > 60, ict.score > 60, wyckoff.score > 50, elliott.score > 50].filter(Boolean).length;
    const layer4 = {
      passed: confluenceCount >= 2,
      reason: `${confluenceCount}/4 strategies aligned`,
      score: confluenceCount * 10,
    };

    // Layer 5: Risk/Reward Validation
    const spec = getSymbolSpec(symbol);
    const current = priceHistory[priceHistory.length - 1];
    const potentialReward = Math.abs(elliott.targetPrice - current) / spec.pipSize;
    const potentialRisk = Math.abs(current - elliott.invalidationLevel) / spec.pipSize;
    const rrRatio = potentialReward / Math.max(potentialRisk, 1);
    const layer5 = {
      passed: rrRatio >= 2.0,
      reason: `R:R ${rrRatio.toFixed(1)}:1`,
      score: rrRatio >= 3 ? 15 : (rrRatio >= 2 ? 10 : 5),
    };

    // Layer 6: Timing
    const now = new Date();
    const isOptimalTime = ict.killZone === 'LONDON' || ict.killZone === 'NY';
    const isFriday = now.getUTCDay() === 5;
    const isMonday = now.getUTCDay() === 1;
    const layer6 = {
      passed: isOptimalTime && !isFriday,
      reason: isOptimalTime ? `Optimal: ${ict.killZone}` : 'Suboptimal timing',
      score: isOptimalTime && !isFriday && !isMonday ? 10 : 5,
    };

    // Layer 7: Flaw Detection
    const flaws: string[] = [];
    if (confidence < 95) flaws.push('Low confidence');
    if (smc.premiumDiscount === 'PREMIUM' && action === 'BUY') flaws.push('Buying in premium');
    if (smc.premiumDiscount === 'DISCOUNT' && action === 'SELL') flaws.push('Selling in discount');
    if (wyckoff.upthrust && action === 'BUY') flaws.push('Upthrust detected');
    if (wyckoff.springTest && action === 'SELL') flaws.push('Spring test detected');
    if (ict.killZone === 'DEAD') flaws.push('Dead zone trading');
    if (isFriday && now.getUTCHours() > 15) flaws.push('Friday close risk');
    
    const layer7 = {
      passed: flaws.length === 0,
      flaws,
      score: Math.max(0, 10 - flaws.length * 3),
    };

    // Calculate total score and grade
    const totalScore = layer1.score + layer2.score + layer3.score + layer4.score + layer5.score + layer6.score + layer7.score;
    
    let grade: TradeValidation['grade'] = 'F';
    if (totalScore >= 90) grade = 'A+';
    else if (totalScore >= 80) grade = 'A';
    else if (totalScore >= 70) grade = 'B';
    else if (totalScore >= 60) grade = 'C';
    else if (totalScore >= 50) grade = 'D';

    const shouldTrade = grade === 'A+' || grade === 'A' || grade === 'B';

    // Update ultimate analysis state
    setUltimateAnalysis({ smc, ict, wyckoff, elliott, validation: null, flawDetection: null });

    return {
      layer1_MarketRegime: layer1,
      layer2_SMC: layer2,
      layer3_ICT: layer3,
      layer4_Confluence: layer4,
      layer5_RiskReward: layer5,
      layer6_Timing: layer6,
      layer7_Flaw: layer7,
      totalScore,
      grade,
      shouldTrade,
    };
  }, [analyzeSMC, analyzeICT, analyzeWyckoff, analyzeElliottWave, getSymbolSpec]);

  // Flaw Detection and Risk Assessment
  const detectFlaws = useCallback((symbol: string, action: 'BUY' | 'SELL', priceHistory: number[]): FlawDetection => {
    const flaws: FlawDetection['flaws'] = [];
    const spec = getSymbolSpec(symbol);
    
    if (priceHistory.length < 10) {
      return { hasFlaws: true, flaws: [{ type: 'STRUCTURE', severity: 'CRITICAL', description: 'Insufficient price data' }], riskScore: 100, recommendation: 'AVOID' };
    }

    const current = priceHistory[priceHistory.length - 1];
    const highest = Math.max(...priceHistory.slice(-20));
    const lowest = Math.min(...priceHistory.slice(-20));
    const range = highest - lowest;

    // Structure Flaws
    if (range < spec.pipSize * 10) {
      flaws.push({ type: 'STRUCTURE', severity: 'WARNING', description: 'Very tight range - low volatility' });
    }

    // Momentum Flaws
    const momentum5 = priceHistory[priceHistory.length - 1] - priceHistory[priceHistory.length - 6];
    const momentum10 = priceHistory[priceHistory.length - 1] - priceHistory[priceHistory.length - 11];
    if ((action === 'BUY' && momentum5 < 0 && momentum10 < 0) || (action === 'SELL' && momentum5 > 0 && momentum10 > 0)) {
      flaws.push({ type: 'MOMENTUM', severity: 'WARNING', description: 'Trading against strong momentum' });
    }

    // Timing Flaws
    const now = new Date();
    const hour = now.getUTCHours();
    const day = now.getUTCDay();
    if (day === 0 || day === 6) {
      flaws.push({ type: 'TIMING', severity: 'CRITICAL', description: 'Weekend market - low liquidity' });
    }
    if (hour >= 21 || hour <= 5) {
      flaws.push({ type: 'TIMING', severity: 'MINOR', description: 'Low liquidity hours' });
    }

    // Risk Flaws
    if (action === 'BUY' && current > highest - range * 0.1) {
      flaws.push({ type: 'RISK', severity: 'WARNING', description: 'Buying near resistance/high' });
    }
    if (action === 'SELL' && current < lowest + range * 0.1) {
      flaws.push({ type: 'RISK', severity: 'WARNING', description: 'Selling near support/low' });
    }

    // Calculate risk score
    let riskScore = 0;
    flaws.forEach(f => {
      if (f.severity === 'CRITICAL') riskScore += 40;
      else if (f.severity === 'WARNING') riskScore += 20;
      else riskScore += 10;
    });

    let recommendation: FlawDetection['recommendation'] = 'OPTIMAL';
    if (riskScore >= 60) recommendation = 'AVOID';
    else if (riskScore >= 40) recommendation = 'REDUCE_SIZE';
    else if (riskScore > 0) recommendation = 'PROCEED';

    // Track flaw detection stats
    if (flaws.length > 0) {
      setUltimateStats(prev => ({
        ...prev,
        totalAnalyzed: prev.totalAnalyzed + 1,
        flawsDetected: prev.flawsDetected + flaws.length,
      }));
    }

    return { hasFlaws: flaws.length > 0, flaws, riskScore, recommendation };
  }, [getSymbolSpec]);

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
    const positionCount = Array.isArray(positions) ? positions.filter(p => p.symbol === symbol).length : 0;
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
    const positionCount = Array.isArray(positions) ? positions.filter(p => p.symbol === symbol).length : 0;
    return pendingCount + positionCount;
  }, [positions]);

  const hasExistingPosition = useCallback((symbol: string): boolean => {
    const currentCount = countSymbolPositions(symbol);
    return currentCount >= config.maxPositionsPerSymbol;
  }, [countSymbolPositions, config]);

  const riskAnalysisCacheRef = useRef<Map<string, RiskAnalysisData>>(new Map());
  
  const fetchRiskAnalysis = useCallback(async (symbol: string): Promise<RiskAnalysisData | null> => {
    if (!metaApiAccountId) return null;
    
    const cacheKey = `${symbol}-${activeMode}-${config.risk.atrMultiplier}`;
    const cached = riskAnalysisCacheRef.current.get(cacheKey);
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
      
      riskAnalysisCacheRef.current.set(cacheKey, data);
      return data;
    } catch (error) {
      console.error('Risk analysis fetch failed:', error);
      return null;
    }
  }, [metaApiAccountId, config.risk, activeMode]);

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

  // ============ BUY SELL METHOD - GRID TRADING ENGINE ============
  const initializeGrid = useCallback((symbol: string, currentPrice: number, direction: 'BUY' | 'SELL'): GridState => {
    const spec = getSymbolSpec(symbol);
    const gridSpacing = spec.pipSize * 5; // 5 pips between grid levels
    const levels: GridLevel[] = [];
    
    // Create 4 levels in the direction + 2 counter levels for hedging
    for (let i = 0; i < 4; i++) {
      const levelPrice = direction === 'BUY' 
        ? currentPrice - (gridSpacing * (i + 1)) 
        : currentPrice + (gridSpacing * (i + 1));
      
      levels.push({
        price: parseFloat(levelPrice.toFixed(spec.precision)),
        type: direction,
        positionId: null,
        status: 'PENDING',
        profit: 0,
        volume: 0.01 * (1 + i * 0.2), // Increase volume on lower levels (DCA)
        entryTime: 0,
      });
    }
    
    // Add 2 counter-trend levels for hedging
    for (let i = 0; i < 2; i++) {
      const hedgePrice = direction === 'BUY'
        ? currentPrice + (gridSpacing * (i + 1) * 2)
        : currentPrice - (gridSpacing * (i + 1) * 2);
      
      levels.push({
        price: parseFloat(hedgePrice.toFixed(spec.precision)),
        type: direction === 'BUY' ? 'SELL' : 'BUY',
        positionId: null,
        status: 'PENDING',
        profit: 0,
        volume: 0.01,
        entryTime: 0,
      });
    }
    
    console.log(`[BUY SELL METHOD] Initialized grid for ${symbol} @ ${currentPrice} - ${levels.length} levels`);
    
    return {
      symbol,
      gridLevels: levels,
      basePrice: currentPrice,
      gridSpacing,
      totalProfit: 0,
      averageEntryPrice: currentPrice,
      isActive: true,
      lastGridUpdate: Date.now(),
    };
  }, [getSymbolSpec]);

  const calculateAverageEntry = useCallback((gridLevels: GridLevel[]): { avgPrice: number; totalVolume: number } => {
    const activePositions = gridLevels.filter(l => l.status === 'ACTIVE' && l.positionId);
    if (activePositions.length === 0) return { avgPrice: 0, totalVolume: 0 };
    
    let totalCost = 0;
    let totalVolume = 0;
    
    for (const pos of activePositions) {
      totalCost += pos.price * pos.volume;
      totalVolume += pos.volume;
    }
    
    return {
      avgPrice: totalVolume > 0 ? totalCost / totalVolume : 0,
      totalVolume,
    };
  }, []);

  const analyzeGridRecovery = useCallback((
    symbol: string, 
    gridState: GridState, 
    currentPrice: number
  ): { 
    shouldCloseAll: boolean; 
    shouldAddPosition: boolean; 
    recoveryTarget: number;
    unrealizedPnL: number;
    flawDetected: boolean;
    flawReason: string;
  } => {
    const spec = getSymbolSpec(symbol);
    const activePositions = gridState.gridLevels.filter(l => l.status === 'ACTIVE');
    
    if (activePositions.length === 0) {
      return { shouldCloseAll: false, shouldAddPosition: false, recoveryTarget: 0, unrealizedPnL: 0, flawDetected: false, flawReason: '' };
    }
    
    // Calculate total unrealized P&L
    let unrealizedPnL = 0;
    for (const pos of activePositions) {
      const priceDiff = pos.type === 'BUY' 
        ? currentPrice - pos.price 
        : pos.price - currentPrice;
      const pnl = priceDiff * pos.volume * spec.contractSize;
      unrealizedPnL += pnl;
    }
    
    const { avgPrice, totalVolume } = calculateAverageEntry(gridState.gridLevels);
    
    // Recovery target: Average entry + small profit
    const profitTarget = spec.pipSize * 2; // 2 pips profit
    const isBuyGrid = activePositions[0].type === 'BUY';
    const recoveryTarget = isBuyGrid ? avgPrice + profitTarget : avgPrice - profitTarget;
    
    // Close all if:
    // 1. Price reached recovery target (profit)
    // 2. We have profit across all positions
    const hitRecoveryTarget = isBuyGrid 
      ? currentPrice >= recoveryTarget 
      : currentPrice <= recoveryTarget;
    
    // Flaw Protection: Detect dangerous market conditions
    let flawDetected = false;
    let flawReason = '';
    
    // Flaw 1: Too much drawdown (more than 10% of balance on grid)
    const maxDrawdown = balance * 0.10;
    if (unrealizedPnL < -maxDrawdown) {
      flawDetected = true;
      flawReason = `Excessive drawdown: $${Math.abs(unrealizedPnL).toFixed(2)}`;
    }
    
    // Flaw 2: Price moved too far from base (grid no longer viable)
    const maxDeviation = spec.pipSize * 50; // 50 pips max
    const deviation = Math.abs(currentPrice - gridState.basePrice);
    if (deviation > maxDeviation) {
      flawDetected = true;
      flawReason = `Price deviated ${(deviation / spec.pipSize).toFixed(0)} pips from grid base`;
    }
    
    // Flaw 3: Too many active positions with all negative
    if (activePositions.length >= 4 && activePositions.every(p => {
      const pnl = p.type === 'BUY' ? currentPrice - p.price : p.price - currentPrice;
      return pnl < 0;
    })) {
      flawDetected = true;
      flawReason = 'All grid positions in drawdown - trend against us';
    }
    
    // Should add position if price hit a pending grid level
    const pendingLevels = gridState.gridLevels.filter(l => l.status === 'PENDING');
    const shouldAddPosition = pendingLevels.some(level => {
      const priceDiff = Math.abs(currentPrice - level.price);
      return priceDiff < spec.pipSize * 0.5; // Within 0.5 pips of level
    });
    
    return {
      shouldCloseAll: hitRecoveryTarget && unrealizedPnL > 0,
      shouldAddPosition: !flawDetected && shouldAddPosition,
      recoveryTarget,
      unrealizedPnL,
      flawDetected,
      flawReason,
    };
  }, [getSymbolSpec, calculateAverageEntry, balance]);

  const executeGridTrade = useCallback(async (
    symbol: string,
    level: GridLevel,
    gridState: GridState
  ) => {
    if (!metaApiAccountId || !mt5AccountId || level.status !== 'PENDING') return null;
    
    const spec = getSymbolSpec(symbol);
    const price = prices.find(p => p.symbol === symbol);
    if (!price) return null;
    
    const entryPrice = level.type === 'BUY' ? price.ask : price.bid;
    
    // SMART TP: Calculate ATR-based TP dynamically (Smart TP monitoring handles actual exits)
    const priceHistory = priceHistoryRef.current.get(symbol) || [];
    let estimatedATR = spec.pipSize * 5; // Default 5 pips ATR
    
    if (priceHistory.length >= 14) {
      const recent = priceHistory.slice(-14);
      const ranges = recent.slice(1).map((p, i) => Math.abs(p - recent[i]));
      estimatedATR = ranges.reduce((a, b) => a + b, 0) / ranges.length * 5;
    }
    
    const atrPips = estimatedATR / spec.pipSize;
    
    // ATR-based Smart TP levels: 0.8x, 1.2x, 1.8x ATR
    // Use first level (0.8x ATR) for initial TP - Smart TP monitoring handles dynamic exits
    const smartTpPips = Math.max(config.takeProfitPips, atrPips * 0.8);
    const tpDistance = spec.pipSize * smartTpPips;
    const slDistance = spec.pipSize * 30; // Wide SL - grid manages risk, Smart TP handles profits
    
    const takeProfit = level.type === 'BUY'
      ? parseFloat((entryPrice + tpDistance).toFixed(spec.precision))
      : parseFloat((entryPrice - tpDistance).toFixed(spec.precision));
    
    const stopLoss = level.type === 'BUY'
      ? parseFloat((entryPrice - slDistance).toFixed(spec.precision))
      : parseFloat((entryPrice + slDistance).toFixed(spec.precision));
    
    console.log(`[SMART TP] ${symbol} ${level.type} | ATR: ${atrPips.toFixed(1)}p | TP1: ${smartTpPips.toFixed(1)}p (0.8x ATR)`);
    console.log(`[BUY SELL METHOD] Executing grid ${level.type} ${symbol} @ ${entryPrice} | Vol: ${level.volume}`);
    
    try {
      await executeTradeMutation.mutateAsync({
        symbol,
        type: level.type,
        volume: level.volume,
        stopLoss,
        takeProfit,
      });
      
      setBuySellStats(prev => ({
        ...prev,
        totalGridTrades: prev.totalGridTrades + 1,
      }));
      
      return {
        ...level,
        positionId: 'pending-grid',
        status: 'ACTIVE' as const,
        entryTime: Date.now(),
      };
    } catch (error) {
      console.error(`[BUY SELL METHOD] Grid trade failed:`, error);
      return null;
    }
  }, [metaApiAccountId, mt5AccountId, prices, getSymbolSpec, config, executeTradeMutation]);

  const closeGridPositions = useCallback(async (symbol: string, gridState: GridState) => {
    if (!metaApiAccountId) return;
    
    const activePositions = gridState.gridLevels.filter(l => l.status === 'ACTIVE' && l.positionId);
    
    for (const level of activePositions) {
      const matchingPosition = positions.find(p => 
        p.symbol === symbol && 
        Math.abs(p.openPrice - level.price) < getSymbolSpec(symbol).pipSize * 2
      );
      
      if (matchingPosition) {
        try {
          await closePositionMutation.mutateAsync(matchingPosition.id);
          console.log(`[BUY SELL METHOD] Closed grid position ${matchingPosition.id}`);
        } catch (error) {
          console.error(`[BUY SELL METHOD] Failed to close position:`, error);
        }
      }
    }
    
    setBuySellStats(prev => ({
      ...prev,
      gridsClosed: prev.gridsClosed + 1,
      successfulRecoveries: prev.successfulRecoveries + 1,
    }));
    
    // Remove grid state after closing
    setGridStates(prev => {
      const newMap = new Map(prev);
      newMap.delete(symbol);
      return newMap;
    });
    
    toast({
      title: "BUY SELL METHOD: GRID CLOSED",
      description: `${symbol} grid recovered and closed profitably!`,
      className: "bg-gradient-to-r from-cyan-500/20 to-blue-500/20 border-cyan-500/50",
    });
  }, [metaApiAccountId, positions, getSymbolSpec, closePositionMutation, toast]);

  // ============ SUPER SMART TAKE PROFIT - CORE FUNCTIONS ============
  
  const calculateSmartTPLevels = useCallback((
    symbol: string,
    atrValue: number,
    volatilityTier: 'LOW' | 'MEDIUM' | 'HIGH' | 'EXTREME',
    marketRegime: 'TRENDING' | 'RANGING' | 'VOLATILE' | 'QUIET'
  ): SmartTPLevel[] => {
    const spec = getSymbolSpec(symbol);
    const atrPips = atrValue / spec.pipSize;
    
    // Base TP multipliers adjusted by market conditions
    let baseMultiplier = 1.0;
    if (marketRegime === 'TRENDING') baseMultiplier = 1.5; // Hold longer in trends
    if (marketRegime === 'RANGING') baseMultiplier = 0.7; // Quick exits in ranges
    if (marketRegime === 'VOLATILE') baseMultiplier = 0.8; // Faster exits in volatility
    if (marketRegime === 'QUIET') baseMultiplier = 1.2; // Normal exits
    
    // Volatility adjustment
    let volMultiplier = 1.0;
    if (volatilityTier === 'LOW') volMultiplier = 1.3;
    if (volatilityTier === 'MEDIUM') volMultiplier = 1.0;
    if (volatilityTier === 'HIGH') volMultiplier = 0.7;
    if (volatilityTier === 'EXTREME') volMultiplier = 0.5;
    
    const combinedMultiplier = baseMultiplier * volMultiplier;
    
    // Smart TP Levels - Scale out for consistent profits
    const levels: SmartTPLevel[] = [
      {
        percentage: Math.max(0.3, 0.5 * combinedMultiplier) * atrPips, // TP1: 30-50% ATR
        closeRatio: 0.40, // Close 40% at first target
        trailing: false,
        trailingDistance: 0,
      },
      {
        percentage: Math.max(0.6, 0.8 * combinedMultiplier) * atrPips, // TP2: 60-80% ATR  
        closeRatio: 0.35, // Close 35% at second target
        trailing: true,
        trailingDistance: 0.3 * atrPips, // Trail 30% ATR behind
      },
      {
        percentage: Math.max(1.0, 1.2 * combinedMultiplier) * atrPips, // TP3: 100-120% ATR
        closeRatio: 0.25, // Close remaining 25%
        trailing: true, 
        trailingDistance: 0.5 * atrPips, // Tighter trail at end
      },
    ];
    
    console.log(`[SMART TP] ${symbol} | ATR: ${atrPips.toFixed(1)}p | Regime: ${marketRegime} | Vol: ${volatilityTier}`);
    console.log(`[SMART TP] Levels: TP1=${levels[0].percentage.toFixed(1)}p(${(levels[0].closeRatio*100).toFixed(0)}%) | TP2=${levels[1].percentage.toFixed(1)}p(${(levels[1].closeRatio*100).toFixed(0)}%) | TP3=${levels[2].percentage.toFixed(1)}p(${(levels[2].closeRatio*100).toFixed(0)}%)`);
    
    return levels;
  }, [getSymbolSpec]);

  const detectMarketMomentum = useCallback((symbol: string): { 
    score: number; 
    direction: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
    strength: 'STRONG' | 'MODERATE' | 'WEAK';
    shouldHold: boolean;
    shouldExit: boolean;
  } => {
    const priceHistory = priceHistoryRef.current.get(symbol) || [];
    if (priceHistory.length < 10) {
      return { score: 0, direction: 'NEUTRAL', strength: 'WEAK', shouldHold: false, shouldExit: false };
    }
    
    // Calculate momentum using rate of change
    const recent = priceHistory.slice(-10);
    const older = priceHistory.slice(-20, -10);
    
    const recentAvg = recent.reduce((a, b) => a + b, 0) / recent.length;
    const olderAvg = older.length > 0 ? older.reduce((a, b) => a + b, 0) / older.length : recentAvg;
    
    const momentum = ((recentAvg - olderAvg) / olderAvg) * 10000; // In pips roughly
    const absScore = Math.abs(momentum);
    
    // Direction
    const direction: 'BULLISH' | 'BEARISH' | 'NEUTRAL' = 
      momentum > 2 ? 'BULLISH' : momentum < -2 ? 'BEARISH' : 'NEUTRAL';
    
    // Strength
    const strength: 'STRONG' | 'MODERATE' | 'WEAK' = 
      absScore > 10 ? 'STRONG' : absScore > 4 ? 'MODERATE' : 'WEAK';
    
    // Check for momentum exhaustion (reversal signal)
    const last3 = recent.slice(-3);
    const isExhausting = direction === 'BULLISH' 
      ? last3[2] < last3[1] && last3[1] < last3[0] // Price declining in uptrend
      : last3[2] > last3[1] && last3[1] > last3[0]; // Price rising in downtrend
    
    // Check for acceleration (hold signal)
    const isAccelerating = direction === 'BULLISH'
      ? last3[2] > last3[1] && last3[1] > last3[0] // Price accelerating up
      : last3[2] < last3[1] && last3[1] < last3[0]; // Price accelerating down
    
    return {
      score: momentum,
      direction,
      strength,
      shouldHold: isAccelerating && strength !== 'WEAK',
      shouldExit: isExhausting && strength === 'STRONG',
    };
  }, []);

  const detectMarketRegime = useCallback((symbol: string): 'TRENDING' | 'RANGING' | 'VOLATILE' | 'QUIET' => {
    const priceHistory = priceHistoryRef.current.get(symbol) || [];
    if (priceHistory.length < 20) return 'QUIET';
    
    const recent = priceHistory.slice(-20);
    const high = Math.max(...recent);
    const low = Math.min(...recent);
    const range = high - low;
    const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
    const rangePercent = (range / avg) * 100;
    
    // Calculate trend strength
    const firstHalf = recent.slice(0, 10);
    const secondHalf = recent.slice(10);
    const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
    const trendStrength = Math.abs((secondAvg - firstAvg) / firstAvg) * 100;
    
    // Volatility check
    const changes = recent.slice(1).map((p, i) => Math.abs(p - recent[i]));
    const avgChange = changes.reduce((a, b) => a + b, 0) / changes.length;
    const volatility = (avgChange / avg) * 100;
    
    if (volatility > 0.15 && trendStrength < 0.1) return 'VOLATILE';
    if (trendStrength > 0.15) return 'TRENDING';
    if (rangePercent < 0.05 && volatility < 0.05) return 'QUIET';
    return 'RANGING';
  }, []);

  const initializeSmartTP = useCallback((
    symbol: string,
    positionId: string,
    entryPrice: number,
    type: 'BUY' | 'SELL',
    volume: number,
    atrValue: number
  ): SmartTPState => {
    const spec = getSymbolSpec(symbol);
    const atrPips = atrValue / spec.pipSize;
    
    // Determine volatility tier
    let volatilityTier: 'LOW' | 'MEDIUM' | 'HIGH' | 'EXTREME' = 'MEDIUM';
    if (atrPips < 3) volatilityTier = 'LOW';
    else if (atrPips < 8) volatilityTier = 'MEDIUM';
    else if (atrPips < 15) volatilityTier = 'HIGH';
    else volatilityTier = 'EXTREME';
    
    const marketRegime = detectMarketRegime(symbol);
    const tpLevels = calculateSmartTPLevels(symbol, atrValue, volatilityTier, marketRegime);
    
    const state: SmartTPState = {
      symbol,
      positionId,
      entryPrice,
      entryTime: Date.now(),
      type,
      volume,
      currentVolume: volume,
      atrValue,
      volatilityTier,
      marketRegime,
      tpLevels,
      levelsHit: [],
      peakProfit: 0,
      peakPrice: entryPrice,
      trailingActive: false,
      trailingPrice: 0,
      momentumScore: 0,
      lastUpdate: Date.now(),
    };
    
    console.log(`[SMART TP] Initialized for ${symbol} ${type} @ ${entryPrice} | Vol: ${volatilityTier} | Regime: ${marketRegime}`);
    
    return state;
  }, [getSymbolSpec, calculateSmartTPLevels, detectMarketRegime]);

  const processSmartTakeProfit = useCallback(async (
    position: any,
    smartTP: SmartTPState,
    currentPrice: number
  ): Promise<{ action: 'HOLD' | 'PARTIAL_CLOSE' | 'FULL_CLOSE' | 'TRAIL_UPDATE'; reason: string; closeVolume?: number }> => {
    const spec = getSymbolSpec(smartTP.symbol);
    const isBuy = smartTP.type === 'BUY';
    
    // Calculate current profit in pips
    const priceDiff = isBuy ? currentPrice - smartTP.entryPrice : smartTP.entryPrice - currentPrice;
    const profitPips = priceDiff / spec.pipSize;
    
    // Update peak profit tracking
    if (profitPips > smartTP.peakProfit) {
      smartTP.peakProfit = profitPips;
      smartTP.peakPrice = currentPrice;
    }
    
    // Check momentum
    const momentum = detectMarketMomentum(smartTP.symbol);
    smartTP.momentumScore = momentum.score;
    
    // Emergency exit if momentum strongly against us
    if (momentum.shouldExit && profitPips > 0.5) {
      if ((isBuy && momentum.direction === 'BEARISH') || (!isBuy && momentum.direction === 'BULLISH')) {
        console.log(`[SMART TP] ${smartTP.symbol}: Momentum reversal detected - Taking profits early`);
        return { action: 'FULL_CLOSE', reason: `Momentum reversal (${momentum.strength})` };
      }
    }
    
    // Check each TP level
    for (let i = 0; i < smartTP.tpLevels.length; i++) {
      const level = smartTP.tpLevels[i];
      
      if (smartTP.levelsHit.includes(i)) continue; // Already hit this level
      
      if (profitPips >= level.percentage) {
        smartTP.levelsHit.push(i);
        
        // Activate trailing if this level has it
        if (level.trailing) {
          smartTP.trailingActive = true;
          smartTP.trailingPrice = isBuy 
            ? currentPrice - (level.trailingDistance * spec.pipSize)
            : currentPrice + (level.trailingDistance * spec.pipSize);
        }
        
        // Calculate volume to close
        const closeVolume = parseFloat((smartTP.volume * level.closeRatio).toFixed(2));
        const actualCloseVolume = Math.max(0.01, Math.min(closeVolume, smartTP.currentVolume - 0.01));
        
        if (actualCloseVolume >= 0.01 && smartTP.currentVolume > 0.01) {
          console.log(`[SMART TP] ${smartTP.symbol}: TP${i + 1} hit at ${profitPips.toFixed(1)}p - Closing ${(level.closeRatio * 100).toFixed(0)}%`);
          smartTP.currentVolume -= actualCloseVolume;
          
          return { 
            action: 'PARTIAL_CLOSE', 
            reason: `TP${i + 1} @ ${profitPips.toFixed(1)}p`, 
            closeVolume: actualCloseVolume 
          };
        }
      }
    }
    
    // Trailing stop management
    if (smartTP.trailingActive && smartTP.currentVolume > 0) {
      // Update trailing price if we're in profit
      const lastLevel = smartTP.tpLevels[smartTP.levelsHit[smartTP.levelsHit.length - 1]];
      if (lastLevel && profitPips > smartTP.peakProfit * 0.9) {
        const newTrailingPrice = isBuy
          ? currentPrice - (lastLevel.trailingDistance * spec.pipSize)
          : currentPrice + (lastLevel.trailingDistance * spec.pipSize);
        
        // Only move trailing stop in favor
        if (isBuy && newTrailingPrice > smartTP.trailingPrice) {
          smartTP.trailingPrice = newTrailingPrice;
          console.log(`[SMART TP] ${smartTP.symbol}: Trailing stop moved to ${smartTP.trailingPrice.toFixed(5)}`);
        } else if (!isBuy && newTrailingPrice < smartTP.trailingPrice) {
          smartTP.trailingPrice = newTrailingPrice;
          console.log(`[SMART TP] ${smartTP.symbol}: Trailing stop moved to ${smartTP.trailingPrice.toFixed(5)}`);
        }
      }
      
      // Check if trailing stop hit
      const trailingHit = isBuy 
        ? currentPrice <= smartTP.trailingPrice
        : currentPrice >= smartTP.trailingPrice;
      
      if (trailingHit && smartTP.peakProfit > 1.0) { // Only trigger if we had profit > 1 pip
        console.log(`[SMART TP] ${smartTP.symbol}: Trailing stop hit - Closing remaining position`);
        return { action: 'FULL_CLOSE', reason: `Trailing stop @ ${profitPips.toFixed(1)}p`, closeVolume: smartTP.currentVolume };
      }
    }
    
    // Hold position if momentum favorable and we're in profit
    if (momentum.shouldHold && profitPips > 0 && smartTP.levelsHit.length < smartTP.tpLevels.length) {
      const momentumDir = isBuy ? 'BULLISH' : 'BEARISH';
      if (momentum.direction === momentumDir) {
        return { action: 'HOLD', reason: `Holding - Strong ${momentum.direction} momentum` };
      }
    }
    
    // Check for full exit conditions
    if (smartTP.levelsHit.length === smartTP.tpLevels.length || smartTP.currentVolume <= 0.01) {
      return { action: 'FULL_CLOSE', reason: 'All TP levels hit', closeVolume: smartTP.currentVolume };
    }
    
    return { action: 'HOLD', reason: `Waiting (${profitPips.toFixed(1)}p/${smartTP.tpLevels[0]?.percentage.toFixed(1)}p)` };
  }, [getSymbolSpec, detectMarketMomentum]);

  // Export trade markers for chart display
  const getTradeMarkers = useCallback(() => {
    const markers: { time: number; price: number; type: 'BUY' | 'SELL'; status: 'ENTRY' | 'EXIT' | 'PENDING'; symbol: string }[] = [];
    
    // Add active position markers
    for (const position of positions) {
      markers.push({
        time: new Date(position.openTime).getTime(),
        price: position.openPrice,
        type: position.type === 'POSITION_TYPE_BUY' ? 'BUY' : 'SELL',
        status: 'ENTRY',
        symbol: position.symbol,
      });
    }
    
    // Add grid level markers for buy sell method
    gridStates.forEach((gridState, symbol) => {
      for (const level of gridState.gridLevels) {
        markers.push({
          time: level.entryTime || Date.now(),
          price: level.price,
          type: level.type,
          status: level.status === 'ACTIVE' ? 'ENTRY' : level.status === 'CLOSED' ? 'EXIT' : 'PENDING',
          symbol,
        });
      }
    });
    
    // Add from trade memory
    tradeMemoryRef.current.forEach((trade, key) => {
      markers.push({
        time: trade.entryTime,
        price: trade.entryPrice,
        type: trade.type,
        status: 'ENTRY',
        symbol: trade.symbol,
      });
    });
    
    return markers;
  }, [positions, gridStates]);

  const shouldEnterTrade = useCallback((symbol: string, action: 'BUY' | 'SELL', confidence: number): { canTrade: boolean; reason: string } => {
    const recovery = currentRecoveryRef.current;
    const isRecovering = recovery.isActive && config.recovery.enabled;
    const isUltimateMode = activeMode === 'ultimate';
    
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

    // ULTIMATE AI: 7-Layer Validation System
    if (isUltimateMode) {
      const priceHistory = priceHistoryRef.current.get(symbol) || [];
      
      // Graceful degradation: If insufficient price history, use hybrid validation
      // Need at least 20 data points for full SMC/ICT/Wyckoff analysis
      const hasEnoughData = priceHistory.length >= 20;
      
      if (!hasEnoughData) {
        // STRICT MODE: Must have full data AND 98%+ confidence to trade early
        if (confidence >= 98 && priceHistory.length >= 15) {
          console.log(`[ULTIMATE AI] ${symbol}: Near-full data (${priceHistory.length}/20) - Ultra-high confidence trade`);
          setUltimateStats(prev => ({ ...prev, totalAnalyzed: prev.totalAnalyzed + 1 }));
          return { 
            canTrade: true, 
            reason: `ULTIMATE: Near-full data | Ultra confidence ${confidence.toFixed(0)}%` 
          };
        } else {
          setAiStatus(`[ULTIMATE] Collecting data: ${priceHistory.length}/20 points...`);
          return { 
            canTrade: false, 
            reason: `ULTIMATE: Building data (${priceHistory.length}/20) - Need 98%+ conf and 15+ points` 
          };
        }
      }
      
      // Perform full multi-layer validation with sufficient data
      const validation = performMultiLayerValidation(symbol, action, confidence, priceHistory);
      
      // Update ultimate analysis state for UI display
      setUltimateAnalysis(prev => ({ ...prev, validation }));
      
      // Flaw Detection
      const flawResult = detectFlaws(symbol, action, priceHistory);
      setUltimateAnalysis(prev => ({ ...prev, flawDetection: flawResult }));
      
      // Track analyzed trades
      setUltimateStats(prev => ({ ...prev, totalAnalyzed: prev.totalAnalyzed + 1 }));
      
      // STRICT MODE: Only override validation for perfect setups
      // Requires 99%+ confidence AND Grade A or B to override
      if (!validation.shouldTrade) {
        if (confidence >= 99 && (validation.grade === 'A' || validation.grade === 'B')) {
          // Only ultra-high confidence with good grade can override
          console.log(`[ULTIMATE AI] ${symbol}: Ultra confidence override (${confidence}%) - Grade ${validation.grade}`);
          return { 
            canTrade: true, 
            reason: `ULTIMATE: Ultra-HC Override Grade ${validation.grade} | Confidence ${confidence.toFixed(0)}%` 
          };
        }
        setUltimateStats(prev => ({ ...prev, flawsAvoided: prev.flawsAvoided + 1 }));
        return { 
          canTrade: false, 
          reason: `ULTIMATE: Grade ${validation.grade} (${validation.totalScore}/100) - ${validation.layer7_Flaw.flaws.join(', ') || 'Low score'}` 
        };
      }
      
      // STRICT MODE: Never trade if AVOID recommendation - flaws are deal-breakers
      if (flawResult.recommendation === 'AVOID') {
        // Only allow if confidence is 100% and zero critical flaws
        if (confidence >= 100 && flawResult.flaws.filter(f => f.severity === 'CRITICAL').length === 0) {
          console.log(`[ULTIMATE AI] ${symbol}: Perfect confidence override despite minor flaws`);
          return { 
            canTrade: true, 
            reason: `ULTIMATE: Perfect ${confidence.toFixed(0)}% | Minor flaws only` 
          };
        }
        setUltimateStats(prev => ({ ...prev, flawsAvoided: prev.flawsAvoided + 1 }));
        return { 
          canTrade: false, 
          reason: `ULTIMATE FLAW DETECTED: ${flawResult.flaws.map(f => f.description).join(', ')}` 
        };
      }
      
      // Log Ultimate AI decision
      console.log(`[ULTIMATE AI] ${symbol} ${action}:`);
      console.log(`  Grade: ${validation.grade} (${validation.totalScore}/100)`);
      console.log(`  SMC: ${ultimateAnalysis.smc?.marketStructure || 'N/A'} (${ultimateAnalysis.smc?.score || 0})`);
      console.log(`  ICT: ${ultimateAnalysis.ict?.killZone || 'N/A'} (${ultimateAnalysis.ict?.score || 0})`);
      console.log(`  Wyckoff: ${ultimateAnalysis.wyckoff?.phase || 'N/A'} (${ultimateAnalysis.wyckoff?.score || 0})`);
      console.log(`  Elliott: Wave ${ultimateAnalysis.elliott?.currentWave || 'N/A'} (${ultimateAnalysis.elliott?.score || 0})`);
      console.log(`  Flaws: ${flawResult.flaws.length} detected`);
      
      // Track perfect trades (Grade A+ with no flaws)
      if (validation.grade === 'A+' && flawResult.flaws.length === 0) {
        setUltimateStats(prev => ({ ...prev, perfectTrades: prev.perfectTrades + 1 }));
      }
    }

    const momentum = checkMomentumConfirmation(symbol, action);
    // Allow trades even without momentum if confidence is high (90%+)
    if (!momentum.confirmed && confidence < 90) {
      return { canTrade: false, reason: `No momentum: ${momentum.reason}` };
    }

    const displacement = checkPriceDisplacement(symbol, action);
    // Allow slightly larger displacement for high confidence trades
    if (!displacement.valid && confidence < 92) {
      return { canTrade: false, reason: `Price move too large: ${displacement.displacement.toFixed(1)}p (max 20p)` };
    }

    const trend = analyzeTrend(symbol);
    // Skip trend check for high confidence signals (92%+)
    if (!isRecovering && config.requireTrendConfirm && confidence < 92 && ((action === 'BUY' && trend === 'DOWN') || (action === 'SELL' && trend === 'UP'))) {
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
    
    // Ultimate mode shows grade
    if (isUltimateMode && ultimateAnalysis.validation) {
      return { 
        canTrade: true, 
        reason: `ULTIMATE Grade ${ultimateAnalysis.validation.grade} (${ultimateAnalysis.validation.totalScore}) | R:R 1:${config.risk.rewardRatio}${recoveryInfo}` 
      };
    }
    
    return { canTrade: true, reason: `Risk: ${config.risk.riskPercentPerTrade}% | R:R 1:${config.risk.rewardRatio}${recoveryInfo}${momentumInfo}` };
  }, [getTotalPositionCount, checkSpread, analyzeTrend, checkMomentumConfirmation, checkPriceDisplacement, lastTradeTime, accountInfo, config, dailyLossData, activeMode, performMultiLayerValidation, detectFlaws, ultimateAnalysis]);

  // Enhanced price history collection for Ultimate AI - needs 50+ data points
  useEffect(() => {
    prices.forEach(price => {
      const history = priceHistoryRef.current.get(price.symbol) || [];
      const mid = (price.bid + price.ask) / 2;
      history.push(mid);
      // Keep 100 prices for Ultimate AI analysis (SMC, ICT, Wyckoff, Elliott need 20+ minimum)
      if (history.length > 100) history.shift();
      priceHistoryRef.current.set(price.symbol, history);
    });
  }, [prices]);

  // Sync trade markers with parent component
  useEffect(() => {
    if (onTradeMarkersChange) {
      onTradeMarkersChange(tradeMarkers);
    }
  }, [tradeMarkers, onTradeMarkersChange]);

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
    if (!isEnabled || !metaApiAccountId || !positions || !Array.isArray(positions)) return;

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

  // ============ BUY SELL METHOD - GRID TRADING LOOP ============
  useEffect(() => {
    if (!isEnabled || activeMode !== 'buysell' || !metaApiAccountId || !mt5AccountId) return;
    if (!isConnected || prices.length === 0) return;

    const processBuySellMethod = async () => {
      for (const symbol of config.symbols.slice(0, 5)) { // Focus on top 5 symbols
        const price = prices.find(p => p.symbol === symbol);
        if (!price) continue;

        const currentPrice = (price.bid + price.ask) / 2;
        let gridState = gridStates.get(symbol);

        // Initialize grid if signal detected and no active grid
        if (!gridState) {
          const priceHistory = priceHistoryRef.current.get(symbol) || [];
          if (priceHistory.length < 10) continue;

          // Simple trend detection for grid direction
          const recent = priceHistory.slice(-10);
          const trend = recent[recent.length - 1] - recent[0];
          const direction: 'BUY' | 'SELL' = trend > 0 ? 'BUY' : 'SELL';

          // Only start a grid if there's a clear signal
          const latestSignal = signals.find(s => s.symbol === symbol);
          if (latestSignal && latestSignal.confidence >= config.minConfidence) {
            gridState = initializeGrid(symbol, currentPrice, latestSignal.action);
            setGridStates(prev => new Map(prev).set(symbol, gridState!));
            gridStateRef.current.set(symbol, gridState);

            setAiStatus(`[BUY SELL METHOD] Grid initialized for ${symbol} @ ${currentPrice.toFixed(5)}`);
            toast({
              title: "BUY SELL METHOD: GRID STARTED",
              description: `${symbol} grid with ${gridState.gridLevels.length} levels`,
              className: "bg-gradient-to-r from-cyan-500/20 to-blue-500/20 border-cyan-500/50",
            });

            // Execute first grid trade immediately
            const firstLevel = gridState.gridLevels.find(l => l.status === 'PENDING');
            if (firstLevel) {
              const result = await executeGridTrade(symbol, firstLevel, gridState);
              if (result) {
                gridState.gridLevels = gridState.gridLevels.map(l => 
                  l.price === firstLevel.price ? result : l
                );
                setGridStates(prev => new Map(prev).set(symbol, gridState!));
              }
            }
          }
          continue;
        }

        // Analyze existing grid
        const analysis = analyzeGridRecovery(symbol, gridState, currentPrice);

        // Display grid status
        const activeCount = gridState.gridLevels.filter(l => l.status === 'ACTIVE').length;
        const { avgPrice, totalVolume } = calculateAverageEntry(gridState.gridLevels);
        
        setAiStatus(`[BUY SELL METHOD] ${symbol}: ${activeCount} positions | Avg: ${avgPrice.toFixed(5)} | PnL: $${analysis.unrealizedPnL.toFixed(2)}${analysis.flawDetected ? ' | FLAW!' : ''}`);

        // Flaw detected - close everything
        if (analysis.flawDetected) {
          console.log(`[BUY SELL METHOD] Flaw detected on ${symbol}: ${analysis.flawReason}`);
          setAiDecision(`FLAW: ${analysis.flawReason}`);
          toast({
            title: "BUY SELL METHOD: FLAW DETECTED",
            description: `${symbol}: ${analysis.flawReason}`,
            variant: "destructive",
          });
          await closeGridPositions(symbol, gridState);
          continue;
        }

        // Close all for profit recovery
        if (analysis.shouldCloseAll) {
          console.log(`[BUY SELL METHOD] Recovery complete on ${symbol}! Closing all positions.`);
          await closeGridPositions(symbol, gridState);
          continue;
        }

        // Add new grid position
        if (analysis.shouldAddPosition) {
          const pendingLevel = gridState.gridLevels.find(l => {
            if (l.status !== 'PENDING') return false;
            const priceDiff = Math.abs(currentPrice - l.price);
            const spec = getSymbolSpec(symbol);
            return priceDiff < spec.pipSize * 0.5;
          });

          if (pendingLevel) {
            const result = await executeGridTrade(symbol, pendingLevel, gridState);
            if (result) {
              gridState.gridLevels = gridState.gridLevels.map(l => 
                l.price === pendingLevel.price ? result : l
              );
              gridState.averageEntryPrice = avgPrice;
              gridState.lastGridUpdate = Date.now();
              setGridStates(prev => new Map(prev).set(symbol, gridState!));
              gridStateRef.current.set(symbol, gridState);
            }
          }
        }
      }
    };

    // Run grid processing every 5 seconds
    const interval = setInterval(processBuySellMethod, 5000);
    processBuySellMethod(); // Run immediately

    return () => clearInterval(interval);
  }, [isEnabled, activeMode, metaApiAccountId, mt5AccountId, isConnected, prices, config, signals, gridStates, initializeGrid, analyzeGridRecovery, executeGridTrade, closeGridPositions, calculateAverageEntry, getSymbolSpec, toast]);

  // ============ SUPER SMART TAKE PROFIT - MONITORING LOOP ============
  useEffect(() => {
    if (!isEnabled || activeMode !== 'buysell' || !metaApiAccountId) return;
    if (!positions || positions.length === 0 || prices.length === 0) return;

    const processSmartTP = async () => {
      for (const position of positions) {
        if (closingPositionsRef.current.has(position.id)) continue;
        
        const price = prices.find(p => p.symbol === position.symbol);
        if (!price) continue;
        
        const currentPrice = (price.bid + price.ask) / 2;
        const positionKey = `smarttp-${position.id}`;
        
        // Initialize Smart TP if not exists
        let smartTP = smartTPRef.current.get(positionKey);
        if (!smartTP) {
          // Get ATR for this symbol (estimate from price history)
          const priceHistory = priceHistoryRef.current.get(position.symbol) || [];
          let estimatedATR = 0.0005; // Default ATR
          
          if (priceHistory.length >= 14) {
            // Calculate simple ATR approximation
            const recent = priceHistory.slice(-14);
            const ranges = recent.slice(1).map((p, i) => Math.abs(p - recent[i]));
            estimatedATR = ranges.reduce((a, b) => a + b, 0) / ranges.length * 5; // Scaled
          }
          
          const isBuy = position.type?.includes('BUY');
          smartTP = initializeSmartTP(
            position.symbol,
            position.id,
            position.openPrice,
            isBuy ? 'BUY' : 'SELL',
            position.volume || 0.01,
            estimatedATR
          );
          
          smartTPRef.current.set(positionKey, smartTP);
          setSmartTPStates(prev => new Map(prev).set(positionKey, smartTP!));
        }
        
        // Process Smart Take Profit
        const result = await processSmartTakeProfit(position, smartTP, currentPrice);
        smartTP.lastUpdate = Date.now();
        
        // Handle the result - For consistent profits, close full position on first TP hit
        if (result.action === 'PARTIAL_CLOSE' && result.closeVolume) {
          // Close FULL position on first TP hit for consistent small profits
          console.log(`[SMART TP] First TP hit - closing for consistent profit: ${position.symbol} - ${result.reason}`);
          closingPositionsRef.current.add(position.id);
          
          try {
            await closePositionMutation.mutateAsync(position.id);
            smartTPRef.current.delete(positionKey);
            setSmartTPStates(prev => {
              const newMap = new Map(prev);
              newMap.delete(positionKey);
              return newMap;
            });
            
            setBuySellStats(prev => ({
              ...prev,
              partialProfits: prev.partialProfits + 1,
              smartTpHits: prev.smartTpHits + 1,
            }));
            
            toast({
              title: "SMART TP: CONSISTENT PROFIT",
              description: `${position.symbol} ${result.reason} | +$${(position.profit || 0).toFixed(2)}`,
              className: "bg-gradient-to-r from-green-500/20 to-emerald-500/20 border-green-500/50",
            });
          } catch (error) {
            console.error('[SMART TP] Close failed:', error);
          }
          
          setTimeout(() => closingPositionsRef.current.delete(position.id), 3000);
        } else if (result.action === 'FULL_CLOSE') {
          console.log(`[SMART TP] Full close: ${position.symbol} - ${result.reason}`);
          closingPositionsRef.current.add(position.id);
          
          try {
            await closePositionMutation.mutateAsync(position.id);
            smartTPRef.current.delete(positionKey);
            setSmartTPStates(prev => {
              const newMap = new Map(prev);
              newMap.delete(positionKey);
              return newMap;
            });
            
            const wasTrailing = result.reason.includes('Trailing');
            setBuySellStats(prev => ({
              ...prev,
              smartTpHits: prev.smartTpHits + 1,
              trailingStopSaves: wasTrailing ? prev.trailingStopSaves + 1 : prev.trailingStopSaves,
            }));
            
            toast({
              title: wasTrailing ? "SMART TP: TRAILING STOP" : "SMART TP: TARGET HIT",
              description: `${position.symbol} ${result.reason} | +$${(position.profit || 0).toFixed(2)}`,
              className: "bg-gradient-to-r from-green-500/20 to-emerald-500/20 border-green-500/50",
            });
          } catch (error) {
            console.error('[SMART TP] Full close failed:', error);
          }
          
          setTimeout(() => closingPositionsRef.current.delete(position.id), 3000);
        }
        
        // Update state
        setSmartTPStates(prev => new Map(prev).set(positionKey, smartTP!));
      }
      
      // Clean up orphaned smart TP states
      const positionIds = new Set(positions.map(p => `smarttp-${p.id}`));
      smartTPRef.current.forEach((_, key) => {
        if (!positionIds.has(key)) {
          smartTPRef.current.delete(key);
        }
      });
    };

    // Run Smart TP processing every 2 seconds for responsive exits
    const interval = setInterval(processSmartTP, 2000);
    processSmartTP(); // Run immediately

    return () => clearInterval(interval);
  }, [isEnabled, activeMode, metaApiAccountId, positions, prices, initializeSmartTP, processSmartTakeProfit, closePositionMutation, toast]);

  // ============ MAIN TRADING SCANNER LOOP ============
  useEffect(() => {
    if (!isEnabled || !mt5AccountId || !metaApiAccountId) {
      setAiStatus("Standby");
      return;
    }
    if (!isConnected) {
      setAiStatus("Waiting for connection...");
      return;
    }

    // Log scanning activity for visibility
    tradingActivityRef.current.scanning = true;
    tradingActivityRef.current.lastScan = Date.now();
    
    const latestSignal = signals[0];
    if (!latestSignal) {
      setAiStatus(`[${config.name}] Scanning for patterns...`);
      console.log(`[Trading Scanner] Active | Mode: ${config.name} | Signals: ${signals.length} | Prices: ${prices.length} | Waiting for signals...`);
      return;
    }

    if (!config.symbols.includes(latestSignal.symbol)) {
      setAiStatus(`[${config.name}] Monitoring ${config.symbols.join(', ')}...`);
      return;
    }

    const signalKey = `${latestSignal.symbol}-${latestSignal.action}-${latestSignal.time.getTime()}`;
    if (signalKey === lastSignalKey) return;
    
    console.log(`[Trading Scanner] NEW SIGNAL: ${latestSignal.action} ${latestSignal.symbol} | Confidence: ${latestSignal.confidence}%`);

    const { canTrade, reason } = shouldEnterTrade(latestSignal.symbol, latestSignal.action, latestSignal.confidence);
    
    setAiStatus(reason);
    
    if (!canTrade) {
      setAiDecision(`SKIP: ${reason}`);
      console.log(`[Trading Scanner] SKIP: ${reason}`);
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
            {/* GOLD MODE TOGGLE - Always Visible */}
            <div 
              className={`flex items-center gap-1.5 px-2 py-1 rounded cursor-pointer transition-all ${
                xauusdMode 
                  ? 'bg-yellow-500/30 border border-yellow-500/50' 
                  : 'bg-muted/50 border border-border hover:border-yellow-500/30'
              }`}
              onClick={() => toggleXauusdMode(!xauusdMode)}
              data-testid="xauusd-mode-toggle-header"
            >
              <Crown className={`h-3.5 w-3.5 ${xauusdMode ? 'text-yellow-400' : 'text-muted-foreground'}`} />
              <span className={`text-[10px] font-bold ${xauusdMode ? 'text-yellow-400' : 'text-muted-foreground'}`}>
                {xauusdMode ? 'GOLD' : 'ALL'}
              </span>
            </div>
            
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
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={toggleMinimize}
              data-testid="button-minimize-ai-trader"
            >
              {isMinimized ? (
                <Maximize2 className="h-3.5 w-3.5 text-muted-foreground" />
              ) : (
                <Minimize2 className="h-3.5 w-3.5 text-muted-foreground" />
              )}
            </Button>
          </div>
        </div>
        
        {/* Minimized Quick View */}
        {isMinimized && (
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <div className={`p-1.5 rounded ${config.bgColor}`}>
                  {config.icon}
                </div>
                <div className="min-w-0">
                  <p className={`text-xs font-semibold ${config.color} truncate`}>{config.name}</p>
                  <p className="text-[10px] text-muted-foreground truncate">{aiStatus}</p>
                </div>
              </div>
              <Switch
                checked={isEnabled}
                onCheckedChange={setIsEnabled}
                disabled={!canEnable}
                data-testid="auto-trade-toggle-mini"
              />
            </div>
            
            {/* XAUUSD Mode Toggle - Minimized View */}
            <div className={`flex items-center justify-between p-2 rounded border ${xauusdMode ? 'bg-yellow-500/20 border-yellow-500/40' : 'bg-muted/30 border-border'}`}>
              <div className="flex items-center gap-2">
                <Crown className={`h-4 w-4 ${xauusdMode ? 'text-yellow-500' : 'text-muted-foreground'}`} />
                <span className={`text-xs font-medium ${xauusdMode ? 'text-yellow-500' : 'text-muted-foreground'}`}>
                  {xauusdMode ? 'GOLD ONLY' : 'All Symbols'}
                </span>
              </div>
              <Switch
                checked={xauusdMode}
                onCheckedChange={toggleXauusdMode}
                data-testid="xauusd-mode-toggle-mini"
              />
            </div>
            
            <div className="grid grid-cols-4 gap-1 text-center">
              <div className="p-1.5 rounded bg-muted/50 border border-border">
                <p className="text-[9px] text-muted-foreground">Trades</p>
                <p className="text-sm font-bold font-mono text-foreground">{tradesExecuted}</p>
              </div>
              <div className="p-1.5 rounded bg-primary/10 border border-primary/20">
                <p className="text-[9px] text-muted-foreground">Win%</p>
                <p className="text-sm font-bold font-mono text-primary">{dailyPnLData?.winRate?.toFixed(0) || winRate}%</p>
              </div>
              <div className={`p-1.5 rounded border ${(dailyPnLData?.netPnL || 0) >= 0 ? 'bg-primary/10 border-primary/20' : 'bg-destructive/10 border-destructive/20'}`}>
                <p className="text-[9px] text-muted-foreground">P&L</p>
                <p className={`text-sm font-bold font-mono ${(dailyPnLData?.netPnL || 0) >= 0 ? 'text-primary' : 'text-destructive'}`}>
                  {(dailyPnLData?.netPnL || 0) >= 0 ? '+' : ''}${(dailyPnLData?.netPnL || 0).toFixed(0)}
                </p>
              </div>
              <div className="p-1.5 rounded bg-accent/10 border border-accent/20">
                <p className="text-[9px] text-muted-foreground">Pos</p>
                <p className="text-sm font-bold font-mono text-accent">{positions?.length || 0}</p>
              </div>
            </div>
            
            {currentRecovery.isActive && (
              <div className="flex items-center gap-2 p-1.5 rounded bg-orange-500/10 border border-orange-500/30 text-[10px]">
                <Target className="h-3 w-3 text-orange-500 animate-pulse" />
                <span className="text-orange-400">Recovery: ${currentRecovery.totalLossToRecover.toFixed(2)} @ {currentRecovery.currentMultiplier.toFixed(1)}x</span>
              </div>
            )}
          </div>
        )}
      </CardHeader>
      
      {!isMinimized && (
      <CardContent className="pt-4 space-y-4 overflow-y-auto max-h-[calc(100vh-280px)] scrollbar-thin scrollbar-thumb-border scrollbar-track-transparent">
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
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 min-w-0">
            {(Object.keys(TRADING_MODES) as TradingMode[]).map((mode) => {
              const modeConfig = TRADING_MODES[mode];
              const stats = modeStats[mode];
              const isUltimate = mode === 'ultimate';
              return (
                <button
                  key={mode}
                  onClick={() => !isEnabled && setActiveMode(mode)}
                  disabled={isEnabled}
                  className={`relative p-2 rounded-lg border transition-all duration-300 ${
                    activeMode === mode
                      ? `${modeConfig.bgColor} border-2 ${isUltimate ? 'ring-2 ring-yellow-400/50 shadow-lg shadow-yellow-500/20' : ''}`
                      : isUltimate 
                        ? 'bg-gradient-to-br from-yellow-500/10 to-amber-500/10 border-yellow-500/30 hover:border-yellow-400'
                        : 'bg-muted border-border hover:border-muted-foreground'
                  } ${isEnabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                  data-testid={`mode-${mode}`}
                >
                  <div className={`flex flex-col items-center gap-1 ${isUltimate ? 'text-yellow-400' : modeConfig.color}`}>
                    {modeConfig.icon}
                    <span className={`text-[8px] font-medium truncate w-full text-center ${isUltimate ? 'font-bold' : ''}`}>
                      {modeConfig.name.split(' ')[0]}
                    </span>
                  </div>
                  {activeMode === mode && (
                    <div className={`absolute -top-1 -right-1 w-2 h-2 rounded-full ${isUltimate ? 'bg-yellow-400' : 'bg-primary'} animate-pulse`} />
                  )}
                  {isUltimate && activeMode !== mode && (
                    <div className="absolute -top-1 -right-1 text-[6px] bg-yellow-500 text-black px-1 rounded font-bold">
                      NEW
                    </div>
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

        {/* ULTIMATE AI - Professional EA Analysis Panel */}
        {activeMode === 'ultimate' && (
          <div className="p-3 rounded-lg bg-gradient-to-br from-yellow-500/10 via-amber-500/5 to-orange-500/10 border border-yellow-500/30">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-yellow-400 animate-pulse" />
                <span className="text-xs font-bold text-yellow-400">ULTIMATE AI ENGINE</span>
              </div>
              {ultimateAnalysis.validation && (
                <Badge className={`text-[10px] ${
                  ultimateAnalysis.validation.grade === 'A+' ? 'bg-green-500/20 text-green-400 border-green-500/50' :
                  ultimateAnalysis.validation.grade === 'A' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50' :
                  ultimateAnalysis.validation.grade === 'B' ? 'bg-blue-500/20 text-blue-400 border-blue-500/50' :
                  ultimateAnalysis.validation.grade === 'C' ? 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50' :
                  'bg-red-500/20 text-red-400 border-red-500/50'
                }`}>
                  GRADE {ultimateAnalysis.validation.grade} ({ultimateAnalysis.validation.totalScore}/100)
                </Badge>
              )}
            </div>
            
            {/* Strategy Scores */}
            <div className="grid grid-cols-4 gap-1 mb-2">
              <div className="p-1.5 rounded bg-background/50 border border-border text-center">
                <div className="text-[8px] text-muted-foreground">SMC</div>
                <div className="text-xs font-bold text-cyan-400">{ultimateAnalysis.smc?.score || 0}</div>
              </div>
              <div className="p-1.5 rounded bg-background/50 border border-border text-center">
                <div className="text-[8px] text-muted-foreground">ICT</div>
                <div className="text-xs font-bold text-purple-400">{ultimateAnalysis.ict?.score || 0}</div>
              </div>
              <div className="p-1.5 rounded bg-background/50 border border-border text-center">
                <div className="text-[8px] text-muted-foreground">Wyckoff</div>
                <div className="text-xs font-bold text-blue-400">{ultimateAnalysis.wyckoff?.score || 0}</div>
              </div>
              <div className="p-1.5 rounded bg-background/50 border border-border text-center">
                <div className="text-[8px] text-muted-foreground">Elliott</div>
                <div className="text-xs font-bold text-amber-400">{ultimateAnalysis.elliott?.score || 0}</div>
              </div>
            </div>

            {/* Market Structure Analysis */}
            <div className="grid grid-cols-2 gap-2 mb-2 text-[9px]">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Structure:</span>
                <span className={`font-mono ${
                  ultimateAnalysis.smc?.marketStructure?.includes('BULLISH') ? 'text-green-400' :
                  ultimateAnalysis.smc?.marketStructure?.includes('BEARISH') ? 'text-red-400' : 'text-yellow-400'
                }`}>{ultimateAnalysis.smc?.marketStructure || 'ANALYZING'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Zone:</span>
                <span className={`font-mono ${
                  ultimateAnalysis.smc?.premiumDiscount === 'DISCOUNT' ? 'text-green-400' :
                  ultimateAnalysis.smc?.premiumDiscount === 'PREMIUM' ? 'text-red-400' : 'text-yellow-400'
                }`}>{ultimateAnalysis.smc?.premiumDiscount || 'N/A'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Kill Zone:</span>
                <span className={`font-mono ${
                  ultimateAnalysis.ict?.killZone === 'LONDON' || ultimateAnalysis.ict?.killZone === 'NY' ? 'text-green-400' :
                  ultimateAnalysis.ict?.killZone === 'ASIAN' ? 'text-blue-400' : 'text-muted-foreground'
                }`}>{ultimateAnalysis.ict?.killZone || 'DEAD'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Wyckoff:</span>
                <span className={`font-mono ${
                  ultimateAnalysis.wyckoff?.phase === 'ACCUMULATION' || ultimateAnalysis.wyckoff?.phase === 'MARKUP' ? 'text-green-400' :
                  ultimateAnalysis.wyckoff?.phase === 'DISTRIBUTION' || ultimateAnalysis.wyckoff?.phase === 'MARKDOWN' ? 'text-red-400' : 'text-yellow-400'
                }`}>{ultimateAnalysis.wyckoff?.phase || 'N/A'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Wave:</span>
                <span className="font-mono text-amber-400">
                  {ultimateAnalysis.elliott?.currentWave || '?'} ({ultimateAnalysis.elliott?.waveDirection || 'N/A'})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Composite Man:</span>
                <span className={`font-mono ${
                  ultimateAnalysis.wyckoff?.compositeMan === 'BUYING' ? 'text-green-400' :
                  ultimateAnalysis.wyckoff?.compositeMan === 'SELLING' ? 'text-red-400' : 'text-yellow-400'
                }`}>{ultimateAnalysis.wyckoff?.compositeMan || 'NEUTRAL'}</span>
              </div>
            </div>

            {/* Flaw Detection */}
            {ultimateAnalysis.flawDetection && ultimateAnalysis.flawDetection.flaws.length > 0 && (
              <div className="p-1.5 rounded bg-red-500/10 border border-red-500/30 mb-2">
                <div className="flex items-center gap-1 mb-1">
                  <AlertTriangle className="h-3 w-3 text-red-400" />
                  <span className="text-[9px] font-bold text-red-400">FLAWS DETECTED ({ultimateAnalysis.flawDetection.flaws.length})</span>
                </div>
                <div className="space-y-0.5">
                  {ultimateAnalysis.flawDetection.flaws.slice(0, 3).map((flaw, i) => (
                    <div key={i} className="text-[8px] text-red-300">
                      • {flaw.description} ({flaw.severity})
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 7-Layer Validation Status */}
            {ultimateAnalysis.validation && (
              <div className="grid grid-cols-7 gap-0.5">
                {[
                  { name: 'REG', passed: ultimateAnalysis.validation.layer1_MarketRegime.passed },
                  { name: 'SMC', passed: ultimateAnalysis.validation.layer2_SMC.passed },
                  { name: 'ICT', passed: ultimateAnalysis.validation.layer3_ICT.passed },
                  { name: 'CNF', passed: ultimateAnalysis.validation.layer4_Confluence.passed },
                  { name: 'R:R', passed: ultimateAnalysis.validation.layer5_RiskReward.passed },
                  { name: 'TIM', passed: ultimateAnalysis.validation.layer6_Timing.passed },
                  { name: 'FLW', passed: ultimateAnalysis.validation.layer7_Flaw.passed },
                ].map((layer, i) => (
                  <div key={i} className={`p-1 rounded text-center text-[7px] ${
                    layer.passed ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
                  }`}>
                    {layer.name}
                  </div>
                ))}
              </div>
            )}

            {/* Ultimate Stats */}
            <div className="grid grid-cols-4 gap-1 mt-2 text-[8px]">
              <div className="text-center">
                <div className="text-muted-foreground">Analyzed</div>
                <div className="text-foreground font-mono">{ultimateStats.totalAnalyzed}</div>
              </div>
              <div className="text-center">
                <div className="text-muted-foreground">Flaws Found</div>
                <div className="text-red-400 font-mono">{ultimateStats.flawsDetected}</div>
              </div>
              <div className="text-center">
                <div className="text-muted-foreground">Avoided</div>
                <div className="text-yellow-400 font-mono">{ultimateStats.flawsAvoided}</div>
              </div>
              <div className="text-center">
                <div className="text-muted-foreground">Perfect</div>
                <div className="text-green-400 font-mono">{ultimateStats.perfectTrades}</div>
              </div>
            </div>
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

        {/* XAUUSD Scalping Mode Toggle */}
        <div className={`flex items-center justify-between p-3 rounded border ${xauusdMode ? 'bg-yellow-500/20 border-yellow-500/40' : 'bg-muted/50 border-border'}`}>
          <div className="flex items-center gap-2">
            <Crown className={`h-5 w-5 ${xauusdMode ? 'text-yellow-500' : 'text-muted-foreground'}`} />
            <div>
              <p className={`text-sm font-medium ${xauusdMode ? 'text-yellow-500' : 'text-muted-foreground'}`}>GOLD SCALPING</p>
              <p className="text-xs text-muted-foreground">
                {xauusdMode ? 'XAUUSD Only Mode' : 'All symbols active'}
              </p>
            </div>
          </div>
          <Switch
            checked={xauusdMode}
            onCheckedChange={toggleXauusdMode}
            data-testid="xauusd-mode-toggle"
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
      )}
    </Card>
  );
}
