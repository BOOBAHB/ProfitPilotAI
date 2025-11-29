import { useState, useEffect } from "react";
import { ForexWorkspace } from "@/components/workspaces/ForexWorkspace";
import { CryptoWorkspace } from "@/components/workspaces/CryptoWorkspace";
import { NotificationCenter } from "@/components/dashboard/NotificationCenter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Sun, Moon, DollarSign, Bitcoin, Bot, Activity,
  Monitor, Smartphone, Clock, Wifi, WifiOff, TrendingUp,
  BarChart3, Zap, Shield, Settings, ChevronRight
} from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import { useMarket, type MarketType } from "@/contexts/MarketContext";
import { useTradingData } from "@/hooks/useTradingData";

type ViewMode = 'desktop' | 'ios';

export default function Dashboard() {
  const { selectedMarket, setSelectedMarket, forexAiEnabled, cryptoAiEnabled } = useMarket();
  const [viewMode, setViewMode] = useState<ViewMode>('desktop');
  const { theme, toggleTheme } = useTheme();
  const { isConnected } = useTradingData();

  const [marketStatus, setMarketStatus] = useState<{
    forexOpen: boolean;
    session: string;
  }>({ forexOpen: false, session: 'Weekend' });

  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const updateMarketStatus = () => {
      const now = new Date();
      const utcDay = now.getUTCDay();
      const utcHour = now.getUTCHours();
      
      const isWeekend = utcDay === 0 || utcDay === 6;
      const isFridayClose = utcDay === 5 && utcHour >= 22;
      const isSundayOpen = utcDay === 0 && utcHour >= 22;
      
      const forexOpen = !isWeekend || isSundayOpen;
      
      let session = 'Weekend';
      if (forexOpen) {
        if (utcHour >= 0 && utcHour < 9) session = 'Asian';
        else if (utcHour >= 7 && utcHour < 16) session = 'London';
        else if (utcHour >= 12 && utcHour < 21) session = 'New York';
        else session = 'Sydney';
        
        if (utcHour >= 12 && utcHour < 16) session = 'London/NY';
      }
      
      setMarketStatus({ forexOpen, session });
      setCurrentTime(now);
    };
    
    updateMarketStatus();
    const interval = setInterval(updateMarketStatus, 1000);
    return () => clearInterval(interval);
  }, []);

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('en-US', { 
      hour: '2-digit', 
      minute: '2-digit',
      second: '2-digit',
      hour12: false 
    });
  };

  return (
    <div className="min-h-screen bg-background text-foreground overflow-hidden">
      {/* Professional Header Bar */}
      <header className="border-b border-border/40 bg-card/80 backdrop-blur-xl sticky top-0 z-50">
        <div className="flex items-center justify-between px-4 lg:px-6 h-16">
          {/* Left: Logo & Brand */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
              <div className="relative">
                <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary via-primary/80 to-chart-2 flex items-center justify-center glow-neon-green">
                  <Bot className="h-5 w-5 text-primary-foreground" />
                </div>
                <div className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 bg-green-500 rounded-full pulse-live ring-2 ring-background" />
              </div>
              <div className="hidden sm:block">
                <h1 className="text-lg font-display font-bold tracking-tight gradient-text-neon">
                  QUANTUM AI
                </h1>
                <p className="text-[10px] text-muted-foreground uppercase tracking-widest -mt-0.5">
                  Trading Terminal
                </p>
              </div>
            </div>

            {/* Market Selector */}
            <div className="hidden md:flex items-center ml-4">
              <div className="flex bg-secondary/50 rounded-xl p-1 gap-1">
                <button
                  onClick={() => setSelectedMarket('forex')}
                  className={`
                    flex items-center gap-2 px-5 py-2.5 rounded-lg font-medium text-sm transition-all duration-200
                    ${selectedMarket === 'forex' 
                      ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-white shadow-lg glow-neon-cyan' 
                      : 'text-muted-foreground hover:text-foreground hover:bg-secondary/80'
                    }
                  `}
                  data-testid="market-tab-forex"
                >
                  <DollarSign className="h-4 w-4" />
                  <span>Forex</span>
                  {forexAiEnabled && (
                    <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-green-500/20 text-green-400 text-[10px] font-bold">
                      <Zap className="h-2.5 w-2.5" />
                      AI
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setSelectedMarket('crypto')}
                  className={`
                    flex items-center gap-2 px-5 py-2.5 rounded-lg font-medium text-sm transition-all duration-200
                    ${selectedMarket === 'crypto' 
                      ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-lg glow-neon-orange' 
                      : 'text-muted-foreground hover:text-foreground hover:bg-secondary/80'
                    }
                  `}
                  data-testid="market-tab-crypto"
                >
                  <Bitcoin className="h-4 w-4" />
                  <span>Crypto</span>
                  {cryptoAiEnabled && (
                    <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-green-500/20 text-green-400 text-[10px] font-bold">
                      <Zap className="h-2.5 w-2.5" />
                      AI
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Center: Status Indicators */}
          <div className="hidden lg:flex items-center gap-3">
            {/* Clock */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-secondary/50 border border-border/30">
              <Clock className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="text-data-sm text-foreground">{formatTime(currentTime)}</span>
              <span className="text-[10px] text-muted-foreground">UTC</span>
            </div>

            {/* Market Session */}
            {selectedMarket === 'forex' ? (
              <div className={`
                flex items-center gap-2 px-3 py-1.5 rounded-lg
                ${marketStatus.forexOpen 
                  ? 'gradient-forex' 
                  : 'bg-destructive/10 border border-destructive/20'
                }
              `}>
                <div className={`h-2 w-2 rounded-full ${marketStatus.forexOpen ? 'bg-cyan-400 pulse-live' : 'bg-red-400'}`} />
                <span className={`text-xs font-semibold ${marketStatus.forexOpen ? 'text-cyan-400' : 'text-red-400'}`}>
                  {marketStatus.session}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg gradient-crypto">
                <div className="h-2 w-2 rounded-full bg-orange-400 pulse-live" />
                <span className="text-xs font-semibold text-orange-400">24/7 LIVE</span>
              </div>
            )}
            
            {/* Connection Status */}
            <div className={`
              flex items-center gap-2 px-3 py-1.5 rounded-lg
              ${isConnected 
                ? 'gradient-profit' 
                : 'bg-muted border border-border/30'
              }
            `}>
              {isConnected ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-green-400" />
                  <span className="text-xs font-semibold text-green-400">LIVE</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-xs font-semibold text-muted-foreground">OFFLINE</span>
                </>
              )}
            </div>
          </div>

          {/* Right: Controls */}
          <div className="flex items-center gap-2">
            {/* View Mode Toggle */}
            <div className="flex items-center bg-secondary/50 rounded-lg p-1 border border-border/30">
              <Button
                variant="ghost"
                size="icon"
                className={`h-8 w-8 rounded-md transition-all ${viewMode === 'desktop' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                onClick={() => setViewMode('desktop')}
                data-testid="view-mode-desktop"
              >
                <Monitor className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className={`h-8 w-8 rounded-md transition-all ${viewMode === 'ios' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                onClick={() => setViewMode('ios')}
                data-testid="view-mode-ios"
              >
                <Smartphone className="h-4 w-4" />
              </Button>
            </div>

            {/* Theme Toggle */}
            <Button 
              variant="ghost" 
              size="icon"
              onClick={toggleTheme}
              className="h-9 w-9 rounded-lg bg-secondary/50 border border-border/30 text-muted-foreground hover:text-foreground"
              data-testid="theme-toggle"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            
            {/* Notifications */}
            <NotificationCenter />
          </div>
        </div>

        {/* Mobile Market Tabs */}
        <div className="md:hidden px-4 pb-3">
          <div className="flex bg-secondary/50 rounded-xl p-1 gap-1">
            <button
              onClick={() => setSelectedMarket('forex')}
              className={`
                flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm transition-all
                ${selectedMarket === 'forex' 
                  ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-white' 
                  : 'text-muted-foreground'
                }
              `}
            >
              <DollarSign className="h-4 w-4" />
              Forex
              {forexAiEnabled && <Zap className="h-3 w-3 text-green-400" />}
            </button>
            <button
              onClick={() => setSelectedMarket('crypto')}
              className={`
                flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm transition-all
                ${selectedMarket === 'crypto' 
                  ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white' 
                  : 'text-muted-foreground'
                }
              `}
            >
              <Bitcoin className="h-4 w-4" />
              Crypto
              {cryptoAiEnabled && <Zap className="h-3 w-3 text-green-400" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content - Workspaces */}
      <main className="p-4 lg:p-5">
        {selectedMarket === 'forex' ? (
          <ForexWorkspace viewMode={viewMode} />
        ) : (
          <CryptoWorkspace viewMode={viewMode} />
        )}
      </main>
    </div>
  );
}
