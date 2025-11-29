const API_BASE = '/api';

export interface ApiMeta {
  isStale?: boolean;
  lastUpdatedAt?: number;
  rateLimited?: boolean;
}

export interface ApiResponseWithMeta<T> {
  data: T;
  _meta?: ApiMeta;
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    if (response.status === 429 && error.rateLimited) {
      throw new Error('RATE_LIMITED');
    }
    throw new Error(error.error || `Request failed: ${response.status}`);
  }

  return response.json();
}

// MT5 API
export const mt5Api = {
  getStatus: () => request<{ configured: boolean; message: string }>('/mt5/status'),
  
  connect: (data: {
    userId: string;
    accountId: string;
    broker: string;
    login: string;
    password: string;
    server: string;
  }) => request<{ success: boolean; accountId: string; metaApiAccountId: string }>('/mt5/connect', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  getAccounts: (userId: string) => 
    request<any[]>(`/mt5/accounts?userId=${userId}`),

  disconnect: (accountId: string) =>
    request<{ success: boolean; message: string }>(`/mt5/disconnect/${accountId}`, {
      method: 'DELETE',
    }),

  getAccountInfo: (accountId: string) =>
    request<any>(`/mt5/account-info/${accountId}`),

  // Live MetaAPI endpoints
  getLiveAccountInfo: (metaApiAccountId: string) =>
    request<{
      balance: number;
      equity: number;
      margin: number;
      freeMargin: number;
      leverage: number;
      currency: string;
      broker: string;
      server: string;
      platform: string;
      _meta?: ApiMeta;
    }>(`/mt5/live-account-info/${metaApiAccountId}`),

  getPositions: (metaApiAccountId: string) =>
    request<{
      positions: Array<{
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
      }>;
      _meta?: ApiMeta;
    }>(`/mt5/positions/${metaApiAccountId}`),

  getSymbolPrice: (metaApiAccountId: string, symbol: string) =>
    request<{
      symbol: string;
      bid: number;
      ask: number;
      time: string;
    }>(`/mt5/price/${metaApiAccountId}/${symbol}`),

  getCandles: (metaApiAccountId: string, symbol: string, timeframe: string, limit: number = 100) =>
    request<Array<{
      time: string;
      open: number;
      high: number;
      low: number;
      close: number;
      tickVolume: number;
    }>>(`/mt5/candles/${metaApiAccountId}/${symbol}/${timeframe}?limit=${limit}`),

  closePosition: (metaApiAccountId: string, positionId: string) =>
    request<{ success: boolean }>('/mt5/close-position', {
      method: 'POST',
      body: JSON.stringify({ metaApiAccountId, positionId }),
    }),

  getRiskAnalysis: (metaApiAccountId: string, symbol: string, riskPercent: number = 1, rewardRatio: number = 2) =>
    request<{
      symbol: string;
      atr: number;
      atrPercentage: number;
      volatility: 'HIGH' | 'MEDIUM' | 'LOW';
      riskPercent: number;
      rewardRatio: number;
      stopLossDistance: number;
      takeProfitDistance: number;
      stopLossPips: number;
      takeProfitPips: number;
      currentPrice: number;
      recommendedSL: { buy: number; sell: number };
      recommendedTP: { buy: number; sell: number };
    }>(`/mt5/risk-analysis/${metaApiAccountId}/${symbol}?riskPercent=${riskPercent}&rewardRatio=${rewardRatio}`),
};

// Trade API
export const tradeApi = {
  execute: (data: {
    mt5AccountId: string;
    symbol: string;
    type: 'BUY' | 'SELL';
    volume: number;
    stopLoss?: number;
    takeProfit?: number;
  }) => request<{ success: boolean; trade: any; result: any }>('/trades/execute', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  getByAccount: (mt5AccountId: string) =>
    request<any[]>(`/trades/${mt5AccountId}`),

  getOpenTrades: (mt5AccountId: string) =>
    request<any[]>(`/trades/${mt5AccountId}/open`),

  close: (tradeId: string) =>
    request<{ success: boolean }>(`/trades/${tradeId}/close`, {
      method: 'POST',
    }),
};

// Pattern API
export const patternApi = {
  getRecent: (mt5AccountId: string) =>
    request<any[]>(`/patterns/${mt5AccountId}`),
};

// Signal API
export const signalApi = {
  getRecent: () => request<any[]>('/signals'),
};

// Risk Management API
export const riskApi = {
  getDailyLoss: (mt5AccountId: string) =>
    request<{
      date: string;
      currentLoss: number;
      maxLoss: number;
      isLocked: boolean;
      lossPercent: number;
      remainingLoss: number;
    }>(`/risk/daily-loss/${mt5AccountId}`),

  recordLoss: (mt5AccountId: string, lossAmount: number) =>
    request<{ success: boolean; totalLoss: number; tradeCount: number }>('/risk/record-loss', {
      method: 'POST',
      body: JSON.stringify({ mt5AccountId, lossAmount }),
    }),

  canTrade: (mt5AccountId: string) =>
    request<{
      canTrade: boolean;
      reason: string;
      currentLoss: number;
      maxLoss: number;
      remainingCapacity: number;
    }>(`/risk/can-trade/${mt5AccountId}`),

  getDailyProfit: (mt5AccountId: string) =>
    request<{
      date: string;
      totalProfit: number;
      totalLoss: number;
      netPnL: number;
      winningTrades: number;
      losingTrades: number;
      winRate: number;
    }>(`/risk/daily-profit/${mt5AccountId}`),

  recordProfit: (mt5AccountId: string, profitAmount: number, isWin: boolean) =>
    request<{ success: boolean; totalProfit: number; winningTrades: number; losingTrades: number; netPnL: number }>('/risk/record-profit', {
      method: 'POST',
      body: JSON.stringify({ mt5AccountId, profitAmount, isWin }),
    }),
};

// Withdrawal API
export const withdrawalApi = {
  requestWithdrawal: (data: {
    mt5AccountId: string;
    amount: number;
    recipientEmail: string;
    recipientName: string;
    notes?: string;
  }) => request<{ success: boolean; withdrawal: any; message: string }>('/withdrawals/request', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  getWithdrawals: (mt5AccountId: string) =>
    request<Array<{
      id: string;
      mt5AccountId: string;
      amount: string;
      recipientEmail: string;
      recipientName: string;
      status: string;
      notes: string | null;
      rejectionReason: string | null;
      requestedAt: string;
      processedAt: string | null;
    }>>(`/withdrawals/${mt5AccountId}`),

  getWithdrawalStatus: (withdrawalId: string) =>
    request<{
      id: string;
      amount: string;
      recipientEmail: string;
      recipientName: string;
      status: string;
      notes: string | null;
      rejectionReason: string | null;
      requestedAt: string;
      processedAt: string | null;
    }>(`/withdrawals/status/${withdrawalId}`),
};

// Kraken Trading API
export const krakenApi = {
  getStatus: () => 
    request<{
      configured: boolean;
      connected: boolean;
      supportedSymbols: string[];
    }>('/kraken/status'),

  connect: (data: {
    userId: string;
    nickname?: string;
    apiKey: string;
    apiSecret: string;
  }) => request<{ success: boolean; accountId: string; balance: number; balances: Record<string, number> }>('/kraken/connect', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  getAccounts: (userId: string) =>
    request<any[]>(`/kraken/accounts?userId=${userId}`),

  disconnect: (accountId: string) =>
    request<{ success: boolean; message: string }>(`/kraken/disconnect/${accountId}`, {
      method: 'DELETE',
    }),

  getBalance: (accountId: string) =>
    request<{ balances: Record<string, number>; totalUSD: number }>(`/kraken/balance/${accountId}`),

  getOrders: (accountId: string) =>
    request<Array<{
      id: string;
      symbol: string;
      type: 'buy' | 'sell';
      volume: number;
      price: number;
      status: string;
    }>>(`/kraken/orders/${accountId}`),

  getTrades: (accountId: string, limit?: number) =>
    request<Array<{
      id: string;
      symbol: string;
      type: 'buy' | 'sell';
      volume: number;
      price: number;
      cost: number;
      fee: number;
      time: string;
    }>>(`/kraken/trades/${accountId}${limit ? `?limit=${limit}` : ''}`),

  executeTrade: (data: {
    krakenAccountId: string;
    symbol: string;
    type: 'BUY' | 'SELL';
    volume: number;
    orderType?: 'market' | 'limit' | 'stop-loss' | 'take-profit';
    price?: number;
    stopLoss?: number;
    takeProfit?: number;
  }) => request<{ success: boolean; trade: any; result: any }>('/kraken/trade', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  cancelOrder: (krakenAccountId: string, orderId: string) =>
    request<{ success: boolean; count: number }>('/kraken/cancel-order', {
      method: 'POST',
      body: JSON.stringify({ krakenAccountId, orderId }),
    }),
};

// Exchange Router API
export const exchangeApi = {
  getStatus: () =>
    request<{
      marketSession: { name: string; isOpen: boolean };
      forexOpen: boolean;
      krakenAvailable: boolean;
      metaApiAvailable: boolean;
      preferredExchange: 'metaapi' | 'kraken';
      autoRouting: boolean;
    }>('/exchange/status'),

  routeSymbol: (symbol: string) =>
    request<{
      exchange: 'metaapi' | 'kraken';
      reason: string;
      fallbackExchange?: 'metaapi' | 'kraken';
      isFallback: boolean;
    }>(`/exchange/route/${symbol}`),

  getRoutingTable: (symbols: string[]) =>
    request<Array<{
      symbol: string;
      decision: {
        exchange: 'metaapi' | 'kraken';
        reason: string;
        isFallback: boolean;
      };
    }>>('/exchange/routing-table', {
      method: 'POST',
      body: JSON.stringify({ symbols }),
    }),

  setPreference: (exchange?: 'metaapi' | 'kraken', autoRouting?: boolean) =>
    request<{
      marketSession: { name: string; isOpen: boolean };
      forexOpen: boolean;
      krakenAvailable: boolean;
      metaApiAvailable: boolean;
      preferredExchange: 'metaapi' | 'kraken';
      autoRouting: boolean;
    }>('/exchange/preference', {
      method: 'POST',
      body: JSON.stringify({ exchange, autoRouting }),
    }),
};
