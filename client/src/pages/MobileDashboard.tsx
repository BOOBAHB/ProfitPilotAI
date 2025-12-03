import { useState, useEffect, useCallback, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForexMarket } from "@/contexts/MarketContext";
import { useTradingData, LivePosition } from "@/hooks/useTradingData";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { 
  Bot, Activity, TrendingUp, TrendingDown, DollarSign,
  BarChart3, Settings, Bell, RefreshCw, ChevronRight,
  Wallet, LineChart, Power, ArrowUpCircle, ArrowDownCircle,
  X, ChevronUp, ChevronDown, Zap, Shield, Target,
  Home, PieChart, Clock, User, Menu, AlertTriangle,
  Check, Loader2, Crown, BookOpen, Award, Lightbulb, LogOut,
  Key, Plus, Trash2
} from "lucide-react";
import { mt5Api, tradeApi, aiScannerApi, journalApi, type AIScannerStatus, type JournalEntry, type JournalStats, type JournalInsights } from "@/lib/api";

type MobileTab = 'home' | 'positions' | 'trade' | 'ai' | 'journal' | 'account';

interface Position {
  id: string;
  symbol: string;
  type: string;
  volume: number;
  openPrice: number;
  currentPrice: number;
  profit: number;
  swap: number;
  commission: number;
  stopLoss?: number;
  takeProfit?: number;
  openTime: string;
  liveProfit?: number;
  pipsGain?: number;
  // Analytics tracking
  profitPercent?: number;      // Profit as % of account balance
  peakProfit?: number;         // Highest profit reached
  peakProfitPercent?: number;  // Peak profit as % of balance
  trailDownActive?: boolean;   // Trail-down protection active
  hasTrailingStop?: boolean;   // Trailing stop enabled
  hasBreakEven?: boolean;      // Moved to breakeven
}

