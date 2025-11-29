# Overview

This is a Quantum AI Trader application - an automated trading platform that integrates with MetaTrader 5 for executing forex and cryptocurrency trades. The application features real-time market data streaming, AI-powered pattern recognition for detecting candlestick patterns, automated trade signal generation, and live trade execution capabilities. Built as a full-stack TypeScript application with React frontend and Express backend, it provides a futuristic dashboard interface for monitoring trading performance, analyzing patterns, and managing MT5 account connections. Now includes simulated profit withdrawal functionality via e-transfer request system for prototype compliance.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture

**Framework**: React 18 with TypeScript using Vite as the build tool and development server.

**UI Components**: The application uses shadcn/ui component library built on top of Radix UI primitives. Components follow the "new-york" style variant with Tailwind CSS for styling. All UI components are located in `client/src/components/ui/` and feature a consistent dark theme with accent colors optimized for a trading dashboard aesthetic.

**State Management**: TanStack Query (React Query) handles server state management, data fetching, and caching. A custom WebSocket hook (`useTradingData`) manages real-time trading data updates including price streams, pattern detection, and trade signals.

**Routing**: Wouter provides lightweight client-side routing. Currently implements a single dashboard page with a not-found fallback.

**Real-time Data**: WebSocket connection (`/ws` endpoint) enables bidirectional communication for streaming live market data, pattern detection events, and trade execution updates. The frontend automatically reconnects on disconnection with exponential backoff.

**Styling System**: Tailwind CSS with custom CSS variables for theming. Uses three custom font families: Rajdhani (display), JetBrains Mono (code/numbers), and Inter (body text). Glass morphism effects and cyberpunk-inspired design patterns create the futuristic trading interface.

## Backend Architecture

**Framework**: Express.js server running on Node.js with TypeScript. The server handles both HTTP API requests and WebSocket connections via a unified http.Server instance.

**API Structure**: RESTful endpoints organized in `server/routes.ts`:
- `/api/mt5/*` - MetaTrader 5 account management and connection
- `/api/trades/*` - Trade execution and management
- Real-time updates broadcast via WebSocket to all connected clients

**Build Process**: Custom build script (`script/build.ts`) uses esbuild to bundle the server code with select dependencies allowlisted for bundling (to reduce file system calls and improve cold start). Vite builds the client separately. Production builds output to `dist/` directory.

**Development Mode**: Uses `tsx` for running TypeScript directly in development. Vite dev server runs in middleware mode for HMR support. Custom logging middleware tracks request timing and response data.

**Static File Serving**: In production, Express serves the built Vite bundle from `dist/public`. All non-API routes fall through to `index.html` for client-side routing.

## Data Storage

**Database**: PostgreSQL accessed via Neon's serverless driver (`@neondatabase/serverless`) with WebSocket support for serverless environments.

**ORM**: Drizzle ORM provides type-safe database access with schema definitions in `shared/schema.ts`. Schema includes:
- `users` - User accounts
- `mt5Accounts` - MetaTrader 5 connection credentials (encrypted)
- `trades` - Trade history and open positions
- `detectedPatterns` - Pattern recognition results
- `tradeSignals` - Generated buy/sell signals
- `withdrawalRequests` - Simulated e-transfer withdrawal request tracking

**Schema Validation**: Drizzle-Zod automatically generates Zod schemas from database schema for runtime validation of inserts and updates.

**Data Access Layer**: `server/storage.ts` implements a storage interface (`IStorage`) with `DbStorage` class handling all database operations. This abstraction allows for potential future storage backends.

**Migrations**: Drizzle Kit manages database migrations with configuration in `drizzle.config.ts`. Schema changes are pushed directly with `npm run db:push` (suitable for development; production would use migration files).

## External Dependencies

**MetaTrader 5 Integration**: MetaAPI service (`server/services/metaapi.ts`) connects to MT5 trading accounts via REST API. Handles:
- Account provisioning and connection
- Real-time account info (balance, equity, margin)
- Position management and monitoring
- Trade execution (market orders with SL/TP)

The service requires a MetaAPI token (environment variable). Credentials are stored encrypted in the database and used to establish connections.

**Pattern Recognition Service**: Custom implementation (`server/services/patternRecognition.ts`) analyzes candlestick data to detect trading patterns:
- Bullish/Bearish Engulfing
- Morning/Evening Star
- Hammer/Shooting Star
- Doji variations
- Three White Soldiers/Black Crows
- Piercing Line / Dark Cloud Cover

Each detected pattern includes confidence score, type classification, and recommended action.

**Professional EA Indicators**: The pattern recognition service includes professional-grade technical indicators:
- **RSI (14-period)**: Relative Strength Index with Wilder smoothing, 70/30 overbought/oversold thresholds
- **MACD**: Dual-mode support for Standard (12/26/9) and Fast Linda Raschke (3/10/16) settings
- **Bollinger Bands**: 20-period SMA with 2.0 standard deviation, squeeze detection for breakout signals
- **Stochastic Oscillator**: 14/3/3 parameters with crossover detection in oversold/overbought zones
- **ADX**: Average Directional Index with proper Wilder smoothing for trend strength classification

**Confluence Scoring System**: Combines all indicators to generate STRONG_BUY/BUY/NEUTRAL/SELL/STRONG_SELL signals. Requires minimum confluence score >= 3 before trade signal generation.

**Market Regime Detection**: Identifies market conditions:
- TRENDING (with ADX >= 25) - Trend-following strategies
- RANGING (ADX < 20) - Range boundary trading
- VOLATILE (high volatility, no trend) - Fade extremes
- QUIET (Bollinger squeeze) - Wait for breakout

**Trade Quality Grading**: Scores trades from A to F based on pattern confidence, indicator confluence, trading session, and market regime. Only A and B grade trades are executed.

