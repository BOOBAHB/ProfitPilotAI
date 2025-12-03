import { getMetaApiService, type MetaApiService } from './metaapi';

interface HedgePosition {
  positionId: string;
  type: 'BUY' | 'SELL';
  openPrice: number;
  currentPrice: number;
  profit: number;
  lotSize: number;
  openTime: Date;
}

interface HedgeState {
  status: 'IDLE' | 'HEDGED' | 'SCALPING' | 'COOLDOWN';
  buyPosition: HedgePosition | null;
  sellPosition: HedgePosition | null;
  winningLeg: 'BUY' | 'SELL' | null;
  hedgeOpenTime: Date | null;
  lastCloseTime: Date | null;
  totalProfit: number;
  hedgeCount: number;
}

interface HedgeConfig {
  enabled: boolean;
  lotSize: number;
  winThreshold: number;
  lossThresholdAbs: number;
  trailingStopPips: number;
  takeProfitPips: number;
  maxHoldTimeMinutes: number;
  cooldownSeconds: number;
  maxConcurrentHedges: number;
}

class HedgedGoldScalper {
  private readonly SYMBOL = 'XAUUSD';
  private metaApiAccountId: string | null = null;
  private state: HedgeState;
  private config: HedgeConfig;
  private isRunning = false;
  private monitorInterval: NodeJS.Timeout | null = null;
  private balance = 0;
  private metaApiService: MetaApiService | null = null;

  constructor() {
    this.state = {
      status: 'IDLE',
      buyPosition: null,
      sellPosition: null,
      winningLeg: null,
      hedgeOpenTime: null,
      lastCloseTime: null,
      totalProfit: 0,
      hedgeCount: 0
    };

    this.config = {
      enabled: true,
      lotSize: 0.01,
      winThreshold: 0.30,
      lossThresholdAbs: 0.20,
      trailingStopPips: 15,
      takeProfitPips: 30,
      maxHoldTimeMinutes: 30,
      cooldownSeconds: 10,
      maxConcurrentHedges: 1
    };
  }

  setAccountId(accountId: string) {
    this.metaApiAccountId = accountId;
    console.log('[Hedge Bot] Account ID set:', accountId);
  }

  setBalance(balance: number) {
    this.balance = balance;
  }

  setMetaApiService(service: MetaApiService) {
    this.metaApiService = service;
    console.log('[Hedge Bot] Using injected MetaAPI service with user token');
  }

  private getMetaApi(): MetaApiService {
    if (this.metaApiService) {
      return this.metaApiService;
    }
    return getMetaApiService();
  }

  updateConfig(newConfig: Partial<HedgeConfig>) {
    this.config = { ...this.config, ...newConfig };
    console.log('[Hedge Bot] Config updated:', this.config);
  }

  getConfig() {
    return this.config;
  }

  getState() {
    return this.state;
  }