export default function MobileDashboard() {
  const { aiEnabled, setAiEnabled, account, setAccount } = useForexMarket();
  const { 
    prices, 
    pricesMap,
    isConnected, 
    positions: wsPositions, 
    accountInfo: wsAccountInfo,
    aiStatus: wsAiStatus,
    totalProfit: wsTotalProfit,
    liveEquity: wsLiveEquity,
    lastPositionUpdate,
    priceUpdateCount,
    getPrice
  } = useTradingData();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [activeTab, setActiveTab] = useState<MobileTab>('home');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showQuickTrade, setShowQuickTrade] = useState(false);
  const [showConnectForm, setShowConnectForm] = useState(false);
  const [selectedSymbol, setSelectedSymbol] = useState('EURUSD');
  const [lotSize, setLotSize] = useState('0.01');
  const [pendingTrade, setPendingTrade] = useState<string | null>(null);
  const [xauusdMode, setXauusdMode] = useState(false);
  const [connectForm, setConnectForm] = useState({
    broker: '',
    server: '',
    login: '',
    password: '',
  });
  const [selectedBroker, setSelectedBroker] = useState('');
  const [showAddTokenModal, setShowAddTokenModal] = useState(false);
  const [tokenForm, setTokenForm] = useState({ label: '', token: '', accountType: 'demo' });
  
  const { data: accounts } = useQuery({
    queryKey: ['mt5-accounts'],
    queryFn: () => mt5Api.getAccounts('default-user'),
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (accounts && accounts.length > 0) {
      const connected = accounts.find((a: any) => a.isConnected && a.metaApiAccountId);
      if (connected && !account) {
        setAccount({
          metaApiAccountId: connected.metaApiAccountId,
          mt5AccountId: connected.id,
        });
      }
    }
  }, [accounts, account, setAccount]);

  const connectedAccount = accounts?.find((a: any) => a.isConnected);
  const metaApiAccountId = account?.metaApiAccountId || connectedAccount?.metaApiAccountId || null;
  const mt5AccountId = account?.mt5AccountId || connectedAccount?.id || null;

  const { data: restAccountInfo, refetch: refetchAccount } = useQuery({
    queryKey: ['live-account-info', metaApiAccountId],
    queryFn: () => metaApiAccountId ? mt5Api.getLiveAccountInfo(metaApiAccountId) : null,
    enabled: !!metaApiAccountId,
    refetchInterval: 500,
    staleTime: 100,
  });

  const { data: restPositions, refetch: refetchPositions } = useQuery({
    queryKey: ['positions', metaApiAccountId],
    queryFn: () => metaApiAccountId ? mt5Api.getPositions(metaApiAccountId) : { positions: [] },
    enabled: !!metaApiAccountId,
    refetchInterval: 500,
    staleTime: 100,
  });

  const { data: restAiStatus, refetch: refetchAiStatus } = useQuery<AIScannerStatus>({
    queryKey: ['ai-scanner-status'],
    queryFn: aiScannerApi.getStatus,
    refetchInterval: 500,
    staleTime: 100,
  });

  // Use wsAccountInfo only if it has valid balance data, otherwise fallback to REST
  const accountInfo = (wsAccountInfo && typeof wsAccountInfo.balance === 'number') 
    ? wsAccountInfo 
    : restAccountInfo;
  const aiScannerStatus = wsAiStatus || restAiStatus;
  
  const livePositions = useMemo(() => {
    const basePositions = wsPositions.length > 0 ? wsPositions : (restPositions?.positions || []);
    
    return basePositions.map((pos: any) => {
      const priceData = getPrice(pos.symbol);
      if (!priceData) return pos;
      
      const currentPrice = pos.type?.includes('BUY') ? priceData.bid : priceData.ask;
      
      const isGold = pos.symbol?.includes('XAU');
      const isSilver = pos.symbol?.includes('XAG');
      const isJPY = pos.symbol?.includes('JPY');
      
      const pipMultiplier = isGold ? 1 : isSilver ? 1 : isJPY ? 100 : 10000;
      const pipValue = isGold ? 10 : isSilver ? 50 : isJPY ? 0.0093 : 10;
      
      const priceDiff = pos.type?.includes('BUY') 
        ? currentPrice - pos.openPrice 
        : pos.openPrice - currentPrice;
      
      const pipsGain = priceDiff * pipMultiplier;
      const liveProfit = pipsGain * pipValue * pos.volume;
      
      return {
        ...pos,
        currentPrice,
        profit: Math.round(liveProfit * 100) / 100,
        liveProfit: Math.round(liveProfit * 100) / 100,
        pipsGain: Math.round(pipsGain * 10) / 10,
      };
    });
  }, [wsPositions, restPositions, priceUpdateCount, getPrice]);

  const { data: journalEntries, refetch: refetchJournal } = useQuery({
    queryKey: ['journal-entries', mt5AccountId],
    queryFn: () => mt5AccountId ? journalApi.getEntries(mt5AccountId, 20) : [],
    enabled: !!mt5AccountId && activeTab === 'journal',
    refetchInterval: 10000,
  });

  const { data: journalStats } = useQuery({
    queryKey: ['journal-stats', mt5AccountId],
    queryFn: () => mt5AccountId ? journalApi.getStats(mt5AccountId, 30) : null,
    enabled: !!mt5AccountId && activeTab === 'journal',
    refetchInterval: 20000,
  });

  const { data: journalInsights } = useQuery({
    queryKey: ['journal-insights', mt5AccountId],
    queryFn: () => mt5AccountId ? journalApi.getInsights(mt5AccountId) : null,
    enabled: !!mt5AccountId && activeTab === 'journal',
    refetchInterval: 20000,
  });

  // MetaAPI tokens query
  const { data: metaapiTokens, refetch: refetchTokens } = useQuery({
    queryKey: ['metaapi-tokens'],
    queryFn: async () => {
      const response = await fetch('/api/metaapi-tokens?userId=default');
      if (!response.ok) throw new Error('Failed to fetch tokens');
      return response.json();
    },
    enabled: activeTab === 'account',
  });

  // Active token query
  const { data: activeMetaapiToken, refetch: refetchActiveToken } = useQuery({
    queryKey: ['metaapi-active-token'],
    queryFn: async () => {
      const response = await fetch('/api/metaapi-tokens/active?userId=default');
      if (!response.ok) throw new Error('Failed to fetch active token');
      return response.json();
    },
    enabled: activeTab === 'account',
  });

  // Activate token mutation
  const activateTokenMutation = useMutation({
    mutationFn: async (tokenId: string) => {
      const response = await fetch(`/api/metaapi-tokens/${tokenId}/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'default' })
      });
      if (!response.ok) throw new Error('Failed to activate token');
      return response.json();
    },
    onSuccess: (_, tokenId) => {
      toast({ title: "Token Activated", description: "Now using selected MetaAPI token" });
      refetchTokens();
      refetchActiveToken();
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  // Use default env token mutation
  const useDefaultTokenMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/metaapi-tokens/use-default', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'default' })
      });
      if (!response.ok) throw new Error('Failed to switch to default token');
      return response.json();
    },
    onSuccess: () => {
      toast({ title: "Using Default Token", description: "Switched to primary environment token" });
      refetchTokens();
      refetchActiveToken();
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  // Delete token mutation
  const deleteTokenMutation = useMutation({
    mutationFn: async (tokenId: string) => {
      const response = await fetch(`/api/metaapi-tokens/${tokenId}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Failed to delete token');
      return response.json();
    },
    onSuccess: () => {
      toast({ title: "Token Deleted", description: "MetaAPI token removed successfully" });
      refetchTokens();
      refetchActiveToken();
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  // Deployed accounts query (for quick connect)
  const { data: deployedAccounts, refetch: refetchDeployedAccounts } = useQuery({
    queryKey: ['deployed-accounts'],
    queryFn: async () => {
      const response = await fetch('/api/deployed-accounts?userId=default-user');
      if (!response.ok) throw new Error('Failed to fetch deployed accounts');
      return response.json();
    },
    enabled: activeTab === 'account',
  });

  // Quick connect mutation
  const quickConnectMutation = useMutation({
    mutationFn: async (metaApiAccountId: string) => {
      const response = await fetch('/api/mt5/quick-connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metaApiAccountId, userId: 'default-user' })
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to connect');
      }
      return response.json();
    },
    onSuccess: (data) => {
      toast({ title: "Connected!", description: `Connected to ${data.login} on ${data.server}` });
      queryClient.invalidateQueries({ queryKey: ['mt5-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      refetchDeployedAccounts();
    },
    onError: (error: Error) => {
      toast({ title: "Connection Failed", description: error.message, variant: "destructive" });
    },
  });

  const closePositionMutation = useMutation({
    mutationFn: (positionId: string) => {
      if (!metaApiAccountId) throw new Error('No account connected');
      return mt5Api.closePosition(metaApiAccountId, positionId);
    },
    onSuccess: () => {
      toast({
        title: "Position Closed",
        description: "Trade closed successfully",
        className: "bg-primary/20 border-primary/40",
      });
      queryClient.invalidateQueries({ queryKey: ['positions'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const executeTradeMutation = useMutation({
    mutationFn: async ({ symbol, type, volume }: { symbol: string; type: 'BUY' | 'SELL'; volume: number }) => {
      if (!mt5AccountId) throw new Error('No account connected');
      return tradeApi.execute({ mt5AccountId, symbol, type, volume });
    },
    onSuccess: (data) => {
      toast({
        title: "Trade Executed",
        description: `Order placed successfully`,
        className: "bg-primary/20 border-primary/40",
      });
      setShowQuickTrade(false);
      queryClient.invalidateQueries({ queryKey: ['positions'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Trade Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async (accountId: string) => {
      const response = await fetch(`/api/mt5/disconnect/${accountId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to disconnect');
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Disconnected",
        description: "You can now login to a different account",
        className: "bg-primary/20 border-primary/40",
      });
      queryClient.invalidateQueries({ queryKey: ['mt5-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['mt5-status'] });
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      queryClient.invalidateQueries({ queryKey: ['live-account-info'] });
      localStorage.removeItem('quantum-ai-trader-state');
    },
    onError: (error: Error) => {
      toast({
        title: "Disconnect Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleDisconnect = () => {
    if (connectedAccount?.id) {
      const confirmed = window.confirm('Disconnect from this broker account? All trading bots will stop.');
      if (confirmed) {
        disconnectMutation.mutate(connectedAccount.id);
      }
    }
  };

  const connectMutation = useMutation({
    mutationFn: async (data: typeof connectForm) => {
      const response = await fetch('/api/mt5/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: 'default-user',
          accountId: `mt5-${data.login}`,
          broker: data.broker,
          login: data.login,
          password: data.password,
          server: data.server,
        }),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to connect');
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Connected!",
        description: "Your MT5 account is now linked",
        className: "bg-primary/20 border-primary/40",
      });
      setShowConnectForm(false);
      setConnectForm({ broker: '', server: '', login: '', password: '' });
      setSelectedBroker('');
      queryClient.invalidateQueries({ queryKey: ['mt5-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['mt5-status'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Connection Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const BROKERS = [
    { name: 'FP Markets', servers: ['FPMarkets-Live', 'FPMarkets-Demo'] },
    { name: 'FP Markets LLC', servers: ['FPMarketsLLC-Live', 'FPMarketsLLC-Demo'] },
    { name: 'IC Markets', servers: ['ICMarketsSC-Live', 'ICMarketsSC-Demo'] },
    { name: 'Pepperstone', servers: ['Pepperstone-MT5-Live01', 'Pepperstone-MT5-Demo01'] },
    { name: 'XM', servers: ['XMGlobal-MT5', 'XMGlobal-Demo'] },
    { name: 'Other', servers: [] },
  ];

  const handleBrokerSelect = (brokerName: string) => {
    setSelectedBroker(brokerName);
    setConnectForm(prev => ({ ...prev, broker: brokerName, server: '' }));
  };

  const handleConnect = () => {
    if (!connectForm.broker || !connectForm.login || !connectForm.password || !connectForm.server) {
      toast({
        title: "Missing Fields",
        description: "Please fill in all connection details",
        variant: "destructive",
      });
      return;
    }
    connectMutation.mutate(connectForm);
  };

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await Promise.all([
      refetchAccount(),
      refetchPositions(),
      refetchAiStatus(),
    ]);
    setIsRefreshing(false);
  }, [refetchAccount, refetchPositions, refetchAiStatus]);

  // Toggle XAUUSD Gold-Only mode
  const toggleXauusdMode = async () => {
    const newMode = !xauusdMode;
    try {
      const response = await fetch('/api/ai-scanner/xauusd-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: newMode })
      });
      const data = await response.json();
      if (data.success) {
        setXauusdMode(newMode);
        toast({
          title: newMode ? "Gold Only Mode ON" : "All Symbols Mode",
          description: newMode ? "Trading XAUUSD only with 95% confidence" : "Trading all forex pairs",
        });
      }
    } catch (error) {
      console.error('Failed to toggle XAUUSD mode:', error);
    }
  };
  
  // Sync xauusdMode state with backend
  useEffect(() => {
    if (aiScannerStatus?.xauusdScalpingMode !== undefined) {
      setXauusdMode(aiScannerStatus.xauusdScalpingMode);
    }
  }, [aiScannerStatus?.xauusdScalpingMode]);

  const handleClosePosition = (positionId: string) => {
    setPendingTrade(positionId);
    closePositionMutation.mutate(positionId, {
      onSettled: () => setPendingTrade(null),
    });
  };

  const [closingAll, setClosingAll] = useState(false);
  const [closingProfitable, setClosingProfitable] = useState(false);
  
  const handleCloseAllPositions = async () => {
    if (positionsList.length === 0) return;
    
    setClosingAll(true);
    try {
      for (const position of positionsList) {
        await new Promise<void>((resolve, reject) => {
          closePositionMutation.mutate(position.id, {
            onSuccess: () => resolve(),
            onError: (error) => reject(error),
          });
        });
      }
      toast({
        title: "All Positions Closed",
        description: `Successfully closed ${positionsList.length} position(s)`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to close some positions",
        variant: "destructive",
      });
    } finally {
      setClosingAll(false);
    }
  };

  // AGGRESSIVE SCALPING thresholds - same as AI scanner ($0.20 to $1.00)
  const meetsVariableProfitThreshold = (position: Position): boolean => {
    const profit = position.profit || 0;
    if (profit <= 0) return false;
    
    const holdTimeMs = Date.now() - new Date(position.openTime).getTime();
    const holdTimeMinutes = holdTimeMs / 60000;
    
    const isGold = position.symbol.includes('XAU');
    const isSilver = position.symbol.includes('XAG');
    
    // SCALPING THRESHOLDS: $0.20 to $1.00
    let minProfitToClose = isGold ? 0.30 : isSilver ? 0.25 : 0.20;
    const targetProfit = isGold ? 0.75 : isSilver ? 0.50 : 0.40;
    const excellentProfit = isGold ? 1.00 : isSilver ? 0.80 : 0.60;
    
    // Time-based adjustments for scalping
    if (holdTimeMinutes < 1) {
      minProfitToClose = excellentProfit;
    } else if (holdTimeMinutes >= 1 && holdTimeMinutes < 3) {
      minProfitToClose = targetProfit;
    } else if (holdTimeMinutes >= 3) {
      minProfitToClose = isGold ? 0.25 : 0.20;
    }
    
    // Check if meets scalping threshold
    if (profit >= excellentProfit) return true;
    if (profit >= targetProfit) return true;
    if (profit >= minProfitToClose) return true;
    if (profit >= 0.20 && holdTimeMinutes >= 2) return true;
    if (profit > 0 && holdTimeMinutes > 10) return true;
    
    return false;
  };

  const handleCloseProfitablePositions = async () => {
    // Filter positions that meet variable profit thresholds
    const readyToClose = positionsList.filter((p: Position) => meetsVariableProfitThreshold(p));
    if (readyToClose.length === 0) {
      toast({
        title: "No Positions Ready",
        description: "Profitable positions haven't reached target thresholds yet - let them run!",
      });
      return;
    }
    
    setClosingProfitable(true);
    try {
      for (const position of readyToClose) {
        await new Promise<void>((resolve, reject) => {
          closePositionMutation.mutate(position.id, {
            onSuccess: () => resolve(),
            onError: (error) => reject(error),
          });
        });
      }
      const totalProfitAmount = readyToClose.reduce((sum, p) => sum + p.profit, 0);
      toast({
        title: "Smart Profit Secured",
        description: `Closed ${readyToClose.length} trade(s) at target: +$${totalProfitAmount.toFixed(2)}`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to close some positions",
        variant: "destructive",
      });
    } finally {
      setClosingProfitable(false);
    }
  };

  const handleQuickTrade = (type: 'BUY' | 'SELL') => {
    const volume = parseFloat(lotSize);
    if (isNaN(volume) || volume < 0.01) {
      toast({
        title: "Invalid Lot Size",
        description: "Minimum lot size is 0.01",
        variant: "destructive",
      });
      return;
    }
    executeTradeMutation.mutate({ symbol: selectedSymbol, type, volume });
  };

  const toggleAiTrading = useCallback(async () => {
    try {
      if (aiScannerStatus?.isRunning) {
        await aiScannerApi.stop();
        setAiEnabled(false);
        toast({
          title: "AI Trading Stopped",
          description: "Automatic trading has been disabled",
        });
      } else if (metaApiAccountId) {
        await aiScannerApi.start({
          metaApiAccountId,
          dbAccountId: mt5AccountId || undefined,
          autoExecute: true,
          maxDailyTrades: Number.MAX_SAFE_INTEGER,
        });
        setAiEnabled(true);
        toast({
          title: "AI Trading Started",
          description: "Automatic trading is now active",
          className: "bg-primary/20 border-primary/40",
        });
      }
      refetchAiStatus();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to toggle AI trading",
        variant: "destructive",
      });
    }
  }, [aiScannerStatus, metaApiAccountId, setAiEnabled, refetchAiStatus, toast]);

  const positionsList = livePositions;
  const totalProfit = useMemo(() => 
    positionsList.reduce((sum: number, p: Position) => sum + (p.profit || 0), 0),
    [positionsList]
  );
  const profitablePositions = positionsList.filter((p: Position) => p.profit > 0);
  const readyToClosePositions = positionsList.filter((p: Position) => meetsVariableProfitThreshold(p));
  const balance = accountInfo?.balance || 0;
  const liveEquity = useMemo(() => balance + totalProfit, [balance, totalProfit]);
  const equity = liveEquity || accountInfo?.equity || 0;
  const freeMargin = accountInfo?.freeMargin || 0;

  const currentPrice = prices.find(p => p.symbol === selectedSymbol);
  const spread = currentPrice ? ((currentPrice.ask - currentPrice.bid) * 10000).toFixed(1) : '0.0';

  const QUICK_SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'AUDUSD', 'NZDUSD'];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col" data-testid="mobile-dashboard">
      {/* Mobile Header */}
      <header className="sticky top-0 z-50 bg-card/95 backdrop-blur-xl border-b border-border/40 px-4 py-3 safe-area-top">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="relative">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-primary via-primary/80 to-chart-2 flex items-center justify-center">
                <Bot className="h-5 w-5 text-primary-foreground" />
              </div>
              {isConnected && (
                <div className="absolute -bottom-0.5 -right-0.5 h-3 w-3 bg-green-500 rounded-full ring-2 ring-background" />
              )}
            </div>
            <div>
              <h1 className="text-base font-display font-bold tracking-tight gradient-text-neon leading-none">
                QUANTUM AI
              </h1>
              <p className="text-[9px] text-muted-foreground uppercase tracking-widest">
                {isConnected ? 'Connected' : 'Offline'}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 rounded-xl"
              onClick={handleRefresh}
              data-testid="mobile-refresh"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 rounded-xl relative"
              data-testid="mobile-notifications"
            >
              <Bell className="h-4 w-4" />
              {aiScannerStatus?.isRunning && (
                <span className="absolute top-1 right-1 h-2 w-2 bg-primary rounded-full" />
              )}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto pb-20">
        {activeTab === 'home' && (
          <div className="p-4 space-y-4">
            {/* Account Summary Card */}
            <Card className="glass-panel p-4" data-testid="mobile-account-summary">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Wallet className="h-5 w-5 text-primary" />
                  <span className="font-semibold">Account</span>
                </div>
                <Badge variant={isConnected ? "default" : "secondary"} className="text-[10px]">
                  {isConnected ? 'LIVE' : 'DEMO'}
                </Badge>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Balance</p>
                  <p className="text-xl font-bold mono-nums">${balance.toFixed(2)}</p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Equity</p>
                  <p className={`text-xl font-bold mono-nums ${equity >= balance ? 'text-primary' : 'text-destructive'}`}>
                    ${equity.toFixed(2)}
                  </p>
                </div>
              </div>
              
              <div className="mt-4 pt-4 border-t border-border/50 grid grid-cols-3 gap-2">
                <div className="text-center">
                  <p className="text-[9px] text-muted-foreground uppercase">Free Margin</p>
                  <p className="text-sm font-semibold mono-nums">${freeMargin.toFixed(0)}</p>
                </div>
                <div className="text-center">
                  <p className="text-[9px] text-muted-foreground uppercase flex items-center justify-center gap-1">
                    Open P/L
                    {isConnected && <span className="w-1 h-1 rounded-full bg-primary animate-pulse"></span>}
                  </p>
                  <p className={`text-sm font-semibold mono-nums ${totalProfit >= 0 ? 'text-primary' : 'text-destructive'}`}>
                    {totalProfit >= 0 ? '+' : ''}${totalProfit.toFixed(2)}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-[9px] text-muted-foreground uppercase">Positions</p>
                  <p className="text-sm font-semibold mono-nums">{positionsList.length}</p>
                </div>
              </div>
            </Card>

            {/* AI Trading Control */}
            <Card className="glass-panel p-4" data-testid="mobile-ai-control">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`h-12 w-12 rounded-xl flex items-center justify-center ${
                    aiScannerStatus?.isRunning 
                      ? 'bg-gradient-to-br from-primary to-chart-2' 
                      : 'bg-secondary'
                  }`}>
                    <Zap className={`h-6 w-6 ${aiScannerStatus?.isRunning ? 'text-primary-foreground' : 'text-muted-foreground'}`} />
                  </div>
                  <div>
                    <h3 className="font-semibold">AI Trading</h3>
                    <p className="text-xs text-muted-foreground">
                      {aiScannerStatus?.isRunning 
                        ? `Active • ${aiScannerStatus.dailyTradeCount} trades (Unlimited)` 
                        : 'Disabled'}
                    </p>
                  </div>
                </div>
                <Switch
                  checked={aiScannerStatus?.isRunning || false}
                  onCheckedChange={toggleAiTrading}
                  className="data-[state=checked]:bg-primary scale-125"
                  data-testid="mobile-ai-toggle"
                />
              </div>
              
              {/* GOLD MODE TOGGLE - Prominent Button */}
              <div className="mt-4 pt-4 border-t border-border/50">
                <button
                  onClick={toggleXauusdMode}
                  className={`w-full flex items-center justify-between p-3 rounded-xl transition-all ${
                    xauusdMode 
                      ? 'bg-gradient-to-r from-yellow-500/30 to-amber-500/30 border-2 border-yellow-500' 
                      : 'bg-secondary/50 border-2 border-border'
                  }`}
                  data-testid="mobile-gold-mode-toggle"
                >
                  <div className="flex items-center gap-3">
                    <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${
                      xauusdMode ? 'bg-yellow-500' : 'bg-muted'
                    }`}>
                      <Crown className={`h-5 w-5 ${xauusdMode ? 'text-black' : 'text-muted-foreground'}`} />
                    </div>
                    <div className="text-left">
                      <p className={`font-bold ${xauusdMode ? 'text-yellow-400' : 'text-foreground'}`}>
                        {xauusdMode ? 'GOLD ONLY MODE' : 'ALL SYMBOLS'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {xauusdMode ? 'XAUUSD • 95% confidence • 3% risk' : 'Trade all forex pairs'}
                      </p>
                    </div>
                  </div>
                  <div className={`px-3 py-1 rounded-full text-xs font-bold ${
                    xauusdMode 
                      ? 'bg-yellow-500 text-black' 
                      : 'bg-muted text-muted-foreground'
                  }`}>
                    {xauusdMode ? 'ON' : 'OFF'}
                  </div>
                </button>
              </div>
              
              {aiScannerStatus?.isRunning && (
                <div className="mt-4 pt-4 border-t border-border/50 grid grid-cols-2 gap-3">
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-secondary/50">
                    <Activity className="h-4 w-4 text-primary" />
                    <div>
                      <p className="text-[9px] text-muted-foreground uppercase">Signals</p>
                      <p className="text-sm font-semibold">{aiScannerStatus.totalSignals}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-secondary/50">
                    <Clock className="h-4 w-4 text-chart-2" />
                    <div>
                      <p className="text-[9px] text-muted-foreground uppercase">Last Scan</p>
                      <p className="text-sm font-semibold">
                        {aiScannerStatus.lastScanTime 
                          ? new Date(aiScannerStatus.lastScanTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : '-'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </Card>

            {/* Quick Positions Summary */}
            <Card className="glass-panel p-4" data-testid="mobile-positions-preview">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Activity className="h-5 w-5 text-primary" />
                  <span className="font-semibold">Open Positions</span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => setActiveTab('positions')}
                  data-testid="view-all-positions"
                >
                  View All
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
              
              {positionsList.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-6 text-muted-foreground">
                  <Activity className="h-8 w-8 mb-2 opacity-50" />
                  <p className="text-sm">No open positions</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {positionsList.slice(0, 3).map((position: Position) => {
                    const isBuy = position.type?.includes('BUY');
                    const isProfit = position.profit >= 0;
                    return (
                      <div 
                        key={position.id} 
                        className={`p-3 rounded-xl border ${
                          isProfit ? 'bg-primary/5 border-primary/20' : 'bg-destructive/5 border-destructive/20'
                        }`}
                        data-testid={`position-${position.id}`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${
                              isBuy ? 'bg-primary/20' : 'bg-destructive/20'
                            }`}>
                              {isBuy ? (
                                <TrendingUp className="h-4 w-4 text-primary" />
                              ) : (
                                <TrendingDown className="h-4 w-4 text-destructive" />
                              )}
                            </div>
                            <div>
                              <p className="font-semibold text-sm">{position.symbol}</p>
                              <p className="text-[10px] text-muted-foreground">
                                {isBuy ? 'BUY' : 'SELL'} • {position.volume} lots
                              </p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className={`font-bold mono-nums ${isProfit ? 'text-primary' : 'text-destructive'}`}>
                              {isProfit ? '+' : ''}{position.profit.toFixed(2)}
                            </p>
                            <p className="text-[10px] text-muted-foreground mono-nums">
                              @ {position.openPrice.toFixed(5)}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {positionsList.length > 3 && (
                    <p className="text-center text-xs text-muted-foreground pt-2">
                      +{positionsList.length - 3} more positions
                    </p>
                  )}
                </div>
              )}
            </Card>

            {/* Quick Trade Button */}
            <Button
              className="w-full h-14 text-lg font-semibold bg-gradient-to-r from-primary to-chart-2 hover:opacity-90"
              onClick={() => setShowQuickTrade(true)}
              disabled={!isConnected}
              data-testid="quick-trade-button"
            >
              <Target className="h-5 w-5 mr-2" />
              Quick Trade
            </Button>
          </div>
        )}

        {activeTab === 'positions' && (
          <div className="p-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Activity className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-semibold">Positions</h2>
                <Badge variant="secondary" className="text-xs">{positionsList.length}</Badge>
                {isConnected && (
                  <span className="flex items-center gap-1 text-[10px] text-primary animate-pulse">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                    LIVE
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <div className={`px-3 py-1 rounded-full text-xs font-semibold mono-nums ${
                  totalProfit >= 0 ? 'bg-primary/20 text-primary' : 'bg-destructive/20 text-destructive'
                }`}>
                  {totalProfit >= 0 ? '+' : ''}${totalProfit.toFixed(2)}
                </div>
              </div>
            </div>
            
            {/* Close Buttons */}
            {positionsList.length > 0 && (
              <div className="space-y-2 mb-4">
                {/* Smart Close Profitable Button - only shows positions ready at target */}
                {profitablePositions.length > 0 && (
                  <Button
                    className={`w-full h-12 ${readyToClosePositions.length > 0 ? 'bg-primary hover:bg-primary/90' : 'bg-muted hover:bg-muted/90'}`}
                    onClick={handleCloseProfitablePositions}
                    disabled={closingProfitable}
                    data-testid="close-profitable-positions-button"
                  >
                    {closingProfitable ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        Securing Profits...
                      </>
                    ) : readyToClosePositions.length > 0 ? (
                      <>
                        <DollarSign className="h-4 w-4 mr-2" />
                        Close at Target ({readyToClosePositions.length}) +${readyToClosePositions.reduce((sum, p) => sum + p.profit, 0).toFixed(2)}
                      </>
                    ) : (
                      <>
                        <TrendingUp className="h-4 w-4 mr-2" />
                        Letting {profitablePositions.length} Run (+${profitablePositions.reduce((sum, p) => sum + p.profit, 0).toFixed(2)})
                      </>
                    )}
                  </Button>
                )}
                
                {/* Close All Button */}
                <Button
                  variant="destructive"
                  className="w-full h-12"
                  onClick={handleCloseAllPositions}
                  disabled={closingAll}
                  data-testid="close-all-positions-button"
                >
                  {closingAll ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Closing All...
                    </>
                  ) : (
                    <>
                      <X className="h-4 w-4 mr-2" />
                      Close All Positions ({positionsList.length})
                    </>
                  )}
                </Button>
              </div>
            )}
            
            {positionsList.length === 0 ? (
              <Card className="glass-panel p-8 text-center">
                <Activity className="h-12 w-12 mx-auto mb-3 text-muted-foreground opacity-50" />
                <p className="text-muted-foreground">No open positions</p>
                <p className="text-xs text-muted-foreground/70 mt-1">
                  Trades will appear here when opened
                </p>
              </Card>
            ) : (
              <div className="space-y-3">
                {positionsList.map((position: Position) => {
                  const isBuy = position.type?.includes('BUY');
                  const isProfit = position.profit >= 0;
                  const isPending = pendingTrade === position.id;
                  
                  return (
                    <Card 
                      key={position.id}
                      className={`glass-panel p-4 ${
                        isProfit ? 'border-primary/20' : 'border-destructive/20'
                      }`}
                      data-testid={`position-card-${position.id}`}
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${
                            isBuy ? 'bg-primary/20' : 'bg-destructive/20'
                          }`}>
                            {isBuy ? (
                              <ArrowUpCircle className="h-5 w-5 text-primary" />
                            ) : (
                              <ArrowDownCircle className="h-5 w-5 text-destructive" />
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-base">{position.symbol}</p>
                            <p className="text-xs text-muted-foreground">
                              {isBuy ? 'BUY' : 'SELL'} • {position.volume} lots
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className={`text-lg font-bold mono-nums ${isProfit ? 'text-primary' : 'text-destructive'}`}>
                            {isProfit ? '+' : ''}${position.profit.toFixed(2)}
                          </p>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-3 gap-2 mb-2 text-center">
                        <div className="p-2 rounded-lg bg-secondary/30">
                          <p className="text-[9px] text-muted-foreground uppercase">Entry</p>
                          <p className="text-xs font-semibold mono-nums">{position.openPrice.toFixed(5)}</p>
                        </div>
                        <div className="p-2 rounded-lg bg-secondary/30">
                          <p className="text-[9px] text-muted-foreground uppercase">Current</p>
                          <p className="text-xs font-semibold mono-nums">{position.currentPrice.toFixed(5)}</p>
                        </div>
                        <div className="p-2 rounded-lg bg-secondary/30">
                          <p className="text-[9px] text-muted-foreground uppercase">Swap</p>
                          <p className="text-xs font-semibold mono-nums">{position.swap?.toFixed(2) || '0.00'}</p>
                        </div>
                      </div>
                      
                      {/* Analytics Row - Peak Profit & Protection Status */}
                      <div className="grid grid-cols-3 gap-2 mb-3 text-center">
                        <div className={`p-2 rounded-lg ${position.profitPercent && position.profitPercent > 0 ? 'bg-primary/10' : 'bg-secondary/30'}`}>
                          <p className="text-[9px] text-muted-foreground uppercase">% Gain</p>
                          <p className={`text-xs font-semibold mono-nums ${position.profitPercent && position.profitPercent > 0 ? 'text-primary' : ''}`}>
                            {position.profitPercent ? (position.profitPercent > 0 ? '+' : '') + position.profitPercent.toFixed(2) + '%' : '0.00%'}
                          </p>
                        </div>
                        <div className={`p-2 rounded-lg ${position.peakProfit && position.peakProfit > 0.10 ? 'bg-yellow-500/10' : 'bg-secondary/30'}`}>
                          <p className="text-[9px] text-muted-foreground uppercase">Peak $</p>
                          <p className={`text-xs font-semibold mono-nums ${position.peakProfit && position.peakProfit > 0 ? 'text-yellow-500' : ''}`}>
                            {position.peakProfit ? '+$' + position.peakProfit.toFixed(2) : '$0.00'}
                          </p>
                        </div>
                        <div className={`p-2 rounded-lg ${position.trailDownActive ? 'bg-blue-500/10' : position.hasTrailingStop ? 'bg-primary/10' : 'bg-secondary/30'}`}>
                          <p className="text-[9px] text-muted-foreground uppercase">
                            {position.trailDownActive ? '🛡️ Trail' : position.hasTrailingStop ? '📈 Trail' : position.hasBreakEven ? '⚖️ BE' : 'Status'}
                          </p>
                          <p className={`text-xs font-semibold ${position.trailDownActive ? 'text-blue-400' : position.hasTrailingStop ? 'text-primary' : ''}`}>
                            {position.trailDownActive ? 'Protected' : position.hasTrailingStop ? 'Active' : position.hasBreakEven ? 'Locked' : 'Watching'}
                          </p>
                        </div>
                      </div>
                      
                      <Button
                        variant="destructive"
                        className="w-full h-11"
                        onClick={() => handleClosePosition(position.id)}
                        disabled={isPending}
                        data-testid={`close-position-${position.id}`}
                      >
                        {isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        ) : (
                          <X className="h-4 w-4 mr-2" />
                        )}
                        Close Position
                      </Button>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'trade' && (
          <div className="p-4 space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <Target className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-semibold">Trade</h2>
            </div>
            
            {/* Symbol Selection */}
            <Card className="glass-panel p-4">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-3">Select Symbol</p>
              <div className="grid grid-cols-3 gap-2">
                {QUICK_SYMBOLS.map((symbol) => {
                  const price = prices.find(p => p.symbol === symbol);
                  return (
                    <Button
                      key={symbol}
                      variant={selectedSymbol === symbol ? "default" : "outline"}
                      className={`h-14 flex-col gap-0.5 ${selectedSymbol === symbol ? 'ring-2 ring-primary' : ''}`}
                      onClick={() => setSelectedSymbol(symbol)}
                      data-testid={`symbol-${symbol}`}
                    >
                      <span className="font-bold text-sm">{symbol}</span>
                      {price && (
                        <span className="text-[10px] mono-nums opacity-70">
                          {price.bid.toFixed(symbol.includes('JPY') ? 3 : 5)}
                        </span>
                      )}
                    </Button>
                  );
                })}
              </div>
            </Card>

            {/* Current Price Display */}
            <Card className="glass-panel p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-lg font-bold">{selectedSymbol}</span>
                <Badge variant={isConnected ? "default" : "secondary"} className="text-[10px]">
                  {isConnected ? 'LIVE' : 'OFFLINE'}
                </Badge>
              </div>
              
              {currentPrice ? (
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-center">
                    <p className="text-[10px] text-muted-foreground uppercase mb-1">Sell / Bid</p>
                    <p className="text-xl font-bold mono-nums text-destructive">
                      {currentPrice.bid.toFixed(selectedSymbol.includes('JPY') ? 3 : 5)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-primary/10 border border-primary/20 text-center">
                    <p className="text-[10px] text-muted-foreground uppercase mb-1">Buy / Ask</p>
                    <p className="text-xl font-bold mono-nums text-primary">
                      {currentPrice.ask.toFixed(selectedSymbol.includes('JPY') ? 3 : 5)}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="text-center py-4 text-muted-foreground">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                  <p className="text-sm">Loading prices...</p>
                </div>
              )}
              
              <div className="mt-3 text-center">
                <span className="text-xs text-muted-foreground">Spread: </span>
                <span className="text-xs font-semibold mono-nums">{spread} pips</span>
              </div>
            </Card>

            {/* Lot Size Input */}
            <Card className="glass-panel p-4">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2">Lot Size</p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-12 w-12"
                  onClick={() => setLotSize((prev) => Math.max(0.01, parseFloat(prev) - 0.01).toFixed(2))}
                  data-testid="decrease-lot"
                >
                  <ChevronDown className="h-5 w-5" />
                </Button>
                <Input
                  value={lotSize}
                  onChange={(e) => setLotSize(e.target.value)}
                  className="h-12 text-center text-xl font-bold mono-nums"
                  data-testid="lot-size-input"
                />
                <Button
                  variant="outline"
                  size="icon"
                  className="h-12 w-12"
                  onClick={() => setLotSize((prev) => (parseFloat(prev) + 0.01).toFixed(2))}
                  data-testid="increase-lot"
                >
                  <ChevronUp className="h-5 w-5" />
                </Button>
              </div>
              <div className="flex justify-center gap-2 mt-3">
                {['0.01', '0.05', '0.10', '0.50'].map((size) => (
                  <Button
                    key={size}
                    variant="ghost"
                    size="sm"
                    className="h-8 px-3 text-xs"
                    onClick={() => setLotSize(size)}
                    data-testid={`preset-${size}`}
                  >
                    {size}
                  </Button>
                ))}
              </div>
            </Card>

            {/* Buy/Sell Buttons */}
            <div className="grid grid-cols-2 gap-3">
              <Button
                className="h-16 text-lg font-bold bg-destructive hover:bg-destructive/90"
                onClick={() => handleQuickTrade('SELL')}
                disabled={!isConnected || executeTradeMutation.isPending}
                data-testid="sell-button"
              >
                {executeTradeMutation.isPending ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    <ArrowDownCircle className="h-5 w-5 mr-2" />
                    SELL
                  </>
                )}
              </Button>
              <Button
                className="h-16 text-lg font-bold bg-primary hover:bg-primary/90"
                onClick={() => handleQuickTrade('BUY')}
                disabled={!isConnected || executeTradeMutation.isPending}
                data-testid="buy-button"
              >
                {executeTradeMutation.isPending ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    <ArrowUpCircle className="h-5 w-5 mr-2" />
                    BUY
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {activeTab === 'ai' && (
          <div className="p-4 space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <Zap className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-semibold">AI Trading</h2>
            </div>
            
            {/* Main Toggle Card */}
            <Card className={`glass-panel p-6 ${aiScannerStatus?.isRunning ? 'border-primary/30' : ''}`}>
              <div className="flex flex-col items-center text-center">
                <div className={`h-20 w-20 rounded-2xl flex items-center justify-center mb-4 ${
                  aiScannerStatus?.isRunning 
                    ? 'bg-gradient-to-br from-primary to-chart-2' 
                    : 'bg-secondary'
                }`}>
                  <Power className={`h-10 w-10 ${
                    aiScannerStatus?.isRunning ? 'text-primary-foreground' : 'text-muted-foreground'
                  }`} />
                </div>
                
                <h3 className="text-xl font-bold mb-1">
                  {aiScannerStatus?.isRunning ? 'AI is Trading' : 'AI is Off'}
                </h3>
                <p className="text-sm text-muted-foreground mb-6">
                  {aiScannerStatus?.isRunning 
                    ? 'Scanning markets and executing trades automatically' 
                    : 'Enable AI to start automatic trading'}
                </p>
                
                <Button
                  className={`w-full h-14 text-lg font-semibold ${
                    aiScannerStatus?.isRunning
                      ? 'bg-destructive hover:bg-destructive/90'
                      : 'bg-gradient-to-r from-primary to-chart-2 hover:opacity-90'
                  }`}
                  onClick={toggleAiTrading}
                  disabled={!metaApiAccountId}
                  data-testid="ai-power-toggle"
                >
                  {aiScannerStatus?.isRunning ? (
                    <>
                      <Power className="h-5 w-5 mr-2" />
                      Stop AI Trading
                    </>
                  ) : (
                    <>
                      <Zap className="h-5 w-5 mr-2" />
                      Start AI Trading
                    </>
                  )}
                </Button>
              </div>
            </Card>

            {/* Stats Cards */}
            {aiScannerStatus?.isRunning && (
              <div className="grid grid-cols-2 gap-3">
                <Card className="glass-panel p-4 text-center">
                  <Activity className="h-6 w-6 mx-auto mb-2 text-primary" />
                  <p className="text-[10px] text-muted-foreground uppercase">Daily Trades</p>
                  <p className="text-2xl font-bold mono-nums">
                    {aiScannerStatus.dailyTradeCount} (Unlimited)
                  </p>
                </Card>
                <Card className="glass-panel p-4 text-center">
                  <BarChart3 className="h-6 w-6 mx-auto mb-2 text-chart-2" />
                  <p className="text-[10px] text-muted-foreground uppercase">Signals</p>
                  <p className="text-2xl font-bold mono-nums">{aiScannerStatus.totalSignals}</p>
                </Card>
                <Card className="glass-panel p-4 text-center">
                  <Clock className="h-6 w-6 mx-auto mb-2 text-chart-3" />
                  <p className="text-[10px] text-muted-foreground uppercase">Last Scan</p>
                  <p className="text-sm font-semibold">
                    {aiScannerStatus.lastScanTime 
                      ? new Date(aiScannerStatus.lastScanTime).toLocaleTimeString([], { 
                          hour: '2-digit', 
                          minute: '2-digit',
                          second: '2-digit'
                        })
                      : '-'}
                  </p>
                </Card>
                <Card className="glass-panel p-4 text-center">
                  <Shield className="h-6 w-6 mx-auto mb-2 text-chart-4" />
                  <p className="text-[10px] text-muted-foreground uppercase">Status</p>
                  <p className="text-sm font-semibold text-primary">Active</p>
                </Card>
              </div>
            )}

            {/* Warning for no account */}
            {!metaApiAccountId && (
              <Card className="glass-panel p-4 border-destructive/30">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-destructive">No Account Connected</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Connect your MT5 account to enable AI trading
                    </p>
                  </div>
                </div>
              </Card>
            )}
          </div>
        )}

        {activeTab === 'journal' && (
          <div className="p-4 space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <BookOpen className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-semibold">Trade Journal</h2>
            </div>
            
            {/* Journal Stats Summary */}
            {journalStats && (
              <div className="grid grid-cols-3 gap-2">
                <Card className="glass-panel p-3 text-center">
                  <p className="text-[10px] text-muted-foreground uppercase">Win Rate</p>
                  <p className={`text-lg font-bold ${journalStats.winRate >= 50 ? 'text-primary' : 'text-destructive'}`}>
                    {journalStats.winRate.toFixed(1)}%
                  </p>
                </Card>
                <Card className="glass-panel p-3 text-center">
                  <p className="text-[10px] text-muted-foreground uppercase">Trades</p>
                  <p className="text-lg font-bold mono-nums">{journalStats.totalTrades}</p>
                </Card>
                <Card className="glass-panel p-3 text-center">
                  <p className="text-[10px] text-muted-foreground uppercase">Profit</p>
                  <p className={`text-lg font-bold mono-nums ${journalStats.totalProfit >= 0 ? 'text-primary' : 'text-destructive'}`}>
                    ${journalStats.totalProfit.toFixed(0)}
                  </p>
                </Card>
              </div>
            )}

            {/* AI Insights */}
            {journalInsights && (journalInsights.bestPerformers.length > 0 || journalInsights.needsImprovement.length > 0) && (
              <Card className="glass-panel p-4">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-yellow-500" />
                  AI Insights
                </h3>
                <div className="space-y-3">
                  {journalInsights.bestPerformers.slice(0, 2).map((item, idx) => (
                    <div key={idx} className="flex items-start gap-2 p-2 rounded-lg bg-primary/10 border border-primary/20">
                      <Award className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium text-primary">{item.key}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.winRate.toFixed(0)}% win rate | ${item.profit.toFixed(2)} profit
                        </p>
                      </div>
                    </div>
                  ))}
                  {journalInsights.needsImprovement.slice(0, 1).map((item, idx) => (
                    <div key={idx} className="flex items-start gap-2 p-2 rounded-lg bg-orange-500/10 border border-orange-500/20">
                      <AlertTriangle className="h-4 w-4 text-orange-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium text-orange-500">{item.key}</p>
                        <p className="text-xs text-muted-foreground">{item.suggestion}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* Recent Trades */}
            <Card className="glass-panel p-4">
              <h3 className="font-semibold mb-3 flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" />
                Recent Trades
              </h3>
              <ScrollArea className="h-[300px]">
                {journalEntries && journalEntries.length > 0 ? (
                  <div className="space-y-2">
                    {journalEntries.map((entry: JournalEntry) => (
                      <div key={entry.id} className="p-3 rounded-lg bg-secondary/30 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Badge variant={entry.tradeType === 'BUY' ? 'default' : 'destructive'} className="text-[10px]">
                              {entry.tradeType}
                            </Badge>
                            <span className="font-medium">{entry.symbol}</span>
                            {entry.gradeScore && (
                              <Badge variant="outline" className={`text-[10px] ${
                                entry.gradeScore === 'A' ? 'border-primary text-primary' :
                                entry.gradeScore === 'B' ? 'border-blue-500 text-blue-500' :
                                entry.gradeScore === 'C' ? 'border-yellow-500 text-yellow-500' :
                                'border-muted-foreground'
                              }`}>
                                {entry.gradeScore}
                              </Badge>
                            )}
                          </div>
                          {entry.profit && (
                            <span className={`font-bold mono-nums text-sm ${parseFloat(entry.profit) >= 0 ? 'text-primary' : 'text-destructive'}`}>
                              {parseFloat(entry.profit) >= 0 ? '+' : ''}${parseFloat(entry.profit).toFixed(2)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>{entry.category || 'Unknown'} | {entry.tradingSession || '-'}</span>
                          <span>{new Date(entry.entryTime).toLocaleDateString()}</span>
                        </div>
                        {entry.aiSuggestion && (
                          <p className="text-xs text-muted-foreground italic bg-muted/50 p-2 rounded">
                            <Lightbulb className="h-3 w-3 inline mr-1 text-yellow-500" />
                            {entry.aiSuggestion}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <BookOpen className="h-12 w-12 mx-auto mb-2 opacity-20" />
                    <p className="text-sm">No trades recorded yet</p>
                    <p className="text-xs mt-1">Trades will appear here after AI closes positions</p>
                  </div>
                )}
              </ScrollArea>
            </Card>
          </div>
        )}

        {activeTab === 'account' && (
          <div className="p-4 space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <User className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-semibold">Account</h2>
            </div>
            
            {/* Connected Account Info */}
            {connectedAccount ? (
              <Card className="glass-panel p-4">
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center">
                    <Wallet className="h-6 w-6 text-primary-foreground" />
                  </div>
                  <div>
                    <p className="font-bold">{connectedAccount.broker}</p>
                    <p className="text-sm text-muted-foreground">#{connectedAccount.login}</p>
                    <p className="text-xs text-muted-foreground/70">{connectedAccount.server}</p>
                  </div>
                  <Badge 
                    variant="default"
                    className="ml-auto bg-primary"
                  >
                    Connected
                  </Badge>
                </div>
                
                <div className="space-y-3">
                  <div className="flex justify-between items-center p-3 rounded-lg bg-secondary/30">
                    <span className="text-sm text-muted-foreground">Balance</span>
                    <span className="font-bold mono-nums">${balance.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between items-center p-3 rounded-lg bg-secondary/30">
                    <span className="text-sm text-muted-foreground">Equity</span>
                    <span className={`font-bold mono-nums ${equity >= balance ? 'text-primary' : 'text-destructive'}`}>
                      ${equity.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center p-3 rounded-lg bg-secondary/30">
                    <span className="text-sm text-muted-foreground">Free Margin</span>
                    <span className="font-bold mono-nums">${freeMargin.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between items-center p-3 rounded-lg bg-secondary/30">
                    <span className="text-sm text-muted-foreground">Leverage</span>
                    <span className="font-bold">1:{accountInfo?.leverage || 100}</span>
                  </div>
                </div>
              </Card>
            ) : (
              <Card className="glass-panel p-6 text-center">
                <div className="h-16 w-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-4">
                  <AlertTriangle className="h-8 w-8 text-muted-foreground" />
                </div>
                <h3 className="font-bold text-lg mb-2">No Account Connected</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Connect your MT5 broker account to start trading
                </p>
                <Button 
                  className="w-full"
                  onClick={() => setShowConnectForm(true)}
                  data-testid="button-connect-account"
                >
                  <Power className="h-4 w-4 mr-2" />
                  Connect Broker Account
                </Button>
              </Card>
            )}

            {/* Quick Account Selection */}
            {deployedAccounts && deployedAccounts.length > 0 && (
              <Card className="glass-panel p-4">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <Zap className="h-4 w-4 text-primary" />
                  Quick Connect
                </h3>
                <p className="text-xs text-muted-foreground mb-3">
                  Tap an account to connect instantly
                </p>
                <div className="space-y-2">
                  {deployedAccounts.map((acc: any) => {
                    const isCurrentAccount = connectedAccount?.metaApiAccountId === acc.metaApiAccountId;
                    return (
                      <button
                        key={acc.metaApiAccountId}
                        className={`w-full p-3 rounded-lg text-left transition-all ${
                          isCurrentAccount
                            ? 'bg-primary/20 border-2 border-primary'
                            : 'bg-secondary/30 border border-border/30 hover:border-primary/50'
                        }`}
                        onClick={() => {
                          if (!isCurrentAccount) {
                            quickConnectMutation.mutate(acc.metaApiAccountId);
                          }
                        }}
                        disabled={quickConnectMutation.isPending || isCurrentAccount}
                        data-testid={`button-quick-connect-${acc.login}`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium">{acc.name || `Account ${acc.login}`}</p>
                            <p className="text-xs text-muted-foreground">
                              #{acc.login} | {acc.server}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {isCurrentAccount ? (
                              <Badge className="bg-primary text-primary-foreground">
                                <Check className="h-3 w-3 mr-1" />
                                Active
                              </Badge>
                            ) : (
                              <Badge 
                                variant="outline" 
                                className={acc.connectionStatus === 'CONNECTED' ? 'text-primary border-primary/50' : 'text-muted-foreground'}
                              >
                                {acc.connectionStatus === 'CONNECTED' ? 'Ready' : acc.state}
                              </Badge>
                            )}
                            {quickConnectMutation.isPending && !isCurrentAccount && (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* Quick Stats */}
            <Card className="glass-panel p-4">
              <h3 className="font-semibold mb-3 flex items-center gap-2">
                <PieChart className="h-4 w-4 text-primary" />
                Today's Stats
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-secondary/30 text-center">
                  <p className="text-[10px] text-muted-foreground uppercase">Open Profit</p>
                  <p className={`text-lg font-bold mono-nums ${totalProfit >= 0 ? 'text-primary' : 'text-destructive'}`}>
                    {totalProfit >= 0 ? '+' : ''}${totalProfit.toFixed(2)}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-secondary/30 text-center">
                  <p className="text-[10px] text-muted-foreground uppercase">Positions</p>
                  <p className="text-lg font-bold mono-nums">{positionsList.length}</p>
                </div>
              </div>
            </Card>

            {/* Switch Account */}
            {connectedAccount && (
              <Card className="glass-panel p-4">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <Settings className="h-4 w-4 text-primary" />
                  Account Actions
                </h3>
                <Button
                  variant="destructive"
                  className="w-full"
                  onClick={handleDisconnect}
                  disabled={disconnectMutation.isPending}
                  data-testid="button-disconnect-account"
                >
                  {disconnectMutation.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <LogOut className="h-4 w-4 mr-2" />
                  )}
                  Disconnect & Switch Account
                </Button>
                <p className="text-xs text-muted-foreground text-center mt-2">
                  Switch to a different broker or demo account
                </p>
              </Card>
            )}

            {/* MetaAPI Token Management */}
            <Card className="glass-panel p-4">
              <h3 className="font-semibold mb-3 flex items-center gap-2">
                <Key className="h-4 w-4 text-primary" />
                MetaAPI Tokens
              </h3>
              <p className="text-xs text-muted-foreground mb-3">
                Tap a token to activate it. Only the active token will be used to connect broker accounts.
              </p>
              
              <div className="space-y-2 mb-3">
                {/* Default environment token */}
                <button
                  className={`w-full p-3 rounded-lg text-left transition-all ${
                    activeMetaapiToken?.isEnvToken || !activeMetaapiToken
                      ? 'bg-primary/20 border-2 border-primary'
                      : 'bg-secondary/30 border border-border/30 hover:border-primary/50'
                  }`}
                  onClick={() => useDefaultTokenMutation.mutate()}
                  disabled={useDefaultTokenMutation.isPending}
                  data-testid="button-select-default-token"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">Primary Token</p>
                      <p className="text-xs text-muted-foreground">Default (from environment)</p>
                    </div>
                    {(activeMetaapiToken?.isEnvToken || !activeMetaapiToken) ? (
                      <Badge className="bg-primary text-primary-foreground">
                        <Check className="h-3 w-3 mr-1" />
                        Active
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground">
                        Tap to use
                      </Badge>
                    )}
                  </div>
                </button>
                
                {/* User's stored tokens */}
                {metaapiTokens && metaapiTokens.length > 0 && metaapiTokens.map((token: any) => {
                  const isActive = activeMetaapiToken?.id === token.id && !activeMetaapiToken?.isEnvToken;
                  return (
                    <div 
                      key={token.id} 
                      className={`p-3 rounded-lg transition-all ${
                        isActive
                          ? 'bg-primary/20 border-2 border-primary'
                          : 'bg-secondary/30 border border-border/30'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <button
                          className="flex-1 min-w-0 text-left"
                          onClick={() => activateTokenMutation.mutate(token.id)}
                          disabled={activateTokenMutation.isPending}
                          data-testid={`button-select-token-${token.id}`}
                        >
                          <p className="text-sm font-medium truncate">{token.label}</p>
                          <p className="text-xs text-muted-foreground">
                            {token.accountType === 'live' ? 'Live' : 'Demo'} account
                          </p>
                        </button>
                        <div className="flex items-center gap-2">
                          {isActive ? (
                            <Badge className="bg-primary text-primary-foreground">
                              <Check className="h-3 w-3 mr-1" />
                              Active
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-muted-foreground">
                              Tap to use
                            </Badge>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:bg-destructive/20"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteTokenMutation.mutate(token.id);
                            }}
                            disabled={deleteTokenMutation.isPending || isActive}
                            data-testid={`button-delete-token-${token.id}`}
                          >
                            {deleteTokenMutation.isPending ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              
              <Button
                variant="outline"
                className="w-full"
                onClick={() => setShowAddTokenModal(true)}
                data-testid="button-add-metaapi-token"
              >
                <Plus className="h-4 w-4 mr-2" />
                Add MetaAPI Token
              </Button>
              <p className="text-[10px] text-muted-foreground text-center mt-2">
                Use separate MetaAPI accounts to bypass rate limits
              </p>
            </Card>

            {/* Version Info */}
            <div className="text-center text-xs text-muted-foreground pt-4">
              <p>Quantum AI Trader v1.0.0</p>
              <p className="text-[10px] mt-1">Mobile Edition</p>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur-xl border-t border-border/40 safe-area-bottom z-50" data-testid="mobile-nav">
        <div className="flex items-center justify-around py-2">
          {[
            { id: 'home' as MobileTab, icon: Home, label: 'Home' },
            { id: 'positions' as MobileTab, icon: Activity, label: 'Pos', badge: positionsList.length || undefined },
            { id: 'trade' as MobileTab, icon: Target, label: 'Trade' },
            { id: 'ai' as MobileTab, icon: Zap, label: 'AI', active: aiScannerStatus?.isRunning },
            { id: 'journal' as MobileTab, icon: BookOpen, label: 'Journal' },
            { id: 'account' as MobileTab, icon: User, label: 'Me' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center gap-1 p-2 min-w-[60px] rounded-xl transition-all ${
                activeTab === tab.id 
                  ? 'text-primary bg-primary/10' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              data-testid={`nav-${tab.id}`}
            >
              <div className="relative">
                <tab.icon className="h-5 w-5" />
                {tab.badge && tab.badge > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-primary text-[9px] font-bold text-primary-foreground flex items-center justify-center">
                    {tab.badge > 9 ? '9+' : tab.badge}
                  </span>
                )}
                {tab.active && (
                  <span className="absolute -top-0.5 -right-0.5 h-2 w-2 bg-primary rounded-full animate-pulse" />
                )}
              </div>
              <span className="text-[10px] font-medium">{tab.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Quick Trade Modal */}
      {showQuickTrade && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-end" onClick={() => setShowQuickTrade(false)}>
          <div 
            className="w-full bg-card rounded-t-3xl border-t border-border/40 p-6 safe-area-bottom animate-in slide-in-from-bottom duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-1 bg-muted rounded-full mx-auto mb-6" />
            
            <h3 className="text-lg font-bold mb-4 text-center">Quick Trade</h3>
            
            {/* Symbol Selector */}
            <div className="flex gap-2 overflow-x-auto pb-3 mb-4">
              {QUICK_SYMBOLS.map((symbol) => (
                <Button
                  key={symbol}
                  variant={selectedSymbol === symbol ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSelectedSymbol(symbol)}
                  className="shrink-0"
                >
                  {symbol}
                </Button>
              ))}
            </div>
            
            {/* Price Display */}
            {currentPrice && (
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-center">
                  <p className="text-[10px] text-muted-foreground uppercase mb-1">Sell</p>
                  <p className="text-lg font-bold mono-nums text-destructive">
                    {currentPrice.bid.toFixed(selectedSymbol.includes('JPY') ? 3 : 5)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-primary/10 border border-primary/20 text-center">
                  <p className="text-[10px] text-muted-foreground uppercase mb-1">Buy</p>
                  <p className="text-lg font-bold mono-nums text-primary">
                    {currentPrice.ask.toFixed(selectedSymbol.includes('JPY') ? 3 : 5)}
                  </p>
                </div>
              </div>
            )}
            
            {/* Lot Size */}
            <div className="flex items-center gap-3 mb-6">
              <Button
                variant="outline"
                size="icon"
                className="h-12 w-12 shrink-0"
                onClick={() => setLotSize((prev) => Math.max(0.01, parseFloat(prev) - 0.01).toFixed(2))}
              >
                <ChevronDown className="h-5 w-5" />
              </Button>
              <Input
                value={lotSize}
                onChange={(e) => setLotSize(e.target.value)}
                className="h-12 text-center text-xl font-bold mono-nums"
              />
              <Button
                variant="outline"
                size="icon"
                className="h-12 w-12 shrink-0"
                onClick={() => setLotSize((prev) => (parseFloat(prev) + 0.01).toFixed(2))}
              >
                <ChevronUp className="h-5 w-5" />
              </Button>
            </div>
            
            {/* Trade Buttons */}
            <div className="grid grid-cols-2 gap-3">
              <Button
                className="h-14 text-lg font-bold bg-destructive hover:bg-destructive/90"
                onClick={() => handleQuickTrade('SELL')}
                disabled={!isConnected || executeTradeMutation.isPending}
              >
                {executeTradeMutation.isPending ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  'SELL'
                )}
              </Button>
              <Button
                className="h-14 text-lg font-bold bg-primary hover:bg-primary/90"
                onClick={() => handleQuickTrade('BUY')}
                disabled={!isConnected || executeTradeMutation.isPending}
              >
                {executeTradeMutation.isPending ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  'BUY'
                )}
              </Button>
            </div>
            
            <Button
              variant="ghost"
              className="w-full mt-4"
              onClick={() => setShowQuickTrade(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Connect Account Modal */}
      {showConnectForm && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-end" onClick={() => setShowConnectForm(false)}>
          <div 
            className="w-full max-h-[90vh] overflow-y-auto bg-card rounded-t-3xl border-t border-border/40 p-6 safe-area-bottom animate-in slide-in-from-bottom duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-1 bg-muted rounded-full mx-auto mb-4" />
            
            <h3 className="text-lg font-bold mb-4 text-center">Connect MT5 Account</h3>
            
            {/* Broker Selection */}
            <div className="mb-4">
              <p className="text-sm text-muted-foreground mb-2">Select Broker</p>
              <div className="grid grid-cols-2 gap-2">
                {BROKERS.map((broker) => (
                  <Button
                    key={broker.name}
                    variant={selectedBroker === broker.name ? "default" : "outline"}
                    size="sm"
                    onClick={() => handleBrokerSelect(broker.name)}
                    className="h-10"
                  >
                    {broker.name}
                  </Button>
                ))}
              </div>
            </div>

            {/* Server Selection */}
            {selectedBroker && (
              <div className="mb-4">
                <p className="text-sm text-muted-foreground mb-2">Select Server</p>
                {BROKERS.find(b => b.name === selectedBroker)?.servers.length ? (
                  <div className="grid grid-cols-2 gap-2">
                    {BROKERS.find(b => b.name === selectedBroker)?.servers.map((server) => (
                      <Button
                        key={server}
                        variant={connectForm.server === server ? "default" : "outline"}
                        size="sm"
                        onClick={() => setConnectForm(prev => ({ ...prev, server }))}
                        className="h-9 text-xs"
                      >
                        {server}
                      </Button>
                    ))}
                  </div>
                ) : (
                  <Input
                    placeholder="Enter server name (e.g. MyBroker-Live)"
                    value={connectForm.server}
                    onChange={(e) => setConnectForm(prev => ({ ...prev, server: e.target.value }))}
                  />
                )}
              </div>
            )}

            {/* Login Credentials */}
            {selectedBroker && connectForm.server && (
              <div className="space-y-3 mb-6">
                <div>
                  <p className="text-sm text-muted-foreground mb-1">MT5 Login ID</p>
                  <Input
                    placeholder="e.g. 12345678"
                    value={connectForm.login}
                    onChange={(e) => setConnectForm(prev => ({ ...prev, login: e.target.value }))}
                  />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground mb-1">Password</p>
                  <Input
                    type="password"
                    placeholder="Your trading password"
                    value={connectForm.password}
                    onChange={(e) => setConnectForm(prev => ({ ...prev, password: e.target.value }))}
                  />
                </div>
              </div>
            )}
            
            {/* Connect Button */}
            <Button
              className="w-full h-12"
              onClick={handleConnect}
              disabled={connectMutation.isPending || !connectForm.broker || !connectForm.server || !connectForm.login || !connectForm.password}
            >
              {connectMutation.isPending ? (
                <Loader2 className="h-5 w-5 animate-spin mr-2" />
              ) : (
                <Power className="h-5 w-5 mr-2" />
              )}
              {connectMutation.isPending ? 'Connecting...' : 'Connect Account'}
            </Button>
            
            <Button
              variant="ghost"
              className="w-full mt-3"
              onClick={() => {
                setShowConnectForm(false);
                setConnectForm({ broker: '', server: '', login: '', password: '' });
                setSelectedBroker('');
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Add MetaAPI Token Modal */}
      {showAddTokenModal && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-end" onClick={() => setShowAddTokenModal(false)}>
          <div 
            className="w-full bg-card rounded-t-3xl p-6 max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-1 bg-muted rounded-full mx-auto mb-4" />
            <h3 className="text-lg font-bold mb-4 text-center">Add MetaAPI Token</h3>
            
            <p className="text-sm text-muted-foreground text-center mb-4">
              Add a MetaAPI token from a different subscription to connect more broker accounts
            </p>
            
            <div className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground mb-1">Label</p>
                <Input
                  placeholder="e.g. My Second MetaAPI"
                  value={tokenForm.label}
                  onChange={(e) => setTokenForm(prev => ({ ...prev, label: e.target.value }))}
                  data-testid="input-token-label"
                />
              </div>
              <div>
                <p className="text-sm text-muted-foreground mb-1">MetaAPI Token</p>
                <Input
                  type="password"
                  placeholder="Paste your MetaAPI token here"
                  value={tokenForm.token}
                  onChange={(e) => setTokenForm(prev => ({ ...prev, token: e.target.value }))}
                  data-testid="input-metaapi-token"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Get your token from metaapi.cloud dashboard
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground mb-1">Account Type</p>
                <div className="flex gap-2">
                  <Button
                    variant={tokenForm.accountType === 'demo' ? 'default' : 'outline'}
                    size="sm"
                    className="flex-1"
                    onClick={() => setTokenForm(prev => ({ ...prev, accountType: 'demo' }))}
                  >
                    Demo
                  </Button>
                  <Button
                    variant={tokenForm.accountType === 'live' ? 'default' : 'outline'}
                    size="sm"
                    className="flex-1"
                    onClick={() => setTokenForm(prev => ({ ...prev, accountType: 'live' }))}
                  >
                    Live
                  </Button>
                </div>
              </div>
            </div>
            
            <Button
              className="w-full h-12 mt-6"
              onClick={async () => {
                try {
                  const response = await fetch('/api/metaapi-tokens', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      userId: 'default',
                      label: tokenForm.label,
                      token: tokenForm.token,
                      accountType: tokenForm.accountType
                    })
                  });
                  
                  const data = await response.json();
                  
                  if (!response.ok) {
                    throw new Error(data.error || 'Failed to add token');
                  }
                  
                  toast({
                    title: "Token Added",
                    description: `${tokenForm.label} has been added successfully`,
                  });
                  
                  setShowAddTokenModal(false);
                  setTokenForm({ label: '', token: '', accountType: 'demo' });
                  queryClient.invalidateQueries({ queryKey: ['metaapi-tokens'] });
                } catch (error: any) {
                  toast({
                    title: "Error",
                    description: error.message,
                    variant: "destructive"
                  });
                }
              }}
              disabled={!tokenForm.label || !tokenForm.token}
              data-testid="button-submit-token"
            >
              <Key className="h-5 w-5 mr-2" />
              Validate & Add Token
            </Button>
            
            <Button
              variant="ghost"
              className="w-full mt-3"
              onClick={() => {
                setShowAddTokenModal(false);
                setTokenForm({ label: '', token: '', accountType: 'demo' });
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
