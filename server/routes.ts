import type { Express } from "express";
import { type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { getMetaApiService, hasMetaApiToken } from "./services/metaapi";
import { patternRecognitionService } from "./services/patternRecognition";
import { insertMt5AccountSchema, insertTradeSchema, insertKrakenAccountSchema } from "@shared/schema";
import { fromZodError } from "zod-validation-error";
import { metaApiCache } from "./services/metaapiCache";
import { MetaApiStreamService, type TickData } from "./services/metaapiStream";
import { getBinanceStream, isCryptoSymbol, BinanceStreamService } from "./services/binanceStream";
import { getKrakenTrading } from "./services/krakenTrading";
import { getExchangeRouter } from "./services/exchangeRouter";
import { encrypt, decrypt } from "./utils/encryption";

// Store active WebSocket connections
const wsClients = new Set<WebSocket>();

// Track if real data streaming is active
let realDataStreamActive = false;
let lastSuccessfulPriceFetch: Date | null = null;
let simulatedDataInterval: NodeJS.Timeout | null = null;
let simulatedPatternInterval: NodeJS.Timeout | null = null;
let marketDataStreamCleanup: (() => void) | null = null;
let metaApiStreamService: MetaApiStreamService | null = null;
let binanceStreamService: BinanceStreamService | null = null;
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

  // MT5 Account Routes
  app.post("/api/mt5/connect", async (req, res) => {
    try {
      if (!hasMetaApiToken()) {
        return res.status(400).json({ 
          error: "MetaAPI token not configured. Please add METAAPI_TOKEN to your secrets.",
          needsToken: true
        });
      }

      const validation = insertMt5AccountSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ 
          error: fromZodError(validation.error).message 
        });
      }

      const { userId, accountId, broker, login, password, server } = validation.data;

      // Connect to MetaAPI - first try to find existing account
      const metaApi = getMetaApiService();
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

      // Save to database
      const mt5Account = await storage.createMt5Account({
        userId,
        accountId,
        broker,
        login,
        password, // In production, encrypt this!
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
      res.json(accounts);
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

      // Stop the market data stream FIRST (clears pattern analysis interval)
      if (marketDataStreamCleanup) {
        console.log("Stopping market data stream and pattern analysis...");
        marketDataStreamCleanup();
        marketDataStreamCleanup = null;
      }
      realDataStreamActive = false;

      // Try to undeploy from MetaAPI if we have a connection
      if (hasMetaApiToken() && account.metaApiAccountId) {
        try {
          const metaApi = getMetaApiService();
          await metaApi.disconnectAccount(account.metaApiAccountId);
        } catch (error) {
          console.log("MetaAPI disconnect warning (non-fatal):", error);
        }
      }

      // Stop any active simulated data streams
      stopSimulatedDataStream();

      // Delete from database (cascade deletes related records)
      await storage.deleteMt5Account(accountId);
      
      // Clear the cache for this account
      metaApiCache.clearCache();

      console.log("Account disconnected and all related data cleaned up");
      res.json({ success: true, message: "Account disconnected successfully" });
    } catch (error: any) {
      console.error("MT5 disconnect error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get live account info from MetaAPI
  app.get("/api/mt5/live-account-info/:metaApiAccountId", async (req, res) => {
    try {
      if (!hasMetaApiToken()) {
        return res.status(400).json({ error: "MetaAPI token not configured" });
      }

      const { metaApiAccountId } = req.params;
      const cacheKey = `accountInfo:${metaApiAccountId}`;
      
      const response = await metaApiCache.fetchWithCacheResponse(
        cacheKey,
        'accountInfo',
        'accountInfo',
        async () => {
          const metaApi = getMetaApiService();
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
      if (!hasMetaApiToken()) {
        return res.status(400).json({ error: "MetaAPI token not configured" });
      }

      const { metaApiAccountId } = req.params;
      const cacheKey = `positions:${metaApiAccountId}`;
      
      const response = await metaApiCache.fetchWithCacheResponse(
        cacheKey,
        'positions',
        'positions',
        async () => {
          const metaApi = getMetaApiService();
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
      
      // Categorize symbols
      const cryptoSymbols = symbols.filter((s: string) => 
        s.includes('BTC') || s.includes('ETH') || s.includes('LTC') || s.includes('XRP') ||
        s.includes('ADA') || s.includes('DOT') || s.includes('SOL') || s.includes('DOGE') ||
        s.includes('BNB') || s.includes('LINK') || s.includes('UNI') || s.includes('AVAX') ||
        s.includes('MATIC') || s.includes('ATOM') || s.includes('XLM') || s.includes('ALGO') ||
        s.includes('NEAR') || s.includes('APT') || s.includes('ARB') || s.includes('OP') ||
        s.includes('SHIB') || s.includes('PEPE') || s.includes('FLOKI') || s.includes('BCH') ||
        s.includes('EOS') || s.includes('TRX') || s.includes('XMR') || s.includes('ETC') ||
        s.includes('FIL') || s.includes('VET') || s.includes('SAND') || s.includes('MANA') ||
        s.includes('AXS') || s.includes('FTM') || s.includes('INJ') || s.includes('RUNE')
      );
      
      const forexSymbols = symbols.filter((s: string) => 
        (s.length === 6 && !cryptoSymbols.includes(s)) ||
        s.includes('EUR') || s.includes('GBP') || s.includes('JPY') || s.includes('CHF') ||
        s.includes('AUD') || s.includes('CAD') || s.includes('NZD')
      ).filter((s: string) => !cryptoSymbols.includes(s) && !s.includes('XAU') && !s.includes('XAG'));
      
      const metalSymbols = symbols.filter((s: string) => 
        s.includes('XAU') || s.includes('XAG') || s.includes('GOLD') || s.includes('SILVER')
      );
      
      res.json({
        total: symbols.length,
        crypto: cryptoSymbols,
        forex: forexSymbols.slice(0, 30), // Limit to top 30
        metals: metalSymbols,
        cryptoCount: cryptoSymbols.length,
        forexCount: forexSymbols.length,
        metalsCount: metalSymbols.length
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
      },
      onAccountUpdate: (data: any) => {
        broadcast({
          type: "ACCOUNT_UPDATE",
          ...data,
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
        // Still run pattern analysis on interval
        const metaApi = getMetaApiService();
        // Forex priority, then major crypto for pattern analysis
        const forexSymbols = ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'XAUUSD', 'EURGBP', 'EURJPY', 'GBPJPY'];
        const cryptoSymbols = ['BTCUSD', 'ETHUSD', 'LTCUSD', 'SOLUSD', 'ADAUSD', 'DOTUSD', 'BCHUSD', 'EOSUSD', 'DOGUSD', 'XLMUSD'];
        const symbols = [...forexSymbols, ...cryptoSymbols];
        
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
            } catch (e) { /* Silent fail for pattern analysis */ }
          }
        }, 10000); // 10s pattern analysis

        return () => {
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
      // Priority symbols for fast polling - Forex first, then major crypto
      const forexSymbols = ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'XAUUSD', 'EURGBP', 'EURJPY', 'GBPJPY'];
      const cryptoSymbols = ['BTCUSD', 'ETHUSD', 'SOLUSD', 'XRPUSD', 'ADAUSD', 'DOTUSD', 'DOGEUSD', 'LINKUSD', 'AVAXUSD', 'MATICUSD'];
      const symbols = [...forexSymbols, ...cryptoSymbols];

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

  // Start Kraken 24/7 crypto streaming (works even when forex markets closed)
  async function startCryptoStreaming() {
    try {
      console.log('[Kraken] Starting 24/7 crypto price streaming...');
      binanceStreamService = getBinanceStream();
      
      // Set up price callback to broadcast to all clients
      binanceStreamService.onPrice((price) => {
        broadcast({
          type: "CRYPTO_PRICE_UPDATE",
          symbol: price.symbol,
          bid: price.bid,
          ask: price.ask,
          price: price.price,
          time: price.time,
          source: 'kraken',
          realtime: true
        });
        
        // Also broadcast as regular PRICE_UPDATE for compatibility
        broadcast({
          type: "PRICE_UPDATE",
          symbol: price.symbol,
          bid: price.bid,
          ask: price.ask,
          time: price.time,
          source: 'kraken',
          realtime: true
        });
      });

      await binanceStreamService.connect();
      console.log('[Kraken] ✓ 24/7 crypto streaming active!');
      return true;
    } catch (error) {
      console.error('[Kraken] Failed to start streaming:', error);
      return false;
    }
  }

  // ======== KRAKEN TRADING ROUTES ========

  // Get Kraken trading service status
  app.get("/api/kraken/status", (req, res) => {
    const krakenTrading = getKrakenTrading();
    res.json({
      configured: krakenTrading.isConfigured(),
      connected: krakenTrading.getConnectionStatus(),
      supportedSymbols: krakenTrading.getSupportedSymbols()
    });
  });

  // Connect Kraken account with API credentials
  app.post("/api/kraken/connect", async (req, res) => {
    try {
      const validation = insertKrakenAccountSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ 
          error: fromZodError(validation.error).message 
        });
      }

      const { userId, nickname, apiKey, apiSecret } = validation.data;
      
      // Validate credentials with Kraken
      const krakenTrading = getKrakenTrading();
      krakenTrading.setCredentials(apiKey, apiSecret);
      
      const isValid = await krakenTrading.validateCredentials();
      if (!isValid) {
        return res.status(401).json({ 
          error: "Invalid Kraken API credentials. Please check your API key and secret." 
        });
      }

      // Get initial balance
      const balanceData = await krakenTrading.getBalance();

      // Save to database with encrypted API secret
      const krakenAccount = await storage.createKrakenAccount({
        userId,
        nickname: nickname || "Kraken Account",
        apiKey,
        apiSecret: encrypt(apiSecret)
      });

      await storage.updateKrakenAccountConnection(krakenAccount.id, true, balanceData.totalUSD);

      res.json({ 
        success: true, 
        accountId: krakenAccount.id,
        balance: balanceData.totalUSD,
        balances: balanceData.balances
      });
    } catch (error: any) {
      console.error("Kraken connection error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get Kraken accounts for user
  app.get("/api/kraken/accounts", async (req, res) => {
    try {
      const { userId } = req.query;
      if (!userId) {
        return res.status(400).json({ error: "userId is required" });
      }

      const accounts = await storage.getKrakenAccountsByUserId(userId as string);
      res.json(accounts);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Disconnect Kraken account
  app.delete("/api/kraken/disconnect/:accountId", async (req, res) => {
    try {
      const { accountId } = req.params;
      
      await storage.deleteKrakenAccount(accountId);
      
      res.json({ success: true, message: "Kraken account disconnected successfully" });
    } catch (error: any) {
      console.error("Kraken disconnect error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get Kraken balance
  app.get("/api/kraken/balance/:accountId", async (req, res) => {
    try {
      const { accountId } = req.params;
      
      const account = await storage.getKrakenAccount(accountId);
      if (!account) {
        return res.status(404).json({ error: "Kraken account not found" });
      }

      const krakenTrading = getKrakenTrading();
      krakenTrading.setCredentials(account.apiKey, decrypt(account.apiSecret));
      
      const balanceData = await krakenTrading.getBalance();
      
      // Update last balance in database
      await storage.updateKrakenAccountBalance(accountId, balanceData.totalUSD);

      res.json(balanceData);
    } catch (error: any) {
      console.error("Get Kraken balance error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get Kraken open orders
  app.get("/api/kraken/orders/:accountId", async (req, res) => {
    try {
      const { accountId } = req.params;
      
      const account = await storage.getKrakenAccount(accountId);
      if (!account) {
        return res.status(404).json({ error: "Kraken account not found" });
      }

      const krakenTrading = getKrakenTrading();
      krakenTrading.setCredentials(account.apiKey, decrypt(account.apiSecret));
      
      const orders = await krakenTrading.getOpenOrders();
      res.json(orders);
    } catch (error: any) {
      console.error("Get Kraken orders error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get Kraken trade history
  app.get("/api/kraken/trades/:accountId", async (req, res) => {
    try {
      const { accountId } = req.params;
      const limit = parseInt(req.query.limit as string) || 50;
      
      const account = await storage.getKrakenAccount(accountId);
      if (!account) {
        return res.status(404).json({ error: "Kraken account not found" });
      }

      const krakenTrading = getKrakenTrading();
      krakenTrading.setCredentials(account.apiKey, decrypt(account.apiSecret));
      
      const trades = await krakenTrading.getTradeHistory(limit);
      res.json(trades);
    } catch (error: any) {
      console.error("Get Kraken trades error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Execute trade on Kraken
  app.post("/api/kraken/trade", async (req, res) => {
    try {
      const { krakenAccountId, symbol, type, volume, orderType, price, stopLoss, takeProfit } = req.body;

      if (!krakenAccountId || !symbol || !type || !volume) {
        return res.status(400).json({ error: "Missing required fields: krakenAccountId, symbol, type, volume" });
      }

      const account = await storage.getKrakenAccount(krakenAccountId);
      if (!account) {
        return res.status(404).json({ error: "Kraken account not found" });
      }

      const krakenTrading = getKrakenTrading();
      krakenTrading.setCredentials(account.apiKey, decrypt(account.apiSecret));

      // Check if symbol is supported
      if (!krakenTrading.isSymbolSupported(symbol)) {
        return res.status(400).json({ 
          error: `Symbol ${symbol} is not supported on Kraken`,
          supportedSymbols: krakenTrading.getSupportedSymbols()
        });
      }

      let result;
      const oType = orderType || 'market';
      
      if (oType === 'market') {
        result = await krakenTrading.placeMarketOrder({
          symbol,
          type: type.toLowerCase(),
          volume: parseFloat(volume)
        });
      } else if (oType === 'limit' && price) {
        result = await krakenTrading.placeLimitOrder({
          symbol,
          type: type.toLowerCase(),
          volume: parseFloat(volume),
          price: parseFloat(price)
        });
      } else if (oType === 'stop-loss' && stopLoss) {
        result = await krakenTrading.placeStopLossOrder({
          symbol,
          type: type.toLowerCase(),
          volume: parseFloat(volume),
          stopPrice: parseFloat(stopLoss)
        });
      } else if (oType === 'take-profit' && takeProfit) {
        result = await krakenTrading.placeTakeProfitOrder({
          symbol,
          type: type.toLowerCase(),
          volume: parseFloat(volume),
          takeProfitPrice: parseFloat(takeProfit)
        });
      } else {
        return res.status(400).json({ error: "Invalid order type or missing price/stopLoss/takeProfit" });
      }

      // Save trade to database
      const krakenTrade = await storage.createKrakenTrade({
        krakenAccountId,
        txid: result.orderId,
        symbol,
        type: type.toLowerCase(),
        orderType: oType,
        volume: volume.toString(),
        price: price?.toString() || "0",
        cost: "0",
        fee: "0",
        status: "open"
      });

      // Broadcast trade execution
      broadcast({
        type: "KRAKEN_TRADE_EXECUTED",
        trade: krakenTrade,
        exchange: 'kraken'
      });

      res.json({ success: true, trade: krakenTrade, result });
    } catch (error: any) {
      console.error("Kraken trade execution error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Cancel Kraken order
  app.post("/api/kraken/cancel-order", async (req, res) => {
    try {
      const { krakenAccountId, orderId } = req.body;

      if (!krakenAccountId || !orderId) {
        return res.status(400).json({ error: "Missing krakenAccountId or orderId" });
      }

      const account = await storage.getKrakenAccount(krakenAccountId);
      if (!account) {
        return res.status(404).json({ error: "Kraken account not found" });
      }

      const krakenTrading = getKrakenTrading();
      krakenTrading.setCredentials(account.apiKey, decrypt(account.apiSecret));
      
      const result = await krakenTrading.cancelOrder(orderId);

      broadcast({
        type: "KRAKEN_ORDER_CANCELLED",
        orderId,
        exchange: 'kraken'
      });

      res.json({ success: true, ...result });
    } catch (error: any) {
      console.error("Cancel Kraken order error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // ======== EXCHANGE ROUTER ROUTES ========

  // Get exchange router status
  app.get("/api/exchange/status", (req, res) => {
    const router = getExchangeRouter();
    res.json(router.getStatus());
  });

  // Route a symbol to the best exchange
  app.get("/api/exchange/route/:symbol", (req, res) => {
    const { symbol } = req.params;
    const router = getExchangeRouter();
    res.json(router.routeSymbol(symbol));
  });

  // Get routing table for multiple symbols
  app.post("/api/exchange/routing-table", (req, res) => {
    const { symbols } = req.body;
    if (!symbols || !Array.isArray(symbols)) {
      return res.status(400).json({ error: "symbols array is required" });
    }
    const router = getExchangeRouter();
    res.json(router.getRoutingTable(symbols));
  });

  // Set preferred exchange
  app.post("/api/exchange/preference", (req, res) => {
    const { exchange, autoRouting } = req.body;
    const router = getExchangeRouter();
    
    if (exchange) {
      router.setPreferredExchange(exchange);
    }
    if (autoRouting !== undefined) {
      router.setAutoRouting(autoRouting);
    }
    
    res.json(router.getStatus());
  });

  // API endpoint to get Binance stream status
  app.get("/api/binance/status", (req, res) => {
    if (binanceStreamService) {
      res.json(binanceStreamService.getStatus());
    } else {
      res.json({ connected: false, symbols: [], lastUpdate: null });
    }
  });

  // API endpoint to get all current Binance prices
  app.get("/api/binance/prices", (req, res) => {
    if (binanceStreamService) {
      res.json(binanceStreamService.getAllPrices());
    } else {
      res.json([]);
    }
  });

  // Check for any existing connected accounts and start real streaming
  async function checkExistingConnections() {
    try {
      const accounts = await storage.getMt5AccountsByUserId('default-user');
      const connectedAccount = accounts.find((a) => a.isConnected && a.metaApiAccountId);
      
      if (connectedAccount && connectedAccount.metaApiAccountId) {
        console.log(`Found existing connected account: ${connectedAccount.metaApiAccountId}`);
        marketDataStreamCleanup = await startMarketDataStream(connectedAccount.metaApiAccountId, connectedAccount.id) || null;
      } else {
        // No connected account, start simulated stream
        startSimulatedDataStream();
      }
    } catch (error) {
      console.log('No existing connections found, starting simulated stream');
      startSimulatedDataStream();
    }
  }

  // Start CoinCap crypto streaming first (always available 24/7)
  startCryptoStreaming();

  // Check for existing connections on startup
  checkExistingConnections();

  return httpServer;
}
