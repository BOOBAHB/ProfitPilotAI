import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { tradingWS, WebSocketMessage, Position, AccountInfo, AIScannerStatus } from '@/lib/websocket';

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

export interface LivePosition extends Position {
  liveProfit: number;
  liveProfitPercent: number;
  pipsGain: number;
}

export function useTradingData() {
  const [prices, setPrices] = useState<Map<string, PriceData>>(new Map());
  const [patterns, setPatterns] = useState<PatternData[]>([]);
  const [signals, setSignals] = useState<SignalData[]>([]);
  const [tradeExecuted, setTradeExecuted] = useState<TradeExecutedData | null>(null);
  const [tradeClosed, setTradeClosed] = useState<TradeClosedData | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [hasReceivedData, setHasReceivedData] = useState(false);
  
  const [rawPositions, setRawPositions] = useState<Position[]>([]);
  const [accountInfo, setAccountInfo] = useState<AccountInfo | null>(null);
  const [aiStatus, setAiStatus] = useState<AIScannerStatus | null>(null);
  const [lastPositionUpdate, setLastPositionUpdate] = useState<number>(0);
  const [lastAccountUpdate, setLastAccountUpdate] = useState<number>(0);
  const [priceUpdateCount, setPriceUpdateCount] = useState<number>(0);
  
  const mountedRef = useRef(true);
  const pricesRef = useRef<Map<string, PriceData>>(new Map());

  const livePositions = useMemo((): LivePosition[] => {
    return rawPositions.map(pos => {
      const priceData = pricesRef.current.get(pos.symbol);
      
      let currentPrice = pos.currentPrice;
      if (priceData) {
        currentPrice = pos.type.includes('BUY') ? priceData.bid : priceData.ask;
      }
      
      const isGold = pos.symbol.includes('XAU');
      const isSilver = pos.symbol.includes('XAG');
      const isJPY = pos.symbol.includes('JPY');
      
      const pipMultiplier = isGold ? 1 : isSilver ? 1 : isJPY ? 100 : 10000;
      const pipValue = isGold ? 10 : isSilver ? 50 : isJPY ? 0.0093 : 10;
      
      let priceDiff: number;
      if (pos.type.includes('BUY')) {
        priceDiff = currentPrice - pos.openPrice;
      } else {
        priceDiff = pos.openPrice - currentPrice;
      }
      
      const pipsGain = priceDiff * pipMultiplier;
      const liveProfit = pipsGain * pipValue * pos.volume;
      const liveProfitPercent = (liveProfit / (pos.openPrice * pos.volume * 100000)) * 100;
      
      return {
        ...pos,
        currentPrice,
        profit: Math.round(liveProfit * 100) / 100,
        liveProfit: Math.round(liveProfit * 100) / 100,
        liveProfitPercent: Math.round(liveProfitPercent * 100) / 100,
        pipsGain: Math.round(pipsGain * 10) / 10,
      };
    });
  }, [rawPositions, priceUpdateCount]);

  const totalProfit = useMemo(() => {
    return livePositions.reduce((sum, pos) => sum + pos.liveProfit, 0);
  }, [livePositions]);

  const liveEquity = useMemo(() => {
    if (!accountInfo) return 0;
    return accountInfo.balance + totalProfit;
  }, [accountInfo, totalProfit]);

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
          pricesRef.current.set(message.symbol, {
            symbol: message.symbol,
            bid: message.bid,
            ask: message.ask,
            time: message.time,
            source: message.source || 'metaapi',
          });
          setPrices(new Map(pricesRef.current));
          setPriceUpdateCount(prev => prev + 1);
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
          setRawPositions(message.positions);
          setLastPositionUpdate(Date.now());
          break;

        case 'ACCOUNT_UPDATE':
          setAccountInfo(message.account);
          setLastAccountUpdate(Date.now());
          break;

        case 'AI_STATUS_UPDATE':
          setAiStatus(message.status);
          break;
      }
    });

    return () => {
      mountedRef.current = false;
      unsubscribeConnection();
      unsubscribe();
    };
  }, []);

  const getPrice = useCallback((symbol: string) => pricesRef.current.get(symbol), []);
  
  const clearTradeExecuted = useCallback(() => setTradeExecuted(null), []);
  const clearTradeClosed = useCallback(() => setTradeClosed(null), []);

  return {
    prices: Array.from(prices.values()),
    pricesMap: prices,
    patterns,
    signals,
    tradeExecuted,
    clearTradeExecuted,
    tradeClosed,
    clearTradeClosed,
    isConnected,
    hasReceivedData,
    getPrice,
    
    positions: livePositions,
    rawPositions,
    accountInfo,
    aiStatus,
    totalProfit,
    liveEquity,
    lastPositionUpdate,
    lastAccountUpdate,
    priceUpdateCount,
  };
}
