import { useState, useEffect, useCallback } from "react";
import { Bell, TrendingUp, TrendingDown, X, Check, AlertCircle, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useTradingData } from "@/hooks/useTradingData";

export interface TradeNotification {
  id: string;
  type: 'OPENED' | 'CLOSED';
  symbol: string;
  action: 'BUY' | 'SELL';
  volume: number;
  price: number;
  profit?: number;
  time: Date;
  read: boolean;
}

interface NotificationCenterProps {
  metaApiAccountId?: string | null;
}

export function NotificationCenter({ metaApiAccountId }: NotificationCenterProps) {
  const [notifications, setNotifications] = useState<TradeNotification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const { tradeExecuted, clearTradeExecuted, tradeClosed, clearTradeClosed } = useTradingData();

  const playNotificationSound = useCallback((isWin: boolean) => {
    if (!soundEnabled) return;
    try {
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      oscillator.frequency.value = isWin ? 800 : 400;
      oscillator.type = 'sine';
      gainNode.gain.value = 0.1;
      
      oscillator.start();
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);
      oscillator.stop(audioContext.currentTime + 0.3);
    } catch (e) {
      console.log('Audio not supported');
    }
  }, [soundEnabled]);

  useEffect(() => {
    if (tradeExecuted?.trade) {
      const trade = tradeExecuted.trade;
      const newNotification: TradeNotification = {
        id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        type: 'OPENED',
        symbol: trade.symbol || 'UNKNOWN',
        action: trade.type?.includes('BUY') ? 'BUY' : 'SELL',
        volume: parseFloat(trade.volume) || 0.01,
        price: parseFloat(trade.openPrice) || 0,
        time: new Date(),
        read: false,
      };
      
      setNotifications(prev => [newNotification, ...prev.slice(0, 49)]);
      playNotificationSound(true);
      clearTradeExecuted();
    }
  }, [tradeExecuted, clearTradeExecuted, playNotificationSound]);

  useEffect(() => {
    if (tradeClosed?.trade) {
      const trade = tradeClosed.trade;
      const isWin = trade.profit >= 0;
      const newNotification: TradeNotification = {
        id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        type: 'CLOSED',
        symbol: trade.symbol || 'UNKNOWN',
        action: trade.type?.includes('BUY') ? 'BUY' : 'SELL',
        volume: trade.volume || 0.01,
        price: trade.closePrice || 0,
        profit: trade.profit,
        time: new Date(),
        read: false,
      };
      
      setNotifications(prev => [newNotification, ...prev.slice(0, 49)]);
      playNotificationSound(isWin);
      clearTradeClosed();
    }
  }, [tradeClosed, clearTradeClosed, playNotificationSound]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const markAllRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const clearAll = () => {
    setNotifications([]);
  };

  const removeNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const formatTime = (date: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return date.toLocaleDateString();
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-9 w-9 rounded-xl bg-secondary/50 hover:bg-secondary border border-border/50"
          data-testid="button-notifications"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-primary text-[10px] font-bold flex items-center justify-center text-primary-foreground animate-pulse">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent 
        className="w-[380px] p-0 bg-card/95 backdrop-blur-xl border-border/50"
        align="end"
        sideOffset={8}
      >
        <div className="flex items-center justify-between p-4 border-b border-border/50">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-sm">Trade Notifications</h3>
            {unreadCount > 0 && (
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                {unreadCount} new
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setSoundEnabled(!soundEnabled)}
              title={soundEnabled ? "Mute sounds" : "Enable sounds"}
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-primary" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-muted-foreground" />
              )}
            </Button>
            {unreadCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-[10px] px-2"
                onClick={markAllRead}
              >
                <Check className="h-3 w-3 mr-1" />
                Mark read
              </Button>
            )}
            {notifications.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-[10px] px-2 text-muted-foreground hover:text-destructive"
                onClick={clearAll}
              >
                Clear all
              </Button>
            )}
          </div>
        </div>
        
        <ScrollArea className="h-[400px]">
          {notifications.length > 0 ? (
            <div className="p-2 space-y-1">
              {notifications.map((notification) => {
                const isClosed = notification.type === 'CLOSED';
                const isWin = isClosed && (notification.profit || 0) >= 0;
                const isBuy = notification.action === 'BUY';
                
                return (
                  <div
                    key={notification.id}
                    className={`relative p-3 rounded-xl border transition-all group ${
                      !notification.read ? 'bg-secondary/50' : 'bg-transparent'
                    } ${
                      isClosed
                        ? isWin
                          ? 'border-primary/30 hover:border-primary/50'
                          : 'border-destructive/30 hover:border-destructive/50'
                        : 'border-border/50 hover:border-border'
                    }`}
                    data-testid={`notification-trade-${notification.id}`}
                  >
                    {!notification.read && (
                      <span className="absolute top-3 left-3 h-2 w-2 rounded-full bg-primary" />
                    )}
                    <div className="flex items-start gap-3 pl-4">
                      <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isClosed
                          ? isWin
                            ? 'bg-primary/15'
                            : 'bg-destructive/15'
                          : isBuy
                            ? 'bg-primary/15'
                            : 'bg-destructive/15'
                      }`}>
                        {isBuy ? (
                          <TrendingUp className={`h-4 w-4 ${
                            isClosed ? (isWin ? 'text-primary' : 'text-destructive') : 'text-primary'
                          }`} />
                        ) : (
                          <TrendingDown className={`h-4 w-4 ${
                            isClosed ? (isWin ? 'text-primary' : 'text-destructive') : 'text-destructive'
                          }`} />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm mono-nums">{notification.symbol}</span>
                            <Badge className={`text-[9px] px-1.5 ${
                              isClosed
                                ? isWin
                                  ? 'bg-primary/20 text-primary'
                                  : 'bg-destructive/20 text-destructive'
                                : isBuy
                                  ? 'bg-primary/20 text-primary'
                                  : 'bg-destructive/20 text-destructive'
                            }`}>
                              {notification.type === 'OPENED' ? 'OPENED' : isWin ? 'WIN' : 'LOSS'}
                            </Badge>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground"
                            onClick={() => removeNotification(notification.id)}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                        <div className="flex items-center justify-between mt-1">
                          <span className="text-[11px] text-muted-foreground">
                            {notification.action} {notification.volume} lots @ {notification.price.toFixed(5)}
                          </span>
                          {isClosed && notification.profit !== undefined && (
                            <span className={`text-sm font-bold mono-nums ${
                              isWin ? 'text-primary' : 'text-destructive'
                            }`}>
                              {isWin ? '+' : ''}{notification.profit.toFixed(2)}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-muted-foreground/70 mt-1 block">
                          {formatTime(notification.time)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="h-12 w-12 rounded-2xl bg-secondary/50 flex items-center justify-center mb-4">
                <Bell className="h-6 w-6 text-muted-foreground/50" />
              </div>
              <p className="text-sm text-muted-foreground">No notifications yet</p>
              <p className="text-[11px] text-muted-foreground/70 mt-1">
                Trade events will appear here
              </p>
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
