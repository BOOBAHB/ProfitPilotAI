import crypto from 'crypto';

interface KrakenCredentials {
  apiKey: string;
  apiSecret: string;
}

interface KrakenOrderResult {
  txid: string[];
  descr: {
    order: string;
    close?: string;
  };
}

interface KrakenBalance {
  [asset: string]: string;
}

interface KrakenOpenOrder {
  refid?: string;
  userref?: number;
  status: string;
  opentm: number;
  starttm: number;
  expiretm: number;
  descr: {
    pair: string;
    type: string;
    ordertype: string;
    price: string;
    price2: string;
    leverage: string;
    order: string;
    close?: string;
  };
  vol: string;
  vol_exec: string;
  cost: string;
  fee: string;
  price: string;
  stopprice?: string;
  limitprice?: string;
  misc: string;
  oflags: string;
}

interface KrakenPosition {
  ordertxid: string;
  pair: string;
  time: number;
  type: string;
  ordertype: string;
  cost: string;
  fee: string;
  vol: string;
  vol_closed: string;
  margin: string;
  value?: string;
  net?: string;
  terms: string;
  rollovertm: string;
  misc: string;
  oflags: string;
}

interface KrakenTradeInfo {
  ordertxid: string;
  pair: string;
  time: number;
  type: string;
  ordertype: string;
  price: string;
  cost: string;
  fee: string;
  vol: string;
  margin: string;
  misc: string;
}

// Map our symbol format to Kraken format
const SYMBOL_TO_KRAKEN: Record<string, string> = {
  'BTCUSD': 'XXBTZUSD',
  'ETHUSD': 'XETHZUSD',
  'SOLUSD': 'SOLUSD',
  'ADAUSD': 'ADAUSD',
  'DOTUSD': 'DOTUSD',
  'LINKUSD': 'LINKUSD',
  'AVAXUSD': 'AVAXUSD',
  'DOGEUSD': 'XDGUSD',
  'SHIBUSD': 'SHIBUSD',
  'LTCUSD': 'XLTCZUSD',
  'BCHUSD': 'BCHUSD',
  'XRPUSD': 'XXRPZUSD',
  'ATOMUSD': 'ATOMUSD',
  'XLMUSD': 'XXLMZUSD',
  'EOSUSD': 'EOSUSD',
  'UNIUSD': 'UNIUSD',
  'AAVEUSD': 'AAVEUSD'
};

// Reverse mapping for responses
const KRAKEN_TO_SYMBOL: Record<string, string> = Object.fromEntries(
  Object.entries(SYMBOL_TO_KRAKEN).map(([k, v]) => [v, k])
);

export class KrakenTradingService {
  private credentials: KrakenCredentials | null = null;
  private baseUrl = 'https://api.kraken.com';
  private isConnected = false;

  constructor() {
    console.log('[Kraken Trading] Service initialized');
  }

  setCredentials(apiKey: string, apiSecret: string): void {
    this.credentials = { apiKey, apiSecret };
    this.isConnected = true;
    console.log('[Kraken Trading] Credentials configured');
  }

  isConfigured(): boolean {
    return this.credentials !== null;
  }

  getConnectionStatus(): boolean {
    return this.isConnected;
  }

  // Generate the API signature required for authenticated requests
  private generateSignature(path: string, nonce: number, postData: string): string {
    if (!this.credentials) throw new Error('Credentials not set');

    const message = nonce + postData;
    const sha256Hash = crypto.createHash('sha256').update(message).digest();
    const hmacInput = Buffer.concat([Buffer.from(path), sha256Hash]);
    const hmac = crypto.createHmac('sha512', Buffer.from(this.credentials.apiSecret, 'base64'));
    hmac.update(hmacInput);
    return hmac.digest('base64');
  }

