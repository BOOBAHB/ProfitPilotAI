const BASE_URL = 'https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai';
const COPYFACTORY_URL = 'https://copyfactory-api-v1.agiliumtrade.agiliumtrade.ai';

export interface AccountInfo {
  balance: number;
  equity: number;
  margin: number;
  freeMargin: number;
  leverage: number;
  currency: string;
}

export interface Position {
  id: string;
  symbol: string;
  type: 'POSITION_TYPE_BUY' | 'POSITION_TYPE_SELL';
  volume: number;
  openPrice: number;
  currentPrice: number;
  profit: number;
  swap: number;
  commission: number;
}

export interface TradeResult {
  orderId: string;
  positionId: string;
  price: number;
}

export class MetaApiService {
  private token: string;

  constructor(token: string) {
    this.token = token;
  }

  private async request(url: string, options: RequestInit = {}) {
    const response = await fetch(url, {
      ...options,
      headers: {
        'auth-token': this.token,
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`MetaAPI Error: ${response.status} - ${error}`);
    }

    return response.json();
  }

  async createAccount(name: string, login: string, password: string, server: string, platform: string = 'mt5') {
    try {
      const account = await this.request(`${BASE_URL}/users/current/accounts`, {
        method: 'POST',
        body: JSON.stringify({
          name,
          type: 'cloud',
          login,
          password,
          server,
          platform,
          magic: 123456,
          application: 'MetaApi',
        }),
      });

      return account;
    } catch (error: any) {
      throw new Error(`Failed to create account: ${error.message}`);
    }
  }

  async getAccounts() {
    return this.request(`${BASE_URL}/users/current/accounts`);
  }

  async getAccount(accountId: string) {
    return this.request(`${BASE_URL}/users/current/accounts/${accountId}`);
  }

  async deployAccount(accountId: string) {
    return this.request(`${BASE_URL}/users/current/accounts/${accountId}/deploy`, {
      method: 'POST',
    });
  }

  async connectAccount(accountId: string, login: string, password: string, server: string, platform: string = 'mt5') {
    try {
      // First check if account already exists
      const accounts = await this.getAccounts();
      let account = accounts.find((a: any) => a.login === login && a.server === server);

      if (!account) {
        // Create new account
        account = await this.createAccount(`MT5-${login}`, login, password, server, platform);
      }

      // Deploy the account
      await this.deployAccount(account.id);

      return {
        metaApiAccountId: account.id,
        account
      };
    } catch (error: any) {
      console.error('MetaAPI connection error:', error);
      throw new Error(`Failed to connect MT5 account: ${error.message}`);
    }
  }

  async getAccountInformation(accountId: string): Promise<AccountInfo> {
    const info = await this.request(`${BASE_URL}/users/current/accounts/${accountId}/account-information`);
    return {
      balance: info.balance,
      equity: info.equity,
      margin: info.margin,
      freeMargin: info.freeMargin,
      leverage: info.leverage,
      currency: info.currency,
    };
  }

  async getOpenPositions(accountId: string): Promise<Position[]> {
    return this.request(`${BASE_URL}/users/current/accounts/${accountId}/positions`);
  }

  async executeTrade(
    accountId: string, 
    symbol: string, 
    type: 'BUY' | 'SELL', 
    volume: number, 
    stopLoss?: number, 
    takeProfit?: number
  ): Promise<TradeResult> {
    const actionType = type === 'BUY' ? 'ORDER_TYPE_BUY' : 'ORDER_TYPE_SELL';
    
    const result = await this.request(`${BASE_URL}/users/current/accounts/${accountId}/trade`, {
      method: 'POST',
      body: JSON.stringify({
        actionType,
        symbol,
        volume,
        stopLoss,
        takeProfit,
      }),
    });

    return {
      orderId: result.orderId,
      positionId: result.positionId,
      price: result.price,
    };
  }

  async closePosition(accountId: string, positionId: string) {
    return this.request(`${BASE_URL}/users/current/accounts/${accountId}/positions/${positionId}/close`, {
      method: 'POST',
    });
  }

  async getCandles(accountId: string, symbol: string, timeframe: string, startTime?: Date, limit: number = 100) {
    const params = new URLSearchParams({
      symbol,
      timeframe,
      limit: limit.toString(),
    });
    
    if (startTime) {
      params.append('startTime', startTime.toISOString());
    }

    return this.request(`${BASE_URL}/users/current/accounts/${accountId}/historical-market-data/candles?${params}`);
  }

  async getSymbolPrice(accountId: string, symbol: string) {
    return this.request(`${BASE_URL}/users/current/accounts/${accountId}/symbols/${symbol}/current-price`);
  }
}

// Singleton instance
let metaApiService: MetaApiService | null = null;

export function getMetaApiService(): MetaApiService {
  if (!metaApiService) {
    const token = process.env.METAAPI_TOKEN;
    if (!token) {
      throw new Error('METAAPI_TOKEN environment variable is required');
    }
    metaApiService = new MetaApiService(token);
  }
  return metaApiService;
}

export function hasMetaApiToken(): boolean {
  return !!process.env.METAAPI_TOKEN;
}
