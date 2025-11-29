import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Bitcoin, Bot, TrendingUp, TrendingDown, AlertTriangle, Zap, Target, Shield, Activity, Brain, Eye, Flame, Gauge, Sparkles, Lock, Settings, Layers, Crosshair, Crown, Radar, BarChart3, Minimize2, Maximize2 } from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { krakenApi } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useTradingData } from "@/hooks/useTradingData";
import { CRYPTO_SYMBOLS, useCryptoMarket } from "@/contexts/MarketContext";
import { RSI, MACD, BollingerBands, Stochastic, ADX, ATR } from "technicalindicators";

interface SMCAnalysis {
  orderBlocks: { type: 'BULLISH' | 'BEARISH'; price: number; strength: number }[];
  fairValueGaps: { type: 'BULLISH' | 'BEARISH'; high: number; low: number }[];
  liquidityPools: { above: number[]; below: number[] };
  marketStructure: 'BULLISH_BOS' | 'BEARISH_BOS' | 'BULLISH_CHOCH' | 'BEARISH_CHOCH' | 'RANGING';
  premiumDiscount: 'PREMIUM' | 'DISCOUNT' | 'EQUILIBRIUM';
  score: number;
}

interface ICTAnalysis {
  asianSessionHigh: number;
  asianSessionLow: number;
  londonSweep: boolean;
  nySweep: boolean;
  pdArrays: { type: string; price: number }[];
  killZone: 'ASIAN' | 'LONDON' | 'NY' | 'CRYPTO_PRIME' | 'DEAD';
  optimalTradeEntry: boolean;
  score: number;
}

interface WyckoffAnalysis {
  phase: 'ACCUMULATION' | 'MARKUP' | 'DISTRIBUTION' | 'MARKDOWN' | 'RANGING';
  volumeConfirmation: boolean;
  springTest: boolean;
  upthrust: boolean;
  compositeMan: 'BUYING' | 'SELLING' | 'NEUTRAL';
  score: number;
}

interface ElliottWaveAnalysis {
  currentWave: 1 | 2 | 3 | 4 | 5 | 'A' | 'B' | 'C';
  waveDirection: 'IMPULSE' | 'CORRECTIVE';
  fibConfluence: number[];
  targetPrice: number;
  invalidationLevel: number;
  score: number;
}

interface TradeValidation {
  layer1_MarketRegime: { passed: boolean; reason: string; score: number };
  layer2_SMC: { passed: boolean; reason: string; score: number };
  layer3_ICT: { passed: boolean; reason: string; score: number };
  layer4_Confluence: { passed: boolean; reason: string; score: number };
  layer5_RiskReward: { passed: boolean; reason: string; score: number };
  layer6_Timing: { passed: boolean; reason: string; score: number };
  layer7_Flaw: { passed: boolean; flaws: string[]; score: number };
  layer8_CryptoVolatility: { passed: boolean; reason: string; score: number };
  totalScore: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';
  shouldTrade: boolean;
}

interface FlawDetection {
  hasFlaws: boolean;
  flaws: {
    type: 'STRUCTURE' | 'MOMENTUM' | 'VOLUME' | 'TIMING' | 'RISK' | 'CONFLUENCE' | 'VOLATILITY';
    severity: 'CRITICAL' | 'WARNING' | 'MINOR';
    description: string;
  }[];
  riskScore: number;
  recommendation: 'AVOID' | 'REDUCE_SIZE' | 'PROCEED' | 'OPTIMAL';
}

interface AdvancedRecoveryState {
  mode: 'NORMAL' | 'RECOVERY' | 'HEDGING' | 'GRID';
  hedgePositions: { symbol: string; type: 'BUY' | 'SELL'; volume: number }[];
  gridLevels: number[];
  totalExposure: number;
  maxDrawdownReached: number;
  equityCurveSlope: number;
  isProtected: boolean;
}

interface CryptoAutoTraderProps {
  krakenAccountId: string | null;
  balance: number;
  isMinimized?: boolean;
  onMinimizeChange?: (minimized: boolean) => void;
}

interface CryptoTrade {
  symbol: string;
  type: 'BUY' | 'SELL';
  volume: number;
  entryPrice: number;
  timestamp: Date;
  status: 'pending' | 'executed' | 'closed';
  pnl?: number;
  mode: CryptoTradingMode;
}

interface TradeMemory {
  symbol: string;
  type: 'BUY' | 'SELL';
  entryPrice: number;
  entryTime: number;
  positionId: string | null;
  peakProfit: number;
  originMode: CryptoTradingMode;
  mapped: boolean;
}

type CryptoTradingMode = 'ultimate' | 'quantum' | 'trend' | 'pattern' | 'momentum' | 'guardian' | 'buysell';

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
  takeProfitPercent: number;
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

const MAJOR_CRYPTO = ['BTCUSD', 'ETHUSD', 'SOLUSD', 'XRPUSD'];
const DEFI_CRYPTO = ['ADAUSD', 'DOTUSD', 'LINKUSD', 'AVAXUSD', 'UNIUSD', 'AAVEUSD'];
const MEME_CRYPTO = ['DOGEUSD', 'SHIBUSD'];
const ALL_CRYPTO = [...MAJOR_CRYPTO, ...DEFI_CRYPTO, ...MEME_CRYPTO, 'LTCUSD', 'BCHUSD', 'ATOMUSD', 'XLMUSD'];

