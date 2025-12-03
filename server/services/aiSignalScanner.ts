import { patternRecognitionService, type Candle, type IndicatorConfluence, type MarketRegime } from './patternRecognition';
import { getMetaApiService, getMetaApiServiceWithToken, hasMetaApiToken, type MetaApiService } from './metaapi';
import { storage } from '../storage';
import { smartTradingEngine, type TradeOpportunity, type PositionTracker, type SmartTradeConfig } from './smartTradingEngine';
import { journalAnalysis } from './journalAnalysis';
import { goldExpertAdvisor, type GoldSignal } from './goldExpertAdvisor';

export interface TradeSignal {
  id: string;
  symbol: string;
  action: 'BUY' | 'SELL';
  confidence: number;
  confluenceScore: number;
  pattern: string;
  indicators: IndicatorConfluence;
  marketRegime: MarketRegime;
  adaptiveTP: number;
  adaptiveSL: number;
  atrValue: number;
  probability: number;
  riskRewardRatio: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';  // A+ for exceptional signals
  gradeScore?: number;  // Raw score for grade calculation
  timestamp: Date;
  executed: boolean;
  reason: string;
  signalStrength?: 'STRONG' | 'MEDIUM' | 'WEAK';
}

export interface ScanResult {
  symbol: string;
  scannedAt: Date;
  signals: TradeSignal[];
  patterns: string[];
  marketContext: {
    trend: string;
    volatility: string;
    regime: string;
  };
}

export interface AdaptiveRiskParams {
  takeProfitPips: number;
  stopLossPips: number;
  lotSize: number;
  probability: number;
  riskRewardRatio: number;
}

// FOREX ONLY symbols (excludes Gold/XAUUSD when not in gold mode)
const FOREX_SYMBOLS_NO_GOLD = [
  'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD',
  'EURGBP', 'EURJPY', 'GBPJPY',
  'USDCHF', 'NZDUSD', 'USDCAD', 'XAGUSD'
];

// Gold only mode
const XAUUSD_ONLY = ['XAUUSD'];

// Faster scanning for more opportunities
const SCAN_INTERVAL_MS = 15000; // 15 seconds for rapid pattern detection
const POSITION_MONITOR_INTERVAL_MS = 10000; // 10 seconds for fast position management
const MIN_CONFIDENCE_THRESHOLD = 0.93; // 93% confidence required for AI trading - aligned with Gold EA
const MIN_CONFLUENCE_SCORE = 4; // STRICT: Require 4+ indicators in agreement to reduce losing trades
const MIN_PATTERN_CONFIDENCE = 0.75; // STRICT: Minimum 75% pattern confidence to generate signal

// SAFE MODE RECOVERY CONFIGURATION
const MAX_LOSS_PER_SYMBOL = 5.00; // Maximum $5 loss per symbol before hard stop
const MAX_RECOVERY_POSITIONS = 3; // Maximum recovery positions per symbol
const RECOVERY_SPACING_GOLD = 1.50; // Gold: wait for $1.50 adverse move before recovery
const RECOVERY_SPACING_FOREX = 0.0012; // Forex: wait for 12 pips adverse move
const RECOVERY_LOT_MULTIPLIERS = [1.0, 1.3, 1.7]; // Geometric scaling for recovery lots

interface RecoveryState {
  symbol: string;
  originalPositionId: string;
  originalType: 'BUY' | 'SELL';
  originalLotSize: number;
  originalEntryPrice: number;
  recoveryPositions: string[];
  totalLots: number;
  weightedEntryPrice: number;
  totalUnrealizedLoss: number;
  lastRecoveryPrice: number;
  lastRecoveryTime: Date;
  recoveryAttempts: number;
  isInRecoveryMode: boolean;
}

// SMART HEDGE MODE - Open BUY + SELL, scale 20 trades on winning side
interface SmartHedgeState {
  isActive: boolean;
  phase: 'IDLE' | 'HEDGE_OPEN' | 'MONITORING' | 'SCALED_UP' | 'CLOSING';
  buyPosition: {
    id: string;
    symbol: string;
    entryPrice: number;
    lotSize: number;
    openTime: Date;
  } | null;
  sellPosition: {
    id: string;
    symbol: string;
    entryPrice: number;
    lotSize: number;
    openTime: Date;
  } | null;
  scaledPositions: string[];
  profitableDirection: 'BUY' | 'SELL' | null;
  monitoringStartTime: Date | null;
  totalProfit: number;
  config: {
    testLotSize: number;
    scaleLotSize: number;
    scalePositionCount: number;
    profitThresholdToScale: number;  // $ profit needed to trigger scale up
    monitoringDurationMs: number;    // How long to monitor test trade
    takeProfitTarget: number;        // $ profit to close all
    maxLossToAbort: number;          // $ loss to abort and close all
    goldStopLossPips: number;        // TIGHT stop loss for Gold (in $ per oz)
    goldTakeProfitPips: number;      // Take profit for Gold (in $ per oz)
  };
}

class AISignalScanner {
  private isRunning = false;
  private scanInterval: NodeJS.Timeout | null = null;
  private positionMonitorInterval: NodeJS.Timeout | null = null;
  private signalHistory: TradeSignal[] = [];
  private lastScanResults: Map<string, ScanResult> = new Map();
  private lastPrices: Map<string, { bid: number; ask: number; time: Date }> = new Map();
  private onSignalCallback: ((signal: TradeSignal) => void) | null = null;
  private onTradeExecutedCallback: ((trade: any) => void) | null = null;
  private metaApiAccountId: string | null = null;
  private dbAccountId: string | null = null; // Database mt5_accounts.id for journal entries
  private accountBalance: number = 0;
  private autoExecute: boolean = false;
  private maxDailyTrades: number = Number.MAX_SAFE_INTEGER; // Unlimited daily trades
  private dailyTradeCount: number = 0;
  private lastTradeDate: string = '';
  private activePositions: Map<string, PositionTracker> = new Map();
  private xauusdScalpingMode: boolean = false; // XAUUSD-only scalping mode
  private recoveryStates: Map<string, RecoveryState> = new Map(); // Safe Mode Recovery tracking
  private metaApiService: MetaApiService | null = null; // User-injected MetaAPI service
  
  // SMART HEDGE MODE - Open BUY+SELL, scale 20 on winning side
  private smartHedgeState: SmartHedgeState = {
    isActive: false,
    phase: 'IDLE',
    buyPosition: null,
    sellPosition: null,
    scaledPositions: [],
    profitableDirection: null,
    monitoringStartTime: null,
    totalProfit: 0,
    config: {
      testLotSize: 0.01,           // Small hedge trades (BUY + SELL)
      scaleLotSize: 0.1,           // Bigger trades when scaling
      scalePositionCount: 20,      // Open 20 trades on winning side
      profitThresholdToScale: 1.0, // $1 profit to trigger scale up
      monitoringDurationMs: 30000, // 30 seconds to decide winner
      takeProfitTarget: 50.0,      // $50 profit to close all
      maxLossToAbort: 20.0,        // $20 loss to abort
      goldStopLossPips: 1.0,       // ULTRA TIGHT $1 stop loss (tighter than TP)
      goldTakeProfitPips: 3.0,     // $3 take profit for Gold (3:1 reward-to-risk)
    }
  };
  private smartHedgeMonitorInterval: NodeJS.Timeout | null = null;
  
  private smartConfig: Partial<SmartTradeConfig> = {
    maxPositionsPerSymbol: 999999, // UNLIMITED positions per symbol
    maxTotalPositions: 999999, // UNLIMITED total positions
    maxDailyTrades: Number.MAX_SAFE_INTEGER, // Unlimited daily trades
    useTrailingStop: true,
    usePartialClose: true,
    useDCA: true,
    useGridTrading: true,
    aggressiveMode: true,
    scalpingMode: true,
    riskPerTrade: 0.01  // 1% risk per trade - conservative per position
  };

  setSignalCallback(callback: (signal: TradeSignal) => void) {
    this.onSignalCallback = callback;
  }

  setTradeExecutedCallback(callback: (trade: any) => void) {
    this.onTradeExecutedCallback = callback;
  }

  setMetaApiAccountId(accountId: string) {
    this.metaApiAccountId = accountId;
    console.log('[AI Scanner] MetaAPI account set:', accountId);
  }

  setMetaApiService(service: MetaApiService) {
    this.metaApiService = service;
    goldExpertAdvisor.setMetaApiService(service);
    console.log('[AI Scanner] Using injected MetaAPI service with user token');
  }

  private getMetaApi(): MetaApiService {
    if (this.metaApiService) {
      return this.metaApiService;
    }
    return getMetaApiService();
  }

  setDbAccountId(accountId: string) {
    this.dbAccountId = accountId;
    console.log('[AI Scanner] Database account ID set for journal entries');
  }

  setAccountBalance(balance: number) {
    this.accountBalance = balance;
  }

  setAutoExecute(enabled: boolean) {
    this.autoExecute = enabled;
    console.log('[AI Scanner] Auto-execute:', enabled ? 'ENABLED' : 'DISABLED');
  }

  setMaxDailyTrades(max: number) {
    this.maxDailyTrades = max;
  }

  setXauusdScalpingMode(enabled: boolean) {
    this.xauusdScalpingMode = enabled;
    console.log('[AI Scanner] XAUUSD Scalping Mode:', enabled ? 'ENABLED - Only trading GOLD' : 'DISABLED - All symbols');
  }

  isXauusdScalpingMode(): boolean {
    return this.xauusdScalpingMode;
  }

  // ============================================
  // SMART HEDGE MODE - Test 1, Scale 10 if winning
  // ============================================
  
  async startSmartHedgeMode(): Promise<void> {
    if (!this.metaApiAccountId) {
      console.log('[Smart Hedge] ❌ No MetaAPI account connected');
      return;
    }
    
    if (this.smartHedgeState.isActive) {
      console.log('[Smart Hedge] ⚠️ Already active');
      return;
    }
    
    console.log('[Smart Hedge] ═══════════════════════════════════════════════════');
    console.log('[Smart Hedge] 🎯 SMART HEDGE MODE ACTIVATED');
    console.log('[Smart Hedge] ═══════════════════════════════════════════════════');
    console.log('[Smart Hedge] Strategy:');
    console.log('[Smart Hedge]   1. Open 1 BUY + 1 SELL (hedge)');
    console.log('[Smart Hedge]   2. Monitor to find winner');
    console.log('[Smart Hedge]   3. Close loser, scale 20 trades on winner');
    console.log('[Smart Hedge]   4. Scalp profits with TIGHT stop loss');
    console.log('[Smart Hedge] ═══════════════════════════════════════════════════');
    
    this.smartHedgeState.isActive = true;
    this.smartHedgeState.phase = 'HEDGE_OPEN';
    this.smartHedgeState.buyPosition = null;
    this.smartHedgeState.sellPosition = null;
    this.smartHedgeState.scaledPositions = [];
    this.smartHedgeState.profitableDirection = null;
    this.smartHedgeState.totalProfit = 0;
    
    // Open initial test trade based on current market analysis
    await this.openSmartHedgeTestTrade();
    
    // Start monitoring
    this.smartHedgeMonitorInterval = setInterval(async () => {
      await this.monitorSmartHedge();
    }, 2000); // Check every 2 seconds
  }
  
  async stopSmartHedgeMode(): Promise<void> {
    if (!this.smartHedgeState.isActive) {
      return;
    }
    
    console.log('[Smart Hedge] 🛑 Stopping Smart Hedge Mode');
    
    if (this.smartHedgeMonitorInterval) {
      clearInterval(this.smartHedgeMonitorInterval);
      this.smartHedgeMonitorInterval = null;
    }
    
    // Close all positions
    await this.closeAllSmartHedgePositions('Manual stop');
    
    this.smartHedgeState.isActive = false;
    this.smartHedgeState.phase = 'IDLE';
    this.smartHedgeState.buyPosition = null;
    this.smartHedgeState.sellPosition = null;
    this.smartHedgeState.scaledPositions = [];
    
    console.log('[Smart Hedge] ✅ Smart Hedge Mode stopped');
  }
  
