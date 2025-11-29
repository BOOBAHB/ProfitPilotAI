import { useState, useEffect } from "react";
import { ForexWorkspace } from "@/components/workspaces/ForexWorkspace";
import { CryptoWorkspace } from "@/components/workspaces/CryptoWorkspace";
import { NotificationCenter } from "@/components/dashboard/NotificationCenter";
import { FloatingPositions } from "@/components/dashboard/FloatingPositions";
import { FloatingTrade } from "@/components/dashboard/FloatingTrade";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { 
  Sun, Moon, DollarSign, Bitcoin, Bot, Activity,
  Monitor, Smartphone, Clock, Wifi, WifiOff, Bell
} from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import { useMarket, type MarketType } from "@/contexts/MarketContext";
import { useTradingData } from "@/hooks/useTradingData";

type ViewMode = 'desktop' | 'ios';

export default function Dashboard() {
  const { selectedMarket, setSelectedMarket, forexAiEnabled, cryptoAiEnabled } = useMarket();
  const [viewMode, setViewMode] = useState<ViewMode>('desktop');
  const [showFloatingPositions, setShowFloatingPositions] = useState(false);
  const [showFloatingTrade, setShowFloatingTrade] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const { isConnected } = useTradingData();

  const [marketStatus, setMarketStatus] = useState<{
    forexOpen: boolean;
    session: string;
  }>({ forexOpen: false, session: 'Weekend' });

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
    };
    
    updateMarketStatus();
    const interval = setInterval(updateMarketStatus, 60000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground overflow-hidden">
      {/* Header */}
      <header className="border-b border-border/50 bg-card/50 backdrop-blur-xl sticky top-0 z-50">
        <div className="flex items-center justify-between px-4 lg:px-6 h-14">
          {/* Logo & Market Tabs */}
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <div className="relative">
                <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-primary via-primary/80 to-chart-2 flex items-center justify-center">
                  <Bot className="h-4 w-4 text-primary-foreground" />
                </div>
                <div className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 bg-green-500 rounded-full animate-pulse ring-2 ring-background" />
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight">Quantum AI</h1>
                <p className="text-[10px] text-muted-foreground -mt-0.5">Trading Platform</p>
              </div>
            </div>

            {/* Market Selector Tabs */}
            <Tabs 
              value={selectedMarket} 
              onValueChange={(v) => setSelectedMarket(v as MarketType)}
              className="hidden md:block"
            >
              <TabsList className="h-10 bg-secondary/50 p-1">
                <TabsTrigger 
                  value="forex" 
                  className="px-6 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                  data-testid="market-tab-forex"
                >
                  <DollarSign className="h-4 w-4 mr-2" />
                  Forex Trading
                  {forexAiEnabled && (
                    <Badge variant="outline" className="ml-2 h-5 text-[10px] bg-green-500/20 text-green-400 border-0">
                      AI ON
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger 
                  value="crypto"
                  className="px-6 data-[state=active]:bg-orange-500 data-[state=active]:text-white"
                  data-testid="market-tab-crypto"
                >
                  <Bitcoin className="h-4 w-4 mr-2" />
                  Crypto Trading
                  {cryptoAiEnabled && (
                    <Badge variant="outline" className="ml-2 h-5 text-[10px] bg-green-500/20 text-green-400 border-0">
                      AI ON
                    </Badge>
                  )}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {/* Status & Controls */}
          <div className="flex items-center gap-3">
            {/* Market Status */}
            <div className="hidden lg:flex items-center gap-3">
              {selectedMarket === 'forex' ? (
                <Badge 
                  variant="outline" 
                  className={marketStatus.forexOpen 
                    ? 'bg-green-500/20 text-green-400 border-green-500/30' 
                    : 'bg-red-500/20 text-red-400 border-red-500/30'
                  }
                >
                  <Clock className="h-3 w-3 mr-1" />
                  {marketStatus.session}
                </Badge>
              ) : (
                <Badge variant="outline" className="bg-orange-500/20 text-orange-400 border-orange-500/30">
                  <Activity className="h-3 w-3 mr-1" />
                  24/7 Open
                </Badge>
              )}
              
              <Badge 
                variant="outline" 
                className={isConnected 
                  ? 'bg-green-500/20 text-green-400 border-green-500/30' 
                  : 'bg-muted text-muted-foreground'
                }
              >
                {isConnected ? <Wifi className="h-3 w-3 mr-1" /> : <WifiOff className="h-3 w-3 mr-1" />}
                {isConnected ? 'LIVE' : 'OFFLINE'}
              </Badge>
            </div>

            {/* Theme Toggle */}
            <Button 
              variant="ghost" 
              size="icon"
              onClick={toggleTheme}
              className="h-8 w-8"
              data-testid="theme-toggle"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            {/* View Mode Toggle */}
            <div className="hidden md:flex items-center gap-1 bg-secondary/50 p-1 rounded-lg">
              <Button
                variant={viewMode === 'desktop' ? 'default' : 'ghost'}
                size="icon"
                className="h-7 w-7"
                onClick={() => setViewMode('desktop')}
              >
                <Monitor className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant={viewMode === 'ios' ? 'default' : 'ghost'}
                size="icon"
                className="h-7 w-7"
                onClick={() => setViewMode('ios')}
              >
                <Smartphone className="h-3.5 w-3.5" />
              </Button>
            </div>
            
            {/* Notifications */}
            <NotificationCenter />
          </div>
        </div>

        {/* Mobile Market Tabs */}
        <div className="md:hidden px-4 pb-2">
          <Tabs 
            value={selectedMarket} 
            onValueChange={(v) => setSelectedMarket(v as MarketType)}
          >
            <TabsList className="w-full h-10 bg-secondary/50">
              <TabsTrigger 
                value="forex" 
                className="flex-1 data-[state=active]:bg-primary"
              >
                <DollarSign className="h-4 w-4 mr-1" />
                Forex
              </TabsTrigger>
              <TabsTrigger 
                value="crypto"
                className="flex-1 data-[state=active]:bg-orange-500"
              >
                <Bitcoin className="h-4 w-4 mr-1" />
                Crypto
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </header>

      {/* Main Content - Workspaces */}
      <main className="hidden md:flex p-4 lg:p-6">
        {selectedMarket === 'forex' ? (
          <ForexWorkspace />
        ) : (
          <CryptoWorkspace />
        )}
      </main>

      {/* Mobile View */}
      <div className="md:hidden flex flex-col h-[calc(100vh-7rem)]">
        {selectedMarket === 'forex' ? (
          <div className="flex-1 p-4 overflow-auto">
            <p className="text-center text-muted-foreground">
              Forex trading is optimized for desktop view
            </p>
          </div>
        ) : (
          <div className="flex-1 p-4 overflow-auto">
            <p className="text-center text-muted-foreground">
              Crypto trading is optimized for desktop view
            </p>
          </div>
        )}
      </div>

      {/* Floating Components */}
      {selectedMarket === 'forex' && (
        <FloatingPositions 
          isOpen={showFloatingPositions}
          metaApiAccountId={null}
          mt5AccountId={null}
          onClose={() => setShowFloatingPositions(false)}
        />
      )}
      
      {selectedMarket === 'forex' && (
        <FloatingTrade 
          isOpen={showFloatingTrade}
          metaApiAccountId={null}
          mt5AccountId={null}
          selectedSymbol="EURUSD"
          onClose={() => setShowFloatingTrade(false)}
        />
      )}
    </div>
  );
}
