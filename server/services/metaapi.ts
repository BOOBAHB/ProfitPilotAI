// MetaAPI REST API Service
// Documentation: https://metaapi.cloud/docs/client/

import { Agent, setGlobalDispatcher } from 'undici';

// Configure global dispatcher to handle SSL certificate issues with MetaAPI
// This is needed because MetaAPI's certificate chain may not be fully trusted in all environments
setGlobalDispatcher(new Agent({
  connect: {
    rejectUnauthorized: false
  }
}));

// API Base URLs
// Provisioning API uses doubled domain, Client/Market APIs use single domain
// Region must match where the account is deployed (london for this account)
const PROVISIONING_API = 'https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai';
const CLIENT_API = 'https://mt-client-api-v1.london.agiliumtrade.ai';
const MARKET_DATA_API = 'https://mt-market-data-client-api-v1.london.agiliumtrade.ai';
const COPYFACTORY_API = 'https://copyfactory-api-v1.agiliumtrade.ai';

export interface AccountInfo {
  balance: number;
  equity: number;
  margin: number;
  freeMargin: number;
  leverage: number;
  currency: string;
  broker: string;
  server: string;
  platform: string;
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
  stopLoss?: number;
  takeProfit?: number;
  openTime: string;
}

export interface SymbolPrice {
  symbol: string;
  bid: number;
  ask: number;
  profitTickValue: number;
  lossTickValue: number;
  time: string;
}

export interface TradeResult {
  orderId: string;
  positionId: string;
  price: number;
  stringCode: string;
}

export interface CandleData {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  tickVolume: number;
  spread: number;
  volume: number;
}

export interface MetaApiAccount {
  id?: string;
  _id?: string; // MetaAPI sometimes uses _id instead of id
  name: string;
  type: string;
  login: string;
  server: string;
  platform: string;
  state: string;
  connectionStatus: string;
}

// Helper to get the account ID regardless of which property it's in
function getAccountId(account: MetaApiAccount): string {
  return account.id || account._id || '';
}

export class MetaApiService {
  private token: string;

  constructor(token: string) {
    this.token = token;
  }