**Trading Session Filter**: Prioritizes optimal trading times:
- London-NY Overlap (13:00-17:00 UTC) - Highest liquidity
- London Session (08:00-17:00 UTC) - Good for European pairs
- New York Session (13:00-22:00 UTC) - Good for USD pairs
- Asian Session - Lower volatility, JPY pairs only
- Crypto markets trade 24/7 with no session restrictions

**Cryptocurrency Trading Integration**: Full crypto market coverage via MT5 broker:
- **Major Crypto**: BTCUSD, ETHUSD, LTCUSD, XRPUSD, BCHUSD
- **DeFi Tokens**: ADAUSD, DOTUSD, SOLUSD, AVAXUSD, MATICUSD, LINKUSD, UNIUSD, AAVEUSD
- **Meme Coins**: DOGEUSD, SHIBUSD, PEPEUSD, FLOKIUSD
- **Layer 1 Chains**: BNBUSD, ATOMUSD, NEOUSD, EOSUSD, ALGOUSD, NEARUSD, APTOUSD, ARBUSD, OPUSD
- **CryptoMarket Panel**: Dedicated dashboard component with category filtering (Major, DeFi, L1, Meme), live prices, and click-to-chart selection
- **Staggered Subscriptions**: Crypto symbols subscribe with delays to avoid API rate limits
- **24/7 Trading**: Crypto pairs bypass forex session filters for round-the-clock trading

**Multi-Timeframe Analysis**: Infrastructure for confirming M1 signals on M5 and M15 timeframes (timeframe trend analysis with EMA alignment and ADX).

**Buy Sell Method (Grid Trading)**: A DCA-based trading strategy with visual chart markers:
- **Grid Engine**: Opens positions at multiple price levels using configurable grid spacing (default 10 pips)
- **Visual Trade Markers**: Chart displays green arrows for BUY entries and red arrows for SELL entries
- **Position Reference Lines**: Active positions show dashed horizontal lines at entry prices
- **Toggle Control**: "Trades" button in chart header enables/disables marker visibility
- **Smart Recovery**: Integrates with existing loss recovery system for averaging down
- **Configuration**: Grid spacing, max positions, and recovery multipliers are adjustable in AutoTrader settings
- Marker types: `PENDING` (dashed, semi-transparent), `ENTRY` (solid, with price labels)

**Dual Price Streaming Architecture**: The system uses two WebSocket streaming sources for comprehensive market coverage:
- **MetaAPI WebSocket**: Primary source for forex and MT5 crypto CFD prices. Provides execution-ready prices for actual trading. Uses Socket.IO v2 for real-time streaming with automatic subscription management.
- **Kraken WebSocket**: Secondary 24/7 crypto price streaming (`server/services/binanceStream.ts`). Provides live crypto prices even when forex markets are closed (weekends/holidays). No authentication required for public ticker data.
- **Source Tracking**: Each price update includes a `source` field ('metaapi' or 'kraken') allowing the frontend to distinguish price origins and display appropriate indicators.

**Kraken Trading Integration**: Full Kraken exchange integration for spot cryptocurrency trading:
- **Kraken REST API**: (`server/services/krakenTrading.ts`) Authenticated trading via HMAC-SHA512 signed requests. Supports market, limit, stop-loss, and take-profit orders.
- **Supported Pairs**: BTCUSD, ETHUSD, SOLUSD, ADAUSD, DOTUSD, LINKUSD, AVAXUSD, DOGEUSD, SHIBUSD, LTCUSD, BCHUSD, XRPUSD, ATOMUSD, XLMUSD, EOSUSD, UNIUSD, AAVEUSD
- **Symbol Mapping**: Automatic conversion between standard format (BTCUSD) and Kraken format (XXBTZUSD, XDG for DOGE)
- **Account Management**: Store multiple Kraken accounts per user, track balances, view order/trade history
- **Database Schema**: `krakenAccounts` and `krakenTrades` tables for persistent storage

**Exchange Router Service**: (`server/services/exchangeRouter.ts`) Intelligent trade routing between MetaAPI and Kraken:
- **Auto-Routing**: Automatically selects the best exchange based on symbol type and market hours
- **Weekend Trading**: Routes crypto trades to Kraken when forex markets are closed (Friday 22:00 UTC - Sunday 22:00 UTC)
- **Forex Protection**: Blocks forex trades when markets are closed with clear error messages
- **Manual Override**: Users can set preferred exchange and disable auto-routing
- **Market Session Detection**: Identifies current trading session (Asian, London, NY, Overlap) for optimal timing
- **API Endpoints**: `/api/exchange/status`, `/api/exchange/route/:symbol`, `/api/exchange/preference`
- **Crypto Pairs via Kraken**: BTC, ETH, SOL, ADA, DOT, LINK, AVAX, DOGE (XDG), SHIB, LTC, BCH, XRP, ATOM, XLM with USD pairs.

**WebSocket Communication**: The `ws` library provides WebSocket server functionality. Broadcasts real-time updates to all connected clients for:
- Price updates (bid/ask) with source tracking
- Crypto price updates from Kraken (CRYPTO_PRICE_UPDATE message type)
- Pattern detection events
- Trade signal generation
- Trade execution confirmations

**Font Loading**: Google Fonts CDN loads custom typefaces (Rajdhani, JetBrains Mono, Inter) for the dashboard interface.

**Replit-Specific Plugins**: Development environment includes Replit-specific Vite plugins:
- Runtime error modal overlay
- Cartographer for code navigation
- Dev banner
- Meta image plugin for OpenGraph tags

**Environment Configuration**: Requires `DATABASE_URL` for PostgreSQL connection. Optional MetaAPI token for MT5 integration. Uses standard Node.js environment variable loading.