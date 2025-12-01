import { useState, useEffect, useCallback, useRef } from 'react';
import { tradingWS, WebSocketMessage } from '@/lib/websocket';

export interface PriceData {
  symbol: string;
  bid: number;
  ask: number;
  time: string;
  source?: 'metaapi' | 'binance' | 'coincap' | 'kraken';
}

export interface PatternData {
  symbol: string;
  pattern: string;
  type: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  confidence: number;
  time: Date;
}

export interface SignalData {
  symbol: string;
  action: 'BUY' | 'SELL';
  confidence: number;
  pattern: string;
  time: Date;
}

export interface TradeExecutedData {
  trade: {
    id: string;
    symbol: string;
    type: string;
    volume: string;
    openPrice: string;
  };
  time: Date;
}

export interface TradeClosedData {
  trade: {
    symbol: string;
    type: string;
    volume: number;
    closePrice: number;
    profit: number;
  };
  time: Date;
}

export interface PositionData {
  id: string;
  symbol: string;
  type: string;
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

export interface AccountData {
  balance: number;
  equity: number;
  margin: number;
  freeMargin: number;
  profit: number;
}

export interface AISignalData {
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
  timestamp: Date;
}

export function useTradingData() {
  const [prices, setPrices] = useState<Map<string, PriceData>>(new Map());
  const [patterns, setPatterns] = useState<PatternData[]>([]);
  const [signals, setSignals] = useState<SignalData[]>([]);
  const [aiSignals, setAiSignals] = useState<AISignalData[]>([]);
  const [positions, setPositions] = useState<PositionData[]>([]);
  const [accountInfo, setAccountInfo] = useState<AccountData | null>(null);
  const [tradeExecuted, setTradeExecuted] = useState<TradeExecutedData | null>(null);
  const [tradeClosed, setTradeClosed] = useState<TradeClosedData | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [hasReceivedData, setHasReceivedData] = useState(false);
  const [lastUpdateTime, setLastUpdateTime] = useState<Date | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    tradingWS.connect();

    const unsubscribeConnection = tradingWS.onConnectionChange((connected) => {
      if (mountedRef.current) {
        setIsConnected(connected);
      }
    });

    const unsubscribe = tradingWS.subscribe((message: WebSocketMessage) => {
      if (!mountedRef.current) return;
      
      setHasReceivedData(true);
      
      switch (message.type) {
        case 'PRICE_UPDATE':
          setPrices(prev => {
            const newPrices = new Map(prev);
            newPrices.set(message.symbol, {
              symbol: message.symbol,
              bid: message.bid,
              ask: message.ask,
              time: message.time,
              source: message.source || 'metaapi',
            });
            return newPrices;
          });
          break;

        case 'PATTERN_DETECTED':
          setPatterns(prev => [{
            symbol: message.symbol,
            pattern: message.pattern,
            type: message.patternType,
            confidence: message.confidence,
            time: new Date(),
          }, ...prev.slice(0, 19)]);
          break;

        case 'TRADE_SIGNAL':
          setSignals(prev => [{
            symbol: message.symbol,
            action: message.action,
            confidence: message.confidence,
            pattern: message.pattern,
            time: new Date(),
          }, ...prev.slice(0, 19)]);
          break;

        case 'TRADE_EXECUTED':
          setTradeExecuted({
            trade: message.trade,
            time: new Date(),
          });
          break;

        case 'TRADE_CLOSED':
          setTradeClosed({
            trade: message.trade,
            time: new Date(),
          });
          break;

        case 'POSITIONS_UPDATE':
          // Real-time position updates from MetaAPI WebSocket
          if (message.positions) {
            setPositions(message.positions);
            setLastUpdateTime(new Date());
          }
          break;

        case 'ACCOUNT_UPDATE':
          // Real-time account info updates
          setAccountInfo({
            balance: message.balance || 0,
            equity: message.equity || 0,
            margin: message.margin || 0,
            freeMargin: message.freeMargin || 0,
            profit: message.profit || 0,
          });
          setLastUpdateTime(new Date());
          break;

        case 'AI_SIGNAL':
          // Real-time AI trading signals
          if (message.signal) {
            const signalData: AISignalData = {
              id: message.signal.id,
              symbol: message.signal.symbol,
              action: message.signal.action,
              confidence: message.signal.confidence,
              confluenceScore: message.signal.confluenceScore,
              pattern: message.signal.pattern,
              grade: message.signal.grade as 'A' | 'B' | 'C' | 'D' | 'F',
              adaptiveTP: message.signal.adaptiveTP,
              adaptiveSL: message.signal.adaptiveSL,
              probability: message.signal.probability,
              riskRewardRatio: message.signal.riskRewardRatio,
              reason: message.signal.reason,
              timestamp: new Date(message.signal.timestamp),
            };
            setAiSignals(prev => [signalData, ...prev.slice(0, 49)]); // Keep last 50 signals
          }
          break;

        case 'POSITION_CLOSED':
          // Remove closed position from list
          if (message.positionId) {
            setPositions(prev => prev.filter(p => p.id !== message.positionId));
          }
          break;
      }
    });

    return () => {
      mountedRef.current = false;
      unsubscribeConnection();
      unsubscribe();
    };
  }, []);

  const getPrice = useCallback((symbol: string) => prices.get(symbol), [prices]);
  
  const clearTradeExecuted = useCallback(() => setTradeExecuted(null), []);
  const clearTradeClosed = useCallback(() => setTradeClosed(null), []);

  return {
    prices: Array.from(prices.values()),
    patterns,
    signals,
    aiSignals,
    positions,
    accountInfo,
    tradeExecuted,
    clearTradeExecuted,
    tradeClosed,
    clearTradeClosed,
    isConnected,
    hasReceivedData,
    lastUpdateTime,
    getPrice,
  };
}
