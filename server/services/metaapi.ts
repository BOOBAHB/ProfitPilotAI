import MetaApi from 'metaapi.cloud-sdk';

export class MetaApiService {
  private api: any;
  private token: string;

  constructor(token: string) {
    this.token = token;
    this.api = new MetaApi(token);
  }

  async connectAccount(accountId: string, login: string, password: string, server: string, platform: string = 'mt5') {
    try {
      // Create or get existing account
      const accounts = await this.api.metatraderAccountApi.getAccounts();
      let account = accounts.find((a: any) => a.login === login && a.server === server);

      if (!account) {
        account = await this.api.metatraderAccountApi.createAccount({
          name: `MT5-${login}`,
          type: 'cloud',
          login,
          password,
          server,
          platform,
          magic: 123456,
          application: 'MetaApi',
          connectionStatus: 'CONNECTED'
        });
      }

      await account.deploy();
      await account.waitConnected();

      return {
        metaApiAccountId: account.id,
        account
      };
    } catch (error: any) {
      console.error('MetaAPI connection error:', error);
      throw new Error(`Failed to connect MT5 account: ${error.message}`);
    }
  }

  async getAccountInformation(accountId: string) {
    try {
      const account = await this.api.metatraderAccountApi.getAccount(accountId);
      const connection = account.getRPCConnection();
      await connection.connect();
      await connection.waitSynchronized();

      const accountInfo = await connection.getAccountInformation();
      return accountInfo;
    } catch (error: any) {
      throw new Error(`Failed to get account info: ${error.message}`);
    }
  }

  async getOpenPositions(accountId: string) {
    try {
      const account = await this.api.metatraderAccountApi.getAccount(accountId);
      const connection = account.getRPCConnection();
      await connection.connect();
      await connection.waitSynchronized();

      const positions = await connection.getPositions();
      return positions;
    } catch (error: any) {
      throw new Error(`Failed to get positions: ${error.message}`);
    }
  }

  async executeTrade(accountId: string, symbol: string, type: 'BUY' | 'SELL', volume: number, stopLoss?: number, takeProfit?: number) {
    try {
      const account = await this.api.metatraderAccountApi.getAccount(accountId);
      const connection = account.getRPCConnection();
      await connection.connect();
      await connection.waitSynchronized();

      const actionType = type === 'BUY' ? 'ORDER_TYPE_BUY' : 'ORDER_TYPE_SELL';
      
      const result = await connection.createMarketBuyOrder(symbol, volume, stopLoss, takeProfit);
      return result;
    } catch (error: any) {
      throw new Error(`Failed to execute trade: ${error.message}`);
    }
  }

  async closePosition(accountId: string, positionId: string) {
    try {
      const account = await this.api.metatraderAccountApi.getAccount(accountId);
      const connection = account.getRPCConnection();
      await connection.connect();
      await connection.waitSynchronized();

      const result = await connection.closePosition(positionId);
      return result;
    } catch (error: any) {
      throw new Error(`Failed to close position: ${error.message}`);
    }
  }

  async subscribeToMarketData(accountId: string, symbol: string, callback: (tick: any) => void) {
    try {
      const account = await this.api.metatraderAccountApi.getAccount(accountId);
      const connection = account.getStreamingConnection();
      await connection.connect();
      await connection.waitSynchronized();

      await connection.subscribeToMarketData(symbol);

      connection.addSynchronizationListener({
        onSymbolPriceUpdated: (instanceIndex: number, price: any) => {
          if (price.symbol === symbol) {
            callback(price);
          }
        }
      });

      return connection;
    } catch (error: any) {
      throw new Error(`Failed to subscribe to market data: ${error.message}`);
    }
  }

  async getCandles(accountId: string, symbol: string, timeframe: string, startTime?: Date, limit: number = 100) {
    try {
      const account = await this.api.metatraderAccountApi.getAccount(accountId);
      const connection = account.getRPCConnection();
      await connection.connect();
      await connection.waitSynchronized();

      const candles = await connection.getCandles(symbol, timeframe, startTime, limit);
      return candles;
    } catch (error: any) {
      throw new Error(`Failed to get candles: ${error.message}`);
    }
  }
}

// Singleton instance - will be initialized with API token from env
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