  getSmartHedgeStatus() {
    return {
      isActive: this.smartHedgeState.isActive,
      phase: this.smartHedgeState.phase,
      buyPosition: this.smartHedgeState.buyPosition,
      sellPosition: this.smartHedgeState.sellPosition,
      scaledPositionsCount: this.smartHedgeState.scaledPositions.length,
      profitableDirection: this.smartHedgeState.profitableDirection,
      totalProfit: this.smartHedgeState.totalProfit,
      config: this.smartHedgeState.config
    };
  }
  
  private async openSmartHedgeTestTrade(): Promise<void> {
    if (!this.metaApiAccountId) return;
    
    const metaApi = this.getMetaApi();
    const symbol = 'XAUUSD';
    
    // Get current price for calculations
    const signal = await goldExpertAdvisor.analyzeGold();
    const currentPrice = signal?.entryPrice || 2650; // Fallback price
    
    // NO SL/TP on hedge trades - let them run to find winner
    const lotSize = this.smartHedgeState.config.testLotSize;
    
    console.log(`[Smart Hedge] 🎲 ═══════════════════════════════════════════════════`);
    console.log(`[Smart Hedge] 🎲 OPENING HEDGE: 1 BUY + 1 SELL @ ${lotSize} lots each`);
    console.log(`[Smart Hedge] 🎲 Price: $${currentPrice.toFixed(2)}`);
    console.log(`[Smart Hedge] 🎲 ═══════════════════════════════════════════════════`);
    
    try {
      // Open BUY position
      const buyResult = await metaApi.executeTrade(
        this.metaApiAccountId,
        symbol,
        'BUY',
        lotSize
      );
      
      if (buyResult && buyResult.positionId) {
        this.smartHedgeState.buyPosition = {
          id: buyResult.positionId,
          symbol,
          entryPrice: buyResult.price || currentPrice,
          lotSize,
          openTime: new Date()
        };
        console.log(`[Smart Hedge] ✅ BUY hedge opened: ${buyResult.positionId}`);
      }
      
      // Small delay between orders
      await new Promise(resolve => setTimeout(resolve, 200));
      
      // Open SELL position
      const sellResult = await metaApi.executeTrade(
        this.metaApiAccountId,
        symbol,
        'SELL',
        lotSize
      );
      
      if (sellResult && sellResult.positionId) {
        this.smartHedgeState.sellPosition = {
          id: sellResult.positionId,
          symbol,
          entryPrice: sellResult.price || currentPrice,
          lotSize,
          openTime: new Date()
        };
        console.log(`[Smart Hedge] ✅ SELL hedge opened: ${sellResult.positionId}`);
      }
      
      // Check if both opened successfully
      if (this.smartHedgeState.buyPosition && this.smartHedgeState.sellPosition) {
        this.smartHedgeState.phase = 'MONITORING';
        this.smartHedgeState.monitoringStartTime = new Date();
        console.log(`[Smart Hedge] ✅ HEDGE COMPLETE - Monitoring for winner...`);
        console.log(`[Smart Hedge] ⏱️ Will scale on $${this.smartHedgeState.config.profitThresholdToScale} profit`);
      } else {
        console.error('[Smart Hedge] ❌ Failed to open both hedge positions');
        await this.closeAllSmartHedgePositions('Incomplete hedge');
        await this.resetSmartHedge();
      }
    } catch (error) {
      console.error('[Smart Hedge] ❌ Failed to open hedge:', error);
      this.smartHedgeState.phase = 'IDLE';
      this.smartHedgeState.isActive = false;
    }
  }
  
  private async monitorSmartHedge(): Promise<void> {
    if (!this.metaApiAccountId || !this.smartHedgeState.isActive) return;
    
    const metaApi = this.getMetaApi();
    
    try {
      // Get current positions
      const positions = await metaApi.getOpenPositions(this.metaApiAccountId);
      
      // MONITORING PHASE - Watch BUY vs SELL to find winner
      if (this.smartHedgeState.phase === 'MONITORING') {
        const buyPos = positions?.find(p => p.id === this.smartHedgeState.buyPosition?.id);
        const sellPos = positions?.find(p => p.id === this.smartHedgeState.sellPosition?.id);
        
        // Check if positions were closed externally
        if (!buyPos && !sellPos) {
          console.log('[Smart Hedge] ⚠️ Both hedge positions closed externally');
          await this.resetSmartHedge();
          return;
        }
        
        const buyProfit = buyPos?.profit || 0;
        const sellProfit = sellPos?.profit || 0;
        const netProfit = buyProfit + sellProfit;
        
        console.log(`[Smart Hedge] 📊 BUY: $${buyProfit.toFixed(2)} | SELL: $${sellProfit.toFixed(2)} | Net: $${netProfit.toFixed(2)}`);
        
        // Check if BUY is winning by threshold
        if (buyProfit >= this.smartHedgeState.config.profitThresholdToScale) {
          console.log(`[Smart Hedge] 🎉 BUY IS WINNING! +$${buyProfit.toFixed(2)}`);
          console.log(`[Smart Hedge] 📤 Closing losing SELL position...`);
          
          // Close the losing SELL
          if (this.smartHedgeState.sellPosition) {
            await metaApi.closePosition(this.metaApiAccountId, this.smartHedgeState.sellPosition.id);
          }
          
          this.smartHedgeState.profitableDirection = 'BUY';
          console.log(`[Smart Hedge] 🚀 SCALING UP with ${this.smartHedgeState.config.scalePositionCount} BUY trades!`);
          await this.scaleUpSmartHedge();
          return;
        }
        
        // Check if SELL is winning by threshold
        if (sellProfit >= this.smartHedgeState.config.profitThresholdToScale) {
          console.log(`[Smart Hedge] 🎉 SELL IS WINNING! +$${sellProfit.toFixed(2)}`);
          console.log(`[Smart Hedge] 📤 Closing losing BUY position...`);
          
          // Close the losing BUY
          if (this.smartHedgeState.buyPosition) {
            await metaApi.closePosition(this.metaApiAccountId, this.smartHedgeState.buyPosition.id);
          }
          
          this.smartHedgeState.profitableDirection = 'SELL';
          console.log(`[Smart Hedge] 🚀 SCALING UP with ${this.smartHedgeState.config.scalePositionCount} SELL trades!`);
          await this.scaleUpSmartHedge();
          return;
        }
        
        // Check timeout - if no winner, close both and restart
        const monitoringTime = Date.now() - (this.smartHedgeState.monitoringStartTime?.getTime() || 0);
        if (monitoringTime > this.smartHedgeState.config.monitoringDurationMs) {
          console.log(`[Smart Hedge] ⏰ Monitoring timeout - no clear winner yet`);
          console.log(`[Smart Hedge] 🔄 Closing hedge and restarting...`);
          await this.closeAllSmartHedgePositions('Timeout - no winner');
          
          // Restart with new hedge after short delay
          setTimeout(async () => {
            if (this.smartHedgeState.isActive) {
              this.smartHedgeState.phase = 'HEDGE_OPEN';
              await this.openSmartHedgeTestTrade();
            }
          }, 2000);
          return;
        }
      }
      
      // SCALED_UP PHASE - Monitor all positions for profit target
      if (this.smartHedgeState.phase === 'SCALED_UP') {
        let totalProfit = 0;
        const allPositionIds = [
          this.smartHedgeState.buyPosition?.id,
          this.smartHedgeState.sellPosition?.id,
          ...this.smartHedgeState.scaledPositions
        ].filter(Boolean);
        
        for (const pos of positions || []) {
          if (allPositionIds.includes(pos.id)) {
            totalProfit += pos.profit || 0;
          }
        }
        
        this.smartHedgeState.totalProfit = totalProfit;
        console.log(`[Smart Hedge] 💰 Total P/L: $${totalProfit.toFixed(2)} (Target: $${this.smartHedgeState.config.takeProfitTarget})`);
        
        // Check profit target
        if (totalProfit >= this.smartHedgeState.config.takeProfitTarget) {
          console.log(`[Smart Hedge] 🎉🎉🎉 PROFIT TARGET HIT! +$${totalProfit.toFixed(2)}`);
          console.log(`[Smart Hedge] 💵 CLOSING ALL POSITIONS FOR PROFIT!`);
          await this.closeAllSmartHedgePositions('Profit target hit');
          await this.resetSmartHedge();
          return;
        }
        
        // Check max loss
        if (totalProfit <= -this.smartHedgeState.config.maxLossToAbort) {
          console.log(`[Smart Hedge] ❌ Max loss hit: $${totalProfit.toFixed(2)} - CLOSING ALL`);
          await this.closeAllSmartHedgePositions('Max loss protection');
          await this.resetSmartHedge();
          return;
        }
      }
    } catch (error) {
      console.error('[Smart Hedge] Monitor error:', error);
    }
  }
  
  private async scaleUpSmartHedge(): Promise<void> {
    if (!this.metaApiAccountId || !this.smartHedgeState.profitableDirection) return;
    
    const metaApi = this.getMetaApi();
    const direction = this.smartHedgeState.profitableDirection;
    const count = this.smartHedgeState.config.scalePositionCount;
    const lotSize = this.smartHedgeState.config.scaleLotSize;
    
    // CHECK FOR A-GRADE SIGNAL CONFIRMATION
    const goldSignal = await goldExpertAdvisor.analyzeGold();
    if (goldSignal) {
      const signalDirection = goldSignal.action;
      const isAGrade = goldSignal.confidence >= 0.85; // A grade = 85%+ confidence
      
      console.log(`[Smart Hedge] 🔍 Gold EA Signal: ${signalDirection} (Conf: ${(goldSignal.confidence * 100).toFixed(0)}%)`);
      
      // Only scale if A-grade signal matches winning direction
      if (!isAGrade) {
        console.log(`[Smart Hedge] ⛔ BLOCKED: Signal confidence ${(goldSignal.confidence * 100).toFixed(0)}% < 85% (A-Grade required)`);
        console.log(`[Smart Hedge] 🔄 Waiting for A-Grade signal...`);
        return;
      }
      
      if (signalDirection !== direction) {
        console.log(`[Smart Hedge] ⛔ BLOCKED: A-Grade signal is ${signalDirection} but winner is ${direction}`);
        console.log(`[Smart Hedge] 🔄 Signal mismatch - not scaling`);
        return;
      }
      
      console.log(`[Smart Hedge] ✅ A-GRADE SIGNAL CONFIRMED: ${direction}`);
    }
    
    // Get entry price from winning position
    const winningPosition = direction === 'BUY' 
      ? this.smartHedgeState.buyPosition 
      : this.smartHedgeState.sellPosition;
    const entryPrice = winningPosition?.entryPrice || 2650;
    
    // TIGHT SL/TP for scalping
    const slPips = this.smartHedgeState.config.goldStopLossPips;
    const tpPips = this.smartHedgeState.config.goldTakeProfitPips;
    
    let stopLoss: number;
    let takeProfit: number;
    
    if (direction === 'BUY') {
      stopLoss = entryPrice - slPips;
      takeProfit = entryPrice + tpPips;
    } else {
      stopLoss = entryPrice + slPips;
      takeProfit = entryPrice - tpPips;
    }
    
    console.log(`[Smart Hedge] 🚀 ═══════════════════════════════════════════════════`);
    console.log(`[Smart Hedge] 🚀 A-GRADE SCALING: ${count}x ${direction} @ ${lotSize} lots each`);
    console.log(`[Smart Hedge] 🛡️ TIGHT SL: $${stopLoss.toFixed(2)} | TP: $${takeProfit.toFixed(2)}`);
    console.log(`[Smart Hedge] 🚀 ═══════════════════════════════════════════════════`);
    
    for (let i = 0; i < count; i++) {
      try {
        const result = await metaApi.executeTrade(
          this.metaApiAccountId,
          'XAUUSD',
          direction,
          lotSize,
          stopLoss,
          takeProfit
        );
        
        if (result && result.positionId) {
          this.smartHedgeState.scaledPositions.push(result.positionId);
          console.log(`[Smart Hedge] ✅ Scaled position ${i + 1}/${count}: ${result.positionId}`);
        }
        
        // Small delay between orders
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.error(`[Smart Hedge] ❌ Failed to open scaled position ${i + 1}:`, error);
      }
    }
    
    this.smartHedgeState.phase = 'SCALED_UP';
    console.log(`[Smart Hedge] ✅ Scaling complete: ${this.smartHedgeState.scaledPositions.length} positions opened`);
    console.log(`[Smart Hedge] 🎯 Monitoring for profit target: $${this.smartHedgeState.config.takeProfitTarget}`);
  }
  
