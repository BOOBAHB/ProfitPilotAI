// MetaAPI Real-Time WebSocket Streaming Service
// Uses Socket.io v2 for true tick-by-tick market data - NO RATE LIMITS

import io, { Socket } from 'socket.io-client';

// MetaAPI WebSocket endpoint - use london region for FP Markets
const METAAPI_WS_URL = 'https://mt-client-api-v1.london.agiliumtrade.ai';

export interface TickData {
  symbol: string;
  bid: number;
  ask: number;
  time: string;
  brokerTime: string;
}

export interface StreamCallbacks {
  onPrice: (tick: TickData) => void;
  onAccountUpdate: (data: any) => void;
  onPositionUpdate: (positions: any[]) => void;
  onError: (error: any) => void;
  onConnected: () => void;
  onDisconnected: () => void;
  onSynchronized?: () => void;
}

export class MetaApiStreamService {
  private socket: Socket | null = null;
  private token: string;
  private accountId: string;
  private callbacks: StreamCallbacks;
  private isConnected = false;
  private isSynchronized = false;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private subscribedSymbols: Set<string> = new Set();

  constructor(token: string, accountId: string, callbacks: StreamCallbacks) {
    this.token = token;
    this.accountId = accountId;
    this.callbacks = callbacks;
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        console.log('[MetaAPI Stream] Connecting to WebSocket with Socket.IO v2...');
        console.log('[MetaAPI Stream] Account ID:', this.accountId);
        console.log('[MetaAPI Stream] URL:', METAAPI_WS_URL);
        
        // Socket.IO v2 connection - use query for auth token
        this.socket = io(METAAPI_WS_URL, {
          path: '/ws',
          transports: ['websocket', 'polling'],
          query: {
            'auth-token': this.token
          },
          reconnection: true,
          reconnectionAttempts: this.maxReconnectAttempts,
          reconnectionDelay: 1000,
          reconnectionDelayMax: 5000,
          timeout: 20000,
          forceNew: true
        });

        this.socket.on('connect', () => {
          console.log('[MetaAPI Stream] ✓ Connected to WebSocket!');
          console.log('[MetaAPI Stream] Socket ID:', this.socket?.id);
          this.isConnected = true;
          this.reconnectAttempts = 0;
          this.callbacks.onConnected();
          
          // Start synchronization with the trading terminal
          this.startSynchronization();
          resolve();
        });

        this.socket.on('connect_error', (error: any) => {
          console.error('[MetaAPI Stream] Connection error:', error.message || error);
          this.reconnectAttempts++;
          
          if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            this.callbacks.onError(error);
            reject(error);
          }
        });

        this.socket.on('error', (error: any) => {
          console.error('[MetaAPI Stream] Socket error:', error);
          this.callbacks.onError(error);
        });

        this.socket.on('disconnect', (reason: string) => {
          console.log('[MetaAPI Stream] Disconnected:', reason);
          this.isConnected = false;
          this.isSynchronized = false;
          this.callbacks.onDisconnected();
        });

        this.socket.on('reconnect', (attemptNumber: number) => {
          console.log('[MetaAPI Stream] Reconnected after', attemptNumber, 'attempts');
          this.startSynchronization();
        });

        // Log ALL incoming events for debugging (only if method exists)
        if (typeof this.socket.onAny === 'function') {
          this.socket.onAny((eventName: string, ...args: any[]) => {
            console.log(`[MetaAPI Stream] Event: ${eventName}`, JSON.stringify(args).substring(0, 200));
          });
        }

        // Handle all MetaAPI responses
        this.socket.on('response', (data: any) => {
          console.log('[MetaAPI Stream] Response received:', data?.type || 'unknown');
          this.handleResponse(data);
        });

        // Handle synchronization events
        this.socket.on('synchronization', (event: any) => {
          console.log('[MetaAPI Stream] Sync event:', event?.type || 'unknown');
          this.handleSynchronization(event);
        });

        // Handle price quotes - direct price events
        this.socket.on('prices', (data: any) => {
          console.log('[MetaAPI Stream] 📊 Prices event received:', data?.prices?.length || 0, 'prices');
          if (data && data.prices) {
            data.prices.forEach((price: any) => {
              console.log(`[MetaAPI Stream] 💰 Price: ${price.symbol} bid=${price.bid} ask=${price.ask}`);
              this.callbacks.onPrice({
                symbol: price.symbol,
                bid: price.bid,
                ask: price.ask,
                time: price.time || new Date().toISOString(),
                brokerTime: price.brokerTime || ''
              });
            });
          }
        });

