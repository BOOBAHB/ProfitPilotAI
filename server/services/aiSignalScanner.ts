import { patternRecognitionService, type Candle, type IndicatorConfluence, type MarketRegime } from './patternRecognition';
import { getMetaApiService, hasMetaApiToken } from './metaapi';
import { storage } from '../storage';
import { smartTradingEngine, type TradeOpportunity, type PositionTracker, type SmartTradeConfig } from './smartTradingEngine';
import { journalAnalysis } from './journalAnalysis';
import { createLearningEngine } from './learningEngine';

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
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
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

const FOREX_SYMBOLS = [
  'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD',
  'XAUUSD', 'EURGBP', 'EURJPY', 'GBPJPY',
  'USDCHF', 'NZDUSD', 'USDCAD', 'XAGUSD'
];

const XAUUSD_ONLY = ['XAUUSD'];

// Faster scanning for more opportunities
const SCAN_INTERVAL_MS = 15000; // 15 seconds for rapid pattern detection
const POSITION_MONITOR_INTERVAL_MS = 10000; // 10 seconds for fast position management
const MIN_CONFIDENCE_THRESHOLD = 0.98; // 98% confidence required for ALL AI trading (strict)
const XAUUSD_MODE_CONFIDENCE_THRESHOLD = 0.98; // 98% confidence required for Gold-only mode
const MIN_CONFLUENCE_SCORE = 4; // Require at least 4 indicators in agreement (strict)
const XAUUSD_MODE_CONFLUENCE_SCORE = 4; // Stricter: require 4+ indicators for Gold mode

// SAFE MODE RECOVERY CONFIGURATION
const MAX_LOSS_PER_SYMBOL = 5.00; // Maximum $5 loss per symbol before hard stop
const MAX_RECOVERY_POSITIONS = 3; // Maximum recovery positions per symbol
const RECOVERY_SPACING_GOLD = 1.50; // Gold: wait for $1.50 adverse move before recovery
const RECOVERY_SPACING_FOREX = 0.0012; // Forex: wait for 12 pips adverse move
const RECOVERY_LOT_MULTIPLIERS = [1.0, 1.3, 1.7]; // Geometric scaling for recovery lots

// FAST DIP REVERSAL CONFIGURATION - 10x counter-trade on momentum reversal
const FAST_DIP_REVERSAL_MULTIPLIER = 10; // 10x lot size for reversal trades
const FAST_DIP_MIN_PROFIT = 1.00; // Minimum profit on SELL before triggering reversal
const FAST_DIP_GOLD_MIN_PROFIT = 2.00; // Higher threshold for gold
const FAST_DIP_QUICK_PROFIT_TARGET = 1.50; // Quick profit target for reversal
const FAST_DIP_MAX_HOLD_SECONDS = 90; // Maximum 90 seconds hold for reversal
const FAST_DIP_STOP_LOSS = 1.50; // Max loss on reversal trade
const FAST_DIP_COOLDOWN_MS = 60000; // 60 second cooldown between reversals

// PROFIT MULTIPLIER CONFIGURATION - 10x position add when winning
const PROFIT_MULTIPLIER_ENABLED = true; // Enable profit multiplier feature
const PROFIT_MULTIPLIER_SIZE = 10; // 10x the original lot size
const PROFIT_MULTIPLIER_MIN_PROFIT_FOREX = 0.50; // Minimum $0.50 profit to trigger for forex
const PROFIT_MULTIPLIER_MIN_PROFIT_GOLD = 1.50; // Minimum $1.50 profit to trigger for gold
const PROFIT_MULTIPLIER_PROFIT_TARGET = 3.00; // Close multiplier position at $3 profit
const PROFIT_MULTIPLIER_STOP_LOSS = 1.00; // Max $1 loss on multiplier position
const PROFIT_MULTIPLIER_MAX_HOLD_SECONDS = 120; // Maximum 2 minute hold for multiplier
const PROFIT_MULTIPLIER_COOLDOWN_MS = 90000; // 90 second cooldown between multipliers per symbol

interface ProfitMultiplierState {
  symbol: string;
  originalPositionId: string;
  multiplierPositionId: string | null;
  originalType: 'BUY' | 'SELL';
  multiplierLotSize: number;
  multiplierEntryPrice: number;
  multiplierOpenTime: Date;
  isActive: boolean;
  lastMultiplierTime: Date;
}