  // Make an authenticated private API request
  private async privateRequest<T>(endpoint: string, params: Record<string, string | number> = {}): Promise<T> {
    if (!this.credentials) {
      throw new Error('Kraken credentials not configured');
    }

    const path = `/0/private/${endpoint}`;
    const nonce = Date.now() * 1000;
    const postData = new URLSearchParams({
      nonce: nonce.toString(),
      ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]))
    }).toString();

    const signature = this.generateSignature(path, nonce, postData);

    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'API-Key': this.credentials.apiKey,
          'API-Sign': signature
        },
        body: postData
      });

      const data = await response.json() as { error: string[]; result: T };
      
      if (data.error && data.error.length > 0) {
        throw new Error(`Kraken API error: ${data.error.join(', ')}`);
      }

      return data.result;
    } catch (error) {
      console.error(`[Kraken Trading] API error on ${endpoint}:`, error);
      throw error;
    }
  }

  // Make a public API request (no auth required)
  private async publicRequest<T>(endpoint: string, params: Record<string, string> = {}): Promise<T> {
    const queryString = new URLSearchParams(params).toString();
    const url = `${this.baseUrl}/0/public/${endpoint}${queryString ? '?' + queryString : ''}`;

    try {
      const response = await fetch(url);
      const data = await response.json() as { error: string[]; result: T };
      
      if (data.error && data.error.length > 0) {
        throw new Error(`Kraken API error: ${data.error.join(', ')}`);
      }

      return data.result;
    } catch (error) {
      console.error(`[Kraken Trading] Public API error on ${endpoint}:`, error);
      throw error;
    }
  }

  // Get account balance
  async getBalance(): Promise<{ balances: Record<string, number>; totalUSD: number }> {
    const result = await this.privateRequest<KrakenBalance>('Balance');
    
    const balances: Record<string, number> = {};
    let totalUSD = 0;

    for (const [asset, amount] of Object.entries(result)) {
      const value = parseFloat(amount);
      if (value > 0) {
        // Normalize asset names
        const normalizedAsset = asset.replace(/^[XZ]/, '').replace(/\.S$/, '');
        balances[normalizedAsset] = value;
        
        // If it's USD, add directly to total
        if (asset === 'ZUSD' || asset === 'USD') {
          totalUSD += value;
        }
      }
    }

    return { balances, totalUSD };
  }

  // Get open orders
  async getOpenOrders(): Promise<Array<{ id: string; symbol: string; type: 'buy' | 'sell'; volume: number; price: number; status: string }>> {
    const result = await this.privateRequest<{ open: Record<string, KrakenOpenOrder> }>('OpenOrders');
    
    return Object.entries(result.open || {}).map(([id, order]) => ({
      id,
      symbol: KRAKEN_TO_SYMBOL[order.descr.pair] || order.descr.pair,
      type: order.descr.type as 'buy' | 'sell',
      volume: parseFloat(order.vol) - parseFloat(order.vol_exec),
      price: parseFloat(order.descr.price) || parseFloat(order.price),
      status: order.status
    }));
  }

  // Get open positions (margin trading)
  async getOpenPositions(): Promise<Array<{ id: string; symbol: string; type: 'buy' | 'sell'; volume: number; cost: number; currentValue: number; profit: number }>> {
    try {
      const result = await this.privateRequest<Record<string, KrakenPosition>>('OpenPositions');
      
      return Object.entries(result || {}).map(([id, pos]) => ({
        id,
        symbol: KRAKEN_TO_SYMBOL[pos.pair] || pos.pair,
        type: pos.type as 'buy' | 'sell',
        volume: parseFloat(pos.vol) - parseFloat(pos.vol_closed),
        cost: parseFloat(pos.cost),
        currentValue: parseFloat(pos.value || '0'),
        profit: parseFloat(pos.net || '0')
      }));
    } catch (error) {
      // If no positions or margin not enabled, return empty array
      console.log('[Kraken Trading] No open positions or margin not enabled');
      return [];
    }
  }

  // Get trade history
  async getTradeHistory(limit = 50): Promise<Array<{ id: string; symbol: string; type: 'buy' | 'sell'; volume: number; price: number; cost: number; fee: number; time: Date }>> {
    const result = await this.privateRequest<{ trades: Record<string, KrakenTradeInfo> }>('TradesHistory', { trades: 1 });
    
    const trades = Object.entries(result.trades || {})
      .slice(0, limit)
      .map(([id, trade]) => ({
        id,
        symbol: KRAKEN_TO_SYMBOL[trade.pair] || trade.pair,
        type: trade.type as 'buy' | 'sell',
        volume: parseFloat(trade.vol),
        price: parseFloat(trade.price),
        cost: parseFloat(trade.cost),
        fee: parseFloat(trade.fee),
        time: new Date(trade.time * 1000)
      }));

    return trades;
  }

  // Get current ticker price
  async getTickerPrice(symbol: string): Promise<{ bid: number; ask: number; last: number }> {
    const krakenPair = SYMBOL_TO_KRAKEN[symbol] || symbol;
    const result = await this.publicRequest<Record<string, { a: string[]; b: string[]; c: string[] }>>('Ticker', { pair: krakenPair });
    
    const ticker = Object.values(result)[0];
    return {
      bid: parseFloat(ticker.b[0]),
      ask: parseFloat(ticker.a[0]),
      last: parseFloat(ticker.c[0])
    };
  }

  // Place a market order
  async placeMarketOrder(params: {
    symbol: string;
    type: 'buy' | 'sell';
    volume: number;
    leverage?: number;
  }): Promise<{ orderId: string; description: string }> {
    const krakenPair = SYMBOL_TO_KRAKEN[params.symbol] || params.symbol;
    
    const orderParams: Record<string, string | number> = {
      pair: krakenPair,
      type: params.type,
      ordertype: 'market',
      volume: params.volume.toString()
    };

    if (params.leverage && params.leverage > 1) {
      orderParams.leverage = params.leverage.toString();
    }

    console.log(`[Kraken Trading] Placing market ${params.type} order: ${params.volume} ${params.symbol}`);
    
    const result = await this.privateRequest<KrakenOrderResult>('AddOrder', orderParams);
    
    console.log(`[Kraken Trading] Order placed: ${result.txid[0]} - ${result.descr.order}`);
    
    return {
      orderId: result.txid[0],
      description: result.descr.order
    };
  }

  // Place a limit order
  async placeLimitOrder(params: {
    symbol: string;
    type: 'buy' | 'sell';
    volume: number;
    price: number;
    leverage?: number;
  }): Promise<{ orderId: string; description: string }> {
    const krakenPair = SYMBOL_TO_KRAKEN[params.symbol] || params.symbol;
    
    const orderParams: Record<string, string | number> = {
      pair: krakenPair,
      type: params.type,
      ordertype: 'limit',
      price: params.price.toString(),
      volume: params.volume.toString()
    };

    if (params.leverage && params.leverage > 1) {
      orderParams.leverage = params.leverage.toString();
    }

    console.log(`[Kraken Trading] Placing limit ${params.type} order: ${params.volume} ${params.symbol} @ ${params.price}`);
    
    const result = await this.privateRequest<KrakenOrderResult>('AddOrder', orderParams);
    
    console.log(`[Kraken Trading] Order placed: ${result.txid[0]} - ${result.descr.order}`);
    
    return {
      orderId: result.txid[0],
      description: result.descr.order
    };
  }

  // Place a stop-loss order
  async placeStopLossOrder(params: {
    symbol: string;
    type: 'buy' | 'sell';
    volume: number;
    stopPrice: number;
    leverage?: number;
  }): Promise<{ orderId: string; description: string }> {
    const krakenPair = SYMBOL_TO_KRAKEN[params.symbol] || params.symbol;
    
    const orderParams: Record<string, string | number> = {
      pair: krakenPair,
      type: params.type,
      ordertype: 'stop-loss',
      price: params.stopPrice.toString(),
      volume: params.volume.toString()
    };

    if (params.leverage && params.leverage > 1) {
      orderParams.leverage = params.leverage.toString();
    }

    console.log(`[Kraken Trading] Placing stop-loss ${params.type} order: ${params.volume} ${params.symbol} @ ${params.stopPrice}`);
    
    const result = await this.privateRequest<KrakenOrderResult>('AddOrder', orderParams);
    
    return {
      orderId: result.txid[0],
      description: result.descr.order
    };
  }

  // Place a take-profit order
  async placeTakeProfitOrder(params: {
    symbol: string;
    type: 'buy' | 'sell';
    volume: number;
    takeProfitPrice: number;
    leverage?: number;
  }): Promise<{ orderId: string; description: string }> {
    const krakenPair = SYMBOL_TO_KRAKEN[params.symbol] || params.symbol;
    
    const orderParams: Record<string, string | number> = {
      pair: krakenPair,
      type: params.type,
      ordertype: 'take-profit',
      price: params.takeProfitPrice.toString(),
      volume: params.volume.toString()
    };

    if (params.leverage && params.leverage > 1) {
      orderParams.leverage = params.leverage.toString();
    }

    console.log(`[Kraken Trading] Placing take-profit ${params.type} order: ${params.volume} ${params.symbol} @ ${params.takeProfitPrice}`);
    
    const result = await this.privateRequest<KrakenOrderResult>('AddOrder', orderParams);
    
    return {
      orderId: result.txid[0],
      description: result.descr.order
    };
  }

  // Cancel an order
  async cancelOrder(orderId: string): Promise<{ count: number }> {
    console.log(`[Kraken Trading] Cancelling order: ${orderId}`);
    
    const result = await this.privateRequest<{ count: number }>('CancelOrder', { txid: orderId });
    
    console.log(`[Kraken Trading] Cancelled ${result.count} order(s)`);
    
    return result;
  }

  // Cancel all open orders
  async cancelAllOrders(): Promise<{ count: number }> {
    console.log('[Kraken Trading] Cancelling all open orders');
    
    const result = await this.privateRequest<{ count: number }>('CancelAll');
    
    console.log(`[Kraken Trading] Cancelled ${result.count} order(s)`);
    
    return result;
  }

  // Validate API credentials by making a simple balance request
  async validateCredentials(): Promise<boolean> {
    try {
      await this.getBalance();
      this.isConnected = true;
      console.log('[Kraken Trading] ✓ Credentials validated successfully');
      return true;
    } catch (error) {
      this.isConnected = false;
      console.error('[Kraken Trading] ✗ Credential validation failed:', error);
      return false;
    }
  }

  // Get supported trading pairs
  getSupportedSymbols(): string[] {
    return Object.keys(SYMBOL_TO_KRAKEN);
  }

  // Check if a symbol is supported for Kraken trading
  isSymbolSupported(symbol: string): boolean {
    return symbol in SYMBOL_TO_KRAKEN;
  }
}

// Singleton instance
let krakenTradingInstance: KrakenTradingService | null = null;

export function getKrakenTrading(): KrakenTradingService {
  if (!krakenTradingInstance) {
    krakenTradingInstance = new KrakenTradingService();
  }
  return krakenTradingInstance;
}