        // Handle tick quotes
        this.socket.on('tick', (tick: any) => {
          if (tick) {
            console.log(`[MetaAPI Stream] 📈 Tick: ${tick.symbol} bid=${tick.bid} ask=${tick.ask}`);
            this.callbacks.onPrice({
              symbol: tick.symbol,
              bid: tick.bid,
              ask: tick.ask,
              time: tick.time || new Date().toISOString(),
              brokerTime: tick.brokerTime || ''
            });
          }
        });

        // Handle quote events (alternative MetaAPI price event name)
        this.socket.on('quote', (quote: any) => {
          if (quote) {
            console.log(`[MetaAPI Stream] 💵 Quote: ${quote.symbol} bid=${quote.bid} ask=${quote.ask}`);
            this.callbacks.onPrice({
              symbol: quote.symbol,
              bid: quote.bid,
              ask: quote.ask,
              time: quote.time || new Date().toISOString(),
              brokerTime: quote.brokerTime || ''
            });
          }
        });

        // Handle onQuote events (MetaAPI SDK format)
        this.socket.on('onQuote', (quote: any) => {
          if (quote) {
            console.log(`[MetaAPI Stream] 🔷 OnQuote: ${quote.symbol} bid=${quote.bid} ask=${quote.ask}`);
            this.callbacks.onPrice({
              symbol: quote.symbol,
              bid: quote.bid,
              ask: quote.ask,
              time: quote.time || new Date().toISOString(),
              brokerTime: quote.brokerTime || ''
            });
          }
        });

        // Handle stream events (MetaAPI batch updates)
        this.socket.on('stream', (data: any) => {
          console.log('[MetaAPI Stream] 🌊 Stream event received');
          if (data && data.quotes) {
            data.quotes.forEach((quote: any) => {
              console.log(`[MetaAPI Stream] 🌊 Stream Quote: ${quote.symbol} bid=${quote.bid} ask=${quote.ask}`);
              this.callbacks.onPrice({
                symbol: quote.symbol,
                bid: quote.bid,
                ask: quote.ask,
                time: quote.time || new Date().toISOString(),
                brokerTime: quote.brokerTime || ''
              });
            });
          }
        });

        // Handle candle/bar events (for candlestick data)
        this.socket.on('candle', (candle: any) => {
          console.log(`[MetaAPI Stream] 🕯️ Candle received: ${candle?.symbol}`);
        });

