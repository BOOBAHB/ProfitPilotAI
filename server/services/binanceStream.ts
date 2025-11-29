import WebSocket from 'ws';

interface CryptoPrice {
  symbol: string;
  bid: number;
  ask: number;
  price: number;
  time: string;
  source: 'kraken';
}

interface PriceCallback {
  (price: CryptoPrice): void;
}

// Map Kraken pair names to our standard format (BTCUSD, ETHUSD, etc.)
// Note: Kraken uses XBT for Bitcoin, XDG for Doge
const KRAKEN_TO_STANDARD: Record<string, string> = {
  'XBT/USD': 'BTCUSD',
  'ETH/USD': 'ETHUSD',
  'SOL/USD': 'SOLUSD',
  'ADA/USD': 'ADAUSD',
  'DOT/USD': 'DOTUSD',
  'LINK/USD': 'LINKUSD',
  'AVAX/USD': 'AVAXUSD',
  'XDG/USD': 'DOGEUSD',  // Kraken uses XDG for Dogecoin
  'SHIB/USD': 'SHIBUSD',
  'LTC/USD': 'LTCUSD',
  'BCH/USD': 'BCHUSD',
  'XRP/USD': 'XRPUSD',
  'ATOM/USD': 'ATOMUSD',
  'XLM/USD': 'XLMUSD',
  'EOS/USD': 'EOSUSD',
  'UNI/USD': 'UNIUSD',
  'AAVE/USD': 'AAVEUSD',
  'MANA/USD': 'MANAUSD',
  'SAND/USD': 'SANDUSD'
};

// Kraken pairs to subscribe to (using correct Kraken symbol names)
const KRAKEN_PAIRS = [
  'XBT/USD', 'ETH/USD', 'SOL/USD', 'ADA/USD', 'DOT/USD',
  'LINK/USD', 'AVAX/USD', 'XDG/USD', 'SHIB/USD',  // XDG = Dogecoin on Kraken
  'LTC/USD', 'BCH/USD', 'XRP/USD', 'ATOM/USD', 'XLM/USD'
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
  private lastPrices: Map<string, CryptoPrice> = new Map();

  constructor() {
    console.log('[Kraken Stream] Service initialized');
  }

  onPrice(callback: PriceCallback) {
    this.priceCallbacks.push(callback);
  }

  private notifyPriceUpdate(price: CryptoPrice) {
    this.lastPrices.set(price.symbol, price);
    this.priceCallbacks.forEach(cb => cb(price));
  }

  getLastPrice(symbol: string): CryptoPrice | undefined {
    return this.lastPrices.get(symbol);
  }

  getAllPrices(): CryptoPrice[] {
    return Array.from(this.lastPrices.values());
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        // Kraken WebSocket URL (public, no auth required)
        const wsUrl = 'wss://ws.kraken.com';

        console.log('[Kraken Stream] Connecting to WebSocket...');
        console.log(`[Kraken Stream] Will subscribe to ${KRAKEN_PAIRS.length} crypto pairs`);

        this.ws = new WebSocket(wsUrl);

        this.ws.on('open', () => {
          console.log('[Kraken Stream] ✓ Connected to Kraken WebSocket!');
          this.isConnected = true;
          this.reconnectAttempts = 0;

          // Subscribe to ticker data for all pairs
          const subscribeMsg = {
            event: 'subscribe',
            pair: KRAKEN_PAIRS,
            subscription: {
              name: 'ticker'
            }
          };
          
          this.ws!.send(JSON.stringify(subscribeMsg));
          console.log('[Kraken Stream] Subscribed to ticker for', KRAKEN_PAIRS.length, 'pairs');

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
            
            // Skip system messages (events)
            if (message.event) {
              if (message.event === 'subscriptionStatus') {
                console.log(`[Kraken Stream] Subscription: ${message.pair} - ${message.status}`);
              }
              return;
            }
            
            // Ticker data format: [channelID, tickerData, channelName, pair]
            if (Array.isArray(message) && message.length >= 4) {
              const tickerData = message[1];
              const pair = message[3];
              const standardSymbol = KRAKEN_TO_STANDARD[pair];

              if (standardSymbol && tickerData && tickerData.c) {
                // c = last trade close [price, lot volume]
                // b = best bid [price, volume, volume]
                // a = best ask [price, volume, volume]
                const lastPrice = parseFloat(tickerData.c[0]);
                const bestBid = tickerData.b ? parseFloat(tickerData.b[0]) : lastPrice * 0.9999;
                const bestAsk = tickerData.a ? parseFloat(tickerData.a[0]) : lastPrice * 1.0001;

                const price: CryptoPrice = {
                  symbol: standardSymbol,
                  bid: bestBid,
                  ask: bestAsk,
                  price: lastPrice,
                  time: new Date().toISOString(),
                  source: 'kraken'
                };

                // Only log occasionally to avoid spam (every 20th update per symbol)
                const logKey = `kraken_log_${standardSymbol}`;
                const logCount = (global as any)[logKey] || 0;
                if (logCount % 20 === 0) {
                  console.log(`[Kraken Stream] 💹 ${standardSymbol}: $${price.price.toFixed(2)} (bid: $${bestBid.toFixed(2)}, ask: $${bestAsk.toFixed(2)})`);
                }
                (global as any)[logKey] = logCount + 1;

                this.notifyPriceUpdate(price);
              }
            }
          } catch (error) {
            // Silently ignore parse errors for non-JSON heartbeats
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
          console.error('[Kraken Stream] WebSocket error:', error.message);
          if (!this.isConnected) {
            reject(error);
          }
        });

        this.ws.on('close', (code, reason) => {
          console.log(`[Kraken Stream] Connection closed: ${code} - ${reason}`);
          this.isConnected = false;
          this.cleanup();
          this.scheduleReconnect();
        });

        // Connection timeout
        setTimeout(() => {
          if (!this.isConnected) {
            console.error('[Kraken Stream] Connection timeout');
            this.ws?.close();
            reject(new Error('Connection timeout'));
          }
        }, 30000);

      } catch (error) {
        console.error('[Kraken Stream] Failed to connect:', error);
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
      console.error('[Kraken Stream] Max reconnection attempts reached');
      return;
    }

    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.min(this.reconnectAttempts, 5);
    
    console.log(`[Kraken Stream] Reconnecting in ${delay/1000}s (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);

    this.reconnectTimeout = setTimeout(() => {
      this.connect().catch(err => {
        console.error('[Kraken Stream] Reconnection failed:', err.message);
      });
    }, delay);
  }

  disconnect() {
    console.log('[Kraken Stream] Disconnecting...');
    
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

  getStatus(): { connected: boolean; symbols: string[]; lastUpdate: string | null; source: string } {
    const prices = this.getAllPrices();
    const latestTime = prices.length > 0 
      ? prices.reduce((latest, p) => p.time > latest ? p.time : latest, prices[0].time)
      : null;

    return {
      connected: this.isConnected,
      symbols: KRAKEN_PAIRS.map(s => KRAKEN_TO_STANDARD[s] || s),
      lastUpdate: latestTime,
      source: 'kraken'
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
