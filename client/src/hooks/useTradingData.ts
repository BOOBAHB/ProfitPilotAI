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

export function useTradingData() {
  const [prices, setPrices] = useState<Map<string, PriceData>>(new Map());
  const [patterns, setPatterns] = useState<PatternData[]>([]);
  const [signals, setSignals] = useState<SignalData[]>([]);
  const [tradeExecuted, setTradeExecuted] = useState<TradeExecutedData | null>(null);
  const [tradeClosed, setTradeClosed] = useState<TradeClosedData | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [hasReceivedData, setHasReceivedData] = useState(false);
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
        case 'CRYPTO_PRICE_UPDATE':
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
    tradeExecuted,
    clearTradeExecuted,
    tradeClosed,
    clearTradeClosed,
    isConnected,
    hasReceivedData,
    getPrice,
  };
}
