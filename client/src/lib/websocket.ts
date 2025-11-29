export type WebSocketMessage = 
  | { type: 'PRICE_UPDATE'; symbol: string; bid: number; ask: number; time: string; source?: 'metaapi' | 'binance' | 'coincap' | 'kraken' }
  | { type: 'CRYPTO_PRICE_UPDATE'; symbol: string; bid: number; ask: number; price: number; time: string; source: 'binance' | 'coincap' | 'kraken' }
  | { type: 'PATTERN_DETECTED'; symbol: string; pattern: string; patternType: 'BULLISH' | 'BEARISH' | 'NEUTRAL'; confidence: number }
  | { type: 'TRADE_SIGNAL'; symbol: string; action: 'BUY' | 'SELL'; confidence: number; pattern: string }
  | { type: 'TRADE_EXECUTED'; trade: any }
  | { type: 'TRADE_CLOSED'; trade: { symbol: string; type: string; volume: number; closePrice: number; profit: number } };

type MessageHandler = (message: WebSocketMessage) => void;
type ConnectionHandler = (connected: boolean) => void;

class TradingWebSocket {
  private ws: WebSocket | null = null;
  private messageHandlers: Set<MessageHandler> = new Set();
  private connectionHandlers: Set<ConnectionHandler> = new Set();
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectDelay = 2000;
  private isConnectedState = false;

  connect() {
    if (this.ws?.readyState === WebSocket.OPEN) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        console.log('WebSocket connected');
        this.reconnectAttempts = 0;
        this.isConnectedState = true;
        this.connectionHandlers.forEach(handler => handler(true));
      };

      this.ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as WebSocketMessage;
          this.messageHandlers.forEach(handler => handler(message));
        } catch (error) {
          console.error('Failed to parse WebSocket message:', error);
        }
      };

      this.ws.onclose = () => {
        console.log('WebSocket disconnected');
        this.isConnectedState = false;
        this.connectionHandlers.forEach(handler => handler(false));
        this.attemptReconnect();
      };

      this.ws.onerror = (error) => {
        console.error('WebSocket error:', error);
      };
    } catch (error) {
      console.error('Failed to create WebSocket:', error);
      this.attemptReconnect();
    }
  }

  private attemptReconnect() {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      console.log(`Attempting to reconnect (${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);
      setTimeout(() => this.connect(), this.reconnectDelay);
    }
  }

  subscribe(handler: MessageHandler) {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  onConnectionChange(handler: ConnectionHandler) {
    this.connectionHandlers.add(handler);
    if (this.isConnectedState) {
      handler(true);
    }
    return () => this.connectionHandlers.delete(handler);
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  get isConnected() {
    return this.isConnectedState;
  }
}

export const tradingWS = new TradingWebSocket();