  private async request(url: string, options: RequestInit = {}, retries = 5) {
    let lastError: Error | null = null;
    
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout
        
        const response = await fetch(url, {
          ...options,
          signal: controller.signal,
          headers: {
            'auth-token': this.token,
            'Content-Type': 'application/json',
            ...options.headers,
          },
        });
        
        clearTimeout(timeoutId);

        // Read body as text first (can only read once)
        const text = await response.text();

        if (!response.ok) {
          let errorMessage = `${response.status}`;
          try {
            if (text) {
              const errorBody = JSON.parse(text);
              errorMessage = errorBody.message || errorBody.error || JSON.stringify(errorBody);
            } else {
              errorMessage = response.statusText;
            }
          } catch {
            errorMessage = text || response.statusText;
          }
          throw new Error(`MetaAPI Error: ${errorMessage}`);
        }

        // Some endpoints return empty response
        if (!text) return {};
        return JSON.parse(text);
      } catch (error: any) {
        lastError = error;
        const isDnsError = error.cause?.code === 'ENOTFOUND' || 
                          error.message?.includes('fetch failed') ||
                          error.message?.includes('ENOTFOUND') ||
                          error.message?.includes('ETIMEDOUT') ||
                          error.name === 'AbortError';
        
        if ((isDnsError || error.name === 'AbortError') && attempt < retries) {
          const delay = Math.min(attempt * 2000, 10000); // Longer delays, max 10 seconds
          console.log(`[MetaAPI] Network error on attempt ${attempt}/${retries}, retrying in ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }
        throw error;
      }
    }
    
    throw lastError;
  }
  
  // Test connection to MetaAPI servers
  async testConnection(): Promise<{ success: boolean; message: string }> {
    try {
      // Try to list accounts - this validates the token and connectivity
      await this.request(`${PROVISIONING_API}/users/current/accounts`);
      return { success: true, message: 'Connected to MetaAPI successfully' };
    } catch (error: any) {
      return { 
        success: false, 
        message: error.message || 'Failed to connect to MetaAPI'
      };
    }
  }

  // ==================== PROVISIONING API ====================
  // Used for account management (create, deploy, undeploy, delete)

  async createAccount(
    name: string, 
    login: string, 
    password: string, 
    server: string, 
    platform: string = 'mt5'
  ): Promise<MetaApiAccount> {
    const account = await this.request(`${PROVISIONING_API}/users/current/accounts`, {
      method: 'POST',
      body: JSON.stringify({
        name,
        type: 'cloud',
        login,
        password,
        server,
        platform,
        magic: Math.floor(Math.random() * 1000000),
        application: 'MetaApi',
        provisioningProfileId: undefined, // Use default provisioning profile
      }),
    });
    return account;
  }

  async getAccounts(): Promise<MetaApiAccount[]> {
    return this.request(`${PROVISIONING_API}/users/current/accounts`);
  }

  async getAccount(accountId: string): Promise<MetaApiAccount> {
    return this.request(`${PROVISIONING_API}/users/current/accounts/${accountId}`);
  }

  async deployAccount(accountId: string): Promise<void> {
    await this.request(`${PROVISIONING_API}/users/current/accounts/${accountId}/deploy`, {
      method: 'POST',
    });
  }

  async undeployAccount(accountId: string): Promise<void> {
    await this.request(`${PROVISIONING_API}/users/current/accounts/${accountId}/undeploy`, {
      method: 'POST',
    });
  }

  async deleteAccount(accountId: string): Promise<void> {
    await this.request(`${PROVISIONING_API}/users/current/accounts/${accountId}`, {
      method: 'DELETE',
    });
  }

  async waitAccountDeployed(accountId: string, timeoutMs: number = 120000): Promise<MetaApiAccount> {
    const startTime = Date.now();
    
    while (Date.now() - startTime < timeoutMs) {
      const account = await this.getAccount(accountId);
      
      if (account.state === 'DEPLOYED' && account.connectionStatus === 'CONNECTED') {
        return account;
      }
      
      if (account.state === 'DEPLOY_FAILED') {
        throw new Error('Account deployment failed');
      }
      
      // Wait 5 seconds before checking again
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
    
    throw new Error('Account deployment timeout');
  }

  async connectAccount(
    accountId: string, 
    login: string, 
    password: string, 
    server: string, 
    platform: string = 'mt5'
  ): Promise<{ metaApiAccountId: string; account: MetaApiAccount }> {
    try {
      // First check if account already exists with this login
      const accounts = await this.getAccounts();
      console.log(`Found ${accounts.length} existing MetaAPI accounts`);
      
      // Flexible matching - check login and partial server match
      let account = accounts.find((a: MetaApiAccount) => {
        const loginMatch = a.login === login;
        // Flexible server matching - check if either contains the other
        const serverNormalized = server.toLowerCase().replace(/[^a-z0-9]/g, '');
        const accountServerNormalized = (a.server || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const serverMatch = serverNormalized.includes(accountServerNormalized) || 
                           accountServerNormalized.includes(serverNormalized) ||
                           a.server === server;
        console.log(`Checking account: login=${a.login} (match: ${loginMatch}), server=${a.server} (match: ${serverMatch})`);
        return loginMatch && serverMatch;
      });

      // If no match by server, just match by login (in case server name differs)
      if (!account) {
        account = accounts.find((a: MetaApiAccount) => a.login === login);
        if (account) {
          console.log(`Found existing account by login only: ${account.login}, server: ${account.server}`);
        }
      }

      if (account) {
        console.log(`Using existing MetaAPI account for login ${login}`);
      } else {
        // Check if there's an existing account with different credentials
        // MetaAPI free tier doesn't allow creating/updating accounts via API
        if (accounts.length > 0) {
          const existingAccount = accounts[0];
          const existingLogin = existingAccount.login;
          const existingServer = existingAccount.server;
          
          // Provide helpful guidance for manual account switching
          throw new Error(
            `FREE_TIER_LIMIT: Your MetaAPI free tier only allows 1 account. ` +
            `Currently connected: Login ${existingLogin} on ${existingServer}. ` +
            `To switch to a different account, please visit https://app.metaapi.cloud, ` +
            `edit your existing account credentials there, then come back and reconnect.`
          );
        }
        
        // Try to create new account (will fail on free tier if limit reached)
        console.log(`Creating MetaAPI account for login ${login}...`);
        try {
          account = await this.createAccount(`MT5-${login}`, login, password, server, platform);
        } catch (createErr: any) {
          if (createErr.message?.includes('createAccount') || createErr.message?.includes('access')) {
            throw new Error(
              `FREE_TIER_LIMIT: MetaAPI free tier does not allow creating accounts via API. ` +
              `Please visit https://app.metaapi.cloud to create your trading account manually, ` +
              `then come back and connect using the same login credentials.`
            );
          }
          throw createErr;
        }
      }

