import { getKrakenTrading, KrakenTradingService } from './krakenTrading';
import { getMetaApiService, MetaApiService } from './metaapi';

export type Exchange = 'metaapi' | 'kraken';

interface MarketSession {
  name: string;
  isOpen: boolean;
  openTime?: string;
  closeTime?: string;
}

interface RoutingDecision {
  exchange: Exchange;
  reason: string;
  fallbackExchange?: Exchange;
  isFallback: boolean;
}

// Crypto symbols that can be traded on Kraken
const KRAKEN_CRYPTO_SYMBOLS = [
  'BTCUSD', 'ETHUSD', 'SOLUSD', 'ADAUSD', 'DOTUSD', 'LINKUSD', 
  'AVAXUSD', 'DOGEUSD', 'SHIBUSD', 'LTCUSD', 'BCHUSD', 'XRPUSD',
  'ATOMUSD', 'XLMUSD', 'EOSUSD', 'UNIUSD', 'AAVEUSD'
];

// Forex pairs (only available on MT5/MetaAPI)
const FOREX_SYMBOLS = [
  'EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'AUDUSD', 'USDCAD',
  'NZDUSD', 'EURGBP', 'EURJPY', 'GBPJPY'
];

export class ExchangeRouter {
  private krakenService: KrakenTradingService;
  private metaApiService: MetaApiService | null = null;
  private preferredExchange: Exchange = 'metaapi';
  private autoRouting: boolean = true;

  constructor() {
    this.krakenService = getKrakenTrading();
    console.log('[Exchange Router] Initialized');
  }

  setMetaApiService(service: MetaApiService): void {
    this.metaApiService = service;
  }

  setPreferredExchange(exchange: Exchange): void {
    this.preferredExchange = exchange;
    console.log(`[Exchange Router] Preferred exchange set to: ${exchange}`);
  }

  setAutoRouting(enabled: boolean): void {
    this.autoRouting = enabled;
    console.log(`[Exchange Router] Auto-routing: ${enabled ? 'enabled' : 'disabled'}`);
  }

  // Check if forex markets are open (simplified)
  isForexMarketOpen(): boolean {
    const now = new Date();
    const day = now.getUTCDay();
    const hour = now.getUTCHours();

    // Forex market is closed:
    // - From Friday 22:00 UTC to Sunday 22:00 UTC
    if (day === 0) {
      // Sunday: closed until 22:00 UTC
      return hour >= 22;
    }
    if (day === 6) {
      // Saturday: fully closed
      return false;
    }
    if (day === 5 && hour >= 22) {
      // Friday after 22:00 UTC: closed
      return false;
    }
    
    return true;
  }

  // Get current market session info
  getMarketSession(): MarketSession {
    const now = new Date();
    const day = now.getUTCDay();
    const hour = now.getUTCHours();

    if (day === 0 && hour < 22) {
      return { name: 'Weekend (Forex Closed)', isOpen: false };
    }
    if (day === 6) {
      return { name: 'Weekend (Forex Closed)', isOpen: false };
    }
    if (day === 5 && hour >= 22) {
      return { name: 'Weekend (Forex Closed)', isOpen: false };
    }

    // Active sessions
    if (hour >= 8 && hour < 17) {
      if (hour >= 13 && hour < 17) {
        return { name: 'London-NY Overlap', isOpen: true, openTime: '13:00', closeTime: '17:00' };
      }
      return { name: 'London Session', isOpen: true, openTime: '08:00', closeTime: '17:00' };
    }
    if (hour >= 13 && hour < 22) {
      return { name: 'New York Session', isOpen: true, openTime: '13:00', closeTime: '22:00' };
    }
    if (hour >= 22 || hour < 8) {
      return { name: 'Asian Session', isOpen: true, openTime: '22:00', closeTime: '08:00' };
    }

    return { name: 'Regular Trading', isOpen: true };
  }

  // Check if a symbol is a crypto pair
  isCryptoSymbol(symbol: string): boolean {
    return KRAKEN_CRYPTO_SYMBOLS.includes(symbol.toUpperCase());
  }

  // Check if a symbol is a forex pair
  isForexSymbol(symbol: string): boolean {
    return FOREX_SYMBOLS.includes(symbol.toUpperCase());
  }

  // Check if Kraken is available for trading
  isKrakenAvailable(): boolean {
    return this.krakenService.isConfigured() && this.krakenService.getConnectionStatus();
  }

