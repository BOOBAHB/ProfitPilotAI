const API_BASE = '/api';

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

  getAccountInfo: (accountId: string) =>
    request<any>(`/mt5/account-info/${accountId}`),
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
