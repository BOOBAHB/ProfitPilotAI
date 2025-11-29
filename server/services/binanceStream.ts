import WebSocket from 'ws';

interface BinancePrice {
  symbol: string;
  bid: number;
  ask: number;
  price: number;
  time: string;
  source: 'binance';
}

interface PriceCallback {
  (price: BinancePrice): void;
}

// Map Binance symbols to our standard format (BTCUSD, ETHUSD, etc.)
const BINANCE_TO_STANDARD: Record<string, string> = {
  'btcusdt': 'BTCUSD',
  'ethusdt': 'ETHUSD',
  'solusdt': 'SOLUSD',
  'adausdt': 'ADAUSD',
  'dotusdt': 'DOTUSD',
  'linkusdt': 'LINKUSD',
  'avaxusdt': 'AVAXUSD',
  'maticusdt': 'MATICUSD',
  'dogeusdt': 'DOGEUSD',
  'shibusdt': 'SHIBUSD',
  'ltcusdt': 'LTCUSD',
  'bchusdt': 'BCHUSD',
  'xrpusdt': 'XRPUSD',
  'bnbusdt': 'BNBUSD',
  'atomusdt': 'ATOMUSD',
  'xlmusdt': 'XLMUSD',
  'eosusdt': 'EOSUSD',
  'neousdt': 'NEOUSD',
  'algousdt': 'ALGOUSD',
  'uniusdt': 'UNIUSD',
  'aaveusdt': 'AAVEUSD',
  'nearusdt': 'NEARUSD',
  'aptusdt': 'APTUSD',
  'arbusdt': 'ARBUSD',
  'opusdt': 'OPUSD',
  'pepeusdt': 'PEPEUSD',
  'flokiusdt': 'FLOKIUSD'
};

// Binance symbols to subscribe to (using USDT pairs for best liquidity)
const BINANCE_SYMBOLS = [
  'btcusdt', 'ethusdt', 'solusdt', 'adausdt', 'dotusdt',
  'linkusdt', 'avaxusdt', 'maticusdt', 'dogeusdt', 'shibusdt',
  'ltcusdt', 'bchusdt', 'xrpusdt', 'bnbusdt', 'atomusdt',
  'xlmusdt', 'uniusdt', 'aaveusdt', 'nearusdt', 'aptusdt'
];

export class BinanceStreamService {
  private ws: WebSocket | null = null;
  private isConnected = false;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectDelay = 5000;
  private priceCallbacks: PriceCallback[] = [];
  private pingInterval: NodeJS.Timeout | null = null;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private lastPrices: Map<string, BinancePrice> = new Map();

  constructor() {
    console.log('[Binance Stream] Service initialized');
  }

  onPrice(callback: PriceCallback) {
    this.priceCallbacks.push(callback);
  }

  private notifyPriceUpdate(price: BinancePrice) {
    this.lastPrices.set(price.symbol, price);
    this.priceCallbacks.forEach(cb => cb(price));
  }

  getLastPrice(symbol: string): BinancePrice | undefined {
    return this.lastPrices.get(symbol);
  }

  getAllPrices(): BinancePrice[] {
    return Array.from(this.lastPrices.values());
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        // Build combined stream URL for all symbols
        const streams = BINANCE_SYMBOLS.map(s => `${s}@ticker`).join('/');
        const wsUrl = `wss://stream.binance.com:9443/stream?streams=${streams}`;

        console.log('[Binance Stream] Connecting to WebSocket...');
        console.log(`[Binance Stream] Subscribing to ${BINANCE_SYMBOLS.length} crypto pairs`);

        this.ws = new WebSocket(wsUrl);

        this.ws.on('open', () => {
          console.log('[Binance Stream] ✓ Connected to Binance WebSocket!');
          this.isConnected = true;
          this.reconnectAttempts = 0;

          // Set up ping interval to keep connection alive
          this.pingInterval = setInterval(() => {
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
              this.ws.ping();
            }
          }, 30000);

          resolve();
        });

