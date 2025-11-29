import { useState, useEffect, useCallback } from "react";
import { ForexWorkspace } from "@/components/workspaces/ForexWorkspace";
import { CryptoWorkspace } from "@/components/workspaces/CryptoWorkspace";
import { NotificationCenter } from "@/components/dashboard/NotificationCenter";
import { ProSidebar, type WindowVisibility } from "@/components/dashboard/ProSidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Sun, Moon, DollarSign, Bitcoin, Bot, Activity,
  Monitor, Smartphone, Clock, Wifi, WifiOff, TrendingUp,
  BarChart3, Zap, Shield, Menu, PanelLeftClose, PanelLeft
} from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import { useMarket, type MarketType } from "@/contexts/MarketContext";
import { useTradingData } from "@/hooks/useTradingData";

type ViewMode = 'desktop' | 'ios';

const DEFAULT_WINDOW_VISIBILITY: WindowVisibility = {
  chart: true,
  aiTrader: true,
  trades: true,
  signals: true,
  patterns: true,
  manualExecution: true,
};

const STORAGE_KEY = 'quantum-window-visibility';

export default function Dashboard() {
  const { selectedMarket, setSelectedMarket, forexAiEnabled, cryptoAiEnabled } = useMarket();
  const [viewMode, setViewMode] = useState<ViewMode>('desktop');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const { isConnected } = useTradingData();
  
  const [windowVisibility, setWindowVisibility] = useState<WindowVisibility>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        return { ...DEFAULT_WINDOW_VISIBILITY, ...JSON.parse(saved) };
      } catch {
        return DEFAULT_WINDOW_VISIBILITY;
      }
    }
    return DEFAULT_WINDOW_VISIBILITY;
  });

  const handleSaveSettings = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(windowVisibility));
  }, [windowVisibility]);

  const handleWindowVisibilityChange = useCallback((visibility: WindowVisibility) => {
    setWindowVisibility(visibility);
  }, []);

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
      {/* Professional Sidebar */}
      <ProSidebar 
        isOpen={sidebarOpen} 
        onToggle={() => setSidebarOpen(!sidebarOpen)}
        windowVisibility={windowVisibility}
        onWindowVisibilityChange={handleWindowVisibilityChange}
        onSaveSettings={handleSaveSettings}
      />

      {/* Main Content Area */}
      <div className={`transition-all duration-300 ${sidebarOpen ? 'lg:ml-80' : 'lg:ml-16'}`}>
        {/* Professional Header Bar */}
        <header className="border-b border-border/40 bg-card/95 backdrop-blur-xl sticky top-0 z-40">
          <div className="flex items-center justify-between px-3 lg:px-4 h-12">
            {/* Left: Menu & Brand */}
            <div className="flex items-center gap-3">
              {/* Sidebar Toggle */}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                data-testid="sidebar-toggle"
              >
                {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeft className="h-4 w-4" />}
              </Button>

              {/* Brand - Compact */}
              <div className="flex items-center gap-2">
                <div className="relative">
                  <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-primary via-primary/80 to-chart-2 flex items-center justify-center">
                    <Bot className="h-4 w-4 text-primary-foreground" />
                  </div>
                  <div className="absolute -top-0.5 -right-0.5 h-2 w-2 bg-green-500 rounded-full pulse-live ring-1 ring-background" />
                </div>
                <div className="hidden sm:block">
                  <h1 className="text-sm font-display font-bold tracking-tight gradient-text-neon leading-none">
                    QUANTUM AI
                  </h1>
                  <p className="text-[9px] text-muted-foreground uppercase tracking-widest">
                    Terminal
                  </p>
                </div>
              </div>

              {/* Divider */}
              <div className="hidden md:block h-6 w-px bg-border/50 mx-1" />

              {/* Market Selector - Compact Pills */}
              <div className="hidden md:flex items-center">
                <div className="flex bg-secondary/40 rounded-lg p-0.5 gap-0.5">
                  <button
                    onClick={() => setSelectedMarket('forex')}
                    className={`
                      flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium text-xs transition-all duration-200
                      ${selectedMarket === 'forex' 
                        ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-white shadow-sm' 
                        : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60'
                      }
                    `}
                    data-testid="market-tab-forex"
                  >
                    <DollarSign className="h-3.5 w-3.5" />
                    <span>Forex</span>
                    {forexAiEnabled && (
                      <span className="flex items-center gap-0.5 px-1 py-0.5 rounded bg-green-500/20 text-green-400 text-[9px] font-bold">
                        <Zap className="h-2 w-2" />
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => setSelectedMarket('crypto')}
                    className={`
                      flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium text-xs transition-all duration-200
                      ${selectedMarket === 'crypto' 
                        ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm' 
                        : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60'
                      }
                    `}
                    data-testid="market-tab-crypto"
                  >
                    <Bitcoin className="h-3.5 w-3.5" />
                    <span>Crypto</span>
                    {cryptoAiEnabled && (
                      <span className="flex items-center gap-0.5 px-1 py-0.5 rounded bg-green-500/20 text-green-400 text-[9px] font-bold">
                        <Zap className="h-2 w-2" />
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Center: Status Bar */}
            <div className="hidden lg:flex items-center gap-2">
              {/* Clock */}
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-secondary/40 border border-border/20">
                <Clock className="h-3 w-3 text-muted-foreground" />
                <span className="text-xs font-mono text-foreground">{formatTime(currentTime)}</span>
                <span className="text-[9px] text-muted-foreground">UTC</span>
              </div>

              {/* Market Session */}
              {selectedMarket === 'forex' ? (
                <div className={`
                  flex items-center gap-1.5 px-2 py-1 rounded-md
                  ${marketStatus.forexOpen 
                    ? 'bg-cyan-500/10 border border-cyan-500/20' 
                    : 'bg-red-500/10 border border-red-500/20'
                  }
                `}>
                  <div className={`h-1.5 w-1.5 rounded-full ${marketStatus.forexOpen ? 'bg-cyan-400' : 'bg-red-400'}`} />
                  <span className={`text-xs font-semibold ${marketStatus.forexOpen ? 'text-cyan-400' : 'text-red-400'}`}>
                    {marketStatus.session}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-orange-500/10 border border-orange-500/20">
                  <div className="h-1.5 w-1.5 rounded-full bg-orange-400" />
                  <span className="text-xs font-semibold text-orange-400">24/7</span>
                </div>
              )}
              
              {/* Connection */}
              <div className={`
                flex items-center gap-1.5 px-2 py-1 rounded-md
                ${isConnected 
                  ? 'bg-green-500/10 border border-green-500/20' 
                  : 'bg-muted/50 border border-border/20'
                }
              `}>
                {isConnected ? (
                  <>
                    <Wifi className="h-3 w-3 text-green-400" />
                    <span className="text-xs font-semibold text-green-400">LIVE</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3 w-3 text-muted-foreground" />
                    <span className="text-xs font-semibold text-muted-foreground">OFF</span>
                  </>
                )}
              </div>
            </div>

            {/* Right: Controls */}
            <div className="flex items-center gap-1.5">
              {/* View Mode Toggle */}
              <div className="flex items-center bg-secondary/40 rounded-md p-0.5 border border-border/20">
                <Button
                  variant="ghost"
                  size="icon"
                  className={`h-7 w-7 rounded transition-all ${viewMode === 'desktop' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                  onClick={() => setViewMode('desktop')}
                  data-testid="view-mode-desktop"
                >
                  <Monitor className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className={`h-7 w-7 rounded transition-all ${viewMode === 'ios' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                  onClick={() => setViewMode('ios')}
                  data-testid="view-mode-ios"
                >
                  <Smartphone className="h-3.5 w-3.5" />
                </Button>
              </div>

              {/* Theme Toggle */}
              <Button 
                variant="ghost" 
                size="icon"
                onClick={toggleTheme}
                className="h-8 w-8 rounded-md bg-secondary/40 border border-border/20 text-muted-foreground hover:text-foreground"
                data-testid="theme-toggle"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </Button>
              
              {/* Notifications */}
              <NotificationCenter />
            </div>
          </div>

          {/* Mobile Market Tabs */}
          <div className="md:hidden px-3 pb-2">
            <div className="flex bg-secondary/40 rounded-lg p-0.5 gap-0.5">
              <button
                onClick={() => setSelectedMarket('forex')}
                className={`
                  flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md font-medium text-xs transition-all
                  ${selectedMarket === 'forex' 
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-white' 
                    : 'text-muted-foreground'
                  }
                `}
              >
                <DollarSign className="h-3.5 w-3.5" />
                Forex
                {forexAiEnabled && <Zap className="h-2.5 w-2.5 text-green-400" />}
              </button>
              <button
                onClick={() => setSelectedMarket('crypto')}
                className={`
                  flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md font-medium text-xs transition-all
                  ${selectedMarket === 'crypto' 
                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white' 
                    : 'text-muted-foreground'
                  }
                `}
              >
                <Bitcoin className="h-3.5 w-3.5" />
                Crypto
                {cryptoAiEnabled && <Zap className="h-2.5 w-2.5 text-green-400" />}
              </button>
            </div>
          </div>
        </header>

        {/* Main Content - Workspaces */}
        <main className="p-3 lg:p-4">
          {selectedMarket === 'forex' ? (
            <ForexWorkspace viewMode={viewMode} windowVisibility={windowVisibility} />
          ) : (
            <CryptoWorkspace viewMode={viewMode} windowVisibility={windowVisibility} />
          )}
        </main>
      </div>
    </div>
  );
}