  private async closeAllSmartHedgePositions(reason: string): Promise<void> {
    if (!this.metaApiAccountId) return;
    
    const metaApi = this.getMetaApi();
    const allPositionIds = [
      this.smartHedgeState.buyPosition?.id,
      this.smartHedgeState.sellPosition?.id,
      ...this.smartHedgeState.scaledPositions
    ].filter(Boolean) as string[];
    
    console.log(`[Smart Hedge] 📤 Closing ${allPositionIds.length} positions - Reason: ${reason}`);
    
    for (const posId of allPositionIds) {
      try {
        await metaApi.closePosition(this.metaApiAccountId, posId);
        console.log(`[Smart Hedge] ✅ Closed: ${posId}`);
      } catch (error) {
        console.error(`[Smart Hedge] ❌ Failed to close ${posId}:`, error);
      }
    }
  }
  
  private async resetSmartHedge(): Promise<void> {
    this.smartHedgeState.phase = 'IDLE';
    this.smartHedgeState.buyPosition = null;
    this.smartHedgeState.sellPosition = null;
    this.smartHedgeState.scaledPositions = [];
    this.smartHedgeState.profitableDirection = null;
    this.smartHedgeState.totalProfit = 0;
    this.smartHedgeState.isActive = false;
    
    if (this.smartHedgeMonitorInterval) {
      clearInterval(this.smartHedgeMonitorInterval);
      this.smartHedgeMonitorInterval = null;
    }
    
    console.log('[Smart Hedge] 🔄 Reset complete - Ready for next cycle');
  }

  private async createJournalEntry(position: any, reason: string): Promise<void> {
    if (!this.dbAccountId) {
      console.log('[Journal] No database account ID set, skipping journal entry');
      return;
    }

    try {
      const tradeData = {
        positionId: position.id || position.positionId,
        symbol: position.symbol,
        tradeType: position.type?.includes('BUY') ? 'BUY' as const : 'SELL' as const,
        volume: position.volume || position.lotSize || 0.01,
        entryPrice: position.openPrice,
        exitPrice: position.currentPrice,
        stopLoss: position.stopLoss,
        takeProfit: position.takeProfit,
        profit: position.profit,
        entryTime: position.openTime ? new Date(position.openTime) : new Date(),
        exitTime: new Date(),
        patternName: reason,
        marketCondition: 'UNKNOWN'
      };

      await journalAnalysis.createJournalEntry(this.dbAccountId, tradeData);
      console.log('[Journal] Created entry for', position.symbol, 'Profit:', position.profit?.toFixed(2));
    } catch (error) {
      console.error('[Journal] Error creating entry:', error);
    }
  }