        this.ws.on('message', (data: WebSocket.Data) => {
          try {
            const message = JSON.parse(data.toString());
            
            // Binance combined stream format: { stream: "btcusdt@ticker", data: {...} }
            if (message.stream && message.data) {
              const ticker = message.data;
              const binanceSymbol = ticker.s?.toLowerCase();
              const standardSymbol = BINANCE_TO_STANDARD[binanceSymbol];

              if (standardSymbol && ticker.b && ticker.a) {
                const price: BinancePrice = {
                  symbol: standardSymbol,
                  bid: parseFloat(ticker.b), // Best bid price
                  ask: parseFloat(ticker.a), // Best ask price
                  price: parseFloat(ticker.c), // Last price
                  time: new Date().toISOString(),
                  source: 'binance'
                };

                // Only log occasionally to avoid spam (every 100th update per symbol)
                const logKey = `binance_log_${standardSymbol}`;
                const logCount = (global as any)[logKey] || 0;
                if (logCount % 100 === 0) {
                  console.log(`[Binance Stream] 💹 ${standardSymbol}: $${price.price.toFixed(2)} (bid: $${price.bid.toFixed(2)}, ask: $${price.ask.toFixed(2)})`);
                }
                (global as any)[logKey] = logCount + 1;

                this.notifyPriceUpdate(price);
              }
            }
          } catch (error) {
            console.error('[Binance Stream] Error parsing message:', error);
          }
        });

        this.ws.on('ping', () => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.pong();
          }
        });

        this.ws.on('pong', () => {
          // Connection is alive
        });

        this.ws.on('error', (error) => {
          console.error('[Binance Stream] WebSocket error:', error.message);
          if (!this.isConnected) {
            reject(error);
          }
        });

        this.ws.on('close', (code, reason) => {
          console.log(`[Binance Stream] Connection closed: ${code} - ${reason}`);
          this.isConnected = false;
          this.cleanup();
          this.scheduleReconnect();
        });

        // Connection timeout
        setTimeout(() => {
          if (!this.isConnected) {
            console.error('[Binance Stream] Connection timeout');
            this.ws?.close();
            reject(new Error('Connection timeout'));
          }
        }, 30000);

      } catch (error) {
        console.error('[Binance Stream] Failed to connect:', error);
        reject(error);
      }
    });
  }

  private cleanup() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('[Binance Stream] Max reconnection attempts reached');
      return;
    }

    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.min(this.reconnectAttempts, 5);
    
    console.log(`[Binance Stream] Reconnecting in ${delay/1000}s (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);

    this.reconnectTimeout = setTimeout(() => {
      this.connect().catch(err => {
        console.error('[Binance Stream] Reconnection failed:', err.message);
      });
    }, delay);
  }

  disconnect() {
    console.log('[Binance Stream] Disconnecting...');
    
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    
    this.cleanup();
    
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    
    this.isConnected = false;
    this.reconnectAttempts = this.maxReconnectAttempts; // Prevent auto-reconnect
  }

  isActive(): boolean {
    return this.isConnected;
  }

  getStatus(): { connected: boolean; symbols: string[]; lastUpdate: string | null } {
    const prices = this.getAllPrices();
    const latestTime = prices.length > 0 
      ? prices.reduce((latest, p) => p.time > latest ? p.time : latest, prices[0].time)
      : null;

    return {
      connected: this.isConnected,
      symbols: BINANCE_SYMBOLS.map(s => BINANCE_TO_STANDARD[s] || s.toUpperCase()),
      lastUpdate: latestTime
    };
  }
}

// Singleton instance
let binanceStreamInstance: BinanceStreamService | null = null;

export function getBinanceStream(): BinanceStreamService {
  if (!binanceStreamInstance) {
    binanceStreamInstance = new BinanceStreamService();
  }
  return binanceStreamInstance;
}

export function isCryptoSymbol(symbol: string): boolean {
  const cryptoPatterns = ['BTC', 'ETH', 'SOL', 'ADA', 'DOT', 'LINK', 'AVAX', 'MATIC', 'DOGE', 'SHIB', 
                          'LTC', 'BCH', 'XRP', 'BNB', 'ATOM', 'XLM', 'EOS', 'NEO', 'ALGO', 'UNI', 
                          'AAVE', 'NEAR', 'APT', 'ARB', 'OP', 'PEPE', 'FLOKI'];
  const upperSymbol = symbol.toUpperCase();
  return cryptoPatterns.some(p => upperSymbol.includes(p)) && upperSymbol.endsWith('USD');
}