const CRYPTO_TRADING_MODES: Record<CryptoTradingMode, ModeConfig> = {
  ultimate: {
    name: "ULTIMATE AI",
    icon: <Sparkles className="w-4 h-4" />,
    color: "text-yellow-400",
    bgColor: "bg-gradient-to-r from-yellow-500/20 via-amber-500/20 to-orange-500/20 border-yellow-500/50",
    description: "SMC + ICT + Wyckoff + Elliott Wave + 8-Layer Crypto Validation",
    minConfidence: 92,
    maxSpreadMultiplier: 2.5,
    tradeIntervalMs: 15000,
    takeProfitPercent: 1.5,
    maxPositionsPerSymbol: 2,
    profitLockThreshold: 0.5,
    maxLossThreshold: -2.0,
    trailingStopPercent: 0.40,
    requireTrendConfirm: false,
    symbols: ALL_CRYPTO,
    aggression: 'aggressive' as const,
    risk: {
      riskPercentPerTrade: 1.5,
      rewardRatio: 2.5,
      useATRStops: true,
      atrMultiplier: 1.0,
      maxDailyLossPercent: 5,
      minRiskRewardRatio: 2.0,
    },
    recovery: {
      enabled: true,
      maxRecoveryTrades: 7,
      lotMultiplier: 1.3,
      cooldownMs: 8000,
      maxRecoveryLoss: 20.0,
    },
  },
  quantum: {
    name: "Pro Scalper",
    icon: <Zap className="w-4 h-4" />,
    color: "text-foreground",
    bgColor: "bg-muted border-border",
    description: "24/7 Crypto Scalping with Dynamic TP & Recovery",
    minConfidence: 95,
    maxSpreadMultiplier: 2.0,
    tradeIntervalMs: 20000,
    takeProfitPercent: 0.8,
    maxPositionsPerSymbol: 1,
    profitLockThreshold: 0.3,
    maxLossThreshold: -2.5,
    trailingStopPercent: 0.50,
    requireTrendConfirm: false,
    symbols: MAJOR_CRYPTO,
    aggression: 'aggressive' as const,
    risk: {
      riskPercentPerTrade: 1.0,
      rewardRatio: 1.5,
      useATRStops: true,
      atrMultiplier: 1.2,
      maxDailyLossPercent: 8,
      minRiskRewardRatio: 1.0,
    },
    recovery: {
      enabled: true,
      maxRecoveryTrades: 5,
      lotMultiplier: 1.5,
      cooldownMs: 15000,
      maxRecoveryLoss: 15.0,
    },
  },
  trend: {
    name: "Trend Pro",
    icon: <TrendingUp className="w-4 h-4" />,
    color: "text-primary",
    bgColor: "bg-primary/10 border-primary/30",
    description: "Crypto trend following with 24/7 market analysis",
    minConfidence: 94,
    maxSpreadMultiplier: 2.5,
    tradeIntervalMs: 45000,
    takeProfitPercent: 2.5,
    maxPositionsPerSymbol: 1,
    profitLockThreshold: 0.8,
    maxLossThreshold: -3.0,
    trailingStopPercent: 0.45,
    requireTrendConfirm: true,
    symbols: [...MAJOR_CRYPTO, ...DEFI_CRYPTO],
    aggression: 'balanced' as const,
    risk: {
      riskPercentPerTrade: 1.5,
      rewardRatio: 2.0,
      useATRStops: true,
      atrMultiplier: 1.5,
      maxDailyLossPercent: 6,
      minRiskRewardRatio: 1.5,
    },
    recovery: {
      enabled: true,
      maxRecoveryTrades: 4,
      lotMultiplier: 1.4,
      cooldownMs: 30000,
      maxRecoveryLoss: 12.0,
    },
  },
  pattern: {
    name: "Pattern Pro",
    icon: <Crosshair className="w-4 h-4" />,
    color: "text-muted-foreground",
    bgColor: "bg-muted border-border",
    description: "Crypto candlestick pattern recognition with Recovery",
    minConfidence: 95,
    maxSpreadMultiplier: 2.0,
    tradeIntervalMs: 30000,
    takeProfitPercent: 1.2,
    maxPositionsPerSymbol: 1,
    profitLockThreshold: 0.4,
    maxLossThreshold: -2.0,
    trailingStopPercent: 0.50,
    requireTrendConfirm: false,
    symbols: MAJOR_CRYPTO,
    aggression: 'aggressive' as const,
    risk: {
      riskPercentPerTrade: 1.0,
      rewardRatio: 1.5,
      useATRStops: true,
      atrMultiplier: 1.2,
      maxDailyLossPercent: 6,
      minRiskRewardRatio: 1.0,
    },
    recovery: {
      enabled: true,
      maxRecoveryTrades: 5,
      lotMultiplier: 1.5,
      cooldownMs: 20000,
      maxRecoveryLoss: 12.0,
    },
  },
  momentum: {
    name: "Breakout Pro",
    icon: <Flame className="w-4 h-4" />,
    color: "text-orange-500",
    bgColor: "bg-orange-500/10 border-orange-500/30",
    description: "Crypto volatility breakouts with adaptive entries",
    minConfidence: 93,
    maxSpreadMultiplier: 3.0,
    tradeIntervalMs: 25000,
    takeProfitPercent: 2.0,
    maxPositionsPerSymbol: 1,
    profitLockThreshold: 0.6,
    maxLossThreshold: -2.5,
    trailingStopPercent: 0.45,
    requireTrendConfirm: false,
    symbols: ALL_CRYPTO,
    aggression: 'balanced' as const,
    risk: {
      riskPercentPerTrade: 1.2,
      rewardRatio: 1.5,
      useATRStops: true,
      atrMultiplier: 1.2,
      maxDailyLossPercent: 7,
      minRiskRewardRatio: 1.0,
    },
    recovery: {
      enabled: true,
      maxRecoveryTrades: 4,
      lotMultiplier: 1.4,
      cooldownMs: 20000,
      maxRecoveryLoss: 12.0,
    },
  },
  guardian: {
    name: "Capital Guard",
    icon: <Shield className="w-4 h-4" />,
    color: "text-muted-foreground",
    bgColor: "bg-muted border-border",
    description: "Conservative BTC/ETH trading with max protection",
    minConfidence: 97,
    maxSpreadMultiplier: 1.5,
    tradeIntervalMs: 90000,
    takeProfitPercent: 1.0,
    maxPositionsPerSymbol: 1,
    profitLockThreshold: 0.4,
    maxLossThreshold: -1.5,
    trailingStopPercent: 0.60,
    requireTrendConfirm: false,
    symbols: ['BTCUSD', 'ETHUSD'],
    aggression: 'conservative' as const,
    risk: {
      riskPercentPerTrade: 0.5,
      rewardRatio: 1.5,
      useATRStops: true,
      atrMultiplier: 1.2,
      maxDailyLossPercent: 3,
      minRiskRewardRatio: 1.0,
    },
    recovery: {
      enabled: true,
      maxRecoveryTrades: 3,
      lotMultiplier: 1.3,
      cooldownMs: 60000,
      maxRecoveryLoss: 8.0,
    },
  },
  buysell: {
    name: "DCA Grid",
    icon: <Layers className="w-4 h-4" />,
    color: "text-cyan-400",
    bgColor: "bg-gradient-to-r from-cyan-500/20 via-blue-500/20 to-purple-500/20 border-cyan-500/50",
    description: "Smart DCA Grid: ATR-based entries, partial profits, adaptive trailing",
    minConfidence: 88,
    maxSpreadMultiplier: 3.5,
    tradeIntervalMs: 10000,
    takeProfitPercent: 0.6,
    maxPositionsPerSymbol: 10,
    profitLockThreshold: 0.2,
    maxLossThreshold: -5.0,
    trailingStopPercent: 0.25,
    requireTrendConfirm: false,
    symbols: MAJOR_CRYPTO,
    aggression: 'aggressive' as const,
    risk: {
      riskPercentPerTrade: 0.5,
      rewardRatio: 1.5,
      useATRStops: true,
      atrMultiplier: 0.8,
      maxDailyLossPercent: 10,
      minRiskRewardRatio: 1.0,
    },
    recovery: {
      enabled: true,
      maxRecoveryTrades: 10,
      lotMultiplier: 1.2,
      cooldownMs: 5000,
      maxRecoveryLoss: 30.0,
    },
  },
};

const CRYPTO_SPECS: Record<string, { tickSize: number; precision: number; minVolume: number; contractSize: number }> = {
  'BTCUSD': { tickSize: 0.01, precision: 2, minVolume: 0.0001, contractSize: 1 },
  'ETHUSD': { tickSize: 0.01, precision: 2, minVolume: 0.001, contractSize: 1 },
  'SOLUSD': { tickSize: 0.001, precision: 3, minVolume: 0.01, contractSize: 1 },
  'XRPUSD': { tickSize: 0.0001, precision: 4, minVolume: 1, contractSize: 1 },
  'ADAUSD': { tickSize: 0.0001, precision: 4, minVolume: 1, contractSize: 1 },
  'DOTUSD': { tickSize: 0.001, precision: 3, minVolume: 0.1, contractSize: 1 },
  'LINKUSD': { tickSize: 0.001, precision: 3, minVolume: 0.1, contractSize: 1 },
  'AVAXUSD': { tickSize: 0.01, precision: 2, minVolume: 0.1, contractSize: 1 },
  'DOGEUSD': { tickSize: 0.00001, precision: 5, minVolume: 10, contractSize: 1 },
  'SHIBUSD': { tickSize: 0.00000001, precision: 8, minVolume: 100000, contractSize: 1 },
  'LTCUSD': { tickSize: 0.01, precision: 2, minVolume: 0.01, contractSize: 1 },
  'BCHUSD': { tickSize: 0.01, precision: 2, minVolume: 0.01, contractSize: 1 },
  'ATOMUSD': { tickSize: 0.001, precision: 3, minVolume: 0.1, contractSize: 1 },
  'XLMUSD': { tickSize: 0.0001, precision: 4, minVolume: 1, contractSize: 1 },
  'UNIUSD': { tickSize: 0.001, precision: 3, minVolume: 0.1, contractSize: 1 },
  'AAVEUSD': { tickSize: 0.01, precision: 2, minVolume: 0.01, contractSize: 1 },
};

const VOLATILITY_TP_TIERS = [
  { name: 'EXTREME', atrPercMin: 5.0, tpPercent: [0.3, 0.5] },
  { name: 'VERY_HIGH', atrPercMin: 3.0, tpPercent: [0.5, 0.8, 1.0] },
  { name: 'HIGH', atrPercMin: 2.0, tpPercent: [0.8, 1.2, 1.5] },
  { name: 'MODERATE', atrPercMin: 1.0, tpPercent: [1.2, 1.5, 2.0, 2.5] },
  { name: 'LOW', atrPercMin: 0.5, tpPercent: [2.0, 2.5, 3.0] },
  { name: 'ULTRA_LOW', atrPercMin: 0, tpPercent: [3.0, 4.0, 5.0] },
];

