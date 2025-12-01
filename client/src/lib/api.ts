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

// AI Signal Scanner API
export interface AISignal {
  id: string;
  symbol: string;
  action: 'BUY' | 'SELL';
  confidence: number;
  confluenceScore: number;
  pattern: string;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  adaptiveTP: number;
  adaptiveSL: number;
  probability: number;
  riskRewardRatio: number;
  reason: string;
  timestamp: string;
  executed?: boolean;
}

export interface AIScannerStatus {
  isRunning: boolean;
  autoExecute: boolean;
  xauusdScalpingMode: boolean;
  dailyTradeCount: number;
  maxDailyTrades: number;
  activeSignals: number;
  totalSignals: number;
  lastScanTime: string | null;
}

export const aiScannerApi = {
  getStatus: () => request<AIScannerStatus>('/ai-scanner/status'),
  
  start: (config: {
    metaApiAccountId?: string;
    dbAccountId?: string;
    autoExecute?: boolean;
    maxDailyTrades?: number;
  }) => request<{ success: boolean; message: string; status: AIScannerStatus }>('/ai-scanner/start', {
    method: 'POST',
    body: JSON.stringify(config),
  }),
  
  stop: () => request<{ success: boolean; message: string; status: AIScannerStatus }>('/ai-scanner/stop', {
    method: 'POST',
  }),
  
  getSignals: () => request<AISignal[]>('/ai-scanner/signals'),
  
  getScanResults: () => request<Record<string, {
    symbol: string;
    scannedAt: string;
    signals: AISignal[];
    patterns: string[];
    marketContext: {
      trend: string;
      volatility: string;
      regime: string;
    };
  }>>('/ai-scanner/scan-results'),
  
  configure: (config: {
    metaApiAccountId?: string;
    autoExecute?: boolean;
    maxDailyTrades?: number;
    accountBalance?: number;
  }) => request<{ success: boolean; message: string; status: AIScannerStatus }>('/ai-scanner/configure', {
    method: 'POST',
    body: JSON.stringify(config),
  }),
};

// Trade Journal API
export interface JournalEntry {
  id: string;
  mt5AccountId: string;
  positionId: string;
  symbol: string;
  tradeType: string;
  volume: string;
  entryPrice: string;
  exitPrice: string | null;
  stopLoss: string | null;
  takeProfit: string | null;
  profit: string | null;
  pips: string | null;
  holdingTimeMinutes: number | null;
  category: string | null;
  setupType: string | null;
  marketCondition: string | null;
  tradingSession: string | null;
  riskRewardRatio: string | null;
  riskPercent: string | null;
  confidenceScore: string | null;
  gradeScore: string | null;
  aiCategory: string | null;
  aiStrengths: string | null;
  aiWeaknesses: string | null;
  aiSuggestion: string | null;
  aiSentiment: string | null;
  userNotes: string | null;
  tags: string | null;
  entryTime: string;
  exitTime: string | null;
  analyzedAt: string | null;
  createdAt: string;
}

export interface JournalStats {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  totalProfit: number;
  avgProfit: number;
  avgHoldingTime: number;
  bestTrade: number;
  worstTrade: number;
  avgRiskReward: number;
  profitFactor: number;
  byCategory: Record<string, { count: number; winRate: number; profit: number }>;
  bySymbol: Record<string, { count: number; winRate: number; profit: number }>;
  bySession: Record<string, { count: number; winRate: number; profit: number }>;
}

export interface JournalInsights {
  bestPerformers: { key: string; type: string; winRate: number; profit: number }[];
  needsImprovement: { key: string; type: string; winRate: number; suggestion: string }[];
}

export interface AIImprovementReport {
  overallScore: number;
  overallGrade: string;
  tradingStyle: string;
  behavioralPatterns: Array<{
    pattern: string;
    type: 'strength' | 'weakness' | 'neutral';
    description: string;
    suggestion?: string;
  }>;
  topImprovements: Array<{
    area: string;
    priority: 'high' | 'medium' | 'low';
    currentValue: string;
    targetValue: string;
    actionSteps: string[];
  }>;
  weeklyGoals: string[];
  riskProfile: {
    type: string;
    assessment: string;
    recommendation: string;
  };
  tradingPatternAnalysis: {
    mostProfitableTime: string;
    leastProfitableTime: string;
    bestSymbols: string[];
    avoidSymbols: string[];
    optimalHoldTime: string;
  };
}

export const journalApi = {
  getEntries: (mt5AccountId: string, limit?: number, category?: string) => {
    const params = new URLSearchParams();
    if (limit) params.append('limit', limit.toString());
    if (category) params.append('category', category);
    const query = params.toString() ? `?${params.toString()}` : '';
    return request<JournalEntry[]>(`/journal/${mt5AccountId}${query}`);
  },
  
  getStats: (mt5AccountId: string, days?: number) => {
    const query = days ? `?days=${days}` : '';
    return request<JournalStats>(`/journal/${mt5AccountId}/stats${query}`);
  },
  
  getInsights: (mt5AccountId: string) => 
    request<JournalInsights>(`/journal/${mt5AccountId}/insights`),
  
  getAIReport: (mt5AccountId: string) =>
    request<AIImprovementReport>(`/journal/${mt5AccountId}/ai-report`),
  
  getEntry: (entryId: string) => 
    request<JournalEntry>(`/journal/entry/${entryId}`),
  
  updateEntry: (entryId: string, data: { userNotes?: string; tags?: string }) => 
    request<JournalEntry>(`/journal/entry/${entryId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
};