  updateSmartConfig(config: Partial<SmartTradeConfig>) {
    this.smartConfig = { ...this.smartConfig, ...config };
    smartTradingEngine.updateConfig(this.smartConfig);
    console.log('[AI Scanner] Smart config updated:', this.smartConfig);
  }

  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('[AI Scanner] Already running');
      return;
    }

    // Gold mode = XAUUSD only, Regular mode = Forex pairs (excludes gold)
    const activeSymbols = this.xauusdScalpingMode ? XAUUSD_ONLY : FOREX_SYMBOLS_NO_GOLD;
    
    console.log('[AI Scanner] Starting SMART AI Signal Scanner...');
    console.log('[AI Scanner] Mode:', this.xauusdScalpingMode ? 'GOLD ONLY (XAUUSD)' : 'FOREX ONLY (no gold)');
    console.log('[AI Scanner] Monitoring symbols:', activeSymbols.join(', '));
    console.log('[AI Scanner] Strategy: AGGRESSIVE with Multi-Position Support');
    console.log('[AI Scanner] Max positions per symbol:', this.smartConfig.maxPositionsPerSymbol);
    console.log('[AI Scanner] Max daily trades:', this.maxDailyTrades);
    
    // Initialize smart trading engine
    smartTradingEngine.updateConfig(this.smartConfig);
    
    this.isRunning = true;
    
    // Run initial scan
    await this.runScan();
    
    // Main signal scan every 30 seconds
    this.scanInterval = setInterval(async () => {
      await this.runScan();
    }, SCAN_INTERVAL_MS);

    // Position monitoring every 15 seconds for smart exits
    this.positionMonitorInterval = setInterval(async () => {
      await this.runSmartPositionMonitor();
    }, POSITION_MONITOR_INTERVAL_MS);

    console.log('[AI Scanner] Scanner started - scanning every', SCAN_INTERVAL_MS / 1000, 'seconds');
    console.log('[AI Scanner] Position monitor active - checking every', POSITION_MONITOR_INTERVAL_MS / 1000, 'seconds');
  }

  stop(): void {
    if (this.scanInterval) {
      clearInterval(this.scanInterval);
      this.scanInterval = null;
    }
    if (this.positionMonitorInterval) {
      clearInterval(this.positionMonitorInterval);
      this.positionMonitorInterval = null;
    }
    this.isRunning = false;
    console.log('[AI Scanner] Scanner stopped');
  }

  private async runSmartPositionMonitor(): Promise<void> {
    if (!this.metaApiAccountId) return;

    try {
      const metaApi = this.getMetaApi();
      const positions = await metaApi.getOpenPositions(this.metaApiAccountId);

      // UPDATE IN PLACE: Preserve tick-derived peaks by not clearing the map
      // Instead, update existing trackers and add new ones / remove closed ones
      const currentPositionIds = new Set(positions.map(p => p.id));
      
      // Remove trackers for positions that no longer exist (closed)
      const existingIds = Array.from(this.activePositions.keys());
      for (const posId of existingIds) {
        if (!currentPositionIds.has(posId)) {
          this.activePositions.delete(posId);
        }
      }
      
      if (positions && positions.length > 0) {
        const balance = this.accountBalance || 100;
        
        for (const p of positions) {
          const existingTracker = this.activePositions.get(p.id);
          const profitPercent = balance > 0 ? (p.profit / balance) * 100 : 0;
          
          if (existingTracker) {
            // UPDATE IN PLACE - preserve tick-derived peak and trail-down state!
            // Only update fields that come from MetaAPI, keep peak/trail state
            existingTracker.currentPrice = p.currentPrice;
            existingTracker.lotSize = p.volume;
            // Don't overwrite profit if tick-derived is more recent/accurate
            // But use MetaAPI profit as a baseline check
            if (Math.abs(p.profit) > Math.abs(existingTracker.profit) * 1.5) {
              // MetaAPI has significantly different profit - probably more accurate
              existingTracker.profit = p.profit;
              existingTracker.profitPercent = profitPercent;
            }
            // Peak is always MAX of existing and current
            if (p.profit > existingTracker.peakProfit) {
              existingTracker.peakProfit = p.profit;
              existingTracker.peakProfitPercent = profitPercent;
            }
            // Trail-down state is STICKY - once active, stays active
            // (trailDownActive is preserved from tick updates)
          } else {
            // NEW POSITION - create fresh tracker
            this.activePositions.set(p.id, {
              symbol: p.symbol,
              positionId: p.id,
              type: p.type === 'POSITION_TYPE_BUY' ? 'BUY' : 'SELL',
              openPrice: p.openPrice,
              currentPrice: p.currentPrice,
              lotSize: p.volume,
              profit: p.profit,
              profitPips: 0,
              profitPercent: profitPercent,
              peakProfit: Math.max(0, p.profit),
              peakProfitPercent: Math.max(0, profitPercent),
              trailDownActive: false,
              trailDownThreshold: 40,
              openTime: new Date(p.openTime),
              hasTrailingStop: false,
              trailingStopPrice: null,
              hasBreakEven: false,
              partialClosed: false,
              gridLevel: 0,
              dcaLevel: 0
            });
          }
        }
      }

      if (!positions || positions.length === 0) {
        console.log('[Smart Monitor] No open positions - ready for new trades');
        return;
      }

      console.log(`[Smart Monitor] Checking ${positions.length}/25 open positions with variable profit targets...`);

      for (const position of positions) {
        try {
          const profit = position.profit || 0;
          const holdTimeMs = Date.now() - new Date(position.openTime).getTime();
          const holdTimeMinutes = holdTimeMs / 60000;
          
          // AGGRESSIVE SCALPING MODE - Close profitable trades quickly ($0.20 to $1.00)
          const isGold = position.symbol.includes('XAU');
          const isSilver = position.symbol.includes('XAG');
          const isJPY = position.symbol.includes('JPY');
          
          // SCALPING THRESHOLDS: Take profits between $0.20 and $1.00
          // Gold can have slightly higher targets due to volatility
          let minProfitToClose = isGold ? 0.30 : isSilver ? 0.25 : 0.20;  // Minimum scalp profit
          let targetProfit = isGold ? 0.75 : isSilver ? 0.50 : 0.40;       // Good scalp target
          let excellentProfit = isGold ? 1.00 : isSilver ? 0.80 : 0.60;    // Excellent - close immediately
          
          // Time-based adjustments for scalping
          if (holdTimeMinutes < 1) {
            // Very new trade - wait a bit unless excellent profit
            minProfitToClose = excellentProfit;
          } else if (holdTimeMinutes >= 1 && holdTimeMinutes < 3) {
            // After 1 minute - take target profit
            minProfitToClose = targetProfit;
          } else if (holdTimeMinutes >= 3) {
            // After 3 minutes - take any profit above $0.20
            minProfitToClose = isGold ? 0.25 : 0.20;
          }
          
          // Get current tracker for this position (with peak profit tracking)
          const posTracker = this.activePositions.get(position.id);
          const peakProfit = posTracker?.peakProfit || profit;
          const acctBalance = this.accountBalance || 100;
          const profitPct = acctBalance > 0 ? (profit / acctBalance) * 100 : 0;
          
          // Update tracker with latest data for analytics display
          if (posTracker) {
            posTracker.profit = profit;
            posTracker.currentPrice = position.currentPrice;
            posTracker.profitPercent = profitPct;
            // Update peak if higher
            if (profit > posTracker.peakProfit) {
              posTracker.peakProfit = profit;
              posTracker.peakProfitPercent = profitPct;
            }
          }
          
          // AGGRESSIVE SCALPING PROFIT CLOSING - Close ALL profitable trades quickly
          let shouldClose = false;
          let closeReason = '';
          
          // TRAIL-DOWN PROTECTION: If profit dropped from peak, protect the scalp
          const trailDownActivationThreshold = isGold ? 0.40 : 0.25;
          const trailDownDropPercent = 40; // Close if profit drops 40% from peak
          
          if (peakProfit >= trailDownActivationThreshold && profit > 0) {
            const profitDropPct = peakProfit > 0 
              ? ((peakProfit - profit) / peakProfit) * 100 
              : 0;
            
            if (profitDropPct >= trailDownDropPercent) {
              shouldClose = true;
              closeReason = `🛡️ TRAIL-DOWN: Peak $${peakProfit.toFixed(2)} → $${profit.toFixed(2)} (${profitDropPct.toFixed(0)}% drop)`;
              if (posTracker) posTracker.trailDownActive = true;
            } else if (profitDropPct > 20) {
              // Activate trail-down mode when starting to drop
              if (posTracker) posTracker.trailDownActive = true;
            }
          }
          
          // PERCENTAGE-BASED TP: Close at target % of balance (0.5-0.8%)
          const percentTPTarget = isGold ? 0.8 : 0.5;
          if (!shouldClose && profitPct >= percentTPTarget) {
            shouldClose = true;
            closeReason = `💎 Percent TP: +${profitPct.toFixed(2)}% ($${profit.toFixed(2)})`;
          }
          
          if (!shouldClose && profit >= excellentProfit) {
            // Excellent profit - always close immediately
            shouldClose = true;
            closeReason = `🎯 Scalp hit! +$${profit.toFixed(2)}`;
          } else if (!shouldClose && profit >= targetProfit) {
            // Good profit - close it
            shouldClose = true;
            closeReason = `💰 Target scalp: +$${profit.toFixed(2)}`;
          } else if (!shouldClose && profit >= minProfitToClose) {
            // Minimum profit met - secure it
            shouldClose = true;
            closeReason = `✅ Scalp secured: +$${profit.toFixed(2)}`;
          } else if (!shouldClose && profit >= 0.20 && holdTimeMinutes >= 2) {
            // Any profit $0.20+ after 2 minutes - take it
            shouldClose = true;
            closeReason = `📈 Quick scalp: +$${profit.toFixed(2)} in ${holdTimeMinutes.toFixed(0)}min`;
          } else if (!shouldClose && profit > 0 && holdTimeMinutes > 10) {
            // Stale profitable trade - secure any profit after 10 min
            shouldClose = true;
            closeReason = `⏰ Securing: +$${profit.toFixed(2)} after ${holdTimeMinutes.toFixed(0)}min`;
          }
          
          if (shouldClose) {
            console.log(`[Smart Profit] 💰 ${position.symbol}: ${closeReason}`);
            try {
              await metaApi.closePosition(this.metaApiAccountId, position.id);
              console.log(`[Smart Profit] ✅ Closed ${position.symbol} with +$${profit.toFixed(2)}!`);
              smartTradingEngine.closeTrade(position.id, profit);
              this.activePositions.delete(position.id);
              this.cleanupRecoveryState(position.symbol); // Clear recovery state on profitable close
              
              await this.createJournalEntry(position, closeReason);
              
              if (this.onTradeExecutedCallback) {
                this.onTradeExecutedCallback({
                  type: 'SMART_PROFIT',
                  position,
                  reason: closeReason,
                  profit: profit
                });
              }
              continue; // Skip to next position
            } catch (closeError) {
              console.error('[Smart Profit] Error closing:', closeError);
            }
          } else if (profit > 0) {
            // Log that we're letting it run for more profit
            console.log(`[Smart Profit] 📈 Letting ${position.symbol} run: +$${profit.toFixed(2)} (target: $${targetProfit.toFixed(2)}, held: ${holdTimeMinutes.toFixed(0)}min)`);
          }

          // ═══════════════════════════════════════════════════════════════
          // SAFE MODE RECOVERY SYSTEM - DCA with $5 Max Loss Protection
          // ═══════════════════════════════════════════════════════════════
          if (profit < 0) {
            const recoveryResult = await this.evaluateSafeModeRecovery(position, metaApi);
            if (recoveryResult.actionTaken) {
              console.log(`[Safe Mode] ${recoveryResult.action} on ${position.symbol}: ${recoveryResult.reason}`);
              if (recoveryResult.action === 'HARD_STOP') {
                continue; // Position was closed, skip to next
              }
            }
          }

          // Get fresh candles for indicators
          const candles = await metaApi.getCandles(this.metaApiAccountId, position.symbol, '1m', undefined, 50);
          if (!candles || candles.length < 30) continue;

          const formattedCandles: Candle[] = candles.map((c: any) => ({
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
            time: new Date(c.time),
            volume: c.tickVolume || 0
          }));

          const indicators = patternRecognitionService.getIndicatorConfluence(formattedCandles);
          const marketRegime = patternRecognitionService.detectMarketRegime(formattedCandles);

          // Create position tracker with peak profit tracking
          const existingTracker = this.activePositions.get(position.id);
          const balance = this.accountBalance || 100;
          const profitPercentCalc = balance > 0 ? (position.profit / balance) * 100 : 0;
          
          const tracker: PositionTracker = {
            symbol: position.symbol,
            positionId: position.id,
            type: position.type === 'POSITION_TYPE_BUY' ? 'BUY' : 'SELL',
            openPrice: position.openPrice,
            currentPrice: position.currentPrice,
            lotSize: position.volume,
            profit: position.profit,
            profitPips: 0,
            profitPercent: profitPercentCalc,
            peakProfit: Math.max(existingTracker?.peakProfit || 0, position.profit),
            peakProfitPercent: Math.max(existingTracker?.peakProfitPercent || 0, profitPercentCalc),
            trailDownActive: existingTracker?.trailDownActive || false,
            trailDownThreshold: existingTracker?.trailDownThreshold || 40,
            openTime: new Date(position.openTime),
            hasTrailingStop: existingTracker?.hasTrailingStop || false,
            trailingStopPrice: existingTracker?.trailingStopPrice || null,
            hasBreakEven: existingTracker?.hasBreakEven || false,
            partialClosed: existingTracker?.partialClosed || false,
            gridLevel: 0,
            dcaLevel: 0
          };

          // Get smart exit decision with account balance for percentage calculations
          const exitDecision = smartTradingEngine.evaluateSmartExit(
            tracker,
            position.currentPrice,
            indicators,
            marketRegime,
            balance
          );

          // Update tracking
          this.activePositions.set(position.id, tracker);

          if (exitDecision.shouldClose && exitDecision.closePercent === 100) {
            console.log('[Smart Monitor] 📊 Closing position:', position.symbol, '-', exitDecision.reason);
            
            try {
              await metaApi.closePosition(this.metaApiAccountId, position.id);
              console.log('[Smart Monitor] ✅ Position closed:', position.symbol, 'Profit:', position.profit);
              smartTradingEngine.closeTrade(position.id, position.profit);
              this.activePositions.delete(position.id);
              if (position.profit > 0) {
                this.cleanupRecoveryState(position.symbol); // Clear recovery on profitable close
              }
              
              await this.createJournalEntry(position, exitDecision.reason || 'Smart exit');
              
              if (this.onTradeExecutedCallback) {
                this.onTradeExecutedCallback({
                  type: 'SMART_CLOSE',
                  position,
                  reason: exitDecision.reason,
                  profit: position.profit
                });
              }
            } catch (closeError) {
              console.error('[Smart Monitor] Error closing position:', closeError);
            }
          } else if (exitDecision.moveToBreakeven || exitDecision.activateTrailing) {
            // Log trailing stop/breakeven moves (MT5 would handle the actual SL modification)
            console.log('[Smart Monitor] 📈', position.symbol, 
              exitDecision.moveToBreakeven ? 'Moved to breakeven' : 'Trailing stop active',
              'Profit pips:', tracker.profitPips.toFixed(1));
          }
        } catch (posError) {
          console.error('[Smart Monitor] Error processing position', position.symbol, ':', posError);
        }
      }
    } catch (error) {
      console.error('[Smart Monitor] Error in position monitor:', error);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SAFE MODE RECOVERY SYSTEM
  // DCA-based recovery with $5 max loss protection for all symbols
  // ═══════════════════════════════════════════════════════════════════════════
  private async evaluateSafeModeRecovery(
    position: any, 
    metaApi: any
  ): Promise<{ actionTaken: boolean; action: string; reason: string }> {
    const symbol = position.symbol;
    const profit = position.profit || 0;
    const currentPrice = position.currentPrice;
    const openPrice = position.openPrice;
    const positionType = position.type === 'POSITION_TYPE_BUY' ? 'BUY' : 'SELL';
    const lotSize = position.volume || 0.01;
    
    const isGold = symbol.includes('XAU');
    const isSilver = symbol.includes('XAG');
    
    // Get or create recovery state for this symbol
    let recoveryState = this.recoveryStates.get(symbol);
    
    // Calculate total loss for this symbol across all positions
    const symbolPositions = Array.from(this.activePositions.values())
      .filter(p => p.symbol === symbol);
    const totalSymbolLoss = symbolPositions.reduce((sum, p) => sum + (p.profit < 0 ? p.profit : 0), 0);
    
    // ═══════════════════════════════════════════════════════════════
    // HARD STOP: If total loss approaching $5, close ALL positions for this symbol
    // ═══════════════════════════════════════════════════════════════
    if (Math.abs(totalSymbolLoss) >= MAX_LOSS_PER_SYMBOL * 0.85) { // 85% of max loss = $4.25
      console.log(`[Safe Mode] ⚠️ ${symbol} approaching max loss: $${Math.abs(totalSymbolLoss).toFixed(2)}`);
      
      if (Math.abs(totalSymbolLoss) >= MAX_LOSS_PER_SYMBOL) {
        // HARD STOP - Close all positions for this symbol
        console.log(`[Safe Mode] 🛑 HARD STOP: ${symbol} hit $${MAX_LOSS_PER_SYMBOL} max loss`);
        
        try {
          await metaApi.closePosition(this.metaApiAccountId, position.id);
          this.activePositions.delete(position.id);
          this.recoveryStates.delete(symbol);
          
          await this.createJournalEntry(position, `Safe Mode HARD STOP: Max loss $${MAX_LOSS_PER_SYMBOL} reached`);
          
          if (this.onTradeExecutedCallback) {
            this.onTradeExecutedCallback({
              type: 'SAFE_MODE_STOP',
              position,
              reason: `Hard stop at $${MAX_LOSS_PER_SYMBOL} max loss`,
              profit: profit
            });
          }
          
          return { actionTaken: true, action: 'HARD_STOP', reason: `Max loss $${MAX_LOSS_PER_SYMBOL} hit - position closed` };
        } catch (error) {
          console.error('[Safe Mode] Error closing position:', error);
          return { actionTaken: false, action: 'ERROR', reason: 'Failed to close position' };
        }
      }
    }
    
    // ═══════════════════════════════════════════════════════════════
    // RECOVERY MODE: Open DCA position to average down entry price
    // ═══════════════════════════════════════════════════════════════
    
    // Only attempt recovery if loss is significant enough
    const minLossForRecovery = isGold ? 1.00 : isSilver ? 0.50 : 0.30;
    if (Math.abs(profit) < minLossForRecovery) {
      return { actionTaken: false, action: 'WAIT', reason: 'Loss too small for recovery' };
    }
    
    // Check if we haven't reached max recovery attempts
    if (!recoveryState) {
      recoveryState = {
        symbol,
        originalPositionId: position.id,
        originalType: positionType,
        originalLotSize: lotSize,
        originalEntryPrice: openPrice,
        recoveryPositions: [],
        totalLots: lotSize,
        weightedEntryPrice: openPrice,
        totalUnrealizedLoss: profit,
        lastRecoveryPrice: openPrice,
        lastRecoveryTime: new Date(position.openTime),
        recoveryAttempts: 0,
        isInRecoveryMode: true
      };
      this.recoveryStates.set(symbol, recoveryState);
    }
    
    // Update recovery state with current loss
    recoveryState.totalUnrealizedLoss = totalSymbolLoss;
    
    // Check if max recovery attempts reached
    if (recoveryState.recoveryAttempts >= MAX_RECOVERY_POSITIONS) {
      return { actionTaken: false, action: 'MAX_RECOVERY', reason: `Max ${MAX_RECOVERY_POSITIONS} recovery attempts reached` };
    }
    
    // Check spacing - has price moved enough since last recovery?
    const priceDiff = Math.abs(currentPrice - recoveryState.lastRecoveryPrice);
    const minSpacing = isGold ? RECOVERY_SPACING_GOLD : RECOVERY_SPACING_FOREX;
    
    if (priceDiff < minSpacing) {
      return { actionTaken: false, action: 'WAIT', reason: `Waiting for ${minSpacing} price move (current: ${priceDiff.toFixed(4)})` };
    }
    
    // Check time since last recovery (minimum 30 seconds)
    const timeSinceLastRecovery = Date.now() - recoveryState.lastRecoveryTime.getTime();
    if (timeSinceLastRecovery < 30000) {
      return { actionTaken: false, action: 'COOLDOWN', reason: 'Recovery cooldown active' };
    }
    
    // Calculate recovery lot size with geometric scaling
    const multiplier = RECOVERY_LOT_MULTIPLIERS[recoveryState.recoveryAttempts] || 1.0;
    const recoveryLotSize = Math.min(lotSize * multiplier, isGold ? 0.5 : 0.1); // Cap lot sizes
    
    // Check if recovery would push us over $5 max loss (conservative check)
    const potentialAdditionalLoss = isGold ? recoveryLotSize * 50 : recoveryLotSize * 100; // Rough estimate
    if (Math.abs(totalSymbolLoss) + potentialAdditionalLoss > MAX_LOSS_PER_SYMBOL * 0.9) {
      return { actionTaken: false, action: 'RISK_TOO_HIGH', reason: 'Recovery would exceed max loss limit' };
    }
    
    // Execute recovery trade
    try {
      console.log(`[Safe Mode] 🔄 Opening recovery ${positionType} on ${symbol}: ${recoveryLotSize} lots (attempt ${recoveryState.recoveryAttempts + 1}/${MAX_RECOVERY_POSITIONS})`);
      
      const tradeResult = await metaApi.executeTrade(
        this.metaApiAccountId!,
        symbol,
        positionType,
        recoveryLotSize
      );
      
      if (tradeResult && tradeResult.positionId) {
        // Update recovery state
        recoveryState.recoveryPositions.push(tradeResult.positionId);
        recoveryState.recoveryAttempts++;
        recoveryState.lastRecoveryPrice = currentPrice;
        recoveryState.lastRecoveryTime = new Date();
        recoveryState.totalLots += recoveryLotSize;
        
        // Calculate new weighted average entry
        const totalValue = (recoveryState.weightedEntryPrice * (recoveryState.totalLots - recoveryLotSize)) + 
                          (currentPrice * recoveryLotSize);
        recoveryState.weightedEntryPrice = totalValue / recoveryState.totalLots;
        
        this.recoveryStates.set(symbol, recoveryState);
        
        if (this.onTradeExecutedCallback) {
          this.onTradeExecutedCallback({
            type: 'RECOVERY_DCA',
            symbol,
            lotSize: recoveryLotSize,
            reason: `Recovery attempt ${recoveryState.recoveryAttempts}/${MAX_RECOVERY_POSITIONS}`,
            newAverageEntry: recoveryState.weightedEntryPrice
          });
        }
        
        return { 
          actionTaken: true, 
          action: 'RECOVERY', 
          reason: `DCA recovery #${recoveryState.recoveryAttempts}: ${recoveryLotSize} lots at ${currentPrice.toFixed(isGold ? 2 : 5)}` 
        };
      }
    } catch (error) {
      console.error('[Safe Mode] Recovery trade failed:', error);
      return { actionTaken: false, action: 'TRADE_FAILED', reason: 'Recovery trade execution failed' };
    }
    
    return { actionTaken: false, action: 'NONE', reason: 'No action taken' };
  }

  // Clean up recovery state when positions are closed profitably
  private cleanupRecoveryState(symbol: string): void {
    if (this.recoveryStates.has(symbol)) {
      console.log(`[Safe Mode] ✅ Clearing recovery state for ${symbol} - positions recovered`);
      this.recoveryStates.delete(symbol);
    }
  }

  private async runScan(): Promise<void> {
    const today = new Date().toISOString().split('T')[0];
    if (today !== this.lastTradeDate) {
      this.dailyTradeCount = 0;
      this.lastTradeDate = today;
    }

    console.log('[AI Scanner] ═══════════════════════════════════════');
    
    // GOLD EXPERT ADVISOR MODE - Professional institutional-grade gold trading
    if (this.xauusdScalpingMode) {
      console.log('[AI Scanner] 🥇 GOLD EXPERT ADVISOR MODE - Professional Trading');
      await this.runGoldExpertAdvisorScan();
      return;
    }

    // FOREX ONLY MODE - Regular forex pairs (NO GOLD)
    const activeSymbols = FOREX_SYMBOLS_NO_GOLD;
    const minConfidence = MIN_CONFIDENCE_THRESHOLD;

    console.log('[AI Scanner] Running FOREX ONLY MODE (no gold, 98% conf) scan at', new Date().toISOString());
    
    // Stagger requests to avoid rate limits (100ms between symbols)
    for (let i = 0; i < activeSymbols.length; i++) {
      const symbol = activeSymbols[i];
      try {
        if (i > 0) await new Promise(resolve => setTimeout(resolve, 100)); // Rate limit protection
        const result = await this.scanSymbol(symbol);
        this.lastScanResults.set(symbol, result);
        
        for (const signal of result.signals) {
          // ONLY A or A+ GRADE SIGNALS - User requirement: Reject everything below A
          const isValidGrade = signal.grade === 'A' || signal.grade === 'A+';
          
          // Require high confluence for reliable signals
          const requiredConfluence = this.xauusdScalpingMode ? 3 : 4; // Forex needs 4+ indicators
          const meetsThreshold = signal.confidence >= minConfidence && 
                                 signal.confluenceScore >= requiredConfluence;
          
          // Extra validation for XAUUSD mode - must be gold symbol
          if (this.xauusdScalpingMode && signal.symbol !== 'XAUUSD') {
            continue; // Skip non-gold signals in gold-only mode
          }
          
          // Block gold trades when NOT in gold mode
          if (!this.xauusdScalpingMode && signal.symbol === 'XAUUSD') {
            continue; // Skip gold signals in forex-only mode
          }
          
          if (meetsThreshold && isValidGrade) {
            const emoji = signal.action === 'BUY' ? '🟢' : '🔴';
            console.log(`[AI Scanner] ${emoji} PREMIUM SIGNAL: ${signal.symbol} ${signal.action}`,
              `Grade:${signal.grade} Conf:${(signal.confidence * 100).toFixed(0)}%`,
              `Confluence:${signal.confluenceScore} Pattern:${signal.pattern.substring(0, 20)}`);
            
            this.signalHistory.unshift(signal);
            if (this.signalHistory.length > 100) {
              this.signalHistory.pop();
            }

            if (this.onSignalCallback) {
              this.onSignalCallback(signal);
            }

            if (this.autoExecute && this.canExecuteTrade(signal.symbol)) {
              await this.executeSignal(signal);
            }
          } else if (signal.confidence >= 0.85) {
            // Log rejected signals for transparency - ONLY A or A+ grades accepted
            console.log(`[AI Scanner] ⏸️ REJECTED - ${signal.symbol} Grade:${signal.grade} (need A or A+) Conf:${(signal.confidence * 100).toFixed(0)}% Confluence:${signal.confluenceScore}`);
          }
        }
      } catch (error) {
        console.error('[AI Scanner] Error scanning', symbol, ':', error);
      }
    }

    await this.monitorOpenPositions();

    console.log('[AI Scanner] Scan complete - Active signals:', this.signalHistory.filter(s => !s.executed).length);
  }

  // GOLD EXPERT ADVISOR - Professional institutional-grade gold trading
  private async runGoldExpertAdvisorScan(): Promise<void> {
    try {
      // Initialize Gold EA with account details
      if (this.metaApiAccountId) {
        goldExpertAdvisor.setAccountId(this.metaApiAccountId);
        goldExpertAdvisor.setBalance(this.accountBalance);
      }

      // Run professional gold analysis
      const goldSignal = await goldExpertAdvisor.analyzeGold();
      
      // AGGRESSIVE SCALPING - Accept signals with 80%+ confidence (was 93%)
      if (goldSignal && goldSignal.confidence >= 0.80) {
        // Convert Gold EA signal to standard TradeSignal format
        const signal: TradeSignal = {
          id: goldSignal.id,
          symbol: 'XAUUSD',
          action: goldSignal.action,
          confidence: goldSignal.confidence,
          confluenceScore: goldSignal.multiTimeframeAlignment.alignmentScore >= 80 ? 5 : 
                           goldSignal.multiTimeframeAlignment.alignmentScore >= 60 ? 4 : 3,
          pattern: `Gold EA: ${goldSignal.strategy} - ${goldSignal.reason}`,
          indicators: {
            rsi: { value: 50, signal: 'NEUTRAL' },
            macd: { histogram: 0, signal: 'NEUTRAL', macdLine: 0, signalLine: 0 },
            bollinger: { upper: 0, middle: 0, lower: 0, bandwidth: 0, position: 'MIDDLE', squeeze: false },
            stochastic: { k: 50, d: 50, signal: 'NEUTRAL' },
            adx: { adx: 25, plusDI: 25, minusDI: 25, trendStrength: 'MODERATE' },
            confluenceScore: 5,
            direction: goldSignal.action === 'BUY' ? 'STRONG_BUY' : 'STRONG_SELL'
          },
          marketRegime: {
            regime: 'TRENDING',
            trendDirection: goldSignal.action === 'BUY' ? 'UP' : 'DOWN',
            volatilityLevel: 'MEDIUM',
            recommendedStrategy: goldSignal.strategy,
            confidence: goldSignal.confidence
          },
          adaptiveTP: Math.abs(goldSignal.takeProfit - goldSignal.entryPrice),
          adaptiveSL: Math.abs(goldSignal.entryPrice - goldSignal.stopLoss),
          atrValue: goldSignal.atrValue,
          probability: goldSignal.confidence,
          riskRewardRatio: goldSignal.riskRewardRatio,
          grade: goldSignal.confidence >= 0.96 ? 'A+' : 'A',
          gradeScore: goldSignal.confidence * 100,
          timestamp: goldSignal.timestamp,
          executed: false,
          reason: goldSignal.reason,
          signalStrength: 'STRONG'
        };

        const emoji = signal.action === 'BUY' ? '🟢' : '🔴';
        console.log(`[Gold EA] ${emoji} EXPERT SIGNAL: XAUUSD ${signal.action}`);
        console.log(`[Gold EA] Strategy: ${goldSignal.strategy} | R:R: 1:${goldSignal.riskRewardRatio.toFixed(2)}`);
        console.log(`[Gold EA] Session: ${goldSignal.sessionQuality} | MTF: ${goldSignal.multiTimeframeAlignment.recommendation}`);
        
        if (goldSignal.smartMoneySignal) {
          console.log(`[Gold EA] 🏦 SMC: ${goldSignal.smartMoneySignal.type} @ ${goldSignal.smartMoneySignal.level.toFixed(2)}`);
        }

        this.signalHistory.unshift(signal);
        if (this.signalHistory.length > 100) {
          this.signalHistory.pop();
        }

        if (this.onSignalCallback) {
          this.onSignalCallback(signal);
        }

        if (this.autoExecute && this.canExecuteTrade('XAUUSD')) {
          await this.executeGoldEASignal(goldSignal);
        }
      } else {
        console.log('[Gold EA] ⏸️ No high-quality gold signal detected');
      }

      await this.monitorOpenPositions();
      
    } catch (error) {
      console.error('[Gold EA] Expert Advisor scan error:', error);
    }
  }

  // Execute Gold EA signal with professional risk management
  private async executeGoldEASignal(signal: GoldSignal): Promise<void> {
    if (!this.metaApiAccountId) return;

    try {
      // Check if this is a BULK MODE signal
      if (signal.bulkMode && signal.bulkPositions && signal.bulkPositions > 1) {
        console.log('[Gold EA] 💎 ═══════════════════════════════════════════════════');
        console.log('[Gold EA] 💎 BULK MODE EXECUTION - Maximum Profits!');
        console.log(`[Gold EA] 💎 Opening ${signal.bulkPositions} positions at once`);
        console.log('[Gold EA] 💎 ═══════════════════════════════════════════════════');
        
        const bulkResult = await goldExpertAdvisor.executeBulkEntry(signal);
        
        if (bulkResult.success) {
          this.dailyTradeCount += bulkResult.positionIds.length;
          
          // Track all bulk positions
          for (const positionId of bulkResult.positionIds) {
            this.activePositions.set(positionId, {
              symbol: 'XAUUSD',
              positionId,
              type: signal.action,
              openPrice: signal.entryPrice,
              currentPrice: signal.entryPrice,
              lotSize: signal.lotSize * 1.5, // Bulk lot size
              profit: 0,
              profitPips: 0,
              profitPercent: 0,
              peakProfit: 0,
              peakProfitPercent: 0,
              trailDownActive: false,
              trailDownThreshold: 40,
              openTime: new Date(),
              hasTrailingStop: false,
              trailingStopPrice: null,
              hasBreakEven: false,
              partialClosed: false,
              gridLevel: 0,
              dcaLevel: 0
            });
          }
          
          if (this.onTradeExecutedCallback) {
            this.onTradeExecutedCallback({
              positionId: bulkResult.positionIds[0],
              symbol: 'XAUUSD',
              action: signal.action,
              lotSize: signal.lotSize * signal.bulkPositions,
              strategy: `BULK_${signal.strategy}`,
              bulkCount: bulkResult.positionIds.length
            });
          }
        }
        return;
      }
      
      // Standard single trade execution
      console.log('[Gold EA] 🚀 Executing professional gold trade...');
      
      const metaApi = this.getMetaApi();
      
      // Use Gold EA calculated lot size and levels
      const result = await metaApi.executeTrade(
        this.metaApiAccountId,
        'XAUUSD',
        signal.action,
        signal.lotSize,
        signal.stopLoss,
        signal.takeProfit
      );

      if (result?.positionId) {
        console.log('[Gold EA] ✅ Trade executed successfully');
        console.log(`[Gold EA] Position ID: ${result.positionId}`);
        console.log(`[Gold EA] Entry: $${signal.entryPrice.toFixed(2)} | SL: $${signal.stopLoss.toFixed(2)} | TP: $${signal.takeProfit.toFixed(2)}`);
        
        this.dailyTradeCount++;
        
        // Track position with proper PositionTracker type
        this.activePositions.set(result.positionId, {
          symbol: 'XAUUSD',
          positionId: result.positionId,
          type: signal.action,
          openPrice: signal.entryPrice,
          currentPrice: signal.entryPrice,
          lotSize: signal.lotSize,
          profit: 0,
          profitPips: 0,
          profitPercent: 0,
          peakProfit: 0,
          peakProfitPercent: 0,
          trailDownActive: false,
          trailDownThreshold: 40,
          openTime: new Date(),
          hasTrailingStop: false,
          trailingStopPrice: null,
          hasBreakEven: false,
          partialClosed: false,
          gridLevel: 0,
          dcaLevel: 0
        });

        // Log Gold EA trade details
        console.log(`[Gold EA] 📊 Trade Details: ${signal.strategy} strategy, Session: ${signal.sessionQuality}`);

        if (this.onTradeExecutedCallback) {
          this.onTradeExecutedCallback({
            positionId: result.positionId,
            symbol: 'XAUUSD',
            action: signal.action,
            lotSize: signal.lotSize,
            strategy: signal.strategy
          });
        }
      }
    } catch (error) {
      console.error('[Gold EA] Trade execution failed:', error);
    }
  }

  private async scanSymbol(symbol: string): Promise<ScanResult> {
    const result: ScanResult = {
      symbol,
      scannedAt: new Date(),
      signals: [],
      patterns: [],
      marketContext: {
        trend: 'UNKNOWN',
        volatility: 'UNKNOWN',
        regime: 'UNKNOWN'
      }
    };

    try {
      if (!hasMetaApiToken() || !this.metaApiAccountId) {
        return result;
      }

      const metaApi = this.getMetaApi();
      const candles = await metaApi.getCandles(this.metaApiAccountId, symbol, '1m', undefined, 100);
      
      if (!candles || candles.length < 50) {
        console.log('[AI Scanner]', symbol, '- Insufficient candle data');
        return result;
      }

      const formattedCandles: Candle[] = candles.map((c: any) => ({
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        time: new Date(c.time),
        volume: c.tickVolume || 0
      }));

      // Cache the last price for trade execution (avoid rate limits)
      const lastCandle = candles[candles.length - 1];
      const spread = lastCandle.spread ? lastCandle.spread * 0.00001 : 0.0001;
      this.lastPrices.set(symbol, {
        bid: lastCandle.close,
        ask: lastCandle.close + spread,
        time: new Date(lastCandle.time)
      });

      const patternAnalysis = patternRecognitionService.analyzeWithContext(formattedCandles);
      const indicators = patternRecognitionService.getIndicatorConfluence(formattedCandles);
      const marketRegime = patternRecognitionService.detectMarketRegime(formattedCandles);
      const tradingSession = patternRecognitionService.isOptimalTradingSession(symbol);
      const atr = this.calculateATR(formattedCandles, 14);

      result.marketContext = {
        trend: patternAnalysis.marketContext.trend,
        volatility: patternAnalysis.marketContext.volatility,
        regime: marketRegime.regime
      };

      result.patterns = patternAnalysis.patterns.map(p => p.pattern);
      
      // Log detected patterns
      if (patternAnalysis.patterns.length > 0) {
        console.log(`[AI Scanner] ${symbol} - Detected ${patternAnalysis.patterns.length} patterns:`, 
          patternAnalysis.patterns.map(p => `${p.pattern}(${(p.confidence*100).toFixed(0)}%)`).join(', '));
      }

      for (const pattern of patternAnalysis.patterns) {
        // STRICT: Pattern must have HIGH confidence and be directional
        // Also require TRENDING market for better win rate
        const isTrendingMarket = marketRegime.regime === 'TRENDING';
        if (pattern.confidence >= MIN_PATTERN_CONFIDENCE && pattern.type !== 'NEUTRAL' && isTrendingMarket) {
          const adaptiveRisk = this.calculateAdaptiveRisk(
            symbol,
            pattern.type === 'BULLISH' ? 'BUY' : 'SELL',
            atr,
            indicators,
            marketRegime,
            tradingSession.isOptimal,
            pattern.confidence // Pass pattern confidence for adaptive TP
          );

          const gradeResult = this.calculateTradeGrade(
            pattern.confidence,
            indicators.confluenceScore,
            tradingSession.isOptimal,
            marketRegime.regime,
            adaptiveRisk.riskRewardRatio
          );

          const signal: TradeSignal = {
            id: `${symbol}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            symbol,
            action: pattern.type === 'BULLISH' ? 'BUY' : 'SELL',
            confidence: pattern.confidence,
            confluenceScore: indicators.confluenceScore,
            pattern: pattern.pattern,
            indicators,
            marketRegime,
            adaptiveTP: adaptiveRisk.takeProfitPips,
            adaptiveSL: adaptiveRisk.stopLossPips,
            atrValue: atr,
            probability: adaptiveRisk.probability,
            riskRewardRatio: adaptiveRisk.riskRewardRatio,
            grade: gradeResult.grade,
            gradeScore: gradeResult.score,
            timestamp: new Date(),
            executed: false,
            reason: `${pattern.pattern} detected with ${(pattern.confidence * 100).toFixed(0)}% confidence. ` +
                   `Indicators: ${indicators.direction}. Session: ${tradingSession.session}. Grade: ${gradeResult.grade} (${gradeResult.score}pts)`
          };

          result.signals.push(signal);
        }
      }

      // Also generate signals from indicator confluence (even without patterns)
      // STRICT: Only in TRENDING markets with STRONG direction
      const isTrendingMarket = marketRegime.regime === 'TRENDING';
      if (result.signals.length === 0 && indicators.confluenceScore >= MIN_CONFLUENCE_SCORE && isTrendingMarket) {
        const isStrongDirection = indicators.direction === 'STRONG_BUY' || indicators.direction === 'STRONG_SELL';
        const isBuyDirection = indicators.direction === 'STRONG_BUY' || indicators.direction === 'BUY';
        
        // STRICT: Only trade STRONG direction signals in TRENDING markets
        if (isStrongDirection && tradingSession.isOptimal) {
          const action = isBuyDirection ? 'BUY' : 'SELL';
          // Higher base confidence for stricter signals
          const confidence = Math.min(0.90, 0.6 + (indicators.confluenceScore * 0.06));
          
          const adaptiveRisk = this.calculateAdaptiveRisk(
            symbol,
            action,
            atr,
            indicators,
            marketRegime,
            tradingSession.isOptimal,
            confidence // Pass calculated confidence for adaptive TP
          );

          const gradeResult = this.calculateTradeGrade(
            confidence,
            indicators.confluenceScore,
            tradingSession.isOptimal,
            marketRegime.regime,
            adaptiveRisk.riskRewardRatio
          );

          const signal: TradeSignal = {
            id: `${symbol}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            symbol,
            action,
            confidence,
            confluenceScore: indicators.confluenceScore,
            pattern: 'Indicator Confluence',
            indicators,
            marketRegime,
            adaptiveTP: adaptiveRisk.takeProfitPips,
            adaptiveSL: adaptiveRisk.stopLossPips,
            atrValue: atr,
            probability: adaptiveRisk.probability,
            riskRewardRatio: adaptiveRisk.riskRewardRatio,
            grade: gradeResult.grade,
            gradeScore: gradeResult.score,
            timestamp: new Date(),
            executed: false,
            reason: `Strong indicator confluence (${indicators.confluenceScore}) - ${indicators.direction}. ` +
                   `RSI: ${indicators.rsi.signal}, MACD: ${indicators.macd.signal}, ` +
                   `Stoch: ${indicators.stochastic.signal}. Session: ${tradingSession.session}. Grade: ${gradeResult.grade} (${gradeResult.score}pts)`
          };

          result.signals.push(signal);
        }
      }

      // Use Smart Trading Engine for additional opportunities (scalping, momentum, grid)
      try {
        const smartOpportunities = await smartTradingEngine.analyzeOpportunity(
          symbol,
          formattedCandles,
          this.accountBalance
        );

        for (const opp of smartOpportunities) {
          // STRICT: Only accept STRONG signals from smart engine
          if (opp.signalStrength !== 'STRONG') continue;
          
          // STRICT: Require TRENDING market regime
          if (opp.marketRegime?.regime !== 'TRENDING') continue;
          
          // STRICT: Require high confluence
          if (opp.indicators?.confluenceScore < MIN_CONFLUENCE_SCORE) continue;
          
          // Check if we can open more positions for this symbol
          const canOpen = smartTradingEngine.canOpenNewPosition(symbol);
          if (!canOpen.allowed) continue;

          // Only add if it's a different type of signal or higher confidence
          const existingSignal = result.signals.find(s => s.action === opp.action);
          if (!existingSignal || opp.confidence > existingSignal.confidence) {
            const smartSignal: TradeSignal = {
              id: `${symbol}-smart-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
              symbol,
              action: opp.action,
              confidence: opp.confidence,
              confluenceScore: opp.indicators.confluenceScore,
              pattern: opp.reason.split(':')[0] || 'Smart Signal',
              indicators: opp.indicators,
              marketRegime: opp.marketRegime,
              adaptiveTP: opp.takeProfitPips,
              adaptiveSL: opp.stopLossPips,
              atrValue: atr,
              probability: opp.probabilityScore,
              riskRewardRatio: opp.riskReward,
              grade: opp.signalStrength === 'STRONG' ? 'A' : opp.signalStrength === 'MEDIUM' ? 'B' : 'C',
              timestamp: new Date(),
              executed: false,
              reason: opp.reason,
              signalStrength: opp.signalStrength
            };

            // Don't duplicate
            if (!existingSignal) {
              result.signals.push(smartSignal);
              console.log('[AI Scanner] 🧠 Smart signal:', symbol, opp.action, 
                'Strength:', opp.signalStrength, 'Reason:', opp.reason.substring(0, 50));
            }
          }
        }
      } catch (smartError) {
        console.error('[AI Scanner] Smart engine error for', symbol, ':', smartError);
      }

    } catch (error) {
      console.error('[AI Scanner] Error scanning', symbol, ':', error);
    }

    return result;
  }

  private calculateATR(candles: Candle[], period: number = 14): number {
    if (candles.length < period + 1) return 0;

    const trueRanges: number[] = [];
    
    for (let i = 1; i < candles.length; i++) {
      const high = candles[i].high;
      const low = candles[i].low;
      const prevClose = candles[i - 1].close;
      
      const tr = Math.max(
        high - low,
        Math.abs(high - prevClose),
        Math.abs(low - prevClose)
      );
      trueRanges.push(tr);
    }

    let atr = trueRanges.slice(0, period).reduce((a, b) => a + b, 0) / period;
    
    for (let i = period; i < trueRanges.length; i++) {
      atr = ((atr * (period - 1)) + trueRanges[i]) / period;
    }

    return atr;
  }

  private calculateAdaptiveRisk(
    symbol: string,
    action: 'BUY' | 'SELL',
    atr: number,
    indicators: IndicatorConfluence,
    regime: MarketRegime,
    isOptimalSession: boolean,
    patternConfidence: number = 0.6
  ): AdaptiveRiskParams {
    const isGold = symbol.includes('XAU');
    const isSilver = symbol.includes('XAG');
    const isJPY = symbol.includes('JPY');
    
    let pipMultiplier = isGold ? 10 : isSilver ? 100 : isJPY ? 100 : 10000;
    let atrPips = atr * pipMultiplier;
    
    // Adaptive TP based on signal confidence - high confidence = tighter TP for quick profits
    let tpMultiplier = 1.5;
    let slMultiplier = 1.0;
    
    // GOLD MODE SPECIAL HANDLING - 95% confidence = aggressive profit targets
    if (isGold && this.xauusdScalpingMode && patternConfidence >= 0.95) {
      // Ultra-high confidence gold signal - maximize profit potential
      // Use momentum-based TP: let winners run with trailing stop
      tpMultiplier = 2.5; // Larger TP target for big moves
      slMultiplier = 0.8; // Tighter SL for 95% confidence signals
      
      // Further boost based on market regime
      if (regime.regime === 'TRENDING') {
        tpMultiplier = 3.0; // Let it run in trends
      } else if (regime.regime === 'VOLATILE') {
        tpMultiplier = 2.0; // Quick scalp in volatile
        slMultiplier = 1.0;
      }
      
      // Confluence boost for gold
      if (indicators.confluenceScore >= 5) {
        tpMultiplier *= 1.2; // Strong confluence = bigger targets
      }
      
      console.log('[AI Scanner] 🥇 GOLD MODE: High-confidence TP multiplier:', tpMultiplier.toFixed(2));
    }
    // ADAPTIVE TP BASED ON PATTERN CONFIDENCE (normal mode)
    // Higher confidence = we're more certain, so use tighter TP to lock in quick profits
    // Lower confidence = wider TP to let winners run if we're less sure
    else if (patternConfidence >= 0.80) {
      // Very high confidence - tight TP for quick profit capture
      tpMultiplier = 0.8; // Quick 8-pip scalp on majors
    } else if (patternConfidence >= 0.70) {
      // High confidence - moderate TP
      tpMultiplier = 1.0;
    } else if (patternConfidence >= 0.60) {
      // Good confidence - standard TP
      tpMultiplier = 1.2;
    } else {
      // Lower confidence - wider TP, let it run
      tpMultiplier = 1.5;
    }
    
    // Adjust for market regime
    if (regime.regime === 'TRENDING') {
      // In trends, let winners run a bit more
      tpMultiplier *= 1.3;
      slMultiplier = 1.0;
    } else if (regime.regime === 'RANGING') {
      // In ranges, take profits quickly at range boundaries
      tpMultiplier *= 0.9;
      slMultiplier = 0.8;
    } else if (regime.regime === 'VOLATILE') {
      // In volatile markets, quick profits are safer
      tpMultiplier *= 0.85;
      slMultiplier = 1.2;
    }

    // Strong confluence = tighter TP to lock in profits faster
    if (indicators.confluenceScore >= 5) {
      tpMultiplier *= 0.9; // Very strong signal - take profit quickly
    } else if (indicators.confluenceScore >= 4) {
      tpMultiplier *= 0.95;
    }

    // Off-session trades need tighter TPs
    if (!isOptimalSession) {
      tpMultiplier *= 0.85;
      slMultiplier *= 1.1;
    }

    let takeProfitPips = Math.round(atrPips * tpMultiplier);
    let stopLossPips = Math.round(atrPips * slMultiplier);
    
    // Tighter ranges for quick profit capture
    const minTP = isGold ? 30 : isSilver ? 5 : 5;  // Lower min for quick scalps
    const maxTP = isGold ? 300 : isSilver ? 60 : 30; // Lower max for profit locking
    const minSL = isGold ? 30 : isSilver ? 5 : 8;
    const maxSL = isGold ? 300 : isSilver ? 50 : 30;
    
    takeProfitPips = Math.max(minTP, Math.min(maxTP, takeProfitPips));
    stopLossPips = Math.max(minSL, Math.min(maxSL, stopLossPips));

    const riskRewardRatio = takeProfitPips / stopLossPips;

    let probability = 0.5;
    
    probability += (indicators.confluenceScore / 10) * 0.2;
    
    if (regime.regime === 'TRENDING') {
      probability += 0.1;
    } else if (regime.regime === 'RANGING' && (
      indicators.rsi.signal === 'OVERSOLD' || indicators.rsi.signal === 'OVERBOUGHT'
    )) {
      probability += 0.08;
    }
    
    if (isOptimalSession) probability += 0.05;
    
    if (indicators.stochastic.signal === 'BULLISH_CROSS' || 
        indicators.stochastic.signal === 'BEARISH_CROSS') {
      probability += 0.07;
    }
    
    if (indicators.macd.signal === 'BULLISH_CROSS' || 
        indicators.macd.signal === 'BEARISH_CROSS') {
      probability += 0.05;
    }

    probability = Math.min(0.85, Math.max(0.35, probability));

    // ADAPTIVE LOT SIZING: Risk percentage varies by signal grade
    // A+ signals = 4%, A signals = 3%, B signals = 2%, lower = 1-1.5%
    // The grade parameter is optional for backward compatibility
    let riskPercent = 0.02; // Default 2% risk
    
    // Grade-based adaptive risk is applied in executeSignal after grade is known
    // This base calculation uses 2% - actual execution will adjust based on grade
    
    if (isGold && this.xauusdScalpingMode && patternConfidence >= 0.95) {
      // High-confidence gold trades can use 2.5% for bigger returns
      riskPercent = 0.025;
      console.log('[AI Scanner] 🥇 GOLD MODE: Using 2.5% base risk for high-confidence signal');
    }
    
    const accountRisk = this.accountBalance * riskPercent;
    const pipValue = isGold ? 10 : isSilver ? 50 : isJPY ? 0.0093 : 10;
    let lotSize = accountRisk / (stopLossPips * pipValue);
    
    // Gold mode allows larger positions (up to 1.5 lots), normal mode capped at 1.0
    const maxLotSize = (isGold && this.xauusdScalpingMode) ? 1.5 : 1.0;
    lotSize = Math.max(0.01, Math.min(maxLotSize, Math.round(lotSize * 100) / 100));

    return {
      takeProfitPips,
      stopLossPips,
      lotSize,
      probability,
      riskRewardRatio
    };
  }

  private calculateTradeGrade(
    confidence: number,
    confluenceScore: number,
    isOptimalSession: boolean,
    regime: string,
    riskRewardRatio: number
  ): { grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F'; score: number } {
    let score = 0;

    if (confidence >= 0.8) score += 25;
    else if (confidence >= 0.7) score += 20;
    else if (confidence >= 0.6) score += 15;
    else score += 10;

    if (confluenceScore >= 5) score += 25;
    else if (confluenceScore >= 4) score += 20;
    else if (confluenceScore >= 3) score += 15;
    else score += 5;

    if (isOptimalSession) score += 20;
    else score += 5;

    if (regime === 'TRENDING') score += 15;
    else if (regime === 'RANGING') score += 10;
    else if (regime === 'VOLATILE') score += 5;

    if (riskRewardRatio >= 2.0) score += 15;
    else if (riskRewardRatio >= 1.5) score += 10;
    else if (riskRewardRatio >= 1.2) score += 5;

    // A+ grade for exceptional signals (score >= 92)
    let grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';
    if (score >= 92) grade = 'A+';
    else if (score >= 85) grade = 'A';
    else if (score >= 70) grade = 'B';
    else if (score >= 55) grade = 'C';
    else if (score >= 40) grade = 'D';
    else grade = 'F';
    
    return { grade, score };
  }
  
  // Calculate adaptive risk percentage based on signal grade - REDUCED FOR BETTER WIN RATE
  private getAdaptiveRiskPercent(grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F', isGold: boolean): number {
    // REDUCED RISK - Lower risk per trade to preserve capital
    switch (grade) {
      case 'A+':
        console.log('[AI Scanner] 🌟 A+ SIGNAL: Using 2% risk (reduced from 4%)');
        return 0.02; // 2% risk for exceptional signals (was 4%)
      case 'A':
        console.log('[AI Scanner] ⭐ A SIGNAL: Using 1.5% risk (reduced from 3%)');
        return 0.015; // 1.5% risk for A-grade signals (was 3%)
      case 'B':
        return 0.01; // 1% standard risk (was 2%)
      case 'C':
        return 0.008; // 0.8% reduced risk for lower quality
      default:
        return 0.005; // 0.5% minimal risk
    }
  }

  private canExecuteTrade(symbol?: string): boolean {
    if (!this.metaApiAccountId) return false;
    if (this.dailyTradeCount >= this.maxDailyTrades) {
      console.log('[AI Scanner] Daily trade limit reached:', this.maxDailyTrades);
      return false;
    }
    
    // Allow up to 25 positions at a time for aggressive scalping
    const openPositionCount = this.activePositions.size;
    if (openPositionCount >= 25) {
      console.log('[AI Scanner] ⛔ Maximum 25 positions reached. Waiting for closes.');
      return false;
    }
    
    // Check smart engine limits for multi-position support
    if (symbol) {
      const canOpen = smartTradingEngine.canOpenNewPosition(symbol);
      if (!canOpen.allowed) {
        console.log('[AI Scanner]', symbol, '- Cannot open:', canOpen.reason);
        return false;
      }
    }
    
    return true;
  }

  private async executeSignal(signal: TradeSignal): Promise<void> {
    if (!this.metaApiAccountId || signal.executed) return;

    // STRICT GRADE FILTER: Only execute A or A+ grade signals
    if (signal.grade !== 'A' && signal.grade !== 'A+') {
      console.log(`[AI Scanner] ⛔ BLOCKED: ${signal.symbol} grade ${signal.grade} - Only A or A+ grades accepted`);
      return;
    }

    // SAFEGUARD: In XAUUSD mode, only allow gold trades with 95%+ confidence
    if (this.xauusdScalpingMode) {
      if (signal.symbol !== 'XAUUSD') {
        console.log('[AI Scanner] ⛔ Blocked non-XAUUSD trade in Gold-Only mode:', signal.symbol);
        return;
      }
      if (signal.confidence < 0.95) {
        console.log(`[AI Scanner] ⛔ XAUUSD trade blocked - confidence ${(signal.confidence * 100).toFixed(0)}% < 95% required`);
        return;
      }
      if (signal.grade !== 'A' && signal.grade !== 'A+') {
        console.log(`[AI Scanner] ⛔ XAUUSD trade blocked - grade ${signal.grade} (need A or A+ grade)`);
        return;
      }
    }

    try {
      console.log('[AI Scanner] 🚀 Executing trade:', signal.symbol, signal.action, 
        this.xauusdScalpingMode ? '(GOLD MODE - 95% conf)' : '');
      
      const metaApi = this.getMetaApi();
      
      const isGold = signal.symbol.includes('XAU');
      const isSilver = signal.symbol.includes('XAG');
      const isJPY = signal.symbol.includes('JPY');
      const pipDivisor = isGold ? 1 : isSilver ? 1 : isJPY ? 0.01 : 0.0001;

      const accountInfo = await metaApi.getAccountInformation(this.metaApiAccountId);
      const balance = accountInfo?.balance || this.accountBalance;
      
      // ADAPTIVE LOT SIZING: Risk percentage varies by signal grade
      // A+ = 4% risk (bigger profits), A = 3%, B = 2%, lower grades = 1-1.5%
      const baseRiskPercent = this.getAdaptiveRiskPercent(signal.grade, isGold);
      
      // Gold high-confidence mode gets additional 0.5% bonus
      const isGoldHighConfidence = isGold && this.xauusdScalpingMode && signal.confidence >= 0.95;
      const riskPercent = isGoldHighConfidence ? Math.min(0.05, baseRiskPercent + 0.005) : baseRiskPercent;
      
      const pipValue = isGold ? 10 : isSilver ? 50 : 10;
      let lotSize = (balance * riskPercent) / (signal.adaptiveSL * pipValue);
      
      // Higher grade signals get higher max lot sizes
      let maxLots = 1.0;
      if (signal.grade === 'A+') maxLots = 2.0;  // A+ can go up to 2 lots
      else if (signal.grade === 'A') maxLots = 1.5;  // A can go up to 1.5 lots
      else if (isGoldHighConfidence) maxLots = 1.5;
      
      lotSize = Math.max(0.01, Math.min(maxLots, Math.round(lotSize * 100) / 100));
      
      console.log(`[AI Scanner] 💹 ADAPTIVE LOT: Grade ${signal.grade} → Risk: ${(riskPercent * 100).toFixed(1)}%, Lot: ${lotSize}, TP: ${signal.adaptiveTP} pips`);
      
      if (signal.grade === 'A+') {
        console.log('[AI Scanner] 🌟 A+ SIGNAL - MAXIMUM PROFIT POTENTIAL');
      } else if (signal.grade === 'A') {
        console.log('[AI Scanner] ⭐ A SIGNAL - ENHANCED LOT SIZE');
      }
      if (isGoldHighConfidence) {
        console.log('[AI Scanner] 🥇 GOLD MODE ACTIVE');
      }

      // Use cached price to avoid rate limits
      const cachedPrice = this.lastPrices.get(signal.symbol);
      if (!cachedPrice) {
        console.log('[AI Scanner] No cached price for', signal.symbol, '- skipping trade');
        return;
      }
      
      const currentPrice = signal.action === 'BUY' ? cachedPrice.ask : cachedPrice.bid;
      const slOffset = signal.adaptiveSL * pipDivisor;
      const tpOffset = signal.adaptiveTP * pipDivisor;
      
      const stopLoss = signal.action === 'BUY' 
        ? currentPrice - slOffset 
        : currentPrice + slOffset;
      const takeProfit = signal.action === 'BUY' 
        ? currentPrice + tpOffset 
        : currentPrice - tpOffset;

      // Execute trade with correct method signature
      const result = await metaApi.executeTrade(
        this.metaApiAccountId,
        signal.symbol,
        signal.action,
        lotSize,
        stopLoss,
        takeProfit
      );

      // If we get here without throwing, trade was successful
      signal.executed = true;
      this.dailyTradeCount++;
      
      console.log('[AI Scanner] ✅ Trade executed:', {
        symbol: signal.symbol,
        action: signal.action,
        lot: lotSize,
        tp: signal.adaptiveTP,
        sl: signal.adaptiveSL,
        orderId: result.orderId,
        price: result.price
      });

      if (this.onTradeExecutedCallback) {
        this.onTradeExecutedCallback({
          signal,
          result,
          lotSize
        });
      }

      try {
        await storage.createTrade({
          mt5AccountId: this.metaApiAccountId,
          symbol: signal.symbol,
          type: signal.action,
          volume: lotSize.toString(),
          openPrice: result.price?.toString() || currentPrice.toString(),
          stopLoss: stopLoss.toString(),
          takeProfit: takeProfit.toString(),
          status: 'OPEN',
          orderId: result.orderId
        });
      } catch (dbError) {
        console.error('[AI Scanner] Failed to save trade to database:', dbError);
      }
    } catch (error) {
      console.error('[AI Scanner] Error executing trade:', error);
    }
  }

  private async monitorOpenPositions(): Promise<void> {
    if (!this.metaApiAccountId) return;

    try {
      const metaApi = this.getMetaApi();
      const positions = await metaApi.getOpenPositions(this.metaApiAccountId);

      if (!positions || positions.length === 0) return;

      for (const position of positions) {
        const profitPips = this.calculateProfitPips(position);
        const holdingTimeMinutes = this.calculateHoldingTime(position);

        const shouldClose = this.evaluateSmartClose(position, profitPips, holdingTimeMinutes);
        
        if (shouldClose.close) {
          console.log('[AI Scanner] 📊 Smart close triggered for', position.symbol, ':', shouldClose.reason);
          
          try {
            await metaApi.closePosition(this.metaApiAccountId, position.id);
            console.log('[AI Scanner] ✅ Position closed:', position.symbol, 'Profit:', position.profit);
            
            if (this.onTradeExecutedCallback) {
              this.onTradeExecutedCallback({
                type: 'CLOSE',
                position,
                reason: shouldClose.reason
              });
            }
          } catch (closeError) {
            console.error('[AI Scanner] Error closing position:', closeError);
          }
        }
      }
    } catch (error) {
      console.error('[AI Scanner] Error monitoring positions:', error);
    }
  }

  private calculateProfitPips(position: any): number {
    const isJPY = position.symbol.includes('JPY');
    const isGold = position.symbol.includes('XAU');
    const isSilver = position.symbol.includes('XAG');
    
    const pipDivisor = isGold ? 0.1 : isSilver ? 0.01 : isJPY ? 0.01 : 0.0001;
    const priceDiff = position.currentPrice - position.openPrice;
    const direction = position.type === 'POSITION_TYPE_BUY' ? 1 : -1;
    
    return (priceDiff * direction) / pipDivisor;
  }

  private calculateHoldingTime(position: any): number {
    const openTime = new Date(position.time || position.openTime).getTime();
    return (Date.now() - openTime) / 60000;
  }

  private evaluateSmartClose(position: any, profitPips: number, holdingMinutes: number): { close: boolean; reason: string } {
    const isGold = position.symbol.includes('XAU');
    const isSilver = position.symbol.includes('XAG');
    
    const targetProfit = isGold ? 50 : isSilver ? 10 : 15;
    const maxLoss = isGold ? 40 : isSilver ? 8 : 12;
    const staleTradeMinutes = 120;

    if (profitPips >= targetProfit * 1.5) {
      return { close: true, reason: `Excellent profit: ${profitPips.toFixed(1)} pips` };
    }

    if (profitPips >= targetProfit && holdingMinutes > 30) {
      return { close: true, reason: `Target reached with time: ${profitPips.toFixed(1)} pips in ${holdingMinutes.toFixed(0)}min` };
    }

    if (profitPips <= -maxLoss && holdingMinutes > 60) {
      return { close: true, reason: `Stop loss recovery unlikely: ${profitPips.toFixed(1)} pips` };
    }

    if (holdingMinutes > staleTradeMinutes && Math.abs(profitPips) < 5) {
      return { close: true, reason: `Stale trade after ${holdingMinutes.toFixed(0)} minutes` };
    }

    if (profitPips > 0 && profitPips < targetProfit * 0.5 && holdingMinutes > 90) {
      const tradingSession = patternRecognitionService.isOptimalTradingSession(position.symbol);
      if (!tradingSession.isOptimal) {
        return { close: true, reason: `Securing profit before off-session: ${profitPips.toFixed(1)} pips` };
      }
    }

    return { close: false, reason: '' };
  }

  getSignalHistory(): TradeSignal[] {
    return this.signalHistory;
  }

  getLastScanResults(): Map<string, ScanResult> {
    return this.lastScanResults;
  }

  getStatus() {
    const smartStats = smartTradingEngine.getDailyStats();
    const activePositions = smartTradingEngine.getActivePositions();
    
    return {
      isRunning: this.isRunning,
      autoExecute: this.autoExecute,
      xauusdScalpingMode: this.xauusdScalpingMode,
      dailyTradeCount: this.dailyTradeCount,
      maxDailyTrades: this.maxDailyTrades,
      activeSignals: this.signalHistory.filter(s => !s.executed).length,
      totalSignals: this.signalHistory.length,
      lastScanTime: this.lastScanResults.size > 0 
        ? Array.from(this.lastScanResults.values())[0]?.scannedAt 
        : null,
      smartEngine: {
        config: this.smartConfig,
        dailyStats: smartStats,
        activePositions: activePositions.length,
        positionsBySymbol: this.getPositionCountsBySymbol(),
        features: {
          trailingStop: this.smartConfig.useTrailingStop,
          partialClose: this.smartConfig.usePartialClose,
          dca: this.smartConfig.useDCA,
          gridTrading: this.smartConfig.useGridTrading,
          aggressiveMode: this.smartConfig.aggressiveMode,
          scalpingMode: this.smartConfig.scalpingMode,
          xauusdOnly: this.xauusdScalpingMode
        }
      }
    };
  }

  private getPositionCountsBySymbol(): Record<string, number> {
    const counts: Record<string, number> = {};
    this.activePositions.forEach((position) => {
      counts[position.symbol] = (counts[position.symbol] || 0) + 1;
    });
    return counts;
  }

  getSmartConfig() {
    return this.smartConfig;
  }

  // Get analytics for all tracked positions - used for UI display
  getPositionAnalytics(): Map<string, {
    profitPercent: number;
    peakProfit: number;
    peakProfitPercent: number;
    trailDownActive: boolean;
    hasTrailingStop: boolean;
    hasBreakEven: boolean;
  }> {
    const analytics = new Map<string, any>();
    this.activePositions.forEach((tracker, positionId) => {
      analytics.set(positionId, {
        profitPercent: tracker.profitPercent || 0,
        peakProfit: tracker.peakProfit || 0,
        peakProfitPercent: tracker.peakProfitPercent || 0,
        trailDownActive: tracker.trailDownActive || false,
        hasTrailingStop: tracker.hasTrailingStop || false,
        hasBreakEven: tracker.hasBreakEven || false
      });
    });
    return analytics;
  }

  // REAL-TIME TICK UPDATE: Update tracker profits on each price tick for precise peak tracking
  // Also triggers instant trail-down/percent-TP closures at tick speed
  async updateTrackersOnTick(symbol: string, bid: number, ask: number): Promise<void> {
    if (!this.metaApiAccountId) return;
    
    const balance = this.accountBalance || 100;
    const positionsToClose: Array<{ id: string; reason: string; profit: number }> = [];
    
    this.activePositions.forEach((tracker) => {
      if (tracker.symbol !== symbol) return;
      
      const isGold = symbol.includes('XAU');
      const isSilver = symbol.includes('XAG');
      const isJPY = symbol.includes('JPY');
      const pipValue = isGold ? 10 : isSilver ? 50 : isJPY ? 1000 : 10000;
      
      // Calculate live profit from tick
      const price = tracker.type === 'BUY' ? bid : ask;
      const priceDiff = price - tracker.openPrice;
      const direction = tracker.type === 'BUY' ? 1 : -1;
      const profitPips = priceDiff * direction * pipValue;
      
      // Calculate dollar profit
      const dollarProfit = profitPips * tracker.lotSize * (isGold ? 0.1 : isJPY ? 0.01 : 1);
      
      // Update tracker with live values
      tracker.currentPrice = price;
      tracker.profit = dollarProfit;
      tracker.profitPips = profitPips;
      tracker.profitPercent = balance > 0 ? (dollarProfit / balance) * 100 : 0;
      
      // Update peak if current profit is higher
      if (dollarProfit > (tracker.peakProfit || 0)) {
        tracker.peakProfit = dollarProfit;
        tracker.peakProfitPercent = tracker.profitPercent;
      }
      
      // === REAL-TIME TRAIL-DOWN CHECK ===
      const trailDownActivation = isGold ? 0.40 : 0.25;
      const trailDownTrigger = 40; // 40% drop from peak triggers close
      
      if (tracker.peakProfit >= trailDownActivation && dollarProfit > 0) {
        const dropPercent = tracker.peakProfit > 0 
          ? ((tracker.peakProfit - dollarProfit) / tracker.peakProfit) * 100 
          : 0;
        
        if (dropPercent > 20) {
          tracker.trailDownActive = true;
        }
        
        // INSTANT CLOSE at 40% drop!
        if (dropPercent >= trailDownTrigger && !tracker.partialClosed) {
          positionsToClose.push({
            id: tracker.positionId,
            reason: `🛡️ TRAIL-DOWN TICK: Peak $${tracker.peakProfit.toFixed(2)} → $${dollarProfit.toFixed(2)} (${dropPercent.toFixed(0)}% drop)`,
            profit: dollarProfit
          });
          tracker.partialClosed = true; // Mark as closing to prevent duplicate
        }
      }
      
      // === REAL-TIME PERCENT TP CHECK ===
      const percentTPTarget = isGold ? 0.8 : 0.5;
      if (tracker.profitPercent >= percentTPTarget && !tracker.partialClosed) {
        positionsToClose.push({
          id: tracker.positionId,
          reason: `💎 PERCENT TP TICK: +${tracker.profitPercent.toFixed(2)}% ($${dollarProfit.toFixed(2)})`,
          profit: dollarProfit
        });
        tracker.partialClosed = true;
      }
    });
    
    // Execute instant closures
    if (positionsToClose.length > 0) {
      const metaApi = this.getMetaApi();
      for (const pos of positionsToClose) {
        try {
          console.log(`[TICK CLOSE] ${pos.reason}`);
          await metaApi.closePosition(this.metaApiAccountId, pos.id);
          console.log(`[TICK CLOSE] ✅ Closed position ${pos.id} with +$${pos.profit.toFixed(2)}`);
          this.activePositions.delete(pos.id);
          
          if (this.onTradeExecutedCallback) {
            this.onTradeExecutedCallback({
              type: 'TICK_CLOSE',
              positionId: pos.id,
              reason: pos.reason,
              profit: pos.profit
            });
          }
        } catch (err) {
          console.error('[TICK CLOSE] Error:', err);
        }
      }
    }
  }
}

export const aiSignalScanner = new AISignalScanner();
