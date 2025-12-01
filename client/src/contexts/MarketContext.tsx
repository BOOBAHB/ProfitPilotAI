import { createContext, useContext, useState, ReactNode } from 'react';

interface ForexAccount {
  metaApiAccountId: string;
  mt5AccountId: string;
}

interface MarketContextValue {
  forexSymbol: string;
  setForexSymbol: (symbol: string) => void;
  
  forexAccount: ForexAccount | null;
  setForexAccount: (account: ForexAccount | null) => void;
  
  forexAiEnabled: boolean;
  setForexAiEnabled: (enabled: boolean) => void;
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

interface MarketProviderProps {
  children: ReactNode;
}

export function MarketProvider({ children }: MarketProviderProps) {
  const [forexSymbol, setForexSymbol] = useState('EURUSD');
  const [forexAccount, setForexAccount] = useState<ForexAccount | null>(null);
  const [forexAiEnabled, setForexAiEnabled] = useState(false);

  const value: MarketContextValue = {
    forexSymbol,
    setForexSymbol,
    forexAccount,
    setForexAccount,
    forexAiEnabled,
    setForexAiEnabled,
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