  isActive() {
    return this.isRunning && this.config.enabled;
  }

  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('[Hedge Bot] Already running');
      return;
    }

    if (!this.metaApiAccountId) {
      console.log('[Hedge Bot] No account ID set');
      return;
    }

    this.isRunning = true;
    console.log('[Hedge Bot] ═══════════════════════════════════════════════════');
    console.log('[Hedge Bot] 🔄 HEDGED GOLD SCALPER STARTED');
    console.log('[Hedge Bot] Strategy: BUY + SELL → Close loser → Scalp winner');
    console.log('[Hedge Bot] Symbol: XAUUSD');
    console.log('[Hedge Bot] Lot Size:', this.config.lotSize);
    console.log('[Hedge Bot] Win Threshold: $' + this.config.winThreshold);
    console.log('[Hedge Bot] ═══════════════════════════════════════════════════');

    this.monitorInterval = setInterval(() => this.monitor(), 2000);
    
    if (this.state.status === 'IDLE') {
      await this.openHedge();
    }
  }

  async stop(): Promise<void> {
    console.log('[Hedge Bot] Stopping...');
    this.isRunning = false;
    
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval);
      this.monitorInterval = null;
    }
    
    if (this.state.status === 'HEDGED' || this.state.status === 'SCALPING') {
      console.log('[Hedge Bot] Closing any open positions before stopping...');
      await this.closeAllPositions();
    }
    
    const finalProfit = this.state.totalProfit;
    
    this.state = {
      status: 'IDLE',
      buyPosition: null,
      sellPosition: null,
      winningLeg: null,
      hedgeOpenTime: null,
      lastCloseTime: new Date(),
      totalProfit: finalProfit,
      hedgeCount: this.state.hedgeCount
    };
    
    console.log(`[Hedge Bot] Stopped. Total profit: $${finalProfit.toFixed(2)}`);
  }

  private async openHedge(): Promise<void> {
    if (!this.metaApiAccountId || !this.config.enabled) return;
    if (this.state.status !== 'IDLE') return;

    const metaApi = this.getMetaApi();
    const lotSize = this.config.lotSize;

    console.log('[Hedge Bot] 🔄 ═══════════════════════════════════════════════════');
    console.log('[Hedge Bot] 🔄 OPENING HEDGED POSITIONS');
    console.log('[Hedge Bot] 🔄 BUY + SELL @ Market');
    console.log('[Hedge Bot] 🔄 ═══════════════════════════════════════════════════');

    try {
      const buyResult = await metaApi.executeTrade(
        this.metaApiAccountId,
        this.SYMBOL,
        'BUY',
        lotSize
      );

      if (buyResult?.positionId) {
        this.state.buyPosition = {
          positionId: buyResult.positionId,
          type: 'BUY',
          openPrice: buyResult.openPrice || 0,
          currentPrice: buyResult.openPrice || 0,
          profit: 0,
          lotSize,
          openTime: new Date()
        };
        console.log(`[Hedge Bot] 🟢 BUY opened: ${buyResult.positionId}`);
      }

      await new Promise(resolve => setTimeout(resolve, 500));

      const sellResult = await metaApi.executeTrade(
        this.metaApiAccountId,
        this.SYMBOL,
        'SELL',
        lotSize
      );

      if (sellResult?.positionId) {
        this.state.sellPosition = {
          positionId: sellResult.positionId,
          type: 'SELL',
          openPrice: sellResult.openPrice || 0,
          currentPrice: sellResult.openPrice || 0,
          profit: 0,
          lotSize,
          openTime: new Date()
        };
        console.log(`[Hedge Bot] 🔴 SELL opened: ${sellResult.positionId}`);
      }

      if (this.state.buyPosition && this.state.sellPosition) {
        this.state.status = 'HEDGED';
        this.state.hedgeOpenTime = new Date();
        this.state.hedgeCount++;
        console.log('[Hedge Bot] ✅ HEDGE COMPLETE - Monitoring for winner...');
      } else {
        console.log('[Hedge Bot] ⚠️ Failed to open both positions');
        await this.closeAllPositions();
        this.state.status = 'COOLDOWN';
        this.state.lastCloseTime = new Date();
      }

    } catch (error) {
      console.error('[Hedge Bot] Error opening hedge:', error);
      this.state.status = 'COOLDOWN';
      this.state.lastCloseTime = new Date();
    }
  }

  private async monitor(): Promise<void> {
    if (!this.isRunning || !this.metaApiAccountId) return;

    try {
      switch (this.state.status) {
        case 'IDLE':
          if (this.canOpenNewHedge()) {
            await this.openHedge();
          }
          break;

        case 'HEDGED':
          await this.monitorHedgedPositions();
          break;

        case 'SCALPING':
          await this.monitorScalpingPosition();
          break;

        case 'COOLDOWN':
          this.checkCooldown();
          break;
      }
    } catch (error) {
      console.error('[Hedge Bot] Monitor error:', error);
    }
  }

  private canOpenNewHedge(): boolean {
    if (!this.state.lastCloseTime) return true;
    
    const cooldownMs = this.config.cooldownSeconds * 1000;
    const elapsed = Date.now() - this.state.lastCloseTime.getTime();
    return elapsed >= cooldownMs;
  }

  private async monitorHedgedPositions(): Promise<void> {
    if (!this.metaApiAccountId) return;

    const metaApi = this.getMetaApi();
    const positions = await metaApi.getOpenPositions(this.metaApiAccountId);

    if (!positions || positions.length === 0) {
      console.log('[Hedge Bot] No positions found - resetting to IDLE');
      this.resetState();
      return;
    }

    let buyProfit = 0;
    let sellProfit = 0;
    let buyFound = false;
    let sellFound = false;

    for (const pos of positions) {
      if (this.state.buyPosition && pos.id === this.state.buyPosition.positionId) {
        buyProfit = pos.profit || 0;
        this.state.buyPosition.profit = buyProfit;
        this.state.buyPosition.currentPrice = pos.currentPrice || pos.openPrice;
        buyFound = true;
      }
      if (this.state.sellPosition && pos.id === this.state.sellPosition.positionId) {
        sellProfit = pos.profit || 0;
        this.state.sellPosition.profit = sellProfit;
        this.state.sellPosition.currentPrice = pos.currentPrice || pos.openPrice;
        sellFound = true;
      }
    }

    if (!buyFound && !sellFound) {
      console.log('[Hedge Bot] Positions closed externally - resetting');
      this.resetState();
      return;
    }

    const combinedProfit = buyProfit + sellProfit;
    console.log(`[Hedge Bot] 📊 BUY: $${buyProfit.toFixed(2)} | SELL: $${sellProfit.toFixed(2)} | Net: $${combinedProfit.toFixed(2)}`);

    const buyIsWinning = buyProfit > 0 && sellProfit < 0;
    const sellIsWinning = sellProfit > 0 && buyProfit < 0;
    
    const buyWinReached = buyProfit >= this.config.winThreshold;
    const buyLossReached = Math.abs(Math.min(buyProfit, 0)) >= this.config.lossThresholdAbs;
    const sellWinReached = sellProfit >= this.config.winThreshold;
    const sellLossReached = Math.abs(Math.min(sellProfit, 0)) >= this.config.lossThresholdAbs;
    
    if (buyIsWinning && (buyWinReached || sellLossReached)) {
      console.log(`[Hedge Bot] 🏆 BUY IS WINNING! Win: $${buyProfit.toFixed(2)} | Loss: $${sellProfit.toFixed(2)}`);
      await this.closeLoserAndScalp('BUY');
    } else if (sellIsWinning && (sellWinReached || buyLossReached)) {
      console.log(`[Hedge Bot] 🏆 SELL IS WINNING! Win: $${sellProfit.toFixed(2)} | Loss: $${buyProfit.toFixed(2)}`);
      await this.closeLoserAndScalp('SELL');
    }

    if (this.state.hedgeOpenTime) {
      const holdTime = (Date.now() - this.state.hedgeOpenTime.getTime()) / 60000;
      if (holdTime >= this.config.maxHoldTimeMinutes) {
        console.log('[Hedge Bot] ⏰ Max hold time reached - closing both');
        await this.closeAllPositions();
        this.state.totalProfit += combinedProfit;
        this.state.status = 'COOLDOWN';
        this.state.lastCloseTime = new Date();
      }
    }
  }

  private async closeLoserAndScalp(winner: 'BUY' | 'SELL'): Promise<void> {
    if (!this.metaApiAccountId) return;

    const metaApi = this.getMetaApi();
    const loser = winner === 'BUY' ? this.state.sellPosition : this.state.buyPosition;

    if (loser) {
      try {
        await metaApi.closePosition(this.metaApiAccountId, loser.positionId);
        console.log(`[Hedge Bot] ❌ Closed loser ${loser.type}: $${loser.profit.toFixed(2)}`);
        this.state.totalProfit += loser.profit;
      } catch (error) {
        console.error('[Hedge Bot] Error closing loser:', error);
      }
    }

    this.state.winningLeg = winner;
    this.state.status = 'SCALPING';

    if (winner === 'BUY') {
      this.state.sellPosition = null;
    } else {
      this.state.buyPosition = null;
    }

    console.log(`[Hedge Bot] 🎯 Now SCALPING ${winner} position for maximum profit!`);
  }

  private async monitorScalpingPosition(): Promise<void> {
    if (!this.metaApiAccountId) return;

    const metaApi = this.getMetaApi();
    const winningPosition = this.state.winningLeg === 'BUY' 
      ? this.state.buyPosition 
      : this.state.sellPosition;

    if (!winningPosition) {
      console.log('[Hedge Bot] No winning position found - resetting');
      this.resetState();
      return;
    }

    const positions = await metaApi.getOpenPositions(this.metaApiAccountId);
    const pos = positions?.find((p: any) => p.id === winningPosition.positionId);

    if (!pos) {
      console.log('[Hedge Bot] Winner closed (TP/SL hit) - resetting');
      this.state.totalProfit += winningPosition.profit;
      this.resetState();
      return;
    }

    const currentProfit = pos.profit || 0;
    winningPosition.profit = currentProfit;
    winningPosition.currentPrice = pos.currentPrice || pos.openPrice;

    console.log(`[Hedge Bot] 💰 SCALPING ${this.state.winningLeg}: $${currentProfit.toFixed(2)}`);

    const tpPips = this.config.takeProfitPips;
    const tpTarget = tpPips * 0.10;

    if (currentProfit >= tpTarget) {
      console.log(`[Hedge Bot] 🎉 TAKE PROFIT HIT! +$${currentProfit.toFixed(2)}`);
      await metaApi.closePosition(this.metaApiAccountId, winningPosition.positionId);
      this.state.totalProfit += currentProfit;
      this.resetState();
      return;
    }

    if (currentProfit <= -tpTarget * 0.5) {
      console.log(`[Hedge Bot] 🛡️ Protective stop hit: $${currentProfit.toFixed(2)}`);
      await metaApi.closePosition(this.metaApiAccountId, winningPosition.positionId);
      this.state.totalProfit += currentProfit;
      this.resetState();
    }
  }

  private checkCooldown(): void {
    if (this.canOpenNewHedge()) {
      console.log('[Hedge Bot] Cooldown complete - ready for new hedge');
      this.state.status = 'IDLE';
    }
  }

  private async closeAllPositions(): Promise<void> {
    if (!this.metaApiAccountId) return;

    const metaApi = this.getMetaApi();

    if (this.state.buyPosition) {
      try {
        await metaApi.closePosition(this.metaApiAccountId, this.state.buyPosition.positionId);
        console.log('[Hedge Bot] Closed BUY position');
      } catch (error) {
        console.error('[Hedge Bot] Error closing BUY:', error);
      }
    }

    if (this.state.sellPosition) {
      try {
        await metaApi.closePosition(this.metaApiAccountId, this.state.sellPosition.positionId);
        console.log('[Hedge Bot] Closed SELL position');
      } catch (error) {
        console.error('[Hedge Bot] Error closing SELL:', error);
      }
    }
  }

  private resetState(): void {
    this.state.status = 'COOLDOWN';
    this.state.buyPosition = null;
    this.state.sellPosition = null;
    this.state.winningLeg = null;
    this.state.hedgeOpenTime = null;
    this.state.lastCloseTime = new Date();
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      enabled: this.config.enabled,
      status: this.state.status,
      winningLeg: this.state.winningLeg,
      buyPosition: this.state.buyPosition ? {
        id: this.state.buyPosition.positionId,
        profit: this.state.buyPosition.profit.toFixed(2)
      } : null,
      sellPosition: this.state.sellPosition ? {
        id: this.state.sellPosition.positionId,
        profit: this.state.sellPosition.profit.toFixed(2)
      } : null,
      totalProfit: this.state.totalProfit.toFixed(2),
      hedgeCount: this.state.hedgeCount,
      config: this.config
    };
  }
}

export const hedgedGoldScalper = new HedgedGoldScalper();