        // Timeout for initial connection
        setTimeout(() => {
          if (!this.isConnected) {
            console.error('[MetaAPI Stream] Connection timeout');
            reject(new Error('Connection timeout'));
          }
        }, 30000);

      } catch (error) {
        console.error('[MetaAPI Stream] Failed to initialize:', error);
        reject(error);
      }
    });
  }

  private startSynchronization() {
    if (!this.socket || !this.isConnected) return;

    console.log('[MetaAPI Stream] Starting synchronization...');
    
    // Request synchronization with the trading terminal
    this.socket.emit('request', {
      type: 'synchronize',
      accountId: this.accountId,
      requestId: `sync-${Date.now()}`,
      startingHistoryOrderTime: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      startingDealTime: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    });
    
    // Fallback: Subscribe to symbols after 5 seconds if sync doesn't complete
    setTimeout(() => {
      if (!this.isSynchronized) {
        console.log('[MetaAPI Stream] Sync timeout - subscribing to symbols anyway...');
        this.subscribeToAllSymbols();
      }
    }, 5000);
  }

  private handleResponse(data: any) {
    if (!data) return;

    switch (data.type) {
      case 'authenticated':
        console.log('[MetaAPI Stream] ✓ Authenticated successfully');
        break;

      case 'accountInformation':
        console.log('[MetaAPI Stream] Account info received');
        this.callbacks.onAccountUpdate({
          balance: data.accountInformation?.balance,
          equity: data.accountInformation?.equity,
          margin: data.accountInformation?.margin,
          freeMargin: data.accountInformation?.freeMargin,
          leverage: data.accountInformation?.leverage,
          currency: data.accountInformation?.currency
        });
        break;

      case 'positions':
        console.log('[MetaAPI Stream] Positions received:', data.positions?.length || 0);
        this.callbacks.onPositionUpdate(data.positions || []);
        break;

      case 'orders':
        console.log('[MetaAPI Stream] Orders received:', data.orders?.length || 0);
        break;

      case 'prices':
        if (data.prices) {
          data.prices.forEach((price: any) => {
            this.callbacks.onPrice({
              symbol: price.symbol,
              bid: price.bid,
              ask: price.ask,
              time: price.time || new Date().toISOString(),
              brokerTime: price.brokerTime || ''
            });
          });
        }
        break;

      case 'error':
        console.error('[MetaAPI Stream] Error:', data.error);
        this.callbacks.onError(data.error);
        break;

      default:
        // Log unknown response types for debugging
        if (data.type) {
          console.log('[MetaAPI Stream] Response type:', data.type);
        }
    }
  }

  private handleSynchronization(event: any) {
    if (!event) return;

    console.log('[MetaAPI Stream] Sync event:', event.type);

    switch (event.type) {
      case 'authenticated':
        console.log('[MetaAPI Stream] ✓ Authentication confirmed');
        break;

      case 'accountInformation':
        this.callbacks.onAccountUpdate(event.accountInformation);
        break;

      case 'positions':
        this.callbacks.onPositionUpdate(event.positions || []);
        break;

      case 'dealSynchronizationFinished':
      case 'orderSynchronizationFinished':
        console.log('[MetaAPI Stream] ✓ Synchronization complete!');
        this.isSynchronized = true;
        
        // Subscribe to price updates for all symbols after sync
        this.subscribeToAllSymbols();
        
        if (this.callbacks.onSynchronized) {
          this.callbacks.onSynchronized();
        }
        break;

      default:
        break;
    }
  }

  private failedSubscriptions: Set<string> = new Set();
  private subscriptionRetryCount: Map<string, number> = new Map();
  private maxSubscriptionRetries = 2;

  private async subscribeToAllSymbols() {
    // Forex-only trading platform - subscribe to forex/CFD symbols
    const forexSymbols = [
      'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD',
      'XAUUSD', 'EURGBP', 'EURJPY', 'GBPJPY',
      'USDCHF', 'NZDUSD', 'USDCAD', 'XAGUSD'
    ];
    
    console.log('[MetaAPI Stream] Subscribing to forex/CFD symbols...');
    forexSymbols.forEach(symbol => this.subscribeToSymbol(symbol));
  }

  private handleSubscriptionFailure(symbol: string) {
    const retries = this.subscriptionRetryCount.get(symbol) || 0;
    if (retries >= this.maxSubscriptionRetries) {
      this.failedSubscriptions.add(symbol);
      console.log(`[MetaAPI Stream] Symbol ${symbol} not available on this broker`);
    } else {
      this.subscriptionRetryCount.set(symbol, retries + 1);
    }
  }

  subscribeToSymbol(symbol: string) {
    if (!this.socket || !this.isConnected) return;
    if (this.subscribedSymbols.has(symbol)) return;

    console.log('[MetaAPI Stream] Subscribing to:', symbol);
    
    this.socket.emit('request', {
      type: 'subscribeToMarketData',
      accountId: this.accountId,
      symbol: symbol,
      subscriptions: [
        { type: 'quotes' },
        { type: 'candles', timeframe: '1m' }
      ],
      requestId: `sub-${symbol}-${Date.now()}`
    });

    this.subscribedSymbols.add(symbol);
  }

  unsubscribeFromSymbol(symbol: string) {
    if (!this.socket || !this.isConnected) return;
    if (!this.subscribedSymbols.has(symbol)) return;

    this.socket.emit('request', {
      type: 'unsubscribeFromMarketData',
      accountId: this.accountId,
      symbol: symbol,
      requestId: `unsub-${symbol}-${Date.now()}`
    });

    this.subscribedSymbols.delete(symbol);
  }

  disconnect() {
    if (this.socket) {
      console.log('[MetaAPI Stream] Disconnecting...');
      this.socket.disconnect();
      this.socket = null;
      this.isConnected = false;
      this.isSynchronized = false;
      this.subscribedSymbols.clear();
    }
  }

  isActive(): boolean {
    return this.isConnected && this.isSynchronized;
  }

  getConnectionStatus(): { connected: boolean; synchronized: boolean; subscribedSymbols: string[] } {
    return {
      connected: this.isConnected,
      synchronized: this.isSynchronized,
      subscribedSymbols: Array.from(this.subscribedSymbols)
    };
  }
}