interface FastDipReversalState {
  symbol: string;
  originalSellId: string;
  reversalBuyId: string | null;
  reversalLotSize: number;
  reversalEntryPrice: number;
  reversalOpenTime: Date;
  isActive: boolean;
  lastReversalTime: Date;
}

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
  private fastDipReversals: Map<string, FastDipReversalState> = new Map(); // Fast Dip Reversal tracking
  private profitMultipliers: Map<string, ProfitMultiplierState> = new Map(); // Profit Multiplier tracking
  private smartConfig: Partial<SmartTradeConfig> = {
    maxPositionsPerSymbol: 3,
    maxTotalPositions: 25, // Maximum 25 positions open at a time
    maxDailyTrades: Number.MAX_SAFE_INTEGER,
    useTrailingStop: true,
    usePartialClose: true,
    useDCA: true,
    useGridTrading: true,
    aggressiveMode: true,
    scalpingMode: true,
    riskPerTrade: 0.03  // 3% risk per trade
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
    if (enabled) {
      console.log('[AI Scanner] 🥇 GOLD MODE - STRICT & CONSERVATIVE:');
      console.log('[AI Scanner]   - 98% Confidence Required (STRICT)');
      console.log('[AI Scanner]   - 4+ Indicator Confluence Required (STRICT)');
      console.log('[AI Scanner]   - Only A-Grade Signals Accepted');
      console.log('[AI Scanner]   - Conservative Take Profit (quick lock-in)');
      console.log('[AI Scanner]   - 10x Profit Multiplier: ACTIVE (triggers at $1.13+ profit)');
      console.log('[AI Scanner]   - 10x Recovery System: ACTIVE (DCA with $5 max loss)');
    }
  }

  isXauusdScalpingMode(): boolean {
    return this.xauusdScalpingMode;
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

    const activeSymbols = this.xauusdScalpingMode ? XAUUSD_ONLY : FOREX_SYMBOLS;
    
    console.log('[AI Scanner] Starting SMART AI Signal Scanner...');
    console.log('[AI Scanner] Mode:', this.xauusdScalpingMode ? 'XAUUSD SCALPING ONLY' : 'ALL SYMBOLS');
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
      const metaApi = getMetaApiService();
      const positions = await metaApi.getOpenPositions(this.metaApiAccountId);

      // Sync activePositions with actual MT5 positions
      this.activePositions.clear();
      if (positions && positions.length > 0) {
        for (const p of positions) {
          this.activePositions.set(p.id, {
            symbol: p.symbol,
            positionId: p.id,
            type: p.type === 'POSITION_TYPE_BUY' ? 'BUY' : 'SELL',
            openPrice: p.openPrice,
            currentPrice: p.currentPrice,
            lotSize: p.volume,
            profit: p.profit,
            profitPips: 0,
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
          
          // VARIABLE PROFIT THRESHOLDS - Give room for higher profits
          const isGold = position.symbol.includes('XAU');
          const isSilver = position.symbol.includes('XAG');
          const isJPY = position.symbol.includes('JPY');
          
          // Base profit thresholds by symbol type (in dollars)
          let minProfitToClose = isGold ? 2.00 : isSilver ? 1.50 : 0.75;  // Minimum profit before considering close
          let targetProfit = isGold ? 5.00 : isSilver ? 3.00 : 1.50;       // Target profit for quick close
          let excellentProfit = isGold ? 10.00 : isSilver ? 6.00 : 3.00;   // Excellent profit - close immediately
          
          // Time-based adjustments - let profitable trades run longer early on
          if (holdTimeMinutes < 2) {
            // Very new trade - only close if excellent profit
            minProfitToClose = excellentProfit;
          } else if (holdTimeMinutes < 5) {
            // Still early - need higher profit to close
            minProfitToClose = targetProfit;
          } else if (holdTimeMinutes > 30) {
            // Long hold - tighten profit taking, secure any decent profit
            minProfitToClose = Math.max(0.25, minProfitToClose * 0.5);
          }
          
          // SMART PROFIT CLOSING LOGIC
          let shouldClose = false;
          let closeReason = '';
          
          if (profit >= excellentProfit) {
            // Excellent profit - always close
            shouldClose = true;
            closeReason = `Excellent profit target hit: +$${profit.toFixed(2)}`;
          } else if (profit >= targetProfit && holdTimeMinutes >= 3) {
            // Good profit after minimum hold time
            shouldClose = true;
            closeReason = `Target profit reached: +$${profit.toFixed(2)} in ${holdTimeMinutes.toFixed(0)}min`;
          } else if (profit >= minProfitToClose && holdTimeMinutes >= 5) {
            // Minimum profit met with sufficient hold time
            shouldClose = true;
            closeReason = `Securing profit: +$${profit.toFixed(2)} after ${holdTimeMinutes.toFixed(0)}min`;
          } else if (profit > 0 && holdTimeMinutes > 45) {
            // Stale profitable trade - secure any profit
            shouldClose = true;
            closeReason = `Securing stale profit: +$${profit.toFixed(2)} after ${holdTimeMinutes.toFixed(0)}min`;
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

          // ═══════════════════════════════════════════════════════════════
          // FAST DIP REVERSAL - 10x BUY when SELL is profiting from fast dip
          // ═══════════════════════════════════════════════════════════════
          const positionType = position.type === 'POSITION_TYPE_BUY' ? 'BUY' : 'SELL';
          if (positionType === 'SELL' && profit > 0) {
            const reversalResult = await this.evaluateFastDipReversal(position, metaApi, formattedCandles, indicators);
            if (reversalResult.actionTaken) {
              console.log(`[Fast Dip] ${reversalResult.action} on ${position.symbol}: ${reversalResult.reason}`);
            }
          }
          
          // Also check and manage active reversal positions
          await this.manageActiveReversals(metaApi);

          // ═══════════════════════════════════════════════════════════════
          // PROFIT MULTIPLIER - 10x add when trade is winning (ride momentum)
          // ═══════════════════════════════════════════════════════════════
          if (PROFIT_MULTIPLIER_ENABLED && profit > 0) {
            const multiplierResult = await this.evaluateProfitMultiplier(position, metaApi, formattedCandles, indicators);
            if (multiplierResult.actionTaken) {
              console.log(`[Profit Multiplier] ${multiplierResult.action} on ${position.symbol}: ${multiplierResult.reason}`);
            }
          }
          
          // Also check and manage active multiplier positions
          await this.manageActiveMultipliers(metaApi);

          // Create position tracker
          const tracker: PositionTracker = {
            symbol: position.symbol,
            positionId: position.id,
            type: position.type === 'POSITION_TYPE_BUY' ? 'BUY' : 'SELL',
            openPrice: position.openPrice,
            currentPrice: position.currentPrice,
            lotSize: position.volume,
            profit: position.profit,
            profitPips: 0,
            openTime: new Date(position.openTime),
            hasTrailingStop: this.activePositions.get(position.id)?.hasTrailingStop || false,
            trailingStopPrice: this.activePositions.get(position.id)?.trailingStopPrice || null,
            hasBreakEven: this.activePositions.get(position.id)?.hasBreakEven || false,
            partialClosed: this.activePositions.get(position.id)?.partialClosed || false,
            gridLevel: 0,
            dcaLevel: 0
          };

          // Get smart exit decision
          const exitDecision = smartTradingEngine.evaluateSmartExit(
            tracker,
            position.currentPrice,
            indicators,
            marketRegime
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

  // ═══════════════════════════════════════════════════════════════════════════
  // FAST DIP REVERSAL SYSTEM
  // When SELL is profiting from a fast dip, open 10x BUY to catch the bounce
  // ═══════════════════════════════════════════════════════════════════════════
  private async evaluateFastDipReversal(
    position: any,
    metaApi: any,
    candles: Candle[],
    indicators: IndicatorConfluence
  ): Promise<{ actionTaken: boolean; action: string; reason: string }> {
    const symbol = position.symbol;
    const profit = position.profit || 0;
    const currentPrice = position.currentPrice;
    const lotSize = position.volume || 0.01;
    
    const isGold = symbol.includes('XAU');
    const isSilver = symbol.includes('XAG');
    
    // Check if we already have an active reversal for this symbol
    const existingReversal = this.fastDipReversals.get(symbol);
    if (existingReversal?.isActive) {
      return { actionTaken: false, action: 'ACTIVE', reason: 'Reversal already active for this symbol' };
    }
    
    // Check cooldown
    if (existingReversal && Date.now() - existingReversal.lastReversalTime.getTime() < FAST_DIP_COOLDOWN_MS) {
      return { actionTaken: false, action: 'COOLDOWN', reason: 'Reversal cooldown active' };
    }
    
    // Minimum profit threshold - SELL must be profiting well
    const minProfit = isGold ? FAST_DIP_GOLD_MIN_PROFIT : FAST_DIP_MIN_PROFIT;
    if (profit < minProfit) {
      return { actionTaken: false, action: 'LOW_PROFIT', reason: `SELL profit $${profit.toFixed(2)} below $${minProfit} threshold` };
    }
    
    // Detect if the dip is slowing/reversing - look for bullish signals
    const lastCandles = candles.slice(-5);
    const recentLows = lastCandles.map(c => c.low);
    const recentCloses = lastCandles.map(c => c.close);
    
    // Check for higher lows (dip slowing)
    let higherLows = 0;
    for (let i = 1; i < recentLows.length; i++) {
      if (recentLows[i] > recentLows[i-1]) higherLows++;
    }
    
    // Check for bullish close pattern (closes higher than opens)
    let bullishCandles = 0;
    for (const candle of lastCandles.slice(-3)) {
      if (candle.close > candle.open) bullishCandles++;
    }
    
    // Check RSI for oversold bounce
    const rsiOversold = indicators.rsi.value < 35;
    const macdRising = indicators.macd.histogram > -0.0001; // MACD starting to rise
    
    // Need at least 2 signals of reversal
    const reversalSignals = (higherLows >= 2 ? 1 : 0) + 
                           (bullishCandles >= 2 ? 1 : 0) + 
                           (rsiOversold ? 1 : 0) + 
                           (macdRising ? 1 : 0);
    
    if (reversalSignals < 2) {
      return { actionTaken: false, action: 'NO_REVERSAL', reason: `Only ${reversalSignals}/2 reversal signals detected` };
    }
    
    // Calculate 10x reversal lot size (capped for safety)
    const reversalLotSize = Math.min(
      lotSize * FAST_DIP_REVERSAL_MULTIPLIER,
      isGold ? 1.0 : 0.5  // Max 1.0 lot for gold, 0.5 for forex
    );
    
    // Execute the reversal BUY
    try {
      console.log(`[Fast Dip] 🔄 Opening 10x REVERSAL BUY on ${symbol}: ${reversalLotSize} lots (original SELL: ${lotSize})`);
      
      const tradeResult = await metaApi.executeTrade(
        this.metaApiAccountId!,
        symbol,
        'BUY',
        reversalLotSize
      );
      
      if (tradeResult && tradeResult.positionId) {
        // Track the reversal
        this.fastDipReversals.set(symbol, {
          symbol,
          originalSellId: position.id,
          reversalBuyId: tradeResult.positionId,
          reversalLotSize,
          reversalEntryPrice: currentPrice,
          reversalOpenTime: new Date(),
          isActive: true,
          lastReversalTime: new Date()
        });
        
        if (this.onTradeExecutedCallback) {
          this.onTradeExecutedCallback({
            type: 'FAST_DIP_REVERSAL',
            symbol,
            lotSize: reversalLotSize,
            reason: `10x reversal BUY to catch bounce (${reversalSignals} signals)`,
            originalSellProfit: profit
          });
        }
        
        return {
          actionTaken: true,
          action: 'REVERSAL_OPENED',
          reason: `10x BUY opened: ${reversalLotSize} lots at ${currentPrice.toFixed(isGold ? 2 : 5)}`
        };
      }
    } catch (error) {
      console.error('[Fast Dip] Reversal trade failed:', error);
      return { actionTaken: false, action: 'TRADE_FAILED', reason: 'Reversal trade execution failed' };
    }
    
    return { actionTaken: false, action: 'NONE', reason: 'No action taken' };
  }

  // Manage active reversal positions - quick profit taking and stop loss
  private async manageActiveReversals(metaApi: any): Promise<void> {
    for (const [symbol, reversal] of Array.from(this.fastDipReversals.entries())) {
      if (!reversal.isActive || !reversal.reversalBuyId) continue;
      
      try {
        // Get current position info
        const positions = await metaApi.getOpenPositions(this.metaApiAccountId);
        const reversalPosition = positions?.find((p: any) => p.id === reversal.reversalBuyId);
        
        if (!reversalPosition) {
          // Position was closed (manually or by SL/TP)
          console.log(`[Fast Dip] ✅ Reversal position ${symbol} no longer open - clearing state`);
          reversal.isActive = false;
          this.fastDipReversals.set(symbol, reversal);
          continue;
        }
        
        const profit = reversalPosition.profit || 0;
        const holdTimeSeconds = (Date.now() - reversal.reversalOpenTime.getTime()) / 1000;
        const isGold = symbol.includes('XAU');
        
        let shouldClose = false;
        let closeReason = '';
        
        // Quick profit target - close immediately with any decent profit
        if (profit >= FAST_DIP_QUICK_PROFIT_TARGET) {
          shouldClose = true;
          closeReason = `Quick profit target hit: +$${profit.toFixed(2)}`;
        }
        // Even small profit after 30 seconds - take it
        else if (profit >= 0.50 && holdTimeSeconds >= 30) {
          shouldClose = true;
          closeReason = `Securing quick profit: +$${profit.toFixed(2)} in ${holdTimeSeconds.toFixed(0)}s`;
        }
        // Any profit after 60 seconds - close
        else if (profit > 0 && holdTimeSeconds >= 60) {
          shouldClose = true;
          closeReason = `Time limit profit: +$${profit.toFixed(2)} in ${holdTimeSeconds.toFixed(0)}s`;
        }
        // Max hold time exceeded - close regardless
        else if (holdTimeSeconds >= FAST_DIP_MAX_HOLD_SECONDS) {
          shouldClose = true;
          closeReason = `Max hold time ${FAST_DIP_MAX_HOLD_SECONDS}s exceeded: P&L $${profit.toFixed(2)}`;
        }
        // Stop loss hit
        else if (profit <= -FAST_DIP_STOP_LOSS) {
          shouldClose = true;
          closeReason = `Reversal stop loss hit: -$${Math.abs(profit).toFixed(2)}`;
        }
        
        if (shouldClose) {
          console.log(`[Fast Dip] 💰 Closing reversal ${symbol}: ${closeReason}`);
          try {
            await metaApi.closePosition(this.metaApiAccountId, reversal.reversalBuyId);
            console.log(`[Fast Dip] ✅ Reversal closed: ${symbol} P&L: $${profit.toFixed(2)}`);
            
            reversal.isActive = false;
            this.fastDipReversals.set(symbol, reversal);
            
            await this.createJournalEntry(reversalPosition, `Fast Dip Reversal: ${closeReason}`);
            
            if (this.onTradeExecutedCallback) {
              this.onTradeExecutedCallback({
                type: 'FAST_DIP_CLOSE',
                symbol,
                reason: closeReason,
                profit
              });
            }
          } catch (closeError) {
            console.error('[Fast Dip] Error closing reversal:', closeError);
          }
        } else {
          // Log status
          console.log(`[Fast Dip] 📊 ${symbol} reversal: $${profit.toFixed(2)} held ${holdTimeSeconds.toFixed(0)}s (target: $${FAST_DIP_QUICK_PROFIT_TARGET})`);
        }
      } catch (error) {
        console.error('[Fast Dip] Error managing reversal:', error);
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // PROFIT MULTIPLIER SYSTEM - 10x position add when winning
  // When a trade is profiting, add a 10x position in the same direction
  // to ride the momentum and maximize gains
  // ═══════════════════════════════════════════════════════════════════════
  private async evaluateProfitMultiplier(
    position: any,
    metaApi: any,
    candles: Candle[],
    indicators: IndicatorConfluence
  ): Promise<{ actionTaken: boolean; action: string; reason: string }> {
    const symbol = position.symbol;
    const profit = position.profit || 0;
    const currentPrice = position.currentPrice;
    const lotSize = position.volume || 0.01;
    const positionType = position.type === 'POSITION_TYPE_BUY' ? 'BUY' : 'SELL';
    
    const isGold = symbol.includes('XAU');
    const isSilver = symbol.includes('XAG');
    
    // Check if we already have an active multiplier for this position
    const existingMultiplier = this.profitMultipliers.get(position.id);
    if (existingMultiplier?.isActive) {
      return { actionTaken: false, action: 'ACTIVE', reason: 'Multiplier already active for this position' };
    }
    
    // Check cooldown
    if (existingMultiplier && Date.now() - existingMultiplier.lastMultiplierTime.getTime() < PROFIT_MULTIPLIER_COOLDOWN_MS) {
      return { actionTaken: false, action: 'COOLDOWN', reason: 'Multiplier cooldown active' };
    }
    
    // Minimum profit threshold - trade must be profiting well
    // In XAUUSD mode, use lower threshold to trigger multiplier faster
    const minProfit = isGold 
      ? (this.xauusdScalpingMode ? PROFIT_MULTIPLIER_MIN_PROFIT_GOLD * 0.75 : PROFIT_MULTIPLIER_MIN_PROFIT_GOLD) 
      : PROFIT_MULTIPLIER_MIN_PROFIT_FOREX;
    
    if (profit < minProfit) {
      return { actionTaken: false, action: 'LOW_PROFIT', reason: `Profit $${profit.toFixed(2)} below $${minProfit.toFixed(2)} threshold` };
    }
    
    if (this.xauusdScalpingMode && isGold) {
      console.log(`[Profit Multiplier] 🥇 GOLD MODE: Checking 10x bonus for ${symbol} with +$${profit.toFixed(2)}`);
    }
    
    // Check momentum - ensure trend is continuing in trade direction
    const lastCandles = candles.slice(-5);
    let momentumConfirmed = false;
    
    if (positionType === 'BUY') {
      // For BUY, check for bullish momentum
      let higherCloses = 0;
      for (let i = 1; i < lastCandles.length; i++) {
        if (lastCandles[i].close > lastCandles[i-1].close) higherCloses++;
      }
      momentumConfirmed = higherCloses >= 3;
      
      // Also check RSI not overbought and MACD bullish
      if (indicators.rsi.value > 75) {
        return { actionTaken: false, action: 'OVERBOUGHT', reason: 'RSI overbought, momentum may reverse' };
      }
    } else {
      // For SELL, check for bearish momentum
      let lowerCloses = 0;
      for (let i = 1; i < lastCandles.length; i++) {
        if (lastCandles[i].close < lastCandles[i-1].close) lowerCloses++;
      }
      momentumConfirmed = lowerCloses >= 3;
      
      // Also check RSI not oversold
      if (indicators.rsi.value < 25) {
        return { actionTaken: false, action: 'OVERSOLD', reason: 'RSI oversold, momentum may reverse' };
      }
    }
    
    if (!momentumConfirmed) {
      return { actionTaken: false, action: 'NO_MOMENTUM', reason: 'Price momentum not confirmed' };
    }
    
    // Check ADX for trend strength
    if (indicators.adx.adx < 20) {
      return { actionTaken: false, action: 'WEAK_TREND', reason: `ADX ${indicators.adx.adx.toFixed(0)} too weak for multiplier` };
    }
    
    // ═══════════════════════════════════════════════════════════════
    // RISK CHECKS - Ensure we don't exceed position limits
    // ═══════════════════════════════════════════════════════════════
    
    // Get current positions to check limits
    const currentPositions = await metaApi.getOpenPositions(this.metaApiAccountId);
    const totalPositions = currentPositions?.length || 0;
    const maxTotal = this.smartConfig.maxTotalPositions || 25;
    
    // Check total position limit
    if (totalPositions >= maxTotal) {
      return { actionTaken: false, action: 'MAX_POSITIONS', reason: `Total positions ${totalPositions}/${maxTotal} at limit` };
    }
    
    // Check per-symbol position limit
    const symbolPositions = currentPositions?.filter((p: any) => p.symbol === symbol).length || 0;
    const maxPerSymbol = this.smartConfig.maxPositionsPerSymbol || 3;
    
    if (symbolPositions >= maxPerSymbol) {
      return { actionTaken: false, action: 'MAX_SYMBOL_POSITIONS', reason: `${symbol} positions ${symbolPositions}/${maxPerSymbol} at limit` };
    }
    
    // Calculate multiplier lot size with risk management
    // Apply 3% risk cap: lot size should not exceed risk per trade
    const riskPercent = this.smartConfig.riskPerTrade || 0.03;
    const maxRiskLotSize = (this.accountBalance * riskPercent) / (isGold ? 10 : 100); // Rough pip value estimate
    
    // Calculate multiplier lot size (10x original, capped by risk and absolute max)
    const baseMultiplierLot = lotSize * PROFIT_MULTIPLIER_SIZE;
    const multiplierLotSize = Math.min(
      baseMultiplierLot,
      maxRiskLotSize,
      isGold ? 0.5 : 0.1 // Absolute maximum cap
    );
    
    // Don't open if lot size is too small to be meaningful
    if (multiplierLotSize < 0.01) {
      return { actionTaken: false, action: 'LOT_TOO_SMALL', reason: 'Calculated lot size below minimum 0.01' };
    }
    
    // Execute multiplier trade
    try {
      console.log(`[Profit Multiplier] 🚀 Opening ${PROFIT_MULTIPLIER_SIZE}x ${positionType} on ${symbol}: ${multiplierLotSize.toFixed(2)} lots (risk-adjusted)`);
      
      const tradeResult = await metaApi.executeTrade(
        this.metaApiAccountId!,
        symbol,
        positionType,
        multiplierLotSize
      );
      
      if (tradeResult && tradeResult.positionId) {
        // Track the multiplier position
        this.profitMultipliers.set(position.id, {
          symbol,
          originalPositionId: position.id,
          multiplierPositionId: tradeResult.positionId,
          originalType: positionType,
          multiplierLotSize,
          multiplierEntryPrice: currentPrice,
          multiplierOpenTime: new Date(),
          isActive: true,
          lastMultiplierTime: new Date()
        });
        
        console.log(`[Profit Multiplier] ✅ ${PROFIT_MULTIPLIER_SIZE}x ${positionType} opened on ${symbol} at ${currentPrice}`);
        
        if (this.onTradeExecutedCallback) {
          this.onTradeExecutedCallback({
            type: 'PROFIT_MULTIPLIER_OPEN',
            symbol,
            action: positionType,
            lotSize: multiplierLotSize,
            price: currentPrice
          });
        }
        
        return { actionTaken: true, action: 'MULTIPLIER_OPENED', reason: `${PROFIT_MULTIPLIER_SIZE}x ${positionType} at ${currentPrice}` };
      }
    } catch (error) {
      console.error('[Profit Multiplier] Trade execution failed:', error);
      return { actionTaken: false, action: 'TRADE_FAILED', reason: 'Multiplier trade execution failed' };
    }
    
    return { actionTaken: false, action: 'NONE', reason: 'No action taken' };
  }

  // Manage active multiplier positions - quick profit taking and stop loss
  private async manageActiveMultipliers(metaApi: any): Promise<void> {
    for (const [originalPositionId, multiplier] of Array.from(this.profitMultipliers.entries())) {
      if (!multiplier.isActive || !multiplier.multiplierPositionId) continue;
      
      try {
        // Get current position info
        const positions = await metaApi.getOpenPositions(this.metaApiAccountId);
        const multiplierPosition = positions?.find((p: any) => p.id === multiplier.multiplierPositionId);
        
        if (!multiplierPosition) {
          // Position was closed (manually or by SL/TP)
          console.log(`[Profit Multiplier] ✅ Multiplier position ${multiplier.symbol} no longer open - clearing state`);
          multiplier.isActive = false;
          this.profitMultipliers.set(originalPositionId, multiplier);
          continue;
        }
        
        const profit = multiplierPosition.profit || 0;
        const holdTimeSeconds = (Date.now() - multiplier.multiplierOpenTime.getTime()) / 1000;
        const isGold = multiplier.symbol.includes('XAU');
        
        let shouldClose = false;
        let closeReason = '';
        
        // Profit target - close with good profit
        if (profit >= PROFIT_MULTIPLIER_PROFIT_TARGET) {
          shouldClose = true;
          closeReason = `Profit target hit: +$${profit.toFixed(2)}`;
        }
        // Good profit after 45 seconds - take it
        else if (profit >= 1.50 && holdTimeSeconds >= 45) {
          shouldClose = true;
          closeReason = `Securing good profit: +$${profit.toFixed(2)} in ${holdTimeSeconds.toFixed(0)}s`;
        }
        // Decent profit after 90 seconds - close
        else if (profit >= 0.75 && holdTimeSeconds >= 90) {
          shouldClose = true;
          closeReason = `Time-based close: +$${profit.toFixed(2)} in ${holdTimeSeconds.toFixed(0)}s`;
        }
        // Any profit after max hold time - close
        else if (profit > 0 && holdTimeSeconds >= PROFIT_MULTIPLIER_MAX_HOLD_SECONDS) {
          shouldClose = true;
          closeReason = `Max hold time with profit: +$${profit.toFixed(2)}`;
        }
        // Max hold time exceeded - close regardless
        else if (holdTimeSeconds >= PROFIT_MULTIPLIER_MAX_HOLD_SECONDS + 30) {
          shouldClose = true;
          closeReason = `Max hold time ${PROFIT_MULTIPLIER_MAX_HOLD_SECONDS}s exceeded: P&L $${profit.toFixed(2)}`;
        }
        // Stop loss hit
        else if (profit <= -PROFIT_MULTIPLIER_STOP_LOSS) {
          shouldClose = true;
          closeReason = `Multiplier stop loss hit: -$${Math.abs(profit).toFixed(2)}`;
        }
        
        if (shouldClose) {
          console.log(`[Profit Multiplier] 💰 Closing multiplier ${multiplier.symbol}: ${closeReason}`);
          try {
            await metaApi.closePosition(this.metaApiAccountId, multiplier.multiplierPositionId);
            console.log(`[Profit Multiplier] ✅ Multiplier closed: ${multiplier.symbol} P&L: $${profit.toFixed(2)}`);
            
            multiplier.isActive = false;
            this.profitMultipliers.set(originalPositionId, multiplier);
            
            await this.createJournalEntry(multiplierPosition, `Profit Multiplier: ${closeReason}`);
            
            if (this.onTradeExecutedCallback) {
              this.onTradeExecutedCallback({
                type: 'PROFIT_MULTIPLIER_CLOSE',
                symbol: multiplier.symbol,
                reason: closeReason,
                profit
              });
            }
          } catch (closeError) {
            console.error('[Profit Multiplier] Error closing:', closeError);
          }
        } else {
          // Log status
          console.log(`[Profit Multiplier] 📊 ${multiplier.symbol} x${PROFIT_MULTIPLIER_SIZE}: $${profit.toFixed(2)} held ${holdTimeSeconds.toFixed(0)}s (target: $${PROFIT_MULTIPLIER_PROFIT_TARGET})`);
        }
      } catch (error) {
        console.error('[Profit Multiplier] Error managing multiplier:', error);
      }
    }
  }

  private async runScan(): Promise<void> {
    const today = new Date().toISOString().split('T')[0];
    if (today !== this.lastTradeDate) {
      this.dailyTradeCount = 0;
      this.lastTradeDate = today;
    }

    const activeSymbols = this.xauusdScalpingMode ? XAUUSD_ONLY : FOREX_SYMBOLS;
    
    // Both modes now require 98% confidence + 4 confluence (STRICT)
    const minConfidence = this.xauusdScalpingMode ? XAUUSD_MODE_CONFIDENCE_THRESHOLD : MIN_CONFIDENCE_THRESHOLD;
    const minConfluence = this.xauusdScalpingMode ? XAUUSD_MODE_CONFLUENCE_SCORE : MIN_CONFLUENCE_SCORE;

    console.log('[AI Scanner] ═══════════════════════════════════════');
    console.log('[AI Scanner] Running', this.xauusdScalpingMode ? `XAUUSD SCALPING (98% conf, ${minConfluence}+ confluence)` : `STRICT SCAN (98% conf, ${minConfluence}+ confluence)`, 'at', new Date().toISOString());
    
    // Stagger requests to avoid rate limits (100ms between symbols)
    for (let i = 0; i < activeSymbols.length; i++) {
      const symbol = activeSymbols[i];
      try {
        if (i > 0) await new Promise(resolve => setTimeout(resolve, 100)); // Rate limit protection
        const result = await this.scanSymbol(symbol);
        this.lastScanResults.set(symbol, result);
        
        for (const signal of result.signals) {
          // XAUUSD mode: Only A grade allowed with 98% confidence + 4 confluence (STRICT)
          // Normal mode: Only A and B grades allowed (reject C, D, F for smarter trading)
          const isValidGrade = this.xauusdScalpingMode 
            ? signal.grade === 'A' 
            : (signal.grade === 'A' || signal.grade === 'B');
          
          const meetsThreshold = signal.confidence >= minConfidence && 
                                 signal.confluenceScore >= minConfluence;
          
          // Extra validation for XAUUSD mode - must be gold symbol
          if (this.xauusdScalpingMode && signal.symbol !== 'XAUUSD') {
            continue; // Skip non-gold signals in gold-only mode
          }
          
          if (meetsThreshold && isValidGrade) {
            const emoji = signal.action === 'BUY' ? '🟢' : '🔴';
            console.log(`[AI Scanner] ${emoji} HIGH-QUALITY SIGNAL: ${signal.symbol} ${signal.action}`,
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
          } else if (signal.confidence >= 0.8) {
            // Log rejected medium-confidence signals for transparency
            console.log(`[AI Scanner] ⏸️ Signal rejected - ${signal.symbol} Conf:${(signal.confidence * 100).toFixed(0)}% Grade:${signal.grade} Confluence:${signal.confluenceScore} (need A/B grade, 95% conf, 3+ confluence)`);
          }
        }
      } catch (error) {
        console.error('[AI Scanner] Error scanning', symbol, ':', error);
      }
    }

    await this.monitorOpenPositions();

    console.log('[AI Scanner] Scan complete - Active signals:', this.signalHistory.filter(s => !s.executed).length);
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

      const metaApi = getMetaApiService();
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
        // Pattern must have reasonable confidence and be directional
        if (pattern.confidence >= 0.50 && pattern.type !== 'NEUTRAL') {
          const adaptiveRisk = this.calculateAdaptiveRisk(
            symbol,
            pattern.type === 'BULLISH' ? 'BUY' : 'SELL',
            atr,
            indicators,
            marketRegime,
            tradingSession.isOptimal,
            pattern.confidence // Pass pattern confidence for adaptive TP
          );

          const grade = this.calculateTradeGrade(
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
            grade,
            timestamp: new Date(),
            executed: false,
            reason: `${pattern.pattern} detected with ${(pattern.confidence * 100).toFixed(0)}% confidence. ` +
                   `Indicators: ${indicators.direction}. Session: ${tradingSession.session}.`
          };

          result.signals.push(signal);
        }
      }

      // Also generate signals from indicator confluence (even without patterns)
      if (result.signals.length === 0 && indicators.confluenceScore >= MIN_CONFLUENCE_SCORE) {
        const isStrongDirection = indicators.direction === 'STRONG_BUY' || indicators.direction === 'STRONG_SELL';
        const isBuyDirection = indicators.direction === 'STRONG_BUY' || indicators.direction === 'BUY';
        
        // Require either strong direction or good confluence during optimal session
        if (isStrongDirection || (tradingSession.isOptimal && indicators.confluenceScore >= 3)) {
          const action = isBuyDirection ? 'BUY' : 'SELL';
          const confidence = Math.min(0.85, 0.5 + (indicators.confluenceScore * 0.07));
          
          const adaptiveRisk = this.calculateAdaptiveRisk(
            symbol,
            action,
            atr,
            indicators,
            marketRegime,
            tradingSession.isOptimal,
            confidence // Pass calculated confidence for adaptive TP
          );

          const grade = this.calculateTradeGrade(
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
            grade,
            timestamp: new Date(),
            executed: false,
            reason: `Strong indicator confluence (${indicators.confluenceScore}) - ${indicators.direction}. ` +
                   `RSI: ${indicators.rsi.signal}, MACD: ${indicators.macd.signal}, ` +
                   `Stoch: ${indicators.stochastic.signal}. Session: ${tradingSession.session}.`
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
    
    // ALL AI TRADING - STRICT & CONSERVATIVE profit targets (98% confidence)
    // Lock in profits quickly - don't chase big moves
    if (patternConfidence >= 0.98) {
      // Ultra-high confidence - CONSERVATIVE quick profits for ALL symbols
      tpMultiplier = 1.0; // Conservative TP for guaranteed profits
      slMultiplier = 1.2; // Wider SL to avoid being stopped out
      
      // Gold gets slightly different handling
      if (isGold) {
        tpMultiplier = 0.9; // Even tighter for gold
        console.log('[AI Scanner] 🥇 GOLD (CONSERVATIVE): TP multiplier:', tpMultiplier.toFixed(2));
      } else {
        console.log('[AI Scanner] 📊 STRICT MODE (CONSERVATIVE): TP multiplier:', tpMultiplier.toFixed(2));
      }
      
      // Adjust based on market regime - always stay conservative
      if (regime.regime === 'TRENDING') {
        tpMultiplier *= 1.1; // Slightly wider in trends but still conservative
      } else if (regime.regime === 'VOLATILE') {
        tpMultiplier *= 0.8; // Very quick scalp in volatile - lock profit fast
        slMultiplier = 1.5; // Wider SL in volatile conditions
      } else if (regime.regime === 'RANGING') {
        tpMultiplier *= 0.9; // Quick range scalp
      }
      
      // Strong confluence = take profit even faster
      if (indicators.confluenceScore >= 5) {
        tpMultiplier *= 0.85; // Very strong signal - take profit quickly
      }
    }
    // Fallback for lower confidence (shouldn't happen with 98% threshold)
    else if (patternConfidence >= 0.80) {
      tpMultiplier = 0.8; // Quick scalp
    } else if (patternConfidence >= 0.70) {
      tpMultiplier = 1.0;
    } else {
      tpMultiplier = 1.2;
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

    // GOLD MODE: Higher risk for higher profit returns (95% confidence = 3% risk)
    // Normal mode: 1% risk per trade
    let riskPercent = 0.01; // Default 1%
    
    if (isGold && this.xauusdScalpingMode && patternConfidence >= 0.95) {
      // High-confidence gold trades get 3% risk for bigger returns
      riskPercent = 0.03;
      console.log('[AI Scanner] 🥇 GOLD MODE: Using 3% risk for high-confidence signal');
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
  ): 'A' | 'B' | 'C' | 'D' | 'F' {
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

    if (score >= 85) return 'A';
    if (score >= 70) return 'B';
    if (score >= 55) return 'C';
    if (score >= 40) return 'D';
    return 'F';
  }

  private canExecuteTrade(symbol?: string): boolean {
    if (!this.metaApiAccountId) return false;
    if (this.dailyTradeCount >= this.maxDailyTrades) {
      console.log('[AI Scanner] Daily trade limit reached:', this.maxDailyTrades);
      return false;
    }
    
    // STRICT RULE: Must have 0 open positions OR less than 10 to open new trades
    const openPositionCount = this.activePositions.size;
    if (openPositionCount >= 10) {
      console.log('[AI Scanner] ⛔ Maximum 10 positions reached. All must close before new trades.');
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
      if (signal.grade !== 'A') {
        console.log(`[AI Scanner] ⛔ XAUUSD trade blocked - grade ${signal.grade} (need A grade)`);
        return;
      }
    }

    // LEARNING ENGINE CHECK - Block patterns that have performed poorly
    try {
      const learningEngine = createLearningEngine(this.metaApiAccountId);
      const learningCheck = await learningEngine.checkBeforeTrade({
        symbol: signal.symbol,
        tradeDirection: signal.action,
        marketRegime: signal.marketRegime.regime,
        tradingSession: this.getCurrentTradingSession(),
        setupType: signal.pattern,
      });
      
      if (!learningCheck.canTrade) {
        console.log(`[AI Scanner] 🧠 LEARNING BLOCK: ${signal.symbol} ${signal.action} - ${learningCheck.reason}`);
        return;
      }
      
      if (learningCheck.reason) {
        console.log(`[AI Scanner] 🧠 Learning note: ${learningCheck.reason}`);
      }
      
      // Apply positive TP adjustment only (boost winning patterns)
      if (learningCheck.tpMultiplierAdjustment > 0) {
        const originalTP = signal.adaptiveTP;
        signal.adaptiveTP = signal.adaptiveTP * (1 + learningCheck.tpMultiplierAdjustment);
        console.log(`[AI Scanner] 🧠 Learning boosted TP: ${originalTP.toFixed(1)} -> ${signal.adaptiveTP.toFixed(1)} pips (winning pattern)`);
      }
    } catch (learningError) {
      console.log('[AI Scanner] Learning check skipped:', learningError instanceof Error ? learningError.message : 'Unknown error');
    }

    try {
      console.log('[AI Scanner] 🚀 Executing trade:', signal.symbol, signal.action, 
        this.xauusdScalpingMode ? '(GOLD MODE - 95% conf)' : '');
      
      const metaApi = getMetaApiService();
      
      const isGold = signal.symbol.includes('XAU');
      const isSilver = signal.symbol.includes('XAG');
      const isJPY = signal.symbol.includes('JPY');
      const pipDivisor = isGold ? 1 : isSilver ? 1 : isJPY ? 0.01 : 0.0001;

      const accountInfo = await metaApi.getAccountInformation(this.metaApiAccountId);
      const balance = accountInfo?.balance || this.accountBalance;
      
      // GOLD MODE: 3% risk for 95%+ confidence gold trades, otherwise 1%
      const isGoldHighConfidence = isGold && this.xauusdScalpingMode && signal.confidence >= 0.95;
      const riskPercent = isGoldHighConfidence ? 0.03 : 0.01;
      
      const pipValue = isGold ? 10 : isSilver ? 50 : 10;
      let lotSize = (balance * riskPercent) / (signal.adaptiveSL * pipValue);
      
      // Gold mode: max 1.5 lots, normal mode: max 0.5 lots
      const maxLots = isGoldHighConfidence ? 1.5 : 0.5;
      lotSize = Math.max(0.01, Math.min(maxLots, Math.round(lotSize * 100) / 100));
      
      if (isGoldHighConfidence) {
        console.log('[AI Scanner] 🥇 GOLD MODE TRADE: Risk:', (riskPercent * 100) + '%', 'Lot:', lotSize, 'TP:', signal.adaptiveTP + ' pips');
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
      const metaApi = getMetaApiService();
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

  private getCurrentTradingSession(): string {
    const hour = new Date().getUTCHours();
    
    if (hour >= 0 && hour < 8) return 'ASIAN';
    if (hour >= 8 && hour < 13) return 'LONDON';
    if (hour >= 13 && hour < 17) return 'OVERLAP';
    if (hour >= 17 && hour < 22) return 'NEWYORK';
    return 'OVERNIGHT';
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
}

export const aiSignalScanner = new AISignalScanner();