  // Check if MetaAPI is available for trading
  isMetaApiAvailable(): boolean {
    return this.metaApiService !== null;
  }

  // Main routing logic
  routeSymbol(symbol: string): RoutingDecision {
    const upperSymbol = symbol.toUpperCase();
    const forexOpen = this.isForexMarketOpen();
    const krakenAvailable = this.isKrakenAvailable();
    const metaApiAvailable = this.isMetaApiAvailable();

    // Forex pairs - always route to MetaAPI but handle unavailability gracefully
    if (this.isForexSymbol(upperSymbol)) {
      if (!forexOpen) {
        return {
          exchange: 'metaapi',
          reason: 'BLOCKED: Forex market closed (weekend) - cannot trade forex pairs',
          isFallback: false
        };
      }
      if (!metaApiAvailable) {
        return {
          exchange: 'metaapi',
          reason: 'BLOCKED: MT5 connection required but not available - connect MT5 first',
          isFallback: false
        };
      }
      return {
        exchange: 'metaapi',
        reason: 'Forex pair - routed to MT5',
        isFallback: false
      };
    }

    // Crypto pairs - intelligent routing
    if (this.isCryptoSymbol(upperSymbol)) {
      // Auto-routing logic
      if (this.autoRouting) {
        // During weekends or when MetaAPI is unavailable, use Kraken
        if (!forexOpen && krakenAvailable) {
          return {
            exchange: 'kraken',
            reason: 'Crypto pair - weekend routing to Kraken (MT5 closed)',
            fallbackExchange: 'metaapi',
            isFallback: false
          };
        }

        // If preferred exchange is available, use it
        if (this.preferredExchange === 'kraken' && krakenAvailable) {
          return {
            exchange: 'kraken',
            reason: 'Crypto pair - user preference: Kraken',
            fallbackExchange: 'metaapi',
            isFallback: false
          };
        }

        if (this.preferredExchange === 'metaapi' && metaApiAvailable && forexOpen) {
          return {
            exchange: 'metaapi',
            reason: 'Crypto pair - user preference: MT5 CFD',
            fallbackExchange: krakenAvailable ? 'kraken' : undefined,
            isFallback: false
          };
        }

        // Fallback logic
        if (metaApiAvailable && forexOpen) {
          return {
            exchange: 'metaapi',
            reason: 'Crypto pair - routed to MT5 CFD',
            fallbackExchange: krakenAvailable ? 'kraken' : undefined,
            isFallback: false
          };
        }

        if (krakenAvailable) {
          return {
            exchange: 'kraken',
            reason: 'Crypto pair - fallback to Kraken (MT5 unavailable)',
            isFallback: true
          };
        }
      } else {
        // Manual routing - use preferred exchange if available
        if (this.preferredExchange === 'kraken' && krakenAvailable) {
          return {
            exchange: 'kraken',
            reason: 'Manual routing: Kraken selected',
            isFallback: false
          };
        }
        if (this.preferredExchange === 'metaapi' && metaApiAvailable) {
          return {
            exchange: 'metaapi',
            reason: 'Manual routing: MT5 selected',
            isFallback: false
          };
        }
      }
    }

    // Unknown symbol or no exchange available
    return {
      exchange: this.preferredExchange,
      reason: 'Default routing - no specific rule matched',
      isFallback: false
    };
  }

  // Get exchange status summary
  getStatus(): {
    marketSession: MarketSession;
    forexOpen: boolean;
    krakenAvailable: boolean;
    metaApiAvailable: boolean;
    preferredExchange: Exchange;
    autoRouting: boolean;
  } {
    return {
      marketSession: this.getMarketSession(),
      forexOpen: this.isForexMarketOpen(),
      krakenAvailable: this.isKrakenAvailable(),
      metaApiAvailable: this.isMetaApiAvailable(),
      preferredExchange: this.preferredExchange,
      autoRouting: this.autoRouting
    };
  }

  // Get routing info for multiple symbols
  getRoutingTable(symbols: string[]): Array<{ symbol: string; decision: RoutingDecision }> {
    return symbols.map(symbol => ({
      symbol,
      decision: this.routeSymbol(symbol)
    }));
  }
}

// Singleton instance
let exchangeRouterInstance: ExchangeRouter | null = null;

export function getExchangeRouter(): ExchangeRouter {
  if (!exchangeRouterInstance) {
    exchangeRouterInstance = new ExchangeRouter();
  }
  return exchangeRouterInstance;
}