      const metaApiAccountId = getAccountId(account);
      
      // Deploy the account if not already deployed
      if (account.state !== 'DEPLOYED') {
        console.log(`Deploying account ${metaApiAccountId}...`);
        await this.deployAccount(metaApiAccountId);
        
        // Wait for deployment to complete
        console.log('Waiting for account to connect...');
        account = await this.waitAccountDeployed(metaApiAccountId);
      } else {
        console.log(`Account already deployed and connected`);
      }

      const finalAccountId = getAccountId(account);
      console.log(`MetaAPI account connected with ID: ${finalAccountId}`);

      return {
        metaApiAccountId: finalAccountId,
        account
      };
    } catch (error: any) {
      console.error('MetaAPI connection error:', error);
      throw new Error(`Failed to connect MT5 account: ${error.message}`);
    }
  }

  async disconnectAccount(metaApiAccountId: string): Promise<void> {
    try {
      console.log(`Disconnecting MetaAPI account ${metaApiAccountId}...`);
      
      // First undeploy the account
      await this.undeployAccount(metaApiAccountId);
      
      // Then delete it from MetaAPI
      await this.deleteAccount(metaApiAccountId);
      
      console.log(`MetaAPI account ${metaApiAccountId} disconnected and removed`);
    } catch (error: any) {
      console.error('MetaAPI disconnect error:', error);
      throw new Error(`Failed to disconnect MT5 account: ${error.message}`);
    }
  }

  // ==================== CLIENT API ====================
  // Used for trading operations (get info, positions, execute trades)

  async getAccountInformation(accountId: string): Promise<AccountInfo> {
    const info = await this.request(
      `${CLIENT_API}/users/current/accounts/${accountId}/account-information`
    );
    return {
      balance: info.balance || 0,
      equity: info.equity || 0,
      margin: info.margin || 0,
      freeMargin: info.freeMargin || 0,
      leverage: info.leverage || 0,
      currency: info.currency || 'USD',
      broker: info.broker || '',
      server: info.server || '',
      platform: info.platform || 'mt5',
    };
  }

  async getOpenPositions(accountId: string): Promise<Position[]> {
    const positions = await this.request(
      `${CLIENT_API}/users/current/accounts/${accountId}/positions`
    );
    return positions.map((p: any) => ({
      id: p.id,
      symbol: p.symbol,
      type: p.type,
      volume: p.volume,
      openPrice: p.openPrice,
      currentPrice: p.currentPrice,
      profit: p.profit || p.unrealizedProfit || 0,
      swap: p.swap || 0,
      commission: p.commission || 0,
      stopLoss: p.stopLoss,
      takeProfit: p.takeProfit,
      openTime: p.time || p.openTime,
    }));
  }

  async getOrders(accountId: string) {
    return this.request(
      `${CLIENT_API}/users/current/accounts/${accountId}/orders`
    );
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
    
    const body: any = {
      actionType,
      symbol,
      volume,
    };

    if (stopLoss !== undefined) {
      body.stopLoss = stopLoss;
    }
    if (takeProfit !== undefined) {
      body.takeProfit = takeProfit;
    }
    
    const result = await this.request(
      `${CLIENT_API}/users/current/accounts/${accountId}/trade`, 
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );

    return {
      orderId: result.orderId || result.tradeResults?.[0]?.orderId || '',
      positionId: result.positionId || result.tradeResults?.[0]?.positionId || '',
      price: result.price || result.tradeResults?.[0]?.price || 0,
      stringCode: result.stringCode || 'TRADE_RETCODE_DONE',
    };
  }

  async modifyPosition(
    accountId: string, 
    positionId: string, 
    stopLoss?: number, 
    takeProfit?: number
  ): Promise<void> {
    const body: any = {};
    if (stopLoss !== undefined) body.stopLoss = stopLoss;
    if (takeProfit !== undefined) body.takeProfit = takeProfit;

    await this.request(
      `${CLIENT_API}/users/current/accounts/${accountId}/trade`,
      {
        method: 'POST',
        body: JSON.stringify({
          actionType: 'POSITION_MODIFY',
          positionId,
          ...body,
        }),
      }
    );
  }

  async closePosition(accountId: string, positionId: string): Promise<void> {
    await this.request(
      `${CLIENT_API}/users/current/accounts/${accountId}/trade`,
      {
        method: 'POST',
        body: JSON.stringify({
          actionType: 'POSITION_CLOSE_ID',
          positionId,
        }),
      }
    );
  }

  async closePositionPartially(
    accountId: string, 
    positionId: string, 
    volume: number
  ): Promise<void> {
    await this.request(
      `${CLIENT_API}/users/current/accounts/${accountId}/trade`,
      {
        method: 'POST',
        body: JSON.stringify({
          actionType: 'POSITION_CLOSE_ID',
          positionId,
          volume,
        }),
      }
    );
  }

  // ==================== MARKET DATA ====================

  async getSymbolPrice(accountId: string, symbol: string): Promise<SymbolPrice> {
    const price = await this.request(
      `${CLIENT_API}/users/current/accounts/${accountId}/symbols/${symbol}/current-price`
    );
    return {
      symbol: price.symbol || symbol,
      bid: price.bid,
      ask: price.ask,
      profitTickValue: price.profitTickValue || 0,
      lossTickValue: price.lossTickValue || 0,
      time: price.time || new Date().toISOString(),
    };
  }

  async getSymbolSpecification(accountId: string, symbol: string) {
    return this.request(
      `${CLIENT_API}/users/current/accounts/${accountId}/symbols/${symbol}/specification`
    );
  }

  async getSymbols(accountId: string): Promise<string[]> {
    const result = await this.request(
      `${CLIENT_API}/users/current/accounts/${accountId}/symbols`
    );
    return result.symbols || result;
  }

  async getCandles(
    accountId: string, 
    symbol: string, 
    timeframe: string, 
    startTime?: Date, 
    limit: number = 100
  ): Promise<CandleData[]> {
    const params = new URLSearchParams();
    
    if (startTime) {
      params.append('startTime', startTime.toISOString());
    }
    if (limit) {
      params.append('limit', limit.toString());
    }

    const queryString = params.toString() ? `?${params}` : '';
    
    return this.request(
      `${MARKET_DATA_API}/users/current/accounts/${accountId}/historical-market-data/symbols/${symbol}/timeframes/${timeframe}/candles${queryString}`
    );
  }

  async getTicks(
    accountId: string, 
    symbol: string, 
    startTime?: Date, 
    limit: number = 1000
  ) {
    const params = new URLSearchParams();
    
    if (startTime) {
      params.append('startTime', startTime.toISOString());
    }
    if (limit) {
      params.append('limit', limit.toString());
    }

    const queryString = params.toString() ? `?${params}` : '';
    
    return this.request(
      `${MARKET_DATA_API}/users/current/accounts/${accountId}/historical-market-data/symbols/${symbol}/ticks${queryString}`
    );
  }

  // ==================== COPYFACTORY API ====================
  // For copy trading functionality

  async getStrategies() {
    return this.request(`${COPYFACTORY_API}/users/current/configuration/strategies`);
  }

  async getProviders() {
    return this.request(`${COPYFACTORY_API}/users/current/configuration/providers`);
  }

  async subscribeToStrategy(
    strategyId: string, 
    subscriberAccountId: string, 
    copyRatio: number = 1
  ) {
    return this.request(`${COPYFACTORY_API}/users/current/configuration/subscribers`, {
      method: 'PUT',
      body: JSON.stringify({
        name: `Subscriber-${subscriberAccountId}`,
        subscriptions: [{
          strategyId,
          multiplier: copyRatio,
        }],
      }),
    });
  }
}

// Service instances cache (keyed by token or token ID)
const serviceCache = new Map<string, MetaApiService>();

// Default singleton instance (using env token)
let defaultMetaApiService: MetaApiService | null = null;

export function getMetaApiService(): MetaApiService {
  if (!defaultMetaApiService) {
    const token = process.env.METAAPI_TOKEN;
    if (!token) {
      throw new Error('METAAPI_TOKEN environment variable is required');
    }
    defaultMetaApiService = new MetaApiService(token);
  }
  return defaultMetaApiService;
}

// Get or create a MetaApiService for a specific token value
export function getMetaApiServiceWithToken(token: string): MetaApiService {
  // Use first 8 chars of token as cache key for security
  const cacheKey = token.substring(0, 8);
  
  let service = serviceCache.get(cacheKey);
  if (!service) {
    service = new MetaApiService(token);
    serviceCache.set(cacheKey, service);
  }
  return service;
}

// Clear all cached services (useful for token changes)
export function clearServiceCache(): void {
  serviceCache.clear();
}

export function hasMetaApiToken(): boolean {
  return !!process.env.METAAPI_TOKEN;
}

// Reset service (useful for testing or token changes)
export function resetMetaApiService(): void {
  defaultMetaApiService = null;
  clearServiceCache();
}
