import type { Express } from "express";
import { type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { getMetaApiService } from "./services/metaapi";
import { patternRecognitionService } from "./services/patternRecognition";
import { insertMt5AccountSchema, insertTradeSchema } from "@shared/schema";
import { fromZodError } from "zod-validation-error";

// Store active WebSocket connections
const wsClients = new Set<WebSocket>();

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

      // Connect to MetaAPI
      const metaApi = getMetaApiService();
      const { metaApiAccountId, account } = await metaApi.connectAccount(
        accountId,
        login,
        password,
        server
      );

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

      // Start streaming market data
      startMarketDataStream(metaApiAccountId, mt5Account.id);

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
      const { mt5AccountId, symbol, type, volume, stopLoss, takeProfit } = req.body;

      const mt5Account = await storage.getMt5Account(mt5AccountId);
      if (!mt5Account || !mt5Account.metaApiAccountId) {
        return res.status(404).json({ error: "MT5 account not found" });
      }

      const metaApi = getMetaApiService();
      const result = await metaApi.executeTrade(
        mt5Account.metaApiAccountId,
        symbol,
        type,
        volume,
        stopLoss,
        takeProfit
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
      await metaApi.closePosition(mt5Account.metaApiAccountId, trade.orderId!);

      await storage.updateTrade(tradeId, {
        status: "CLOSED",
        closedAt: new Date()
      });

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

  // Market data streaming function
  async function startMarketDataStream(metaApiAccountId: string, mt5AccountId: string) {
    try {
      const metaApi = getMetaApiService();
      const symbols = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD'];

      for (const symbol of symbols) {
        await metaApi.subscribeToMarketData(metaApiAccountId, symbol, async (tick: any) => {
          // Broadcast live price to all clients
          broadcast({
            type: "PRICE_UPDATE",
            symbol: tick.symbol,
            bid: tick.bid,
            ask: tick.ask,
            time: tick.time
          });

          // Periodically fetch candles and analyze patterns
          if (Math.random() > 0.95) { // Analyze every ~20 ticks
            try {
              const candles = await metaApi.getCandles(metaApiAccountId, symbol, '1m', undefined, 100);
              
              const formattedCandles = candles.map((c: any) => ({
                open: c.open,
                high: c.high,
                low: c.low,
                close: c.close,
                time: c.time
              }));

              const detectedPatterns = patternRecognitionService.analyzeCandles(formattedCandles);

              for (const pattern of detectedPatterns) {
                // Save pattern to database
                await storage.createDetectedPattern({
                  mt5AccountId,
                  symbol,
                  pattern: pattern.pattern,
                  type: pattern.type,
                  confidence: pattern.confidence.toString(),
                  timeframe: '1m',
                  price: pattern.candle.close.toString()
                });

                // Broadcast pattern detection
                broadcast({
                  type: "PATTERN_DETECTED",
                  symbol,
                  pattern: pattern.pattern,
                  patternType: pattern.type,
                  confidence: pattern.confidence
                });

                // Create trade signal
                if (pattern.confidence > 95 && pattern.type === 'BULLISH') {
                  await storage.createTradeSignal({
                    symbol,
                    type: 'BUY',
                    confidence: pattern.confidence.toString(),
                    source: `Pattern: ${pattern.pattern}`,
                    price: pattern.candle.close.toString()
                  });

                  broadcast({
                    type: "TRADE_SIGNAL",
                    symbol,
                    action: 'BUY',
                    confidence: pattern.confidence,
                    pattern: pattern.pattern
                  });
                }
              }
            } catch (error) {
              console.error('Pattern analysis error:', error);
            }
          }
        });
      }

      console.log(`Started streaming data for ${symbols.join(', ')}`);
    } catch (error) {
      console.error('Failed to start market data stream:', error);
    }
  }

  return httpServer;
}
