# Overview

This is a Quantum AI Trader application - an automated trading platform that integrates with MetaTrader 5 for executing forex and cryptocurrency trades. The application features real-time market data streaming, AI-powered pattern recognition for detecting candlestick patterns, automated trade signal generation, and live trade execution capabilities. Built as a full-stack TypeScript application with React frontend and Express backend, it provides a futuristic dashboard interface for monitoring trading performance, analyzing patterns, and managing MT5 account connections.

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

Each detected pattern includes confidence score, type classification, and recommended action.

**WebSocket Communication**: The `ws` library provides WebSocket server functionality. Broadcasts real-time updates to all connected clients for:
- Price updates (bid/ask)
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