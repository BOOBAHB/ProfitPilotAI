import { createContext, useContext, useState, useCallback, ReactNode } from 'react';

export type MarketType = 'forex' | 'crypto';

interface ForexAccount {
  metaApiAccountId: string;
  mt5AccountId: string;
}

interface CryptoAccount {
  krakenAccountId: string;
  nickname: string;
}

interface MarketContextValue {
  selectedMarket: MarketType;
  setSelectedMarket: (market: MarketType) => void;
  
  forexSymbol: string;
  setForexSymbol: (symbol: string) => void;
  
  cryptoSymbol: string;
  setCryptoSymbol: (symbol: string) => void;
  
  forexAccount: ForexAccount | null;
  setForexAccount: (account: ForexAccount | null) => void;
  
  cryptoAccount: CryptoAccount | null;
  setCryptoAccount: (account: CryptoAccount | null) => void;
  
  forexAiEnabled: boolean;
  setForexAiEnabled: (enabled: boolean) => void;
  
  cryptoAiEnabled: boolean;
  setCryptoAiEnabled: (enabled: boolean) => void;
}

const MarketContext = createContext<MarketContextValue | null>(null);

export const FOREX_SYMBOLS = [
  { value: 'EURUSD', label: 'EUR/USD', category: 'Major' },
  { value: 'GBPUSD', label: 'GBP/USD', category: 'Major' },
  { value: 'USDJPY', label: 'USD/JPY', category: 'Major' },
  { value: 'AUDUSD', label: 'AUD/USD', category: 'Major' },
  { value: 'USDCAD', label: 'USD/CAD', category: 'Major' },
  { value: 'NZDUSD', label: 'NZD/USD', category: 'Major' },
  { value: 'USDCHF', label: 'USD/CHF', category: 'Major' },
  { value: 'XAUUSD', label: 'XAU/USD', category: 'Metals' },
  { value: 'XAGUSD', label: 'XAG/USD', category: 'Metals' },
  { value: 'US30', label: 'US30', category: 'Indices' },
  { value: 'US100', label: 'NASDAQ', category: 'Indices' },
  { value: 'SPX500', label: 'S&P 500', category: 'Indices' },
];

export const CRYPTO_SYMBOLS = [
  { value: 'BTCUSD', label: 'BTC/USD', icon: '₿' },
  { value: 'ETHUSD', label: 'ETH/USD', icon: 'Ξ' },
  { value: 'SOLUSD', label: 'SOL/USD', icon: '◎' },
  { value: 'XRPUSD', label: 'XRP/USD', icon: '✕' },
  { value: 'ADAUSD', label: 'ADA/USD', icon: '₳' },
  { value: 'DOGEUSD', label: 'DOGE/USD', icon: 'Ð' },
  { value: 'DOTUSD', label: 'DOT/USD', icon: '●' },
  { value: 'AVAXUSD', label: 'AVAX/USD', icon: '▲' },
  { value: 'LINKUSD', label: 'LINK/USD', icon: '⬡' },
  { value: 'LTCUSD', label: 'LTC/USD', icon: 'Ł' },
  { value: 'BCHUSD', label: 'BCH/USD', icon: '฿' },
  { value: 'ATOMUSD', label: 'ATOM/USD', icon: '⚛' },
];

interface MarketProviderProps {
  children: ReactNode;
}

export function MarketProvider({ children }: MarketProviderProps) {
  const [selectedMarket, setSelectedMarket] = useState<MarketType>('forex');
  const [forexSymbol, setForexSymbol] = useState('EURUSD');
  const [cryptoSymbol, setCryptoSymbol] = useState('BTCUSD');
  const [forexAccount, setForexAccount] = useState<ForexAccount | null>(null);
  const [cryptoAccount, setCryptoAccount] = useState<CryptoAccount | null>(null);
  const [forexAiEnabled, setForexAiEnabled] = useState(false);
  const [cryptoAiEnabled, setCryptoAiEnabled] = useState(false);

  const value: MarketContextValue = {
    selectedMarket,
    setSelectedMarket,
    forexSymbol,
    setForexSymbol,
    cryptoSymbol,
    setCryptoSymbol,
    forexAccount,
    setForexAccount,
    cryptoAccount,
    setCryptoAccount,
    forexAiEnabled,
    setForexAiEnabled,
    cryptoAiEnabled,
    setCryptoAiEnabled,
  };

  return (
    <MarketContext.Provider value={value}>
      {children}
    </MarketContext.Provider>
  );
}

export function useMarket() {
  const context = useContext(MarketContext);
  if (!context) {
    throw new Error('useMarket must be used within a MarketProvider');
  }
  return context;
}

export function useForexMarket() {
  const { forexSymbol, setForexSymbol, forexAccount, setForexAccount, forexAiEnabled, setForexAiEnabled } = useMarket();
  return {
    symbol: forexSymbol,
    setSymbol: setForexSymbol,
    account: forexAccount,
    setAccount: setForexAccount,
    aiEnabled: forexAiEnabled,
    setAiEnabled: setForexAiEnabled,
    symbols: FOREX_SYMBOLS,
  };
}

export function useCryptoMarket() {
  const { cryptoSymbol, setCryptoSymbol, cryptoAccount, setCryptoAccount, cryptoAiEnabled, setCryptoAiEnabled } = useMarket();
  return {
    symbol: cryptoSymbol,
    setSymbol: setCryptoSymbol,
    account: cryptoAccount,
    setAccount: setCryptoAccount,
    aiEnabled: cryptoAiEnabled,
    setAiEnabled: setCryptoAiEnabled,
    symbols: CRYPTO_SYMBOLS,
  };
}
