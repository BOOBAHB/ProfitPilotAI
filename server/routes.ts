import type { Express } from "express";
import { type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { getMetaApiService, getMetaApiServiceWithToken, hasMetaApiToken } from "./services/metaapi";
import { patternRecognitionService } from "./services/patternRecognition";
import { insertMt5AccountSchema, insertTradeSchema } from "@shared/schema";
import { fromZodError } from "zod-validation-error";
import { metaApiCache } from "./services/metaapiCache";
import { MetaApiStreamService, type TickData } from "./services/metaapiStream";
import { aiSignalScanner, type TradeSignal } from "./services/aiSignalScanner";
import { goldExpertAdvisor } from "./services/goldExpertAdvisor";
import { hedgedGoldScalper } from "./services/hedgedGoldScalper";
import { encrypt, decrypt, isEncrypted } from "./utils/encryption";

// Store active WebSocket connections
const wsClients = new Set<WebSocket>();

// Track if real data streaming is active
let realDataStreamActive = false;
let lastSuccessfulPriceFetch: Date | null = null;
let simulatedDataInterval: NodeJS.Timeout | null = null;
let simulatedPatternInterval: NodeJS.Timeout | null = null;
let marketDataStreamCleanup: (() => void) | null = null;
let metaApiStreamService: MetaApiStreamService | null = null;
let useWebSocketStreaming = true; // ENABLED - Now using Socket.IO v2 client for MetaAPI compatibility

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Initialize WebSocket server
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (ws: WebSocket) => {
    console.log("New WebSocket client connected");
    wsClients.add(ws);

    ws.on("close", () => {
      console.log("WebSocket client disconnected");
      wsClients.delete(ws);
    });

    ws.on("error", (error) => {
      console.error("WebSocket error:", error);
      wsClients.delete(ws);
    });
  });

  // Broadcast function for sending data to all connected clients
  function broadcast(data: any) {
    const message = JSON.stringify(data);
    wsClients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }

  // Serve deployment package for VPS download
  app.get("/api/download/quantum-trader.tar.gz", (req, res) => {
    const path = require("path");
    const fs = require("fs");
    const possiblePaths = [
      path.join(process.cwd(), "quantum-trader.tar.gz"),
      "/home/runner/workspace/quantum-trader.tar.gz",
      path.join(__dirname, "..", "quantum-trader.tar.gz")
    ];
    for (const filePath of possiblePaths) {
      if (fs.existsSync(filePath)) {
        return res.download(filePath);
      }
    }
    res.status(404).json({ error: "Deployment package not found", checked: possiblePaths });
  });

  // Check MetaAPI status
  app.get("/api/mt5/status", async (req, res) => {
    res.json({ 
      configured: hasMetaApiToken(),
      message: hasMetaApiToken() 
        ? "MetaAPI is configured and ready" 
        : "MetaAPI token not configured. Please add METAAPI_TOKEN to your secrets."
    });
  });
  
  // Test MetaAPI connection
  app.get("/api/mt5/test-connection", async (req, res) => {
    try {
      if (!hasMetaApiToken()) {
        return res.json({ 
          success: false, 
          message: "MetaAPI token not configured" 
        });
      }
      const metaApi = getMetaApiService();
      const result = await metaApi.testConnection();
      res.json(result);
    } catch (error: any) {
      res.json({ 
        success: false, 
        message: error.message || "Connection test failed"
      });
    }
  });

  // MetaAPI Token Management Routes
  app.get("/api/metaapi-tokens", async (req, res) => {
    try {
      const userId = (req.query.userId as string) || 'default';
      const tokens = await storage.getMetaapiTokensByUserId(userId);
      // Don't return actual token values, just metadata
      const safeTokens = tokens.map(t => ({
        id: t.id,
        label: t.label,
        accountType: t.accountType,
        isActive: t.isActive,
        createdAt: t.createdAt,
        hasToken: !!t.token
      }));
      res.json(safeTokens);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/metaapi-tokens", async (req, res) => {
    try {
      const { userId = 'default', label, token, accountType = 'demo' } = req.body;
      
      if (!label || !token) {
        return res.status(400).json({ error: "Label and token are required" });
      }

      // Validate the token by testing connection
      try {
        const testService = getMetaApiServiceWithToken(token);
        const testResult = await testService.testConnection();
        if (!testResult.success) {
          return res.status(400).json({ 
            error: `Invalid token: ${testResult.message}`,
            valid: false
          });
        }
      } catch (testError: any) {
        return res.status(400).json({ 
          error: `Token validation failed: ${testError.message}`,
          valid: false
        });
      }

      // Encrypt the token before storing
      const encryptedToken = encrypt(token);
      
      const newToken = await storage.createMetaapiToken({
        userId,
        label,
        token: encryptedToken,
        accountType
      });

      res.json({ 
        id: newToken.id,
        label: newToken.label,
        accountType: newToken.accountType,
        isActive: newToken.isActive,
        createdAt: newToken.createdAt,
        message: "Token added and validated successfully"
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/metaapi-tokens/:id", async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteMetaapiToken(id);
      res.json({ success: true, message: "Token deleted" });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Activate a specific token (deactivates others)
  app.post("/api/metaapi-tokens/:id/activate", async (req, res) => {
    try {
      const { id } = req.params;
      const userId = (req.body.userId as string) || 'default';
      
      // activateMetaapiToken validates ownership internally
      const activatedToken = await storage.activateMetaapiToken(id, userId);
      res.json({ 
        success: true, 
        message: "Token activated", 
        token: {
          id: activatedToken.id,
          label: activatedToken.label,
          accountType: activatedToken.accountType,
          isActive: activatedToken.isActive
        }
      });
    } catch (error: any) {
      if (error.message === 'Token not found or access denied') {
        return res.status(404).json({ error: error.message });
      }
      res.status(500).json({ error: error.message });
    }
  });

  // Get the active token for a user
  app.get("/api/metaapi-tokens/active", async (req, res) => {
    try {
      const userId = (req.query.userId as string) || 'default';
      const activeToken = await storage.getActiveMetaapiToken(userId);
      
      if (!activeToken) {
        // No user token is active - using default env token
        res.json({ 
          id: 'env-default',
          label: 'Primary Token',
          accountType: 'default',
          isActive: true,
          isEnvToken: true
        });
      } else {
        res.json({
          id: activeToken.id,
          label: activeToken.label,
          accountType: activeToken.accountType,
          isActive: activeToken.isActive,
          isEnvToken: false
        });
      }
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Use the default env token (deactivate all user tokens)
  app.post("/api/metaapi-tokens/use-default", async (req, res) => {
    try {
      const userId = (req.body.userId as string) || 'default';
      
      // Deactivate all tokens for this user in one operation
      await storage.deactivateAllTokens(userId);
      
      res.json({ 
        success: true, 
        message: "Using default environment token",
        activeToken: {
          id: 'env-default',
          label: 'Primary Token',
          accountType: 'default',
          isActive: true,
          isEnvToken: true
        }
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/metaapi-tokens/:id/test", async (req, res) => {
    try {
      const { id } = req.params;
      const tokenRecord = await storage.getMetaapiToken(id);
      
      if (!tokenRecord) {
        return res.status(404).json({ error: "Token not found" });
      }

      // Decrypt the token
      const token = decrypt(tokenRecord.token);
      const testService = getMetaApiServiceWithToken(token);
      const result = await testService.testConnection();
      
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ 
        success: false, 
        message: error.message 
      });
    }
  });

  // Get accounts from a specific MetaAPI token
  app.get("/api/metaapi-tokens/:id/accounts", async (req, res) => {
    try {
      const { id } = req.params;
      const tokenRecord = await storage.getMetaapiToken(id);
      
      if (!tokenRecord) {
        return res.status(404).json({ error: "Token not found" });
      }

      // Decrypt the token
      const token = decrypt(tokenRecord.token);
      const metaApi = getMetaApiServiceWithToken(token);
      const accounts = await metaApi.getAccounts();
      
      res.json(accounts);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get deployed accounts from active token for quick connect
  app.get("/api/deployed-accounts", async (req, res) => {
    try {
      const userId = (req.query.userId as string) || 'default-user';
      
      // Check for active user token first
      let metaApi;
      const activeToken = await storage.getActiveMetaapiToken(userId);
      
      if (activeToken) {
        const decryptedToken = decrypt(activeToken.token);
        metaApi = getMetaApiServiceWithToken(decryptedToken);
      } else if (hasMetaApiToken()) {
        metaApi = getMetaApiService();
      } else {
        return res.json([]);
      }

      const accounts = await metaApi.getAccounts();
      
      // Return simplified account info for quick connect
      const deployedAccounts = accounts.map((acc: any) => ({
        metaApiAccountId: acc._id,
        login: acc.login,
        server: acc.server,
        name: acc.name,
        state: acc.state,
        connectionStatus: acc.connectionStatus,
        type: acc.type,
        baseCurrency: acc.baseCurrency
      }));
      
      res.json(deployedAccounts);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Quick connect to an existing MetaAPI deployed account
  app.post("/api/mt5/quick-connect", async (req, res) => {
    try {
      const { metaApiAccountId, userId = 'default-user' } = req.body;
      
      if (!metaApiAccountId) {
        return res.status(400).json({ error: "MetaAPI account ID required" });
      }

      // Check for active user token first
      let metaApi;
      const activeToken = await storage.getActiveMetaapiToken(userId);
      
      if (activeToken) {
        const decryptedToken = decrypt(activeToken.token);
        metaApi = getMetaApiServiceWithToken(decryptedToken);
      } else if (hasMetaApiToken()) {
        metaApi = getMetaApiService();
      } else {
        return res.status(400).json({ error: "No MetaAPI token available" });
      }

      // Get account details from MetaAPI
      const accounts = await metaApi.getAccounts();
      const account = accounts.find((a: any) => a._id === metaApiAccountId);
      
      if (!account) {
        return res.status(404).json({ error: "Account not found in MetaAPI" });
      }

      // Check if already in database
      const existingAccounts = await storage.getMt5AccountsByUserId(userId);
      let mt5Account = existingAccounts.find(a => a.metaApiAccountId === metaApiAccountId);
      
      if (!mt5Account) {
        // Create new entry in database
        mt5Account = await storage.createMt5Account({
          userId,
          accountId: account.login,
          broker: account.server?.split('-')[0] || 'Unknown',
          login: account.login,
          password: encrypt('connected-via-metaapi'),
          server: account.server,
          metaApiAccountId
        });
      }

      await storage.updateMt5AccountConnection(mt5Account.id, true, metaApiAccountId);

      // Start streaming market data
      stopSimulatedDataStream();
      marketDataStreamCleanup = await startMarketDataStream(metaApiAccountId, mt5Account.id) || null;

      res.json({ 
        success: true, 
        accountId: mt5Account.id,
        metaApiAccountId,
        login: account.login,
        server: account.server
      });
    } catch (error: any) {
      console.error("Quick connect error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // MT5 Account Routes
  app.post("/api/mt5/connect", async (req, res) => {
    try {
      const validation = insertMt5AccountSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ 
          error: fromZodError(validation.error).message 
        });
      }

      const { userId, accountId, broker, login, password, server } = validation.data;

      // Check for active user token first, then fall back to env token
      let metaApi;
      const activeToken = await storage.getActiveMetaapiToken(userId);
      
      if (activeToken) {
        // Use user's active token
        const decryptedToken = decrypt(activeToken.token);
        metaApi = getMetaApiServiceWithToken(decryptedToken);
        console.log(`Using active user token: ${activeToken.label}`);
      } else if (hasMetaApiToken()) {
        // Fall back to environment token
        metaApi = getMetaApiService();
        console.log('Using default environment token');
      } else {
        return res.status(400).json({ 
          error: "No MetaAPI token available. Please add a token in the Account tab.",
          needsToken: true
        });
      }

      let metaApiAccountId: string;
      let account: any;
      
      // Check for existing accounts first
      try {
        const existingAccounts = await metaApi.getAccounts();
        console.log(`Found ${existingAccounts.length} existing MetaAPI accounts`);
        
        // Find by login
        const existing = existingAccounts.find((a: any) => a.login === login);
        
        if (existing) {
          metaApiAccountId = existing._id || existing.id || '';
          account = existing;
          console.log(`Using existing MetaAPI account: ${metaApiAccountId}`);
        } else {
          // Only create if no existing account found
          const result = await metaApi.connectAccount(
            accountId,
            login,
            password,
            server
          );
          metaApiAccountId = result.metaApiAccountId;
          account = result.account;
        }
      } catch (err: any) {
        console.error("Error checking existing accounts:", err.message);
        // Fallback to connectAccount
        const result = await metaApi.connectAccount(
          accountId,
          login,
          password,
          server
        );
        metaApiAccountId = result.metaApiAccountId;
        account = result.account;
      }

      // Save to database with encrypted password
      const mt5Account = await storage.createMt5Account({
        userId,
        accountId,
        broker,
        login,
        password: encrypt(password), // Encrypted for security
        server,
        metaApiAccountId
      });

      await storage.updateMt5AccountConnection(mt5Account.id, true, metaApiAccountId);

      // Start streaming market data and stop simulated stream
      stopSimulatedDataStream();
      marketDataStreamCleanup = await startMarketDataStream(metaApiAccountId, mt5Account.id) || null;

      res.json({ 
        success: true, 
        accountId: mt5Account.id,
        metaApiAccountId 
      });
    } catch (error: any) {
      console.error("MT5 connection error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/mt5/accounts", async (req, res) => {
    try {
      const { userId } = req.query;
      if (!userId) {
        return res.status(400).json({ error: "userId is required" });
      }

      const accounts = await storage.getMt5AccountsByUserId(userId as string);
      // Mask passwords for security - never expose credentials
      const safeAccounts = accounts.map(acc => ({
        ...acc,
        password: '********' // Mask the password
      }));
      res.json(safeAccounts);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Disconnect/logout from MT5 account
  app.delete("/api/mt5/disconnect/:accountId", async (req, res) => {
    try {
      const { accountId } = req.params;
      
      // Get the account first
      const account = await storage.getMt5Account(accountId);
      if (!account) {
        return res.status(404).json({ error: "Account not found" });
      }

      console.log("[Disconnect] Stopping all trading bots...");
      
      // Stop AI Scanner first
      if (aiSignalScanner.getStatus().isRunning) {
        console.log("[Disconnect] Stopping AI Scanner...");
        aiSignalScanner.stop();
      }
      
      // Stop Hedged Gold Scalper
      if (hedgedGoldScalper.isActive()) {
        console.log("[Disconnect] Stopping Hedged Gold Scalper...");
        await hedgedGoldScalper.stop();
      }

      // Stop the market data stream FIRST (clears pattern analysis interval)
      if (marketDataStreamCleanup) {
        console.log("[Disconnect] Stopping market data stream and pattern analysis...");
        marketDataStreamCleanup();
        marketDataStreamCleanup = null;
      }
      realDataStreamActive = false;
      
      // Stop MetaAPI WebSocket streaming
      if (metaApiStreamService) {
        console.log("[Disconnect] Stopping MetaAPI WebSocket stream...");
        metaApiStreamService.disconnect();
      }

      // Try to undeploy from MetaAPI if we have a connection
      if (hasMetaApiToken() && account.metaApiAccountId) {
        try {
          const metaApi = getMetaApiService();
          await metaApi.disconnectAccount(account.metaApiAccountId);
        } catch (error) {
          console.log("[Disconnect] MetaAPI disconnect warning (non-fatal):", error);
        }
      }

      // Stop any active simulated data streams
      stopSimulatedDataStream();

      // Delete from database (cascade deletes related records)
      await storage.deleteMt5Account(accountId);
      
      // Clear the cache for this account
      metaApiCache.clearCache();

      console.log("[Disconnect] Account disconnected and all bots/streams stopped");
      res.json({ success: true, message: "Account disconnected successfully. All trading bots stopped." });
    } catch (error: any) {
      console.error("[Disconnect] MT5 disconnect error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get live account info from MetaAPI
  app.get("/api/mt5/live-account-info/:metaApiAccountId", async (req, res) => {
    try {
      const { metaApiAccountId } = req.params;
      const userId = (req.query.userId as string) || 'default-user';
      
      // Try to get user's active token first
      let metaApi;
      const activeToken = await storage.getActiveMetaapiToken(userId);
      
      if (activeToken) {
        const decryptedToken = decrypt(activeToken.token);
        metaApi = getMetaApiServiceWithToken(decryptedToken);
      } else if (hasMetaApiToken()) {
        metaApi = getMetaApiService();
      } else {
        return res.status(400).json({ error: "No MetaAPI token available" });
      }

      const cacheKey = `accountInfo:${metaApiAccountId}`;
      
      const response = await metaApiCache.fetchWithCacheResponse(
        cacheKey,
        'accountInfo',
        'accountInfo',
        async () => {
          return metaApi.getAccountInformation(metaApiAccountId);
        }
      );
      
      res.json({
        ...response.data,
        _meta: {
          isStale: response.isStale,
          lastUpdatedAt: response.lastUpdatedAt,
          rateLimited: response.rateLimited || false,
        }
      });
    } catch (error: any) {
      console.error("Get live account info error:", error);
      const backoff = metaApiCache.getBackoffInfo();
      if (backoff.rateLimited) {
        // Return a placeholder response instead of an error so UI can show "waiting"
        res.json({ 
          balance: null,
          equity: null,
          margin: null,
          freeMargin: null,
          _meta: {
            rateLimited: true,
            retryInMs: backoff.retryInMs,
            message: "Rate limited by MetaAPI - data will refresh automatically",
          }
        });
      } else {
        res.status(500).json({ error: error.message });
      }
    }
  });

  // Get open positions from MetaAPI
  app.get("/api/mt5/positions/:metaApiAccountId", async (req, res) => {
    try {
      const { metaApiAccountId } = req.params;
      const userId = (req.query.userId as string) || 'default-user';
      
      // Try to get user's active token first
      let metaApi;
      const activeToken = await storage.getActiveMetaapiToken(userId);
      
      if (activeToken) {
        const decryptedToken = decrypt(activeToken.token);
        metaApi = getMetaApiServiceWithToken(decryptedToken);
      } else if (hasMetaApiToken()) {
        metaApi = getMetaApiService();
      } else {
        return res.status(400).json({ error: "No MetaAPI token available" });
      }

      const cacheKey = `positions:${metaApiAccountId}`;
      
      const response = await metaApiCache.fetchWithCacheResponse(
        cacheKey,
        'positions',
        'positions',
        async () => {
          return metaApi.getOpenPositions(metaApiAccountId);
        }
      );
      
      res.json({
        positions: response.data,
        _meta: {
          isStale: response.isStale,
          lastUpdatedAt: response.lastUpdatedAt,
          rateLimited: response.rateLimited || false,
        }
      });
    } catch (error: any) {
      console.error("Get positions error:", error);
      const backoff = metaApiCache.getBackoffInfo();
      if (backoff.rateLimited) {
        res.status(429).json({ 
          error: "Rate limited - please wait", 
          retryInMs: backoff.retryInMs,
          rateLimited: true,
          positions: []
        });
      } else {
        res.status(500).json({ error: error.message, positions: [] });
      }
    }
  });

  // Get available symbols from broker
  app.get("/api/mt5/symbols/:metaApiAccountId", async (req, res) => {
    try {
      if (!hasMetaApiToken()) {
        return res.status(400).json({ error: "MetaAPI token not configured" });
      }

      const { metaApiAccountId } = req.params;
      const metaApi = getMetaApiService();
      const symbols = await metaApi.getSymbols(metaApiAccountId);
      
      // Categorize symbols - Forex and CFD only
      const forexSymbols = symbols.filter((s: string) => 
        s.includes('EUR') || s.includes('GBP') || s.includes('JPY') || s.includes('CHF') ||
        s.includes('AUD') || s.includes('CAD') || s.includes('NZD') || s.includes('USD')
      ).filter((s: string) => !s.includes('XAU') && !s.includes('XAG'));
      
      const metalSymbols = symbols.filter((s: string) => 
        s.includes('XAU') || s.includes('XAG') || s.includes('GOLD') || s.includes('SILVER')
      );

      const indexSymbols = symbols.filter((s: string) =>
        s.includes('US30') || s.includes('US100') || s.includes('SPX') || s.includes('NAS') ||
        s.includes('DAX') || s.includes('FTSE') || s.includes('JP225') || s.includes('UK100')
      );
      
      res.json({
        total: symbols.length,
        forex: forexSymbols.slice(0, 30),
        metals: metalSymbols,
        indices: indexSymbols,
        forexCount: forexSymbols.length,
        metalsCount: metalSymbols.length,
        indicesCount: indexSymbols.length
      });
    } catch (error: any) {
      console.error("Get symbols error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get current price for a symbol
  app.get("/api/mt5/price/:metaApiAccountId/:symbol", async (req, res) => {
    try {
      if (!hasMetaApiToken()) {
        return res.status(400).json({ error: "MetaAPI token not configured" });
      }

      const { metaApiAccountId, symbol } = req.params;
      const cacheKey = `price:${metaApiAccountId}:${symbol}`;
      
      const price = await metaApiCache.fetchWithCache(
        cacheKey,
        'prices',
        'prices',
        async () => {
          const metaApi = getMetaApiService();
          return metaApi.getSymbolPrice(metaApiAccountId, symbol);
        }
      );
      res.json(price);
    } catch (error: any) {
      console.error("Get price error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get historical candles
  app.get("/api/mt5/candles/:metaApiAccountId/:symbol/:timeframe", async (req, res) => {
    try {
      if (!hasMetaApiToken()) {
        return res.status(400).json({ error: "MetaAPI token not configured" });
      }

      const { metaApiAccountId, symbol, timeframe } = req.params;
      const limit = parseInt(req.query.limit as string) || 100;
      const cacheKey = `candles:${metaApiAccountId}:${symbol}:${timeframe}:${limit}`;
      
      const candles = await metaApiCache.fetchWithCache(
        cacheKey,
        'candles',
        'candles',
        async () => {
          const metaApi = getMetaApiService();
          return metaApi.getCandles(metaApiAccountId, symbol, timeframe, undefined, limit);
        }
      );
      res.json(candles);
    } catch (error: any) {
      console.error("Get candles error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get risk management data (ATR-based stop loss/take profit)
  app.get("/api/mt5/risk-analysis/:metaApiAccountId/:symbol", async (req, res) => {
    try {
      if (!hasMetaApiToken()) {
        return res.status(400).json({ error: "MetaAPI token not configured" });
      }

      const { metaApiAccountId, symbol } = req.params;
      const riskPercent = parseFloat(req.query.riskPercent as string) || 1;
      const rewardRatio = parseFloat(req.query.rewardRatio as string) || 2;
      
      const metaApi = getMetaApiService();
      const candles = await metaApi.getCandles(metaApiAccountId, symbol, '1m', undefined, 50);
      
      if (!candles || candles.length < 14) {
        return res.status(400).json({ error: "Not enough candle data for ATR calculation" });
      }

      // Calculate ATR (Average True Range) for volatility-based SL/TP
      let atrSum = 0;
      for (let i = 1; i < Math.min(candles.length, 15); i++) {
        const high = candles[i].high;
        const low = candles[i].low;
        const prevClose = candles[i - 1].close;
        
        const tr = Math.max(
          high - low,
          Math.abs(high - prevClose),
          Math.abs(low - prevClose)
        );
        atrSum += tr;
      }
      const atr = atrSum / 14;
      
      // Calculate volatility level
      const currentPrice = candles[candles.length - 1].close;
      const atrPercentage = (atr / currentPrice) * 100;
      let volatility: 'HIGH' | 'MEDIUM' | 'LOW' = 'MEDIUM';
      if (atrPercentage > 0.5) volatility = 'HIGH';
      else if (atrPercentage < 0.2) volatility = 'LOW';
      
      // ATR multipliers based on volatility
      const slMultiplier = volatility === 'HIGH' ? 2.0 : volatility === 'MEDIUM' ? 1.5 : 1.0;
      const tpMultiplier = slMultiplier * rewardRatio; // 1:2 risk/reward ratio
      
      // Calculate adaptive SL/TP distances
      const stopLossDistance = atr * slMultiplier;
      const takeProfitDistance = atr * tpMultiplier;
      
      // Get symbol specs for pip calculations
      const pipSize = symbol.includes('JPY') ? 0.01 : symbol.includes('XAU') ? 0.01 : 0.0001;
      const stopLossPips = Math.round(stopLossDistance / pipSize);
      const takeProfitPips = Math.round(takeProfitDistance / pipSize);
      
      res.json({
        symbol,
        atr,
        atrPercentage,
        volatility,
        riskPercent,
        rewardRatio,
        stopLossDistance,
        takeProfitDistance,
        stopLossPips,
        takeProfitPips,
        currentPrice,
        recommendedSL: {
          buy: currentPrice - stopLossDistance,
          sell: currentPrice + stopLossDistance
        },
        recommendedTP: {
          buy: currentPrice + takeProfitDistance,
          sell: currentPrice - takeProfitDistance
        }
      });
    } catch (error: any) {
      console.error("Risk analysis error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  const SERVER_ENFORCED_MAX_DAILY_LOSS_PERCENT = 5;

  // Daily Loss Tracking Routes
  app.get("/api/risk/daily-loss/:mt5AccountId", async (req, res) => {
    try {
      const { mt5AccountId } = req.params;
      
      const mt5Account = await storage.getMt5Account(mt5AccountId);
      if (!mt5Account || !mt5Account.metaApiAccountId) {
        return res.status(404).json({ error: "Account not found" });
      }
      
      const metaApi = getMetaApiService();
      const accountInfo = await metaApi.getAccountInformation(mt5Account.metaApiAccountId);
      const accountBalance = accountInfo.balance || 100;
      
      const maxLossPercent = SERVER_ENFORCED_MAX_DAILY_LOSS_PERCENT;
      
      const today = new Date().toISOString().split('T')[0];
      const result = await storage.checkDailyLossLimit(mt5AccountId, today, accountBalance, maxLossPercent);
      
      res.json({
        date: today,
        currentLoss: result.currentLoss,
        maxLoss: result.maxLoss,
        isLocked: result.isLocked,
        lossPercent: accountBalance > 0 ? (result.currentLoss / accountBalance) * 100 : 0,
        remainingLoss: Math.max(0, result.maxLoss - result.currentLoss)
      });
    } catch (error: any) {
      console.error("Daily loss check error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/risk/record-loss", async (req, res) => {
    try {
      const { mt5AccountId, lossAmount } = req.body;
      
      if (!mt5AccountId || lossAmount === undefined) {
        return res.status(400).json({ error: "Missing mt5AccountId or lossAmount" });
      }
      
      const maxLossPercent = SERVER_ENFORCED_MAX_DAILY_LOSS_PERCENT;
      
      const today = new Date().toISOString().split('T')[0];
      const result = await storage.updateDailyLoss(mt5AccountId, today, Math.abs(lossAmount), maxLossPercent);
      
      res.json({
        success: true,
        totalLoss: parseFloat(result.totalLoss),
        tradeCount: result.tradeCount
      });
    } catch (error: any) {
      console.error("Record loss error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/risk/can-trade/:mt5AccountId", async (req, res) => {
    try {
      const { mt5AccountId } = req.params;
      
      const mt5Account = await storage.getMt5Account(mt5AccountId);
      if (!mt5Account || !mt5Account.metaApiAccountId) {
        return res.status(404).json({ error: "Account not found" });
      }
      
      const metaApi = getMetaApiService();
      const accountInfo = await metaApi.getAccountInformation(mt5Account.metaApiAccountId);
      const accountBalance = accountInfo.balance || 100;
      
      const maxLossPercent = SERVER_ENFORCED_MAX_DAILY_LOSS_PERCENT;
      
      const today = new Date().toISOString().split('T')[0];
      const { isLocked, currentLoss, maxLoss } = await storage.checkDailyLossLimit(mt5AccountId, today, accountBalance, maxLossPercent);
      
      res.json({
        canTrade: !isLocked,
        reason: isLocked 
          ? `Daily loss limit reached ($${currentLoss.toFixed(2)} of $${maxLoss.toFixed(2)} max)` 
          : `Risk OK: $${currentLoss.toFixed(2)} / $${maxLoss.toFixed(2)} (${((currentLoss/maxLoss)*100).toFixed(1)}% of limit)`,
        currentLoss,
        maxLoss,
        remainingCapacity: Math.max(0, maxLoss - currentLoss)
      });
    } catch (error: any) {
      console.error("Can trade check error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Daily Profit Routes
  app.get("/api/risk/daily-profit/:mt5AccountId", async (req, res) => {
    try {
      const { mt5AccountId } = req.params;
      const today = new Date().toISOString().split('T')[0];
      
      const result = await storage.getDailyPnLSummary(mt5AccountId, today);
      
      res.json({
        date: today,
        ...result
      });
    } catch (error: any) {
      console.error("Daily profit check error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/risk/record-profit", async (req, res) => {
    try {
      const { mt5AccountId, profitAmount, isWin } = req.body;
      
      if (!mt5AccountId || profitAmount === undefined || isWin === undefined) {
        return res.status(400).json({ error: "Missing mt5AccountId, profitAmount, or isWin" });
      }
      
      const today = new Date().toISOString().split('T')[0];
      const result = await storage.updateDailyProfit(mt5AccountId, today, Math.abs(profitAmount), isWin);
      
      res.json({
        success: true,
        totalProfit: parseFloat(result.totalProfit),
        winningTrades: result.winningTrades,
        losingTrades: result.losingTrades,
        netPnL: parseFloat(result.netPnL)
      });
    } catch (error: any) {
      console.error("Record profit error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Withdrawal Request Routes
  app.post("/api/withdrawals/request", async (req, res) => {
    try {
      const { mt5AccountId, amount, recipientEmail, recipientName, notes } = req.body;
      
      if (!mt5AccountId || !amount || !recipientEmail || !recipientName) {
        return res.status(400).json({ error: "Missing required fields: mt5AccountId, amount, recipientEmail, recipientName" });
      }

      if (parseFloat(amount) <= 0) {
        return res.status(400).json({ error: "Withdrawal amount must be greater than 0" });
      }

      const mt5Account = await storage.getMt5Account(mt5AccountId);
      if (!mt5Account) {
        return res.status(404).json({ error: "Account not found" });
      }

      const withdrawal = await storage.createWithdrawalRequest({
        mt5AccountId,
        amount: amount.toString(),
        recipientEmail,
        recipientName,
        notes: notes || null,
      });

      res.json({ 
        success: true, 
        withdrawal,
        message: "Withdrawal request submitted successfully. Processing typically takes 1-3 business days."
      });
    } catch (error: any) {
      console.error("Withdrawal request error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/withdrawals/:mt5AccountId", async (req, res) => {
    try {
      const { mt5AccountId } = req.params;
      const withdrawals = await storage.getWithdrawalRequests(mt5AccountId);
      res.json(withdrawals);
    } catch (error: any) {
      console.error("Get withdrawals error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/withdrawals/status/:withdrawalId", async (req, res) => {
    try {
      const { withdrawalId } = req.params;
      const withdrawal = await storage.getWithdrawalRequest(withdrawalId);
      
      if (!withdrawal) {
        return res.status(404).json({ error: "Withdrawal request not found" });
      }
      
      res.json(withdrawal);
    } catch (error: any) {
      console.error("Get withdrawal status error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Trade Journal Routes
  app.get("/api/journal/:mt5AccountId", async (req, res) => {
    try {
      const { mt5AccountId } = req.params;
      const { limit, category } = req.query;
      
      let entries;
      if (category && typeof category === 'string') {
        entries = await storage.getJournalEntriesByCategory(mt5AccountId, category);
      } else {
        entries = await storage.getJournalEntries(mt5AccountId, limit ? parseInt(limit as string) : 50);
      }
      
      res.json(entries);
    } catch (error: any) {
      console.error("Get journal entries error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/journal/:mt5AccountId/stats", async (req, res) => {
    try {
      const { mt5AccountId } = req.params;
      const { days } = req.query;
      
      const { journalAnalysis } = await import("./services/journalAnalysis");
      const stats = await journalAnalysis.getJournalStats(mt5AccountId, days ? parseInt(days as string) : 30);
      
      res.json(stats);
    } catch (error: any) {
      console.error("Get journal stats error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/journal/:mt5AccountId/insights", async (req, res) => {
    try {
      const { mt5AccountId } = req.params;
      const { type } = req.query;
      
      if (type && typeof type === 'string') {
        const insights = await storage.getJournalInsightsByType(mt5AccountId, type);
        res.json(insights);
      } else {
        const { journalAnalysis } = await import("./services/journalAnalysis");
        const topInsights = await journalAnalysis.getTopInsights(mt5AccountId);
        res.json(topInsights);
      }
    } catch (error: any) {
      console.error("Get journal insights error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/journal/entry/:entryId", async (req, res) => {
    try {
      const { entryId } = req.params;
      const entry = await storage.getJournalEntry(entryId);
      
      if (!entry) {
        return res.status(404).json({ error: "Journal entry not found" });
      }
      
      res.json(entry);
    } catch (error: any) {
      console.error("Get journal entry error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.put("/api/journal/entry/:entryId", async (req, res) => {
    try {
      const { entryId } = req.params;
      const { userNotes, tags } = req.body;
      
      await storage.updateJournalEntry(entryId, { userNotes, tags });
      const updatedEntry = await storage.getJournalEntry(entryId);
      
      res.json(updatedEntry);
    } catch (error: any) {
      console.error("Update journal entry error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Close a position
  app.post("/api/mt5/close-position", async (req, res) => {
    try {
      if (!hasMetaApiToken()) {
        return res.status(400).json({ error: "MetaAPI token not configured" });
      }

      const { metaApiAccountId, positionId } = req.body;
      
      if (!metaApiAccountId || !positionId) {
        return res.status(400).json({ error: "Missing metaApiAccountId or positionId" });
      }

      const metaApi = getMetaApiService();
      
      // Get position details before closing
      let positionDetails: any = null;
      try {
        const positions = await metaApi.getOpenPositions(metaApiAccountId);
        positionDetails = positions.find((p: any) => p.id === positionId);
      } catch (e) {
        console.log("Could not fetch position details before closing");
      }
      
      await metaApi.closePosition(metaApiAccountId, positionId);
      
      // Broadcast trade closed with full details
      if (positionDetails) {
        broadcast({
          type: "TRADE_CLOSED",
          trade: {
            symbol: positionDetails.symbol,
            type: positionDetails.type,
            volume: positionDetails.volume,
            closePrice: positionDetails.currentPrice,
            profit: positionDetails.profit || 0
          }
        });
      } else {
        // Fallback to simple broadcast
        broadcast({
          type: "POSITION_CLOSED",
          positionId
        });
      }

      res.json({ success: true });
    } catch (error: any) {
      console.error("Close position error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/mt5/account-info/:accountId", async (req, res) => {
    try {
      const { accountId } = req.params;
      const mt5Account = await storage.getMt5Account(accountId);
      
      if (!mt5Account || !mt5Account.metaApiAccountId) {
        return res.status(404).json({ error: "Account not found or not connected" });
      }

      const metaApi = getMetaApiService();
      const accountInfo = await metaApi.getAccountInformation(mt5Account.metaApiAccountId);
      
      res.json(accountInfo);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Trade Routes
  app.post("/api/trades/execute", async (req, res) => {
    try {
      if (!hasMetaApiToken()) {
        return res.status(400).json({ 
          error: "MetaAPI token not configured",
          needsToken: true
        });
      }

      // SAFETY: Only allow trades when real data stream is active
      if (!realDataStreamActive) {
        return res.status(400).json({ 
          error: "Cannot execute trade: Live data stream not active. Please connect your MT5 account.",
          notConnected: true
        });
      }

      // SAFETY: Verify we've received recent live data (within last 30 seconds)
      const maxDataAge = 30000; // 30 seconds
      if (!lastSuccessfulPriceFetch || (Date.now() - lastSuccessfulPriceFetch.getTime()) > maxDataAge) {
        return res.status(400).json({ 
          error: "Cannot execute trade: No recent live price data. Please wait for connection to stabilize.",
          staleData: true
        });
      }

      const { mt5AccountId, symbol, type, volume, stopLoss, takeProfit } = req.body;

      if (!mt5AccountId || !symbol || !type || !volume) {
        return res.status(400).json({ error: "Missing required fields: mt5AccountId, symbol, type, volume" });
      }

      const mt5Account = await storage.getMt5Account(mt5AccountId);
      if (!mt5Account) {
        return res.status(404).json({ error: "MT5 account not found" });
      }
      
      if (!mt5Account.metaApiAccountId) {
        return res.status(400).json({ error: "MT5 account not connected to MetaAPI" });
      }

      const metaApi = getMetaApiService();
      const result = await metaApi.executeTrade(
        mt5Account.metaApiAccountId,
        symbol,
        type,
        parseFloat(volume),
        stopLoss ? parseFloat(stopLoss) : undefined,
        takeProfit ? parseFloat(takeProfit) : undefined
      );

      // Save trade to database
      const trade = await storage.createTrade({
        mt5AccountId,
        symbol,
        type,
        volume: volume.toString(),
        openPrice: result.price?.toString() || "0",
        stopLoss: stopLoss?.toString(),
        takeProfit: takeProfit?.toString(),
        status: "OPEN",
        orderId: result.orderId
      });

      // Broadcast trade execution
      broadcast({
        type: "TRADE_EXECUTED",
        trade
      });

      res.json({ success: true, trade, result });
    } catch (error: any) {
      console.error("Trade execution error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/trades/:mt5AccountId", async (req, res) => {
    try {
      const { mt5AccountId } = req.params;
      const trades = await storage.getTradesByAccountId(mt5AccountId);
      res.json(trades);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/trades/:mt5AccountId/open", async (req, res) => {
    try {
      const { mt5AccountId } = req.params;
      const trades = await storage.getOpenTrades(mt5AccountId);
      res.json(trades);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/trades/:tradeId/close", async (req, res) => {
    try {
      const { tradeId } = req.params;
      const trade = await storage.getTrade(tradeId);

      if (!trade) {
        return res.status(404).json({ error: "Trade not found" });
      }

      const mt5Account = await storage.getMt5Account(trade.mt5AccountId);
      if (!mt5Account || !mt5Account.metaApiAccountId) {
        return res.status(404).json({ error: "MT5 account not found" });
      }

      const metaApi = getMetaApiService();
      
      // Get position details before closing
      let positionDetails: any = null;
      try {
        const positions = await metaApi.getOpenPositions(mt5Account.metaApiAccountId);
        positionDetails = positions.find((p: any) => p.id === trade.orderId);
      } catch (e) {
        console.log("Could not fetch position details before closing");
      }
      
      await metaApi.closePosition(mt5Account.metaApiAccountId, trade.orderId!);

      await storage.updateTrade(tradeId, {
        status: "CLOSED",
        closedAt: new Date()
      });
      
      // Broadcast trade closed with full details
      if (positionDetails) {
        broadcast({
          type: "TRADE_CLOSED",
          trade: {
            symbol: positionDetails.symbol || trade.symbol,
            type: positionDetails.type || trade.type,
            volume: positionDetails.volume || trade.volume,
            closePrice: positionDetails.currentPrice,
            profit: positionDetails.profit || 0
          }
        });
      }

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Pattern Routes
  app.get("/api/patterns/:mt5AccountId", async (req, res) => {
    try {
      const { mt5AccountId } = req.params;
      const patterns = await storage.getRecentPatterns(mt5AccountId);
      res.json(patterns);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Signal Routes
  app.get("/api/signals", async (req, res) => {
    try {
      const signals = await storage.getRecentSignals();
      res.json(signals);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ==================== AI SIGNAL SCANNER ROUTES ====================
  
  // Set up AI Scanner callbacks for WebSocket broadcasting
  aiSignalScanner.setSignalCallback((signal: TradeSignal) => {
    broadcast({
      type: "AI_SIGNAL",
      signal: {
        id: signal.id,
        symbol: signal.symbol,
        action: signal.action,
        confidence: signal.confidence,
        confluenceScore: signal.confluenceScore,
        pattern: signal.pattern,
        grade: signal.grade,
        adaptiveTP: signal.adaptiveTP,
        adaptiveSL: signal.adaptiveSL,
        probability: signal.probability,
        riskRewardRatio: signal.riskRewardRatio,
        reason: signal.reason,
        timestamp: signal.timestamp
      }
    });
  });

  aiSignalScanner.setTradeExecutedCallback((tradeData: any) => {
    broadcast({
      type: "AI_TRADE_EXECUTED",
      data: tradeData
    });
  });

  // Get AI Scanner status
  app.get("/api/ai-scanner/status", (req, res) => {
    res.json(aiSignalScanner.getStatus());
  });

  // Start AI Scanner
  app.post("/api/ai-scanner/start", async (req, res) => {
    try {
      const { metaApiAccountId, autoExecute, maxDailyTrades, dbAccountId } = req.body;
      
      if (metaApiAccountId) {
        aiSignalScanner.setMetaApiAccountId(metaApiAccountId);
        
        // Resolve and set database account ID for journal entries
        let resolvedDbAccountId = dbAccountId;
        if (!resolvedDbAccountId) {
          // Auto-resolve from connected accounts using metaApiAccountId
          try {
            const accounts = await storage.getMt5AccountsByUserId('default-user');
            const matchingAccount = accounts.find(a => a.metaApiAccountId === metaApiAccountId);
            if (matchingAccount) {
              resolvedDbAccountId = matchingAccount.id;
              console.log('[AI Scanner] Auto-resolved database account ID:', resolvedDbAccountId);
            }
          } catch (e) {
            console.log('[AI Scanner] Could not auto-resolve database account ID');
          }
        }
        if (resolvedDbAccountId) {
          aiSignalScanner.setDbAccountId(resolvedDbAccountId);
        }
        
        // Inject user's MetaAPI service with their active token
        try {
          const activeToken = await storage.getActiveMetaapiToken('default-user');
          if (activeToken) {
            const decryptedToken = decrypt(activeToken.token);
            const metaApiService = getMetaApiServiceWithToken(decryptedToken);
            aiSignalScanner.setMetaApiService(metaApiService);
            hedgedGoldScalper.setMetaApiService(metaApiService);
            console.log(`[AI Scanner] Injected user MetaAPI service: ${activeToken.label}`);
          } else {
            console.log('[AI Scanner] No active user token found, using environment token');
          }
        } catch (e) {
          console.log('[AI Scanner] Error getting user token, falling back to env token:', e);
        }
        
        // Get account balance for position sizing using the correct service
        try {
          const activeToken = await storage.getActiveMetaapiToken('default-user');
          let metaApi;
          if (activeToken) {
            metaApi = getMetaApiServiceWithToken(decrypt(activeToken.token));
          } else {
            metaApi = getMetaApiService();
          }
          const accountInfo = await metaApi.getAccountInformation(metaApiAccountId);
          if (accountInfo?.balance) {
            aiSignalScanner.setAccountBalance(accountInfo.balance);
          }
        } catch (e) {
          console.log('[AI Scanner] Could not fetch account balance');
        }
      }
      
      if (typeof autoExecute === 'boolean') {
        aiSignalScanner.setAutoExecute(autoExecute);
      }
      
      if (typeof maxDailyTrades === 'number') {
        aiSignalScanner.setMaxDailyTrades(maxDailyTrades);
      }
      
      await aiSignalScanner.start();
      
      res.json({ 
        success: true, 
        message: 'AI Scanner started',
        status: aiSignalScanner.getStatus()
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Stop AI Scanner
  app.post("/api/ai-scanner/stop", (req, res) => {
    aiSignalScanner.stop();
    res.json({ 
      success: true, 
      message: 'AI Scanner stopped',
      status: aiSignalScanner.getStatus()
    });
  });

  // Toggle XAUUSD Scalping Mode
  app.post("/api/ai-scanner/xauusd-mode", (req, res) => {
    const { enabled } = req.body;
    aiSignalScanner.setXauusdScalpingMode(enabled === true);
    res.json({ 
      success: true, 
      message: enabled ? 'XAUUSD Scalping Mode ENABLED - Only trading Gold' : 'XAUUSD Mode DISABLED - All symbols active',
      xauusdScalpingMode: aiSignalScanner.isXauusdScalpingMode(),
      status: aiSignalScanner.getStatus()
    });
  });

  // ==================== SMART HEDGE MODE ROUTES ====================
  
  // Start Smart Hedge Mode
  app.post("/api/ai-scanner/smart-hedge/start", async (req, res) => {
    try {
      await aiSignalScanner.startSmartHedgeMode();
      res.json({ 
        success: true, 
        message: 'Smart Hedge Mode started - Opening test trade',
        status: aiSignalScanner.getSmartHedgeStatus()
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // Stop Smart Hedge Mode
  app.post("/api/ai-scanner/smart-hedge/stop", async (req, res) => {
    try {
      await aiSignalScanner.stopSmartHedgeMode();
      res.json({ 
        success: true, 
        message: 'Smart Hedge Mode stopped',
        status: aiSignalScanner.getSmartHedgeStatus()
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // Get Smart Hedge Mode status
  app.get("/api/ai-scanner/smart-hedge/status", (req, res) => {
    res.json(aiSignalScanner.getSmartHedgeStatus());
  });

  // ==================== GOLD EA BULK TRADING ROUTES ====================
  
  // Get Gold EA bulk position status
  app.get("/api/gold-ea/bulk-status", (req, res) => {
    try {
      const status = goldExpertAdvisor.getBulkPositionStatus();
      const config = goldExpertAdvisor.getConfig();
      res.json({
        ...status,
        bulkConfig: config.bulkTrading
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // Close all Gold EA bulk positions
  app.post("/api/gold-ea/bulk-close", async (req, res) => {
    try {
      const { reason } = req.body;
      const result = await goldExpertAdvisor.closeAllBulkPositions(reason || 'Manual bulk close');
      
      // Broadcast bulk close event
      broadcast({
        type: "GOLD_BULK_CLOSED",
        data: result
      });
      
      res.json({ 
        success: true, 
        ...result,
        message: `Closed ${result.closed} bulk positions`
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // Update Gold EA bulk trading config
  app.post("/api/gold-ea/bulk-config", (req, res) => {
    try {
      const { enabled, minAIScoreForBulk, positionsPerBulk, lotSizeMultiplier } = req.body;
      
      const currentConfig = goldExpertAdvisor.getConfig();
      const updatedBulkConfig = {
        ...currentConfig.bulkTrading,
        ...(enabled !== undefined && { enabled }),
        ...(minAIScoreForBulk !== undefined && { minAIScoreForBulk }),
        ...(positionsPerBulk !== undefined && { positionsPerBulk }),
        ...(lotSizeMultiplier !== undefined && { lotSizeMultiplier })
      };
      
      goldExpertAdvisor.updateConfig({ bulkTrading: updatedBulkConfig });
      
      res.json({ 
        success: true, 
        message: 'Bulk trading configuration updated',
        bulkConfig: updatedBulkConfig
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // ==================== END GOLD EA BULK TRADING ROUTES ====================

  // ==================== HEDGED GOLD SCALPER ROUTES ====================
  
  // Get hedged bot status
  app.get("/api/hedge-bot/status", (req, res) => {
    try {
      const status = hedgedGoldScalper.getStatus();
      res.json(status);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // Start hedged bot
  app.post("/api/hedge-bot/start", async (req, res) => {
    try {
      const { metaApiAccountId } = req.body;
      
      if (metaApiAccountId) {
        hedgedGoldScalper.setAccountId(metaApiAccountId);
      }
      
      await hedgedGoldScalper.start();
      
      broadcast({
        type: "HEDGE_BOT_STARTED",
        data: hedgedGoldScalper.getStatus()
      });
      
      res.json({ 
        success: true, 
        message: 'Hedged Gold Scalper started',
        status: hedgedGoldScalper.getStatus()
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // Stop hedged bot
  app.post("/api/hedge-bot/stop", async (req, res) => {
    try {
      await hedgedGoldScalper.stop();
      
      broadcast({
        type: "HEDGE_BOT_STOPPED",
        data: hedgedGoldScalper.getStatus()
      });
      
      res.json({ 
        success: true, 
        message: 'Hedged Gold Scalper stopped',
        status: hedgedGoldScalper.getStatus()
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // Update hedged bot config
  app.post("/api/hedge-bot/config", (req, res) => {
    try {
      const { enabled, lotSize, winThreshold, lossThresholdAbs, takeProfitPips, cooldownSeconds } = req.body;
      
      hedgedGoldScalper.updateConfig({
        ...(enabled !== undefined && { enabled }),
        ...(lotSize !== undefined && { lotSize: Math.abs(lotSize) }),
        ...(winThreshold !== undefined && { winThreshold: Math.abs(winThreshold) }),
        ...(lossThresholdAbs !== undefined && { lossThresholdAbs: Math.abs(lossThresholdAbs) }),
        ...(takeProfitPips !== undefined && { takeProfitPips: Math.abs(takeProfitPips) }),
        ...(cooldownSeconds !== undefined && { cooldownSeconds: Math.abs(cooldownSeconds) })
      });
      
      res.json({ 
        success: true, 
        message: 'Hedge bot configuration updated',
        config: hedgedGoldScalper.getConfig()
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // ==================== END HEDGED GOLD SCALPER ROUTES ====================

  // Get signal history
  app.get("/api/ai-scanner/signals", (req, res) => {
    const signals = aiSignalScanner.getSignalHistory();
    res.json(signals);
  });

  // Get latest scan results
  app.get("/api/ai-scanner/scan-results", (req, res) => {
    const results = aiSignalScanner.getLastScanResults();
    const response: any = {};
    results.forEach((value, key) => {
      response[key] = value;
    });
    res.json(response);
  });

  // Configure AI Scanner
  app.post("/api/ai-scanner/configure", async (req, res) => {
    try {
      const { metaApiAccountId, autoExecute, maxDailyTrades, accountBalance } = req.body;
      
      if (metaApiAccountId) {
        aiSignalScanner.setMetaApiAccountId(metaApiAccountId);
      }
      
      if (typeof autoExecute === 'boolean') {
        aiSignalScanner.setAutoExecute(autoExecute);
      }
      
      if (typeof maxDailyTrades === 'number') {
        aiSignalScanner.setMaxDailyTrades(maxDailyTrades);
      }
      
      if (typeof accountBalance === 'number') {
        aiSignalScanner.setAccountBalance(accountBalance);
      }
      
      res.json({ 
        success: true, 
        message: 'AI Scanner configured',
        status: aiSignalScanner.getStatus()
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ==================== END AI SIGNAL SCANNER ROUTES ====================

  // Stop simulated data stream
  function stopSimulatedDataStream() {
    if (simulatedDataInterval) {
      clearInterval(simulatedDataInterval);
      simulatedDataInterval = null;
    }
    if (simulatedPatternInterval) {
      clearInterval(simulatedPatternInterval);
      simulatedPatternInterval = null;
    }
    console.log('Stopped simulated data stream');
  }

  // Real-time WebSocket streaming function - TRUE zero-latency like MetaTrader
  async function startWebSocketStreaming(metaApiAccountId: string, mt5AccountId: string) {
    if (!hasMetaApiToken()) {
      console.log('MetaAPI token not configured, skipping WebSocket stream');
      return null;
    }

    const token = process.env.METAAPI_TOKEN!;
    
    console.log('[Real-Time] Initializing WebSocket streaming for true zero-latency data...');

    metaApiStreamService = new MetaApiStreamService(token, metaApiAccountId, {
      onPrice: (tick: TickData) => {
        // Broadcast tick immediately to all clients - TRUE real-time!
        broadcast({
          type: "PRICE_UPDATE",
          symbol: tick.symbol,
          bid: tick.bid,
          ask: tick.ask,
          time: tick.time,
          brokerTime: tick.brokerTime,
          realtime: true
        });
        lastSuccessfulPriceFetch = new Date();
        
        // Update position trackers with real-time profit for peak tracking
        aiSignalScanner.updateTrackersOnTick(tick.symbol, tick.bid, tick.ask);
      },
      onAccountUpdate: (data: any) => {
        broadcast({
          type: "ACCOUNT_UPDATE",
          account: {
            balance: data.balance,
            equity: data.equity,
            margin: data.margin,
            freeMargin: data.freeMargin,
            leverage: data.leverage,
            currency: data.currency,
            broker: data.broker,
            server: data.server,
            platform: data.platform
          },
          realtime: true
        });
      },
      onPositionUpdate: (positions: any[]) => {
        broadcast({
          type: "POSITIONS_UPDATE",
          positions,
          realtime: true
        });
      },
      onError: (error: any) => {
        console.error('[Real-Time] WebSocket error:', error);
      },
      onConnected: () => {
        console.log('[Real-Time] WebSocket streaming CONNECTED - Zero latency active!');
        realDataStreamActive = true;
      },
      onDisconnected: () => {
        console.log('[Real-Time] WebSocket streaming disconnected');
      }
    });

    try {
      await metaApiStreamService.connect();
      console.log('[Real-Time] WebSocket streaming initialized successfully');
      
      return () => {
        if (metaApiStreamService) {
          metaApiStreamService.disconnect();
          metaApiStreamService = null;
        }
      };
    } catch (error) {
      console.error('[Real-Time] Failed to start WebSocket streaming:', error);
      return null;
    }
  }

  // Market data streaming function using polling (REST API approach)
  // OPTIMIZED: Fast polling for near real-time when WebSocket unavailable
  async function startMarketDataStream(metaApiAccountId: string, mt5AccountId: string) {
    if (!hasMetaApiToken()) {
      console.log('MetaAPI token not configured, skipping market data stream');
      return;
    }

    // Try WebSocket streaming first for true zero-latency
    if (useWebSocketStreaming) {
      const wsCleanup = await startWebSocketStreaming(metaApiAccountId, mt5AccountId);
      if (wsCleanup) {
        console.log('[Real-Time] Using WebSocket streaming for zero latency');
        const metaApi = getMetaApiService();
        const forexSymbols = ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'XAUUSD', 'EURGBP', 'EURJPY', 'GBPJPY', 'USDCAD', 'USDCHF', 'NZDUSD', 'XAGUSD'];
        const symbols = forexSymbols;
        
        // ULTRA-FAST position broadcast with LIVE PRICE COMPUTATION
        let positionCache: any[] = [];
        let lastPositionFetch = 0;
        const livePriceCache: Map<string, { bid: number; ask: number; time: number }> = new Map();
        
        // Fast price polling for position symbols - get real-time prices
        const pricePollingInterval = setInterval(async () => {
          try {
            // Get unique symbols from positions
            const positionSymbols = new Set(positionCache.map((p: any) => p.symbol));
            if (positionSymbols.size === 0) return;
            
            // Fetch prices for each position symbol
            for (const symbol of positionSymbols) {
              try {
                const price = await metaApi.getSymbolPrice(metaApiAccountId, symbol);
                if (price) {
                  livePriceCache.set(symbol, { bid: price.bid, ask: price.ask, time: Date.now() });
                  
                  // Broadcast price update for this symbol
                  broadcast({
                    type: "PRICE_UPDATE",
                    symbol,
                    bid: price.bid,
                    ask: price.ask,
                    time: new Date().toISOString(),
                    source: 'metaapi'
                  });
                }
              } catch (e) { /* Silent fail for individual symbol */ }
            }
          } catch (e) { /* Silent fail */ }
        }, 200); // Poll prices every 200ms for position symbols
        
        const positionBroadcastInterval = setInterval(async () => {
          try {
            // Fetch positions every 500ms, broadcast cached data in between
            const now = Date.now();
            if (now - lastPositionFetch > 500) {
              const positions = await metaApiCache.fetchWithCacheResponse(
                `positions-${metaApiAccountId}`,
                'positions',
                'live',
                () => metaApi.getOpenPositions(metaApiAccountId)
              );
              if (positions) {
                positionCache = positions || [];
                lastPositionFetch = now;
              }
            }
            
            // Always broadcast positions with LIVE PRICES and analytics
            if (positionCache.length > 0) {
              const analytics = aiSignalScanner.getPositionAnalytics();
              
              // Compute live profit using cached prices
              const positionsWithLivePrices = positionCache.map((p: any) => {
                const priceData = livePriceCache.get(p.symbol);
                const posAnalytics = analytics.get(p.id);
                
                // Use live price if available, otherwise use position's current price
                let currentPrice = p.currentPrice;
                let liveProfit = p.profit;
                
                if (priceData) {
                  currentPrice = p.type?.includes('BUY') ? priceData.bid : priceData.ask;
                  
                  // Recompute profit from live price
                  const isGold = p.symbol?.includes('XAU');
                  const isSilver = p.symbol?.includes('XAG');
                  const isJPY = p.symbol?.includes('JPY');
                  const pipMultiplier = isGold ? 1 : isSilver ? 1 : isJPY ? 100 : 10000;
                  const pipValue = isGold ? 10 : isSilver ? 50 : isJPY ? 0.0093 : 10;
                  
                  const priceDiff = p.type?.includes('BUY') 
                    ? currentPrice - p.openPrice 
                    : p.openPrice - currentPrice;
                  const pipsGain = priceDiff * pipMultiplier;
                  liveProfit = Math.round(pipsGain * pipValue * p.volume * 100) / 100;
                }
                
                return {
                  ...p,
                  currentPrice,
                  profit: liveProfit,
                  profitPercent: posAnalytics?.profitPercent || 0,
                  peakProfit: posAnalytics?.peakProfit || 0,
                  peakProfitPercent: posAnalytics?.peakProfitPercent || 0,
                  trailDownActive: posAnalytics?.trailDownActive || false,
                  hasTrailingStop: posAnalytics?.hasTrailingStop || false,
                  hasBreakEven: posAnalytics?.hasBreakEven || false
                };
              });
              
              broadcast({
                type: "POSITIONS_UPDATE",
                positions: positionsWithLivePrices
              });
            }
          } catch (e) { /* Silent fail for position updates */ }
        }, 50); // 50ms = 20 FPS position updates
        
        // Account info broadcast every 100ms for near real-time
        let accountCache: any = null;
        let lastAccountFetch = 0;
        
        const accountBroadcastInterval = setInterval(async () => {
          try {
            const now = Date.now();
            if (now - lastAccountFetch > 500) {
              const accountInfo = await metaApiCache.fetchWithCacheResponse(
                `account-${metaApiAccountId}`,
                'account',
                'live',
                () => metaApi.getAccountInformation(metaApiAccountId)
              );
              if (accountInfo) {
                accountCache = accountInfo;
                lastAccountFetch = now;
              }
            }
            
            if (accountCache) {
              broadcast({
                type: "ACCOUNT_UPDATE",
                account: {
                  balance: accountCache.balance,
                  equity: accountCache.equity,
                  margin: accountCache.margin,
                  freeMargin: accountCache.freeMargin,
                  leverage: accountCache.leverage,
                  currency: accountCache.currency,
                  broker: accountCache.broker,
                  server: accountCache.server,
                  platform: accountCache.platform
                }
              });
            }
          } catch (e) { /* Silent fail */ }
        }, 100); // 100ms = 10 FPS account updates
        
        // AI Status broadcast every 100ms for instant feedback
        const aiStatusBroadcastInterval = setInterval(async () => {
          try {
            const scanner = aiSignalScanner;
            if (scanner) {
              const status = scanner.getStatus();
              broadcast({
                type: "AI_STATUS_UPDATE",
                status
              });
            }
          } catch (e) { /* Silent fail */ }
        }, 100); // 100ms = 10 FPS AI status
        
        // Pattern analysis every 10 seconds
        const patternInterval = setInterval(async () => {
          for (const symbol of symbols) {
            try {
              const candles = await metaApi.getCandles(metaApiAccountId, symbol, '1m', undefined, 100);
              if (candles && candles.length > 0) {
                const formattedCandles = candles.map((c: any) => ({
                  open: c.open, high: c.high, low: c.low, close: c.close,
                  time: new Date(c.time), volume: c.volume || c.tickVolume || 0
                }));
                const analysisResult = patternRecognitionService.analyzeWithContext(formattedCandles);
                if (analysisResult.patterns.length > 0) {
                  broadcast({ type: "PATTERNS_UPDATE", symbol, patterns: analysisResult.patterns });
                }
              }
            } catch (e) { /* Silent fail */ }
          }
        }, 10000);

        return () => {
          clearInterval(pricePollingInterval);
          clearInterval(positionBroadcastInterval);
          clearInterval(accountBroadcastInterval);
          clearInterval(aiStatusBroadcastInterval);
          clearInterval(patternInterval);
          wsCleanup();
        };
      }
    }

    // Fallback to fast polling if WebSocket unavailable
    console.log('[Real-Time] Using fast polling mode (1s intervals)');
    realDataStreamActive = true;

    try {
      const metaApi = getMetaApiService();
      // Priority symbols for fast polling - Forex and CFD only
      const forexSymbols = ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'XAUUSD', 'EURGBP', 'EURJPY', 'GBPJPY', 'USDCAD', 'USDCHF', 'NZDUSD', 'XAGUSD'];
      const symbols = forexSymbols;

      // Poll for prices every 15 seconds (was 5s) to reduce API calls
      const pollPrices = async () => {
        let successCount = 0;
        for (const symbol of symbols) {
          try {
            const price = await metaApi.getSymbolPrice(metaApiAccountId, symbol);
            
            // Broadcast live price to all clients
            broadcast({
              type: "PRICE_UPDATE",
              symbol,
              bid: price.bid,
              ask: price.ask,
              time: new Date().toISOString()
            });
            successCount++;
          } catch (error: any) {
            // Only log non-rate-limit errors to reduce noise
            if (!error.message?.includes('Rate') && !error.message?.includes('quota')) {
              console.error(`Failed to fetch price for ${symbol}:`, error.message);
            }
          }
        }
        
        // Track successful price fetches
        if (successCount > 0) {
          lastSuccessfulPriceFetch = new Date();
        }
      };

      // Analyze patterns with real-time data validation (reduced frequency for rate limits)
      const analyzePatterns = async () => {
        console.log('[Pattern Analysis] Starting real-time pattern scan on priority symbols...');
        for (const symbol of symbols) {
          try {
            // Fetch fresh candle data from MetaAPI
            const candles = await metaApi.getCandles(metaApiAccountId, symbol, '1m', undefined, 100);
            
            if (!candles || candles.length === 0) {
              console.log(`[Pattern Analysis] ${symbol}: No candle data available`);
              continue;
            }
            
            // Format candles with volume for enhanced analysis
            const formattedCandles = candles.map((c: any) => ({
              open: c.open,
              high: c.high,
              low: c.low,
              close: c.close,
              time: new Date(c.time),
              volume: c.volume || c.tickVolume || 0
            }));

            // Use enhanced analysis with market context
            const analysisResult = patternRecognitionService.analyzeWithContext(formattedCandles);
            
            // Log data quality status
            if (!analysisResult.dataQuality.isFresh) {
              console.log(`[Pattern Analysis] ${symbol}: WARNING - Data is ${analysisResult.dataQuality.ageMs}ms old (${analysisResult.dataQuality.isFresh ? 'FRESH' : 'STALE'})`);
            }
            
            // Log market context
            console.log(`[Market Context] ${symbol}: Trend=${analysisResult.marketContext.trend}, Volatility=${analysisResult.marketContext.volatility}, Momentum=${analysisResult.marketContext.momentum.toFixed(2)}%`);
            
            if (analysisResult.patterns.length > 0) {
              console.log(`[Pattern Analysis] ${symbol}: Found ${analysisResult.patterns.length} patterns:`);
              analysisResult.patterns.forEach(p => {
                console.log(`  - ${p.pattern} (${p.type}): ${p.confidence.toFixed(1)}% confidence [${p.dataFreshness}]`);
                if (p.confirmationFactors.length > 0) {
                  console.log(`    Confirmations: ${p.confirmationFactors.join(', ')}`);
                }
              });
            }

            for (const pattern of analysisResult.patterns) {
              // Skip stale patterns - only trade on real-time data
              if (pattern.dataFreshness === 'STALE') {
                console.log(`[Pattern Analysis] ${symbol}: Skipping ${pattern.pattern} - data is stale`);
                continue;
              }

              // Save pattern to database with enhanced data
              await storage.createDetectedPattern({
                mt5AccountId,
                symbol,
                pattern: pattern.pattern,
                type: pattern.type,
                confidence: pattern.confidence.toString(),
                timeframe: '1m',
                price: pattern.candle.close.toString()
              });

              // Broadcast pattern detection with enhanced info
              broadcast({
                type: "PATTERN_DETECTED",
                symbol,
                pattern: pattern.pattern,
                patternType: pattern.type,
                confidence: pattern.confidence,
                confirmations: pattern.confirmationFactors,
                dataFreshness: pattern.dataFreshness,
                marketContext: analysisResult.marketContext
              });

              // Enhanced trade signal with Professional EA Indicator Confluence + MTF + Regime
              // Requires: pattern confidence >= 85%, REALTIME data, AND indicator alignment
              if (pattern.confidence >= 85 && pattern.dataFreshness === 'REALTIME') {
                const signalType = pattern.type === 'BULLISH' ? 'BUY' : pattern.type === 'BEARISH' ? 'SELL' : null;
                
                if (signalType) {
                  // Get indicator confluence analysis
                  const confluence = patternRecognitionService.getIndicatorConfluence(formattedCandles);
                  const session = patternRecognitionService.isOptimalTradingSession(symbol);
                  const regime = patternRecognitionService.detectMarketRegime(formattedCandles);
                  
                  // Get trade quality score
                  const quality = patternRecognitionService.getTradeQualityScore(
                    pattern.confidence, confluence, session, regime
                  );
                  
                  // STRICT MODE: Indicators MUST strongly align with pattern direction
                  // No bypasses or overrides - indicators must confirm the trade
                  const indicatorsAlign = (
                    (signalType === 'BUY' && (confluence.direction === 'BUY' || confluence.direction === 'STRONG_BUY')) ||
                    (signalType === 'SELL' && (confluence.direction === 'SELL' || confluence.direction === 'STRONG_SELL'))
                  );
                  
                  // STRICT MODE: Market regime must strongly support the trade
                  // Only trade in TRENDING markets with the trend direction
                  let regimeSupports = false;
                  if (regime.regime === 'TRENDING') {
                    // In trends, ONLY trade with the trend - no exceptions
                    regimeSupports = (signalType === 'BUY' && regime.trendDirection === 'UP') ||
                                    (signalType === 'SELL' && regime.trendDirection === 'DOWN');
                  }
                  // RANGING, QUIET, VOLATILE: NO trading - too risky, wait for clear trend
                  
                  // STRICT TRADING MODE - Only high-probability setups
                  // All conditions must be met for maximum win rate:
                  // 1. Indicators must align with pattern direction
                  // 2. Confluence score >= 3 (strong multi-indicator agreement)
                  // 3. Trade quality grade must be A or B
                  // 4. Market regime must support the trade direction
                  // 5. Pattern confidence must be 95%+ for execution
                  const highConfidence = pattern.confidence >= 95;
                  const shouldTrade = indicatorsAlign && 
                                     confluence.confluenceScore >= 3 && 
                                     quality.shouldTrade && 
                                     regimeSupports &&
                                     highConfidence;
                  
                  if (shouldTrade) {
                    // Boost confidence for strong confluence
                    const boostedConfidence = Math.min(100, pattern.confidence + (confluence.confluenceScore * 2));
                    
                    console.log(`[Trade Signal] ${signalType} ${symbol} - ${pattern.pattern} | Grade: ${quality.grade} (${quality.score.toFixed(0)})`);
                    console.log(`  [Confluence] ${confluence.direction} (Score: ${confluence.confluenceScore.toFixed(1)})`);
                    console.log(`  [Indicators] RSI: ${confluence.rsi.value.toFixed(1)} (${confluence.rsi.signal}) | MACD: ${confluence.macd.signal} | Stoch: ${confluence.stochastic.signal}`);
                    console.log(`  [Trend] ADX: ${confluence.adx.adx.toFixed(1)} (${confluence.adx.trendStrength}) | BB: ${confluence.bollinger.position}${confluence.bollinger.squeeze ? ' [SQUEEZE]' : ''}`);
                    console.log(`  [Regime] ${regime.regime} (${regime.trendDirection}) - ${regime.recommendedStrategy}`);
                    console.log(`  [Session] ${session.session} - ${session.isOptimal ? 'OPTIMAL' : 'Suboptimal'} (${session.reason})`);
                    
                    // Build comprehensive source info
                    const sourceDetails = [
                      `Pattern: ${pattern.pattern}`,
                      `Grade: ${quality.grade}`,
                      `Confluence: ${confluence.direction} (${confluence.confluenceScore.toFixed(1)})`,
                      `RSI: ${confluence.rsi.value.toFixed(1)}`,
                      `MACD: ${confluence.macd.signal}`,
                      `Regime: ${regime.regime}`,
                      `Session: ${session.session}`
                    ].join(' | ');
                    
                    await storage.createTradeSignal({
                      symbol,
                      type: signalType,
                      confidence: boostedConfidence.toString(),
                      source: sourceDetails,
                      price: pattern.candle.close.toString()
                    });

                    broadcast({
                      type: "TRADE_SIGNAL",
                      symbol,
                      action: signalType,
                      confidence: boostedConfidence,
                      pattern: pattern.pattern,
                      confirmations: pattern.confirmationFactors,
                      marketContext: analysisResult.marketContext,
                      indicators: {
                        rsi: confluence.rsi,
                        macd: confluence.macd,
                        bollinger: confluence.bollinger,
                        stochastic: confluence.stochastic,
                        adx: confluence.adx,
                        confluenceScore: confluence.confluenceScore,
                        direction: confluence.direction
                      },
                      regime: {
                        regime: regime.regime,
                        trendDirection: regime.trendDirection,
                        recommendedStrategy: regime.recommendedStrategy,
                        confidence: regime.confidence
                      },
                      quality: {
                        score: quality.score,
                        grade: quality.grade
                      },
                      session: session
                    });
                  } else {
                    // Log why signal was rejected (only if not high confidence override)
                    if (!indicatorsAlign && !highConfidence) {
                      console.log(`[Signal Rejected] ${symbol} ${pattern.pattern}: Indicators ${confluence.direction} don't align with ${signalType} (Conf: ${pattern.confidence.toFixed(0)}%)`);
                    } else if (confluence.confluenceScore < 2 && !highConfidence) {
                      console.log(`[Signal Weak] ${symbol} ${pattern.pattern}: Confluence ${confluence.confluenceScore.toFixed(1)} < 2 (Conf: ${pattern.confidence.toFixed(0)}%)`);
                    } else if (!quality.shouldTrade && !highConfidence) {
                      console.log(`[Signal Low Quality] ${symbol} ${pattern.pattern}: Grade ${quality.grade} not tradeable (Conf: ${pattern.confidence.toFixed(0)}%)`);
                    } else if (!regimeSupports && pattern.confidence < 92) {
                      console.log(`[Signal Regime] ${symbol} ${pattern.pattern}: ${regime.regime}/${regime.trendDirection} blocks ${signalType} (Conf: ${pattern.confidence.toFixed(0)}%)`);
                    } else {
                      console.log(`[Signal Skipped] ${symbol} ${pattern.pattern}: Multiple factors insufficient (Conf: ${pattern.confidence.toFixed(0)}%)`);
                    }
                  }
                }
              }
            }
          } catch (error) {
            console.error(`[Pattern Analysis] ${symbol}: Error -`, error);
          }
        }
      };

      // OPTIMIZED SPEED STREAMING - 1 second intervals to avoid rate limiting
      // With 8 priority symbols at 1s intervals: 8 * 60 = 480 requests/min
      // This stays well within MetaAPI limits while providing fast updates
      const priceInterval = setInterval(pollPrices, 1000); // 1s price updates (fast but sustainable)
      const patternInterval = setInterval(analyzePatterns, 5000); // 5 second pattern analysis

      // Initial fetch
      await pollPrices();
      await analyzePatterns();

      console.log(`Started streaming data for ${symbols.join(', ')}`);
      
      // Return cleanup function
      return () => {
        clearInterval(priceInterval);
        clearInterval(patternInterval);
      };
    } catch (error) {
      console.error('Failed to start market data stream:', error);
    }
  }

  // Start simulated data stream for demo mode when no MT5 connected
  function startSimulatedDataStream() {
    // Don't start if real data is already streaming
    if (realDataStreamActive) {
      console.log('Real data stream active, skipping simulated stream');
      return;
    }

    // All available trading symbols for simulation
    const symbols = [
      'EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'AUDUSD', 'USDCAD', 'NZDUSD',
      'EURGBP', 'EURJPY', 'GBPJPY', 'AUDJPY', 'EURAUD', 'EURCHF', 'GBPCHF',
      'CADJPY', 'CHFJPY', 'NZDJPY', 'AUDCAD', 'AUDNZD', 'GBPAUD', 'GBPCAD',
      'GBPNZD', 'EURCAD', 'EURNZD', 'AUDCHF', 'CADCHF', 'NZDCAD', 'NZDCHF',
      'XAUUSD', 'XAGUSD'
    ];
    const basePrices: Record<string, number> = {
      'EURUSD': 1.0850, 'GBPUSD': 1.2650, 'USDJPY': 149.50, 'USDCHF': 0.8850,
      'AUDUSD': 0.6550, 'USDCAD': 1.3550, 'NZDUSD': 0.6050,
      'EURGBP': 0.8580, 'EURJPY': 162.20, 'GBPJPY': 188.90, 'AUDJPY': 97.85,
      'EURAUD': 1.6550, 'EURCHF': 0.9600, 'GBPCHF': 1.1190, 'CADJPY': 110.30,
      'CHFJPY': 168.80, 'NZDJPY': 90.40, 'AUDCAD': 0.8750, 'AUDNZD': 1.0830,
      'GBPAUD': 1.9310, 'GBPCAD': 1.7140, 'GBPNZD': 2.0900, 'EURCAD': 1.4710,
      'EURNZD': 1.7920, 'AUDCHF': 0.5800, 'CADCHF': 0.6530, 'NZDCAD': 0.8080,
      'NZDCHF': 0.5360, 'XAUUSD': 2040.00, 'XAGUSD': 24.50
    };

    const simulatePrices = () => {
      // Skip if real data streaming became active
      if (realDataStreamActive) return;
      
      for (const symbol of symbols) {
        // Determine spread and volatility based on symbol type
        let spread: number, volatility: number;
        if (symbol === 'XAUUSD') {
          spread = 0.50; volatility = 2.0;
        } else if (symbol === 'XAGUSD') {
          spread = 0.05; volatility = 0.10;
        } else if (symbol.includes('JPY')) {
          spread = 0.03; volatility = 0.10;
        } else {
          spread = 0.0002; volatility = 0.0010;
        }
        
        // Random walk with slight upward bias
        basePrices[symbol] += (Math.random() - 0.45) * volatility;
        
        const bid = basePrices[symbol];
        const ask = bid + spread;

        broadcast({
          type: "PRICE_UPDATE",
          symbol,
          bid,
          ask,
          time: new Date().toISOString()
        });
      }
    };

    // Simulate pattern detection more frequently for demo purposes
    const simulatePatterns = () => {
      // Skip if real data streaming became active
      if (realDataStreamActive) return;

      const patterns = [
        { name: 'Bullish Engulfing', type: 'BULLISH' as const, confidence: 98.5 },
        { name: 'Hammer', type: 'BULLISH' as const, confidence: 97.2 },
        { name: 'Morning Star', type: 'BULLISH' as const, confidence: 98.8 },
        { name: 'Three White Soldiers', type: 'BULLISH' as const, confidence: 99.1 },
        { name: 'Doji', type: 'NEUTRAL' as const, confidence: 85.0 },
        { name: 'Shooting Star', type: 'BEARISH' as const, confidence: 96.5 },
        { name: 'Evening Star', type: 'BEARISH' as const, confidence: 97.8 },
      ];

      // Higher chance of pattern for demo purposes (60%)
      if (Math.random() > 0.4) {
        const pattern = patterns[Math.floor(Math.random() * patterns.length)];
        const symbol = symbols[Math.floor(Math.random() * symbols.length)];

        broadcast({
          type: "PATTERN_DETECTED",
          symbol,
          pattern: pattern.name,
          patternType: pattern.type,
          confidence: pattern.confidence
        });

        if (pattern.confidence > 95 && pattern.type !== 'NEUTRAL') {
          broadcast({
            type: "TRADE_SIGNAL",
            symbol,
            action: pattern.type === 'BULLISH' ? 'BUY' : 'SELL',
            confidence: pattern.confidence,
            pattern: pattern.name
          });
        }
      }
    };

    // Ultra-fast updates: 500ms prices, 2 seconds patterns
    simulatedDataInterval = setInterval(simulatePrices, 500);
    simulatedPatternInterval = setInterval(simulatePatterns, 2000);
    
    console.log('Started simulated data stream for demo mode');
  }

  // Check for any existing connected accounts and start real streaming
  async function checkExistingConnections() {
    try {
      const accounts = await storage.getMt5AccountsByUserId('default-user');
      const connectedAccount = accounts.find((a) => a.isConnected && a.metaApiAccountId);
      
      if (connectedAccount && connectedAccount.metaApiAccountId) {
        console.log(`Found existing connected account: ${connectedAccount.metaApiAccountId}`);
        marketDataStreamCleanup = await startMarketDataStream(connectedAccount.metaApiAccountId, connectedAccount.id) || null;
        
        // ═══════════════════════════════════════════════════════════════
        // AUTO-START AI SCANNER with GOLD-ONLY MODE + AUTO-EXECUTE
        // ═══════════════════════════════════════════════════════════════
        console.log('[AUTO-START] Initializing AI Scanner for automatic gold trading...');
        
        aiSignalScanner.setMetaApiAccountId(connectedAccount.metaApiAccountId);
        aiSignalScanner.setDbAccountId(connectedAccount.id);
        
        // Inject user's MetaAPI service with their active token
        try {
          const activeToken = await storage.getActiveMetaapiToken('default-user');
          if (activeToken) {
            const decryptedToken = decrypt(activeToken.token);
            const metaApiService = getMetaApiServiceWithToken(decryptedToken);
            aiSignalScanner.setMetaApiService(metaApiService);
            hedgedGoldScalper.setMetaApiService(metaApiService);
            console.log(`[AUTO-START] Injected user MetaAPI service: ${activeToken.label}`);
          } else {
            console.log('[AUTO-START] No active user token found, using environment token');
          }
        } catch (e) {
          console.log('[AUTO-START] Error getting user token, falling back to env token:', e);
        }
        
        // Get account balance for position sizing using correct service
        try {
          const activeToken = await storage.getActiveMetaapiToken('default-user');
          let metaApi;
          if (activeToken) {
            metaApi = getMetaApiServiceWithToken(decrypt(activeToken.token));
          } else {
            metaApi = getMetaApiService();
          }
          const accountInfo = await metaApi.getAccountInformation(connectedAccount.metaApiAccountId);
          if (accountInfo?.balance) {
            aiSignalScanner.setAccountBalance(accountInfo.balance);
            console.log(`[AUTO-START] Account balance: $${accountInfo.balance.toFixed(2)}`);
          }
        } catch (e) {
          console.log('[AUTO-START] Could not fetch account balance, using default');
        }
        
        // Enable Gold-only mode with auto-execute for bulk trading
        aiSignalScanner.setXauusdScalpingMode(true);
        aiSignalScanner.setAutoExecute(true);  // CRITICAL: Enable auto-execute for real trades
        aiSignalScanner.setMaxDailyTrades(Infinity);
        
        // Start the scanner
        await aiSignalScanner.start();
        
        console.log('[AUTO-START] ═══════════════════════════════════════════════════');
        console.log('[AUTO-START] 💎 GOLD EA BULK TRADING MODE ACTIVATED!');
        console.log('[AUTO-START] ✓ Auto-Execute: ENABLED');
        console.log('[AUTO-START] ✓ Gold-Only Mode: ENABLED');  
        console.log('[AUTO-START] ✓ Bulk Trading: Ready for winning signals');
        console.log('[AUTO-START] ═══════════════════════════════════════════════════');
        
        // ═══════════════════════════════════════════════════════════════
        // AUTO-START HEDGED GOLD SCALPER - BUY+SELL Simultaneous Strategy
        // ═══════════════════════════════════════════════════════════════
        console.log('[AUTO-START] 🔄 Initializing Hedged Gold Scalper...');
        hedgedGoldScalper.setAccountId(connectedAccount.metaApiAccountId);
        
        // Start the hedged bot with default config
        await hedgedGoldScalper.start();
        
        console.log('[AUTO-START] ═══════════════════════════════════════════════════');
        console.log('[AUTO-START] 🔄 HEDGED GOLD SCALPER ACTIVATED!');
        console.log('[AUTO-START] ✓ Strategy: BUY + SELL simultaneously');
        console.log('[AUTO-START] ✓ Close loser, scalp winner');
        console.log('[AUTO-START] ✓ Symbol: XAUUSD only');
        console.log('[AUTO-START] ═══════════════════════════════════════════════════');
        
      } else {
        // No connected account, start simulated stream
        startSimulatedDataStream();
      }
    } catch (error) {
      console.log('No existing connections found, starting simulated stream');
      startSimulatedDataStream();
    }
  }

  // Check for existing connections on startup
  checkExistingConnections();

  return httpServer;
}
