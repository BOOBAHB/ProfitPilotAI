// MetaAPI Real-Time WebSocket Streaming Service
// Uses Socket.io for true tick-by-tick market data

import { io, Socket } from 'socket.io-client';

// MetaAPI uses Socket.IO v2, so we need v4 client with EIO=3 for compatibility
const METAAPI_WS_URL = 'https://mt-client-api-v1.london.agiliumtrade.ai';

export interface TickData {
  symbol: string;
  bid: number;
  ask: number;
  time: string;
  brokerTime: string;
  profitTickValue?: number;
  lossTickValue?: number;
}

export interface StreamingCallbacks {
  onPrice: (tick: TickData) => void;
  onAccountUpdate: (data: any) => void;
  onPositionUpdate: (positions: any[]) => void;
  onError: (error: any) => void;
  onConnected: () => void;
  onDisconnected: () => void;
}

export class MetaApiStreamService {
  private socket: Socket | null = null;
  private token: string;
  private accountId: string;
  private callbacks: StreamingCallbacks;
  private subscribedSymbols: Set<string> = new Set();
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private isConnected = false;
  private isSynchronized = false;

  constructor(token: string, accountId: string, callbacks: StreamingCallbacks) {
    this.token = token;
    this.accountId = accountId;
    this.callbacks = callbacks;
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        console.log('[MetaAPI Stream] Connecting to WebSocket...');
        
        // Use EIO=3 for Socket.IO v2 compatibility with v4 client
        this.socket = io(METAAPI_WS_URL, {
          path: '/ws',
          reconnection: true,
          reconnectionAttempts: this.maxReconnectAttempts,
          reconnectionDelay: 1000,
          reconnectionDelayMax: 5000,
          query: {
            'auth-token': this.token,
            'EIO': '3' // Engine.IO v3 for Socket.IO v2 compatibility
          },
          transports: ['websocket', 'polling'],
          forceNew: true,
          timeout: 20000
        });

        this.socket.on('connect', () => {
          console.log('[MetaAPI Stream] Connected to WebSocket');
          this.isConnected = true;
          this.reconnectAttempts = 0;
          this.callbacks.onConnected();
          
          // Start synchronization
          this.synchronize();
          resolve();
        });

        this.socket.on('disconnect', (reason) => {
          console.log('[MetaAPI Stream] Disconnected:', reason);
          this.isConnected = false;
          this.isSynchronized = false;
          this.callbacks.onDisconnected();
        });

        this.socket.on('synchronization', (data: any) => {
          this.handleSynchronization(data);
        });

        this.socket.on('response', (response: any) => {
          console.log('[MetaAPI Stream] Response:', response.type);
        });

        this.socket.on('processingError', (error: any) => {
          console.error('[MetaAPI Stream] Processing error:', error);
          this.callbacks.onError(error);
        });

        this.socket.on('connect_error', (error) => {
          console.error('[MetaAPI Stream] Connection error:', error.message);
          this.reconnectAttempts++;
          if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            reject(new Error('Max reconnection attempts reached'));
          }
        });

      } catch (error) {
        reject(error);
      }
    });
  }

  private synchronize(): void {
    if (!this.socket || !this.isConnected) return;

    const syncRequest = {
      accountId: this.accountId,
      type: 'synchronize',
      requestId: this.generateRequestId(),
      application: 'QuantumTrader',
      instanceIndex: 0
    };

    console.log('[MetaAPI Stream] Starting synchronization...');
    this.socket.emit('request', syncRequest);
  }

  private handleSynchronization(data: any): void {
    if (!data) return;

    switch (data.type) {
      case 'authenticated':
        console.log('[MetaAPI Stream] Authenticated successfully');
        break;

      case 'accountInformation':
        console.log('[MetaAPI Stream] Account info received');
        this.callbacks.onAccountUpdate(data.accountInformation);
        break;

      case 'positions':
        console.log('[MetaAPI Stream] Positions update:', data.positions?.length || 0);
        this.callbacks.onPositionUpdate(data.positions || []);
        break;

      case 'prices':
        // Real-time tick data!
        if (data.prices && Array.isArray(data.prices)) {
          for (const price of data.prices) {
            this.callbacks.onPrice({
              symbol: price.symbol,
              bid: price.bid,
              ask: price.ask,
              time: price.time,
              brokerTime: price.brokerTime,
              profitTickValue: price.profitTickValue,
              lossTickValue: price.lossTickValue
            });
          }
        }
        break;

      case 'dealSynchronizationFinished':
      case 'orderSynchronizationFinished':
        console.log('[MetaAPI Stream] Synchronization complete');
        this.isSynchronized = true;
        // Subscribe to all symbols after sync
        this.subscribeToAllSymbols();
        break;

      case 'specifications':
        console.log('[MetaAPI Stream] Received symbol specifications');
        break;

      default:
        // Handle price updates that come in different format
        if (data.prices) {
          for (const price of data.prices) {
            this.callbacks.onPrice({
              symbol: price.symbol,
              bid: price.bid,
              ask: price.ask,
              time: price.time,
              brokerTime: price.brokerTime
            });
          }
        }
    }
  }

  async subscribeToSymbol(symbol: string): Promise<void> {
    if (!this.socket || !this.isConnected) {
      throw new Error('Not connected to WebSocket');
    }

    if (this.subscribedSymbols.has(symbol)) {
      return; // Already subscribed
    }

    const subscribeRequest = {
      accountId: this.accountId,
      type: 'subscribeToMarketData',
      requestId: this.generateRequestId(),
      symbol: symbol,
      subscriptions: [
        { type: 'quotes' }, // Bid/Ask updates
        { type: 'ticks' }   // Individual tick data
      ]
    };

    console.log(`[MetaAPI Stream] Subscribing to ${symbol}...`);
    this.socket.emit('request', subscribeRequest);
    this.subscribedSymbols.add(symbol);
  }

  private async subscribeToAllSymbols(): Promise<void> {
    const symbols = ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'XAUUSD', 'EURGBP', 'EURJPY', 'GBPJPY'];
    
    for (const symbol of symbols) {
      try {
        await this.subscribeToSymbol(symbol);
        // Small delay to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.error(`[MetaAPI Stream] Failed to subscribe to ${symbol}:`, error);
      }
    }
  }

  async unsubscribeFromSymbol(symbol: string): Promise<void> {
    if (!this.socket || !this.isConnected) return;

    const unsubscribeRequest = {
      accountId: this.accountId,
      type: 'unsubscribeFromMarketData',
      requestId: this.generateRequestId(),
      symbol: symbol
    };

    this.socket.emit('request', unsubscribeRequest);
    this.subscribedSymbols.delete(symbol);
  }

  disconnect(): void {
    if (this.socket) {
      console.log('[MetaAPI Stream] Disconnecting...');
      this.socket.disconnect();
      this.socket = null;
      this.isConnected = false;
      this.isSynchronized = false;
      this.subscribedSymbols.clear();
    }
  }

  private generateRequestId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(7)}`;
  }

  get connected(): boolean {
    return this.isConnected;
  }

  get synchronized(): boolean {
    return this.isSynchronized;
  }
}