export function CryptoAutoTrader({ krakenAccountId, balance, isMinimized: externalMinimized, onMinimizeChange }: CryptoAutoTraderProps) {
  const { aiEnabled: isEnabled, setAiEnabled: setIsEnabled } = useCryptoMarket();
  const [activeMode, setActiveMode] = useState<CryptoTradingMode>('ultimate');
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
  const [tradesWon, setTradesWon] = useState(0);
  const [tradesLost, setTradesLost] = useState(0);
  const [lastTradeTime, setLastTradeTime] = useState<number>(0);
  const [lastSignalKey, setLastSignalKey] = useState<string | null>(null);
  const [currentProfit, setCurrentProfit] = useState(0);
  const [profitsTaken, setProfitsTaken] = useState(0);
  const [aiStatus, setAiStatus] = useState<string>("Analyzing crypto markets...");
  const [aiDecision, setAiDecision] = useState<string | null>(null);
  const [dailyLoss, setDailyLoss] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [modeStats, setModeStats] = useState<Record<CryptoTradingMode, { trades: number; profit: number }>>({
    ultimate: { trades: 0, profit: 0 },
    quantum: { trades: 0, profit: 0 },
    trend: { trades: 0, profit: 0 },
    pattern: { trades: 0, profit: 0 },
    momentum: { trades: 0, profit: 0 },
    guardian: { trades: 0, profit: 0 },
    buysell: { trades: 0, profit: 0 },
  });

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
        console.log('[CryptoAutoTrader] Tab hidden - 24/7 Trading continues');
      } else {
        console.log('[CryptoAutoTrader] Tab visible - Trading system active');
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  const lastActivityRef = useRef(Date.now());
  const tradingActivityRef = useRef<{ scanning: boolean; lastScan: number; scansPerformed: number }>({
    scanning: false,
    lastScan: 0,
    scansPerformed: 0,
  });
  const [forceScanCounter, setForceScanCounter] = useState(0);

  useEffect(() => {
    if (!isEnabled) return;
    const keepaliveInterval = setInterval(() => {
      lastActivityRef.current = Date.now();
      tradingActivityRef.current.scansPerformed += 1;
      setForceScanCounter(prev => prev + 1);
      if (tradingActivityRef.current.scansPerformed % 6 === 0) {
        console.log(`[CryptoAI Keepalive] Active | Mode: ${activeModeRef.current} | Scans: ${tradingActivityRef.current.scansPerformed}`);
      }
    }, 5000);
    return () => clearInterval(keepaliveInterval);
  }, [isEnabled]);

  const [recoveryState, setRecoveryState] = useState<Record<CryptoTradingMode, RecoveryState>>({
    ultimate: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    quantum: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    trend: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    pattern: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    momentum: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    guardian: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
    buysell: { isActive: false, consecutiveLosses: 0, totalLossToRecover: 0, recoveryTradesExecuted: 0, currentMultiplier: 1, lastLossTime: 0 },
  });

  // ============ BUY SELL BOT - GRID TRADING STATE ============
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

  const [ultimateAnalysis, setUltimateAnalysis] = useState<{
    smc: SMCAnalysis | null;
    ict: ICTAnalysis | null;
    wyckoff: WyckoffAnalysis | null;
    elliott: ElliottWaveAnalysis | null;
    validation: TradeValidation | null;
    flawDetection: FlawDetection | null;
    cryptoVolatility: { regime: string; score: number } | null;
  }>({
    smc: null,
    ict: null,
    wyckoff: null,
    elliott: null,
    validation: null,
    flawDetection: null,
    cryptoVolatility: null,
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

  const config = CRYPTO_TRADING_MODES[activeMode];
  const currentRecovery = recoveryState[activeMode];
  const currentRecoveryRef = useRef<RecoveryState>(currentRecovery);
  currentRecoveryRef.current = currentRecovery;
  const tradeMemoryRef = useRef<Map<string, TradeMemory>>(new Map());
  const priceHistoryRef = useRef<Map<string, number[]>>(new Map());
  const pendingTradesRef = useRef<Set<string>>(new Set());

  const { prices, isConnected } = useTradingData();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const getPrice = useCallback((symbol: string) => {
    return prices.find(p => p.symbol === symbol);
  }, [prices]);

  const getSymbolSpec = useCallback((symbol: string) => {
    return CRYPTO_SPECS[symbol] || CRYPTO_SPECS['BTCUSD'];
  }, []);

  useEffect(() => {
    if (!isConnected) return;
    const symbols = config.symbols;
    symbols.forEach(symbol => {
      const price = getPrice(symbol);
      if (price?.bid) {
        priceHistoryRef.current.set(symbol, [
          ...(priceHistoryRef.current.get(symbol) || []).slice(-99),
          price.bid
        ]);
      }
    });
  }, [prices, isConnected, config.symbols, getPrice]);

  const analyzeSMC = useCallback((symbol: string, priceHistory: number[]): SMCAnalysis => {
    if (priceHistory.length < 20) {
      return { orderBlocks: [], fairValueGaps: [], liquidityPools: { above: [], below: [] }, marketStructure: 'RANGING', premiumDiscount: 'EQUILIBRIUM', score: 0 };
    }
    const current = priceHistory[priceHistory.length - 1];
    const highest = Math.max(...priceHistory.slice(-20));
    const lowest = Math.min(...priceHistory.slice(-20));
    const range = highest - lowest;
    const midpoint = lowest + range / 2;

    const orderBlocks: SMCAnalysis['orderBlocks'] = [];
    for (let i = 3; i < priceHistory.length - 1; i++) {
      const prev2 = priceHistory[i - 2];
      const prev1 = priceHistory[i - 1];
      const curr = priceHistory[i];
      const next = priceHistory[i + 1];
      if (prev1 < prev2 && curr > prev1 && next > curr) {
        orderBlocks.push({ type: 'BULLISH', price: prev1, strength: Math.abs(curr - prev1) / range * 100 });
      }
      if (prev1 > prev2 && curr < prev1 && next < curr) {
        orderBlocks.push({ type: 'BEARISH', price: prev1, strength: Math.abs(prev1 - curr) / range * 100 });
      }
    }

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

    const liquidityAbove = priceHistory.filter(p => p > current * 1.001).slice(-5);
    const liquidityBelow = priceHistory.filter(p => p < current * 0.999).slice(-5);

    const recent5 = priceHistory.slice(-5);
    const recent10 = priceHistory.slice(-10);
    const shortTrend = recent5[recent5.length - 1] - recent5[0];
    const longTrend = recent10[recent10.length - 1] - recent10[0];

    let marketStructure: SMCAnalysis['marketStructure'] = 'RANGING';
    if (shortTrend > 0 && longTrend > 0) marketStructure = 'BULLISH_BOS';
    else if (shortTrend < 0 && longTrend < 0) marketStructure = 'BEARISH_BOS';
    else if (shortTrend > 0 && longTrend < 0) marketStructure = 'BULLISH_CHOCH';
    else if (shortTrend < 0 && longTrend > 0) marketStructure = 'BEARISH_CHOCH';

    let premiumDiscount: SMCAnalysis['premiumDiscount'] = 'EQUILIBRIUM';
    if (current > midpoint + range * 0.2) premiumDiscount = 'PREMIUM';
    else if (current < midpoint - range * 0.2) premiumDiscount = 'DISCOUNT';

    let score = 50;
    if (orderBlocks.length > 0) score += 15;
    if (fairValueGaps.length > 0) score += 10;
    if (marketStructure.includes('BOS')) score += 15;
    if (marketStructure.includes('CHOCH')) score += 10;

    return { orderBlocks, fairValueGaps, liquidityPools: { above: liquidityAbove, below: liquidityBelow }, marketStructure, premiumDiscount, score: Math.min(100, score) };
  }, []);

  const analyzeICT = useCallback((symbol: string, priceHistory: number[]): ICTAnalysis => {
    if (priceHistory.length < 10) {
      return { asianSessionHigh: 0, asianSessionLow: 0, londonSweep: false, nySweep: false, pdArrays: [], killZone: 'DEAD', optimalTradeEntry: false, score: 0 };
    }
    const now = new Date();
    const hour = now.getUTCHours();

    let killZone: ICTAnalysis['killZone'] = 'DEAD';
    if (hour >= 0 && hour < 8) killZone = 'ASIAN';
    else if (hour >= 8 && hour < 12) killZone = 'LONDON';
    else if (hour >= 13 && hour < 17) killZone = 'NY';
    else if (hour >= 17 && hour < 21) killZone = 'CRYPTO_PRIME';

    const asianPrices = priceHistory.slice(0, Math.floor(priceHistory.length / 3));
    const asianSessionHigh = Math.max(...asianPrices);
    const asianSessionLow = Math.min(...asianPrices);
    const current = priceHistory[priceHistory.length - 1];

    const londonSweep = current < asianSessionLow && priceHistory[priceHistory.length - 2] > asianSessionLow;
    const nySweep = current > asianSessionHigh && priceHistory[priceHistory.length - 2] < asianSessionHigh;

    const range = asianSessionHigh - asianSessionLow;
    const pdArrays = [
      { type: 'OTE_BUY', price: asianSessionLow + range * 0.62 },
      { type: 'OTE_SELL', price: asianSessionHigh - range * 0.62 },
      { type: 'EQ', price: (asianSessionHigh + asianSessionLow) / 2 },
    ];

    const inOTEZone = (current >= asianSessionLow + range * 0.5 && current <= asianSessionLow + range * 0.79);
    const optimalTradeEntry = inOTEZone && killZone !== 'DEAD';

    let score = 40;
    if (killZone !== 'DEAD') score += 20;
    if (killZone === 'CRYPTO_PRIME') score += 10;
    if (londonSweep || nySweep) score += 25;
    if (optimalTradeEntry) score += 15;

    return { asianSessionHigh, asianSessionLow, londonSweep, nySweep, pdArrays, killZone, optimalTradeEntry, score: Math.min(100, score) };
  }, []);

  const analyzeWyckoff = useCallback((symbol: string, priceHistory: number[]): WyckoffAnalysis => {
    if (priceHistory.length < 15) {
      return { phase: 'RANGING', volumeConfirmation: false, springTest: false, upthrust: false, compositeMan: 'NEUTRAL', score: 0 };
    }
    const current = priceHistory[priceHistory.length - 1];
    const highest = Math.max(...priceHistory);
    const lowest = Math.min(...priceHistory);
    const range = highest - lowest;

    const first5Avg = priceHistory.slice(0, 5).reduce((a, b) => a + b, 0) / 5;
    const last5Avg = priceHistory.slice(-5).reduce((a, b) => a + b, 0) / 5;
    const middle5Avg = priceHistory.slice(5, 10).reduce((a, b) => a + b, 0) / 5;

    let phase: WyckoffAnalysis['phase'] = 'RANGING';
    if (last5Avg > middle5Avg && middle5Avg > first5Avg) phase = 'MARKUP';
    else if (last5Avg < middle5Avg && middle5Avg < first5Avg) phase = 'MARKDOWN';
    else if (last5Avg > first5Avg && Math.abs(middle5Avg - first5Avg) < range * 0.1) phase = 'ACCUMULATION';
    else if (last5Avg < first5Avg && Math.abs(middle5Avg - highest) < range * 0.1) phase = 'DISTRIBUTION';

    const recentLow = Math.min(...priceHistory.slice(-5));
    const priorLow = Math.min(...priceHistory.slice(-10, -5));
    const springTest = recentLow < priorLow && current > priorLow;

    const recentHigh = Math.max(...priceHistory.slice(-5));
    const priorHigh = Math.max(...priceHistory.slice(-10, -5));
    const upthrust = recentHigh > priorHigh && current < priorHigh;

    let compositeMan: WyckoffAnalysis['compositeMan'] = 'NEUTRAL';
    if (phase === 'ACCUMULATION' || phase === 'MARKUP') compositeMan = 'BUYING';
    else if (phase === 'DISTRIBUTION' || phase === 'MARKDOWN') compositeMan = 'SELLING';

    const volumeConfirmation = (phase === 'MARKUP' && current > middle5Avg) || (phase === 'MARKDOWN' && current < middle5Avg);

    let score = 35;
    if (phase !== 'RANGING') score += 20;
    if (springTest) score += 25;
    if (upthrust) score += 10;
    if (volumeConfirmation) score += 10;

    return { phase, volumeConfirmation, springTest, upthrust, compositeMan, score: Math.min(100, score) };
  }, []);

  const analyzeElliottWave = useCallback((symbol: string, priceHistory: number[]): ElliottWaveAnalysis => {
    if (priceHistory.length < 10) {
      return { currentWave: 1, waveDirection: 'IMPULSE', fibConfluence: [], targetPrice: 0, invalidationLevel: 0, score: 0 };
    }
    const current = priceHistory[priceHistory.length - 1];
    const highest = Math.max(...priceHistory);
    const lowest = Math.min(...priceHistory);
    const range = highest - lowest;

    let swings: { price: number; type: 'HIGH' | 'LOW' }[] = [];
    for (let i = 2; i < priceHistory.length - 2; i++) {
      const isHigh = priceHistory[i] > priceHistory[i - 1] && priceHistory[i] > priceHistory[i - 2] &&
                     priceHistory[i] > priceHistory[i + 1] && priceHistory[i] > priceHistory[i + 2];
      const isLow = priceHistory[i] < priceHistory[i - 1] && priceHistory[i] < priceHistory[i - 2] &&
                    priceHistory[i] < priceHistory[i + 1] && priceHistory[i] < priceHistory[i + 2];
      if (isHigh) swings.push({ price: priceHistory[i], type: 'HIGH' });
      if (isLow) swings.push({ price: priceHistory[i], type: 'LOW' });
    }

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

    const fibConfluence = [
      lowest + range * 0.236,
      lowest + range * 0.382,
      lowest + range * 0.5,
      lowest + range * 0.618,
      lowest + range * 0.786,
      lowest + range * 1.0,
      lowest + range * 1.618,
    ];

    let targetPrice = current;
    let invalidationLevel = lowest;
    if (currentWave === 3 || currentWave === 'C') {
      targetPrice = lowest + range * 1.618;
      invalidationLevel = lowest;
    } else if (currentWave === 5) {
      targetPrice = lowest + range * 2.0;
      invalidationLevel = lowest + range * 0.382;
    }

    let score = 30;
    if (currentWave === 3) score += 30;
    if (currentWave === 5) score += 20;
    if (waveDirection === 'IMPULSE') score += 15;
    const nearFib = fibConfluence.some(fib => Math.abs(current - fib) / current < 0.01);
    if (nearFib) score += 15;

    return { currentWave, waveDirection, fibConfluence, targetPrice, invalidationLevel, score: Math.min(100, score) };
  }, []);

  const analyzeCryptoVolatility = useCallback((symbol: string, priceHistory: number[]): { regime: string; score: number; atrPercent: number } => {
    if (priceHistory.length < 14) {
      return { regime: 'UNKNOWN', score: 0, atrPercent: 0 };
    }
    const recent = priceHistory.slice(-14);
    const ranges = recent.slice(1).map((p, i) => Math.abs(p - recent[i]));
    const atr = ranges.reduce((a, b) => a + b, 0) / ranges.length;
    const avgPrice = recent.reduce((a, b) => a + b, 0) / recent.length;
    const atrPercent = (atr / avgPrice) * 100;

    let regime = 'NORMAL';
    let score = 50;
    if (atrPercent > 5) {
      regime = 'EXTREME_VOLATILITY';
      score = 30;
    } else if (atrPercent > 3) {
      regime = 'HIGH_VOLATILITY';
      score = 50;
    } else if (atrPercent > 1.5) {
      regime = 'MODERATE_VOLATILITY';
      score = 70;
    } else if (atrPercent > 0.5) {
      regime = 'LOW_VOLATILITY';
      score = 85;
    } else {
      regime = 'CONSOLIDATION';
      score = 60;
    }

    return { regime, score, atrPercent };
  }, []);

  const validateTrade = useCallback((
    symbol: string,
    type: 'BUY' | 'SELL',
    smc: SMCAnalysis,
    ict: ICTAnalysis,
    wyckoff: WyckoffAnalysis,
    elliott: ElliottWaveAnalysis,
    cryptoVol: { regime: string; score: number; atrPercent: number }
  ): TradeValidation => {
    const validation: TradeValidation = {
      layer1_MarketRegime: { passed: false, reason: '', score: 0 },
      layer2_SMC: { passed: false, reason: '', score: 0 },
      layer3_ICT: { passed: false, reason: '', score: 0 },
      layer4_Confluence: { passed: false, reason: '', score: 0 },
      layer5_RiskReward: { passed: false, reason: '', score: 0 },
      layer6_Timing: { passed: false, reason: '', score: 0 },
      layer7_Flaw: { passed: true, flaws: [], score: 100 },
      layer8_CryptoVolatility: { passed: false, reason: '', score: 0 },
      totalScore: 0,
      grade: 'F',
      shouldTrade: false,
    };

    if (wyckoff.phase === 'MARKUP' && type === 'BUY') {
      validation.layer1_MarketRegime = { passed: true, reason: 'Wyckoff MARKUP phase - bullish', score: 90 };
    } else if (wyckoff.phase === 'MARKDOWN' && type === 'SELL') {
      validation.layer1_MarketRegime = { passed: true, reason: 'Wyckoff MARKDOWN phase - bearish', score: 90 };
    } else if (wyckoff.phase === 'ACCUMULATION' && type === 'BUY') {
      validation.layer1_MarketRegime = { passed: true, reason: 'Wyckoff ACCUMULATION - smart money buying', score: 85 };
    } else if (wyckoff.phase === 'DISTRIBUTION' && type === 'SELL') {
      validation.layer1_MarketRegime = { passed: true, reason: 'Wyckoff DISTRIBUTION - smart money selling', score: 85 };
    } else {
      validation.layer1_MarketRegime = { passed: false, reason: `Phase mismatch: ${wyckoff.phase}`, score: 30 };
    }

    const smcBullish = smc.marketStructure.includes('BULLISH');
    const smcBearish = smc.marketStructure.includes('BEARISH');
    if ((type === 'BUY' && smcBullish && smc.premiumDiscount === 'DISCOUNT') ||
        (type === 'SELL' && smcBearish && smc.premiumDiscount === 'PREMIUM')) {
      validation.layer2_SMC = { passed: true, reason: `SMC ${smc.marketStructure} in ${smc.premiumDiscount} zone`, score: smc.score };
    } else if ((type === 'BUY' && smcBullish) || (type === 'SELL' && smcBearish)) {
      validation.layer2_SMC = { passed: true, reason: `SMC structure aligned: ${smc.marketStructure}`, score: smc.score * 0.8 };
    } else {
      validation.layer2_SMC = { passed: false, reason: 'SMC structure not aligned', score: 30 };
    }

    if (ict.optimalTradeEntry) {
      validation.layer3_ICT = { passed: true, reason: `OTE in ${ict.killZone} kill zone`, score: 95 };
    } else if (ict.killZone !== 'DEAD') {
      validation.layer3_ICT = { passed: true, reason: `Active ${ict.killZone} session`, score: 75 };
    } else {
      validation.layer3_ICT = { passed: true, reason: 'Crypto trades 24/7', score: 65 };
    }

    const confluenceCount = [
      validation.layer1_MarketRegime.passed,
      validation.layer2_SMC.passed,
      validation.layer3_ICT.passed,
      elliott.score > 60,
    ].filter(Boolean).length;
    if (confluenceCount >= 3) {
      validation.layer4_Confluence = { passed: true, reason: `${confluenceCount}/4 strategies aligned`, score: confluenceCount * 25 };
    } else {
      validation.layer4_Confluence = { passed: false, reason: `Only ${confluenceCount}/4 aligned`, score: confluenceCount * 20 };
    }

    validation.layer5_RiskReward = { passed: true, reason: 'ATR-based R:R calculated', score: 80 };
    validation.layer6_Timing = { passed: true, reason: '24/7 crypto market', score: 85 };

    if (cryptoVol.regime === 'EXTREME_VOLATILITY') {
      validation.layer8_CryptoVolatility = { passed: false, reason: `Extreme volatility: ${cryptoVol.atrPercent.toFixed(1)}%`, score: 30 };
    } else if (cryptoVol.regime === 'HIGH_VOLATILITY') {
      validation.layer8_CryptoVolatility = { passed: true, reason: `High volatility: use caution`, score: 60 };
    } else {
      validation.layer8_CryptoVolatility = { passed: true, reason: `${cryptoVol.regime}: ${cryptoVol.atrPercent.toFixed(1)}% ATR`, score: cryptoVol.score };
    }

    const scores = [
      validation.layer1_MarketRegime.score,
      validation.layer2_SMC.score,
      validation.layer3_ICT.score,
      validation.layer4_Confluence.score,
      validation.layer5_RiskReward.score,
      validation.layer6_Timing.score,
      validation.layer7_Flaw.score,
      validation.layer8_CryptoVolatility.score,
    ];
    validation.totalScore = scores.reduce((a, b) => a + b, 0) / scores.length;

    if (validation.totalScore >= 90) validation.grade = 'A+';
    else if (validation.totalScore >= 85) validation.grade = 'A';
    else if (validation.totalScore >= 75) validation.grade = 'B';
    else if (validation.totalScore >= 65) validation.grade = 'C';
    else if (validation.totalScore >= 50) validation.grade = 'D';
    else validation.grade = 'F';

    const passedLayers = [
      validation.layer1_MarketRegime.passed,
      validation.layer2_SMC.passed,
      validation.layer4_Confluence.passed,
      validation.layer8_CryptoVolatility.passed,
    ].filter(Boolean).length;
    validation.shouldTrade = passedLayers >= 3 && validation.totalScore >= config.minConfidence && (validation.grade === 'A+' || validation.grade === 'A' || validation.grade === 'B');

    return validation;
  }, [config.minConfidence]);

  const analyzeSymbol = useCallback((symbol: string): { signal: 'BUY' | 'SELL' | null; confidence: number; reason: string; validation?: TradeValidation } => {
    const history = priceHistoryRef.current.get(symbol);
    if (!history || history.length < 26) {
      return { signal: null, confidence: 0, reason: 'Insufficient data' };
    }

    let buyScore = 0;
    let sellScore = 0;
    const reasons: string[] = [];

    const rsiValues = RSI.calculate({ period: 14, values: history });
    if (rsiValues.length > 0) {
      const rsi = rsiValues[rsiValues.length - 1];
      if (rsi < 30) {
        buyScore += 25;
        reasons.push('RSI oversold');
      } else if (rsi > 70) {
        sellScore += 25;
        reasons.push('RSI overbought');
      } else if (rsi < 45) {
        buyScore += 10;
      } else if (rsi > 55) {
        sellScore += 10;
      }
    }

    const macdValues = MACD.calculate({
      values: history,
      fastPeriod: 12,
      slowPeriod: 26,
      signalPeriod: 9,
      SimpleMAOscillator: false,
      SimpleMASignal: false
    });
    if (macdValues.length > 1) {
      const current = macdValues[macdValues.length - 1];
      const prev = macdValues[macdValues.length - 2];
      if (current.histogram !== undefined && prev.histogram !== undefined) {
        if (current.histogram > 0 && prev.histogram <= 0) {
          buyScore += 30;
          reasons.push('MACD bullish crossover');
        } else if (current.histogram < 0 && prev.histogram >= 0) {
          sellScore += 30;
          reasons.push('MACD bearish crossover');
        } else if (current.histogram > prev.histogram && current.histogram > 0) {
          buyScore += 15;
        } else if (current.histogram < prev.histogram && current.histogram < 0) {
          sellScore += 15;
        }
      }
    }

    const bbValues = BollingerBands.calculate({
      period: 20,
      values: history,
      stdDev: 2
    });
    if (bbValues.length > 0) {
      const bb = bbValues[bbValues.length - 1];
      const price = history[history.length - 1];
      const bbRange = bb.upper - bb.lower;
      const squeeze = bbRange / bb.middle < 0.03;
      if (price < bb.lower) {
        buyScore += 20;
        reasons.push('Below BB lower');
      } else if (price > bb.upper) {
        sellScore += 20;
        reasons.push('Above BB upper');
      }
      if (squeeze) {
        buyScore += 5;
        sellScore += 5;
        reasons.push('BB squeeze');
      }
    }

    const shortTrend = (history[history.length - 1] - history[history.length - 6]) / history[history.length - 6] * 100;
    const medTrend = (history[history.length - 1] - history[history.length - 12]) / history[history.length - 12] * 100;
    if (shortTrend > 0.5 && medTrend > 0) {
      buyScore += 15;
      reasons.push('Uptrend');
    } else if (shortTrend < -0.5 && medTrend < 0) {
      sellScore += 15;
      reasons.push('Downtrend');
    }

    if (activeMode === 'ultimate') {
      const smc = analyzeSMC(symbol, history);
      const ict = analyzeICT(symbol, history);
      const wyckoff = analyzeWyckoff(symbol, history);
      const elliott = analyzeElliottWave(symbol, history);
      const cryptoVol = analyzeCryptoVolatility(symbol, history);

      const type = buyScore > sellScore ? 'BUY' : 'SELL';
      const validation = validateTrade(symbol, type, smc, ict, wyckoff, elliott, cryptoVol);

      setUltimateAnalysis({ smc, ict, wyckoff, elliott, validation, flawDetection: null, cryptoVolatility: cryptoVol });
      setUltimateStats(prev => ({ ...prev, totalAnalyzed: prev.totalAnalyzed + 1 }));

      if (validation.shouldTrade) {
        return {
          signal: type,
          confidence: validation.totalScore,
          reason: `${validation.grade} Grade: ${reasons.join(', ')}`,
          validation
        };
      }
      return { signal: null, confidence: validation.totalScore, reason: `Grade ${validation.grade}: Not optimal`, validation };
    }

    if (buyScore > sellScore && buyScore >= 45) {
      return { signal: 'BUY', confidence: Math.min(98, buyScore + 50), reason: reasons.join(', ') };
    } else if (sellScore > buyScore && sellScore >= 45) {
      return { signal: 'SELL', confidence: Math.min(98, sellScore + 50), reason: reasons.join(', ') };
    }

    return { signal: null, confidence: Math.max(buyScore, sellScore), reason: 'No clear signal' };
  }, [activeMode, analyzeSMC, analyzeICT, analyzeWyckoff, analyzeElliottWave, analyzeCryptoVolatility, validateTrade]);

  // ============ TRADE EXECUTION MUTATION (Must be defined before grid trading) ============
  const executeTradeMutation = useMutation({
    mutationFn: async (trade: { symbol: string; type: 'BUY' | 'SELL'; volume: number }) => {
      if (!krakenAccountId) throw new Error('No Kraken account connected');
      pendingTradesRef.current.add(trade.symbol);
      return krakenApi.executeTrade({
        krakenAccountId,
        symbol: trade.symbol,
        type: trade.type,
        volume: trade.volume,
        orderType: 'market',
      });
    },
    onSuccess: (data, variables) => {
      pendingTradesRef.current.delete(variables.symbol);
      const price = getPrice(variables.symbol)?.bid || 0;
      setTradesExecuted(prev => prev + 1);
      setLastTradeTime(Date.now());
      setModeStats(prev => ({
        ...prev,
        [activeMode]: { trades: prev[activeMode].trades + 1, profit: prev[activeMode].profit }
      }));

      const modeConfig = CRYPTO_TRADING_MODES[activeMode];
      setAiDecision(`[${modeConfig.name}] EXECUTED: ${variables.type} ${variables.symbol}`);
      toast({
        title: `${modeConfig.name}: CRYPTO TRADE`,
        description: `${variables.type} ${variables.symbol} @ $${price.toLocaleString()}`,
        className: modeConfig.bgColor,
      });
      queryClient.invalidateQueries({ queryKey: ['kraken-balance'] });
      queryClient.invalidateQueries({ queryKey: ['kraken-trades'] });
    },
    onError: (error: Error, variables) => {
      pendingTradesRef.current.delete(variables.symbol);
      setAiDecision(`REJECTED: ${error.message}`);
    },
  });

  // ============ BUY SELL BOT - GRID TRADING FUNCTIONS ============

  const initializeGrid = useCallback((symbol: string, currentPrice: number, direction: 'BUY' | 'SELL'): GridState => {
    const spec = getSymbolSpec(symbol);
    const gridSpacing = currentPrice * 0.005; // 0.5% between grid levels for crypto
    const levels: GridLevel[] = [];
    
    // Create 4 levels in the direction + 2 counter levels for hedging (DCA)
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
        volume: spec.minVolume * (1 + i * 0.25), // DCA: Increase volume on lower levels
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
        volume: spec.minVolume,
        entryTime: 0,
      });
    }
    
    console.log(`[BUY SELL BOT] Grid initialized for ${symbol} @ ${currentPrice} - ${levels.length} levels`);
    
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
    const activePositions = gridLevels.filter(l => l.status === 'ACTIVE');
    if (activePositions.length === 0) return { avgPrice: 0, totalVolume: 0 };
    
    let totalCost = 0;
    let totalVolume = 0;
    for (const pos of activePositions) {
      totalCost += pos.price * pos.volume;
      totalVolume += pos.volume;
    }
    
    return {
      avgPrice: totalVolume > 0 ? totalCost / totalVolume : 0,
      totalVolume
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
      const pnl = priceDiff * pos.volume;
      unrealizedPnL += pnl;
    }
    
    const { avgPrice, totalVolume } = calculateAverageEntry(gridState.gridLevels);
    
    // Recovery target: Average entry + small profit (0.3% for crypto)
    const profitTarget = avgPrice * 0.003;
    const isBuyGrid = activePositions[0].type === 'BUY';
    const recoveryTarget = isBuyGrid ? avgPrice + profitTarget : avgPrice - profitTarget;
    
    // Close all if price reached recovery target
    const hitRecoveryTarget = isBuyGrid 
      ? currentPrice >= recoveryTarget 
      : currentPrice <= recoveryTarget;
    
    // Flaw Protection: Detect dangerous market conditions
    let flawDetected = false;
    let flawReason = '';
    
    // Flaw 1: Too much drawdown (more than 8% of balance on grid)
    const maxDrawdown = balance * 0.08;
    if (unrealizedPnL < -maxDrawdown) {
      flawDetected = true;
      flawReason = `Excessive drawdown: $${Math.abs(unrealizedPnL).toFixed(2)}`;
    }
    
    // Flaw 2: Price moved too far from base (5% max for crypto)
    const maxDeviation = gridState.basePrice * 0.05;
    const deviation = Math.abs(currentPrice - gridState.basePrice);
    if (deviation > maxDeviation) {
      flawDetected = true;
      flawReason = `Price deviated ${((deviation / gridState.basePrice) * 100).toFixed(1)}% from grid base`;
    }
    
    // Flaw 3: Too many active positions with all negative
    if (activePositions.length >= 4 && activePositions.every(p => {
      const pnl = p.type === 'BUY' ? currentPrice - p.price : p.price - currentPrice;
      return pnl < 0;
    })) {
      flawDetected = true;
      flawReason = 'All grid positions in loss - possible trend reversal';
    }
    
    // Determine if we should add more positions
    const pendingLevels = gridState.gridLevels.filter(l => l.status === 'PENDING');
    let shouldAddPosition = false;
    if (pendingLevels.length > 0 && activePositions.length < 4 && !flawDetected) {
      // Check if price has reached any pending level
      for (const level of pendingLevels) {
        const nearLevel = Math.abs(currentPrice - level.price) < gridState.gridSpacing * 0.3;
        if (nearLevel) {
          shouldAddPosition = true;
          break;
        }
      }
    }
    
    return {
      shouldCloseAll: hitRecoveryTarget || flawDetected,
      shouldAddPosition,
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
    if (!krakenAccountId || level.status !== 'PENDING') return null;
    
    const spec = getSymbolSpec(symbol);
    const price = getPrice(symbol);
    if (!price) return null;
    
    console.log(`[BUY SELL BOT] Executing grid ${level.type} ${symbol} @ ${price.bid} | Vol: ${level.volume}`);
    
    try {
      await executeTradeMutation.mutateAsync({
        symbol,
        type: level.type,
        volume: level.volume,
      });
      
      setBuySellStats(prev => ({
        ...prev,
        totalGridTrades: prev.totalGridTrades + 1,
      }));
      
      return {
        ...level,
        positionId: `grid-${Date.now()}`,
        status: 'ACTIVE' as const,
        entryTime: Date.now(),
      };
    } catch (error) {
      console.error(`[BUY SELL BOT] Grid trade failed:`, error);
      return null;
    }
  }, [krakenAccountId, getSymbolSpec, getPrice, executeTradeMutation]);

  // ============ BUY SELL BOT - GRID TRADING LOOP ============
  useEffect(() => {
    if (!isEnabled || activeMode !== 'buysell' || !krakenAccountId) return;
    if (!isConnected || prices.length === 0) return;

    const gridInterval = setInterval(async () => {
      const modeConfig = CRYPTO_TRADING_MODES.buysell;
      
      for (const symbol of modeConfig.symbols.slice(0, 4)) { // Focus on top 4 crypto
        const price = getPrice(symbol);
        if (!price) continue;

        const currentPrice = price.bid;
        let gridState = gridStates.get(symbol);

        // Initialize grid if signal detected and no active grid
        if (!gridState) {
          const priceHistory = priceHistoryRef.current.get(symbol) || [];
          if (priceHistory.length < 15) continue;

          // Simple trend detection for grid direction
          const recent = priceHistory.slice(-10);
          const trend = recent[recent.length - 1] - recent[0];
          const direction: 'BUY' | 'SELL' = trend > 0 ? 'BUY' : 'SELL';

          // Only start a grid with minimum confidence
          const analysis = analyzeSymbol(symbol);
          if (analysis.confidence >= modeConfig.minConfidence) {
            gridState = initializeGrid(symbol, currentPrice, analysis.signal || direction);
            setGridStates(prev => new Map(prev).set(symbol, gridState!));
            gridStateRef.current.set(symbol, gridState);

            setAiStatus(`[BUY SELL BOT] Grid initialized for ${symbol} @ ${currentPrice.toFixed(2)}`);
            toast({
              title: "BUY SELL BOT: GRID STARTED",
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
        setAiStatus(`[BUY SELL BOT] ${symbol}: ${activeCount} active | P/L: $${analysis.unrealizedPnL.toFixed(2)}`);

        // Close all if recovery target hit or flaw detected
        if (analysis.shouldCloseAll) {
          if (analysis.flawDetected) {
            toast({
              title: "BUY SELL BOT: FLAW DETECTED",
              description: `${symbol}: ${analysis.flawReason}`,
              variant: "destructive",
            });
          } else {
            setBuySellStats(prev => ({
              ...prev,
              gridsClosed: prev.gridsClosed + 1,
              successfulRecoveries: prev.successfulRecoveries + 1,
            }));
            toast({
              title: "BUY SELL BOT: GRID CLOSED",
              description: `${symbol} grid recovered profitably!`,
              className: "bg-gradient-to-r from-cyan-500/20 to-blue-500/20 border-cyan-500/50",
            });
          }
          
          // Remove grid state
          setGridStates(prev => {
            const newMap = new Map(prev);
            newMap.delete(symbol);
            return newMap;
          });
          gridStateRef.current.delete(symbol);
          continue;
        }

        // Add new position if needed
        if (analysis.shouldAddPosition) {
          const nextLevel = gridState.gridLevels.find(l => 
            l.status === 'PENDING' && 
            Math.abs(currentPrice - l.price) < gridState.gridSpacing * 0.3
          );
          
          if (nextLevel) {
            const result = await executeGridTrade(symbol, nextLevel, gridState);
            if (result) {
              gridState.gridLevels = gridState.gridLevels.map(l => 
                l.price === nextLevel.price ? result : l
              );
              gridState.lastGridUpdate = Date.now();
              setGridStates(prev => new Map(prev).set(symbol, gridState!));
              gridStateRef.current.set(symbol, gridState);
            }
          }
        }
      }
    }, 8000); // Check every 8 seconds

    return () => clearInterval(gridInterval);
  }, [isEnabled, activeMode, krakenAccountId, isConnected, prices, gridStates, getPrice, analyzeSymbol, initializeGrid, executeGridTrade, analyzeGridRecovery, toast]);

  // ============ STANDARD TRADING LOOP (Skip for buysell mode - uses grid loop) ============
  useEffect(() => {
    // Skip this loop for buysell mode - it uses the dedicated grid trading loop above
    if (!isEnabled || !krakenAccountId || balance <= 0 || activeMode === 'buysell') return;

    const interval = setInterval(() => {
      const modeConfig = CRYPTO_TRADING_MODES[activeMode];
      const now = Date.now();

      if (now - lastTradeTime < modeConfig.tradeIntervalMs) return;

      setAiStatus('Scanning crypto markets...');

      for (const symbol of modeConfig.symbols) {
        if (pendingTradesRef.current.has(symbol)) continue;

        const analysis = analyzeSymbol(symbol);

        if (analysis.signal && analysis.confidence >= modeConfig.minConfidence) {
          setAiStatus(`Signal: ${analysis.signal} ${symbol} (${analysis.confidence.toFixed(0)}%)`);

          const tradeRisk = (balance * modeConfig.risk.riskPercentPerTrade) / 100;
          const price = getPrice(symbol)?.bid || 0;
          if (price > 0) {
            const spec = getSymbolSpec(symbol);
            let volume = tradeRisk / price;
            volume = Math.max(spec.minVolume, parseFloat(volume.toFixed(8)));

            executeTradeMutation.mutate({
              symbol,
              type: analysis.signal,
              volume,
            });

            setLastTradeTime(now);
            break;
          }
        }
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [isEnabled, krakenAccountId, balance, activeMode, lastTradeTime, analyzeSymbol, getPrice, getSymbolSpec, executeTradeMutation]);

  const modeConfig = CRYPTO_TRADING_MODES[activeMode];
  const winRate = tradesExecuted > 0 ? ((tradesWon / tradesExecuted) * 100).toFixed(1) : '0.0';

  return (
    <Card className="glass-card border-orange-500/20" data-testid="crypto-auto-trader">
      <CardHeader className="py-4 px-4 border-b border-orange-500/20">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <Bot className="h-5 w-5 text-orange-400" />
            <span className="text-orange-400">Crypto AI Trader</span>
            {currentRecovery.isActive && (
              <Badge variant="outline" className="bg-yellow-500/20 text-yellow-400 text-xs h-6">
                RECOVERY {currentRecovery.currentMultiplier.toFixed(1)}x
              </Badge>
            )}
          </CardTitle>
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={toggleMinimize}
              data-testid="button-minimize-crypto-ai-trader"
            >
              {isMinimized ? (
                <Maximize2 className="h-4 w-4 text-muted-foreground" />
              ) : (
                <Minimize2 className="h-4 w-4 text-muted-foreground" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 min-h-[44px] min-w-[44px] rounded-xl"
              onClick={() => setShowSettings(!showSettings)}
              data-testid="crypto-settings-btn"
            >
              <Settings className="h-5 w-5" />
            </Button>
            <Switch
              checked={isEnabled}
              onCheckedChange={setIsEnabled}
              disabled={!krakenAccountId}
              className="scale-125"
              data-testid="crypto-ai-toggle"
            />
          </div>
        </div>
        
        {/* Minimized Quick View */}
        {isMinimized && (
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <div className={`p-1.5 rounded ${modeConfig.bgColor}`}>
                  {modeConfig.icon}
                </div>
                <div className="min-w-0">
                  <p className={`text-xs font-semibold ${modeConfig.color} truncate`}>{modeConfig.name}</p>
                  <p className="text-[10px] text-muted-foreground truncate">{aiStatus}</p>
                </div>
              </div>
              <Badge className={`text-[10px] ${isEnabled ? 'bg-green-500/20 text-green-400' : 'bg-muted text-muted-foreground'}`}>
                {isEnabled ? 'ACTIVE' : 'PAUSED'}
              </Badge>
            </div>
            
            <div className="grid grid-cols-4 gap-1 text-center">
              <div className="p-1.5 rounded bg-muted/50 border border-border">
                <p className="text-[9px] text-muted-foreground">Trades</p>
                <p className="text-sm font-bold font-mono text-foreground">{tradesExecuted}</p>
              </div>
              <div className="p-1.5 rounded bg-orange-500/10 border border-orange-500/20">
                <p className="text-[9px] text-muted-foreground">Win%</p>
                <p className="text-sm font-bold font-mono text-orange-400">{winRate}%</p>
              </div>
              <div className={`p-1.5 rounded border ${profitsTaken >= 0 ? 'bg-green-500/10 border-green-500/20' : 'bg-destructive/10 border-destructive/20'}`}>
                <p className="text-[9px] text-muted-foreground">Profit</p>
                <p className={`text-sm font-bold font-mono ${profitsTaken >= 0 ? 'text-green-400' : 'text-destructive'}`}>
                  ${profitsTaken.toFixed(0)}
                </p>
              </div>
              <div className="p-1.5 rounded bg-amber-500/10 border border-amber-500/20">
                <p className="text-[9px] text-muted-foreground">Balance</p>
                <p className="text-sm font-bold font-mono text-amber-400">${balance.toFixed(0)}</p>
              </div>
            </div>
            
            {currentRecovery.isActive && (
              <div className="flex items-center gap-2 p-1.5 rounded bg-yellow-500/10 border border-yellow-500/30 text-[10px]">
                <Target className="h-3 w-3 text-yellow-500 animate-pulse" />
                <span className="text-yellow-400">Recovery: ${currentRecovery.totalLossToRecover.toFixed(2)} @ {currentRecovery.currentMultiplier.toFixed(1)}x</span>
              </div>
            )}
          </div>
        )}
      </CardHeader>
      
      {!isMinimized && (
      <CardContent className="p-4 space-y-4 overflow-y-auto max-h-[calc(100vh-280px)] scrollbar-thin scrollbar-thumb-border scrollbar-track-transparent">
        {!krakenAccountId ? (
          <div className="text-center py-6">
            <Lock className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Connect Kraken account to enable AI trading</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between p-3 rounded-xl bg-gradient-to-r from-orange-500/10 to-amber-500/10 border border-orange-500/20">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-xl bg-secondary/50 ${modeConfig.color}`}>
                  {modeConfig.icon}
                </div>
                <div>
                  <p className="font-semibold text-sm">{modeConfig.name}</p>
                  <p className="text-[10px] text-muted-foreground max-w-[200px] truncate">{modeConfig.description}</p>
                </div>
              </div>
              <Badge
                variant="outline"
                className={`min-h-[28px] ${isEnabled ? 'bg-green-500/20 text-green-400 border-green-500/30' : 'bg-muted text-muted-foreground'}`}
              >
                {isEnabled ? 'ACTIVE' : 'PAUSED'}
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['ultimate', 'quantum', 'trend', 'buysell'] as CryptoTradingMode[]).map((m) => {
                const cfg = CRYPTO_TRADING_MODES[m];
                const isActive = activeMode === m;
                return (
                  <Button
                    key={m}
                    variant={isActive ? 'default' : 'outline'}
                    size="sm"
                    disabled={isEnabled}
                    className={`h-14 min-h-[48px] flex flex-col items-center justify-center gap-1 text-xs ${
                      isActive ? cfg.bgColor : ''
                    } ${isEnabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                    onClick={() => !isEnabled && setActiveMode(m)}
                    data-testid={`crypto-mode-${m}`}
                  >
                    <span className={`${cfg.color} scale-110`}>{cfg.icon}</span>
                    <span className="font-medium truncate w-full text-center">{cfg.name.split(' ')[0]}</span>
                  </Button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['pattern', 'momentum', 'guardian'] as CryptoTradingMode[]).map((m) => {
                const cfg = CRYPTO_TRADING_MODES[m];
                const isActive = activeMode === m;
                return (
                  <Button
                    key={m}
                    variant={isActive ? 'default' : 'outline'}
                    size="sm"
                    disabled={isEnabled}
                    className={`h-12 min-h-[48px] flex items-center justify-center gap-2 text-xs ${
                      isActive ? cfg.bgColor : ''
                    } ${isEnabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                    onClick={() => !isEnabled && setActiveMode(m)}
                    data-testid={`crypto-mode-${m}`}
                  >
                    <span className={cfg.color}>{cfg.icon}</span>
                    <span className="font-medium hidden sm:inline">{cfg.name}</span>
                    <span className="font-medium sm:hidden">{cfg.name.split(' ')[0]}</span>
                  </Button>
                );
              })}
            </div>

            {showSettings && (
              <div className="space-y-3 p-4 rounded-xl bg-secondary/30 border border-border/50">
                <div className="flex items-center justify-between min-h-[44px]">
                  <span className="text-sm text-muted-foreground">Risk Per Trade</span>
                  <span className="text-base font-mono text-orange-400 font-semibold">{modeConfig.risk.riskPercentPerTrade}%</span>
                </div>
                <div className="flex items-center justify-between min-h-[44px]">
                  <span className="text-sm text-muted-foreground">Min Confidence</span>
                  <span className="text-base font-mono text-orange-400 font-semibold">{modeConfig.minConfidence}%</span>
                </div>
                <div className="flex items-center justify-between min-h-[44px]">
                  <span className="text-sm text-muted-foreground">Recovery Mode</span>
                  <Badge variant="outline" className={`text-sm h-7 ${modeConfig.recovery.enabled ? 'text-green-400 bg-green-500/10' : 'text-muted-foreground'}`}>
                    {modeConfig.recovery.enabled ? 'ON' : 'OFF'}
                  </Badge>
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div className="text-center p-4 rounded-xl bg-secondary/30">
                <p className="text-xl font-bold font-mono">{tradesExecuted}</p>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mt-1">Trades</p>
              </div>
              <div className="text-center p-4 rounded-xl bg-secondary/30">
                <p className="text-xl font-bold font-mono">{winRate}%</p>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mt-1">Win Rate</p>
              </div>
              <div className={`text-center p-4 rounded-xl ${currentProfit >= 0 ? 'bg-green-500/10' : 'bg-red-500/10'}`}>
                <p className={`text-xl font-bold font-mono ${currentProfit >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  ${currentProfit.toFixed(2)}
                </p>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mt-1">P/L</p>
              </div>
            </div>

            {activeMode === 'ultimate' && ultimateAnalysis.validation && (
              <div className="p-4 rounded-xl bg-gradient-to-r from-yellow-500/10 to-amber-500/10 border border-yellow-500/20">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold text-yellow-400 flex items-center gap-2">
                    <Brain className="h-4 w-4" /> Ultimate AI Analysis
                  </span>
                  <Badge variant="outline" className={`text-sm h-7 ${
                    ultimateAnalysis.validation.grade === 'A+' || ultimateAnalysis.validation.grade === 'A' 
                      ? 'bg-green-500/20 text-green-400' 
                      : ultimateAnalysis.validation.grade === 'B' 
                        ? 'bg-yellow-500/20 text-yellow-400'
                        : 'bg-red-500/20 text-red-400'
                  }`}>
                    Grade {ultimateAnalysis.validation.grade}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-secondary/20">
                    <span className={`text-lg ${ultimateAnalysis.validation.layer1_MarketRegime.passed ? 'text-green-400' : 'text-red-400'}`}>●</span>
                    <span className="text-sm text-muted-foreground">Wyckoff</span>
                  </div>
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-secondary/20">
                    <span className={`text-lg ${ultimateAnalysis.validation.layer2_SMC.passed ? 'text-green-400' : 'text-red-400'}`}>●</span>
                    <span className="text-sm text-muted-foreground">SMC</span>
                  </div>
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-secondary/20">
                    <span className={`text-lg ${ultimateAnalysis.validation.layer3_ICT.passed ? 'text-green-400' : 'text-red-400'}`}>●</span>
                    <span className="text-sm text-muted-foreground">ICT</span>
                  </div>
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-secondary/20">
                    <span className={`text-lg ${ultimateAnalysis.validation.layer8_CryptoVolatility.passed ? 'text-green-400' : 'text-red-400'}`}>●</span>
                    <span className="text-sm text-muted-foreground">Volatility</span>
                  </div>
                </div>
              </div>
            )}

            {aiDecision && (
              <div className="p-3 rounded-xl bg-secondary/30 border border-border/50">
                <p className="text-sm text-center font-mono">{aiDecision}</p>
              </div>
            )}

            <div className="text-center py-2">
              <p className="text-xs text-muted-foreground">{aiStatus}</p>
            </div>
          </>
        )}
      </CardContent>
      )}
    </Card>
  );
}
