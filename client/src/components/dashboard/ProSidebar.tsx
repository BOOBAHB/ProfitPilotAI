import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mt5Api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Menu, X, User, LogIn, LogOut, History, TrendingUp, TrendingDown,
  Settings, BarChart3, Brain, Shield, Bell, Palette, Globe,
  ChevronRight, ChevronLeft, Wallet, Activity, Target, Zap,
  CheckCircle, XCircle, Clock, Link as LinkIcon, Loader2,
  Moon, Sun, Volume2, VolumeX, Eye, EyeOff, Sliders, Save,
  LayoutGrid, LineChart, Bot, Layers, Scan, Shapes, Monitor
} from "lucide-react";
import { useTheme } from "@/hooks/useTheme";

export interface WindowVisibility {
  chart: boolean;
  aiTrader: boolean;
  trades: boolean;
  signals: boolean;
  patterns: boolean;
  manualExecution: boolean;
}

const BROKERS = [
  { id: 'icmarkets', name: 'IC Markets', server: 'ICMarketsSC-Demo' },
  { id: 'pepperstone', name: 'Pepperstone', server: 'Pepperstone-Demo' },
  { id: 'xm', name: 'XM Global', server: 'XMGlobal-Demo' },
  { id: 'fxpro', name: 'FxPro', server: 'FxPro.com-Demo' },
  { id: 'oanda', name: 'OANDA', server: 'OANDA-Demo' },
  { id: 'custom', name: 'Custom Server', server: '' },
];

interface ProSidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  windowVisibility?: WindowVisibility;
  onWindowVisibilityChange?: (visibility: WindowVisibility) => void;
  onSaveSettings?: () => void;
}

interface ClosedTrade {
  id: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  profit: number;
  closeTime: string;
  volume: number;
}

export function ProSidebar({ 
  isOpen, 
  onToggle, 
  windowVisibility,
  onWindowVisibilityChange,
  onSaveSettings 
}: ProSidebarProps) {
  const [activeSection, setActiveSection] = useState<string>('account');
  const [connectDialogOpen, setConnectDialogOpen] = useState(false);
  const [settingsDialogOpen, setSettingsDialogOpen] = useState(false);
  const [selectedBroker, setSelectedBroker] = useState<string>('');
  const [formData, setFormData] = useState({ broker: '', login: '', password: '', server: '' });
  
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { theme, toggleTheme } = useTheme();

  const { data: status } = useQuery({
    queryKey: ['mt5-status'],
    queryFn: mt5Api.getStatus,
    refetchInterval: 10000,
  });

  const { data: accounts } = useQuery({
    queryKey: ['mt5-accounts', 'default-user'],
    queryFn: () => mt5Api.getAccounts('default-user'),
    enabled: !!status?.configured,
  });

  const { data: accountInfo } = useQuery({
    queryKey: ['live-account-info', accounts?.[0]?.metaApiAccountId],
    queryFn: async () => {
      if (!accounts?.[0]?.metaApiAccountId) return null;
      return mt5Api.getAccountInfo(accounts[0].metaApiAccountId);
    },
    enabled: !!accounts?.[0]?.metaApiAccountId,
    refetchInterval: 30000,
  });

  const connectMutation = useMutation({
    mutationFn: (data: typeof formData) => mt5Api.connect({
      userId: 'default-user',
      accountId: `mt5-${data.login}`,
      broker: data.broker,
      login: data.login,
      password: data.password,
      server: data.server,
    }),
    onSuccess: () => {
      toast({ title: "Connected Successfully", description: "Your MT5 account is now linked." });
      queryClient.invalidateQueries({ queryKey: ['mt5-status'] });
      queryClient.invalidateQueries({ queryKey: ['mt5-accounts'] });
      setConnectDialogOpen(false);
      setFormData({ broker: '', login: '', password: '', server: '' });
    },
    onError: (error: Error) => {
      toast({ title: "Connection Failed", description: error.message, variant: "destructive" });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async (accountId: string) => {
      const response = await fetch(`/api/mt5/disconnect/${accountId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.ok) throw new Error('Disconnect failed');
      return response.json();
    },
    onSuccess: () => {
      toast({ title: "Disconnected", description: "Your MT5 account has been disconnected." });
      queryClient.invalidateQueries({ queryKey: ['mt5-status'] });
      queryClient.invalidateQueries({ queryKey: ['mt5-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      localStorage.removeItem('quantum-ai-trader-state');
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const handleBrokerSelect = (brokerId: string) => {
    setSelectedBroker(brokerId);
    const broker = BROKERS.find(b => b.id === brokerId);
    if (broker) {
      setFormData(prev => ({ ...prev, broker: broker.name, server: broker.server }));
    }
  };

  const handleDisconnect = () => {
    if (accounts?.[0]?.id && confirm('Disconnect from MT5 account?')) {
      disconnectMutation.mutate(accounts[0].id);
    }
  };

  const isConnected = !!accounts?.[0]?.metaApiAccountId;
  const balance = accountInfo?.balance ?? 0;
  const equity = accountInfo?.equity ?? 0;

  const tradeHistory: ClosedTrade[] = (() => {
    try {
      const stored = localStorage.getItem('quantum-trade-history');
      return stored ? JSON.parse(stored).slice(0, 10) : [];
    } catch { return []; }
  })();

  const navItems = [
    { id: 'account', icon: User, label: 'Account', badge: isConnected ? 'Connected' : null },
    { id: 'history', icon: History, label: 'Trade History', badge: tradeHistory.length > 0 ? tradeHistory.length.toString() : null },
    { id: 'settings', icon: Settings, label: 'Settings' },
  ];

  return (
    <>
      {/* Sidebar Overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 lg:hidden"
          onClick={onToggle}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed top-0 left-0 h-full z-50 transition-all duration-300 ease-out
        ${isOpen ? 'w-80' : 'w-0 lg:w-16'}
        bg-card border-r border-border/50 shadow-2xl
      `}>
        {/* Collapsed State - Icon Rail (Desktop Only) */}
        {!isOpen && (
          <div className="hidden lg:flex flex-col h-full py-4 px-2">
            {/* Logo */}
            <button
              onClick={onToggle}
              className="h-10 w-10 mx-auto mb-6 rounded-lg bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center hover:scale-105 transition-transform"
            >
              <Brain className="h-5 w-5 text-primary-foreground" />
            </button>

            {/* Nav Icons */}
            <nav className="flex-1 space-y-2">
              {navItems.map(item => (
                <button
                  key={item.id}
                  onClick={() => { setActiveSection(item.id); onToggle(); }}
                  className={`
                    w-10 h-10 mx-auto rounded-lg flex items-center justify-center transition-all
                    hover:bg-secondary group relative
                    ${activeSection === item.id ? 'bg-primary/10 text-primary' : 'text-muted-foreground'}
                  `}
                  data-testid={`sidebar-icon-${item.id}`}
                >
                  <item.icon className="h-5 w-5" />
                  {item.badge && (
                    <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-primary text-[9px] font-bold text-primary-foreground flex items-center justify-center">
                      {item.badge === 'Connected' ? '✓' : item.badge}
                    </span>
                  )}
                  {/* Tooltip */}
                  <span className="absolute left-14 px-2 py-1 rounded bg-popover text-popover-foreground text-xs font-medium opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap shadow-lg">
                    {item.label}
                  </span>
                </button>
              ))}
            </nav>

            {/* Bottom Controls */}
            <div className="space-y-2 pt-4 border-t border-border/30">
              <button
                onClick={toggleTheme}
                className="w-10 h-10 mx-auto rounded-lg flex items-center justify-center text-muted-foreground hover:bg-secondary transition-colors"
              >
                {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>
            </div>
          </div>
        )}

        {/* Expanded State */}
        {isOpen && (
          <div className="flex flex-col h-full">
            {/* Header */}
            <div className="flex items-center justify-between px-4 h-16 border-b border-border/30">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center">
                  <Brain className="h-4 w-4 text-primary-foreground" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-foreground">QUANTUM AI</h2>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Control Panel</p>
                </div>
              </div>
              <Button variant="ghost" size="icon" onClick={onToggle} className="h-8 w-8">
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Navigation Tabs */}
            <div className="px-3 py-3 border-b border-border/30">
              <div className="flex gap-1 bg-secondary/30 rounded-lg p-1">
                {navItems.map(item => (
                  <button
                    key={item.id}
                    onClick={() => setActiveSection(item.id)}
                    className={`
                      flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-all
                      ${activeSection === item.id 
                        ? 'bg-primary text-primary-foreground' 
                        : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'}
                    `}
                    data-testid={`sidebar-tab-${item.id}`}
                  >
                    <item.icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Content Area */}
            <ScrollArea className="flex-1 px-4 py-4">
              {/* Account Section */}
              {activeSection === 'account' && (
                <div className="space-y-4">
                  {/* Connection Status Card - Never display sensitive credentials */}
                  <div className={`p-4 rounded-xl border ${isConnected ? 'bg-green-500/5 border-green-500/20' : 'bg-secondary/50 border-border/50'}`}>
                    <div className="flex items-center gap-3 mb-3">
                      <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${isConnected ? 'bg-green-500/15' : 'bg-muted'}`}>
                        {isConnected ? <CheckCircle className="h-5 w-5 text-green-500" /> : <User className="h-5 w-5 text-muted-foreground" />}
                      </div>
                      <div>
                        <p className="text-sm font-semibold">{isConnected ? 'MT5 Connected' : 'Not Connected'}</p>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                          {isConnected ? (accounts?.[0]?.broker || 'Broker Connected') : 'Connect your broker'}
                        </p>
                      </div>
                    </div>
                    
                    {isConnected ? (
                      <>
                        {/* Account Details */}
                        <div className="space-y-2 mb-4">
                          <div className="flex items-center justify-between py-2 px-3 rounded-lg bg-secondary/50">
                            <span className="text-xs text-muted-foreground">Balance</span>
                            <span className="text-sm font-mono font-semibold text-green-400">${balance.toLocaleString()}</span>
                          </div>
                          <div className="flex items-center justify-between py-2 px-3 rounded-lg bg-secondary/50">
                            <span className="text-xs text-muted-foreground">Equity</span>
                            <span className="text-sm font-mono font-semibold">${equity.toLocaleString()}</span>
                          </div>
                          <div className="flex items-center justify-between py-2 px-3 rounded-lg bg-secondary/50">
                            <span className="text-xs text-muted-foreground">Account</span>
                            <span className="text-xs font-mono text-muted-foreground">••••{accounts?.[0]?.accountId?.slice(-4) || '****'}</span>
                          </div>
                        </div>
                        
                        {/* Logout Button */}
                        <Button
                          variant="outline"
                          className="w-full border-red-500/30 text-red-400 hover:bg-red-500/10 hover:border-red-500/50"
                          onClick={handleDisconnect}
                          disabled={disconnectMutation.isPending}
                          data-testid="button-logout-mt5"
                        >
                          {disconnectMutation.isPending ? (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          ) : (
                            <LogOut className="h-4 w-4 mr-2" />
                          )}
                          Disconnect MT5
                        </Button>
                      </>
                    ) : (
                      <div className="space-y-3">
                        {!status?.configured && (
                          <div className="p-2 rounded-lg bg-yellow-500/10 border border-yellow-500/20 text-center">
                            <p className="text-[10px] text-yellow-400">MetaAPI setup required</p>
                          </div>
                        )}
                        <Button
                          className="w-full bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-600 hover:to-blue-600"
                          onClick={() => setConnectDialogOpen(true)}
                          data-testid="button-login-mt5"
                        >
                          <LogIn className="h-4 w-4 mr-2" />
                          Connect MT5 Account
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Quick Stats */}
                  {isConnected && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-3 rounded-xl bg-secondary/30 border border-border/30">
                        <div className="flex items-center gap-2 mb-1">
                          <Activity className="h-3.5 w-3.5 text-cyan-400" />
                          <span className="text-[10px] text-muted-foreground uppercase">Today's P/L</span>
                        </div>
                        <p className="text-lg font-mono font-bold text-green-400">+$0.00</p>
                      </div>
                      <div className="p-3 rounded-xl bg-secondary/30 border border-border/30">
                        <div className="flex items-center gap-2 mb-1">
                          <Target className="h-3.5 w-3.5 text-orange-400" />
                          <span className="text-[10px] text-muted-foreground uppercase">Win Rate</span>
                        </div>
                        <p className="text-lg font-mono font-bold">--</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Trade History Section */}
              {activeSection === 'history' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Recent Trades</h3>
                    <Badge variant="outline" className="text-[10px]">{tradeHistory.length} trades</Badge>
                  </div>
                  
                  {tradeHistory.length > 0 ? (
                    <div className="space-y-2">
                      {tradeHistory.map((trade, idx) => {
                        const isWin = trade.profit >= 0;
                        return (
                          <div
                            key={trade.id || idx}
                            className={`p-3 rounded-xl border ${isWin ? 'bg-green-500/5 border-green-500/20' : 'bg-red-500/5 border-red-500/20'}`}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <div className="flex items-center gap-2">
                                {isWin ? <CheckCircle className="h-3.5 w-3.5 text-green-400" /> : <XCircle className="h-3.5 w-3.5 text-red-400" />}
                                <Badge className={`text-[9px] ${trade.type === 'BUY' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                                  {trade.type}
                                </Badge>
                                <span className="text-xs font-mono font-semibold">{trade.symbol}</span>
                              </div>
                              <span className={`text-sm font-mono font-bold ${isWin ? 'text-green-400' : 'text-red-400'}`}>
                                {isWin ? '+' : ''}{trade.profit.toFixed(2)}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
                              <span>{trade.volume} lots</span>
                              <span>{new Date(trade.closeTime).toLocaleDateString()}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-8 rounded-xl bg-secondary/30 border border-dashed border-border/50">
                      <History className="h-10 w-10 text-muted-foreground/30 mx-auto mb-2" />
                      <p className="text-sm text-muted-foreground">No trade history yet</p>
                      <p className="text-xs text-muted-foreground/70">Trades will appear here after closing</p>
                    </div>
                  )}
                </div>
              )}

              {/* Settings Section */}
              {activeSection === 'settings' && (
                <div className="space-y-4">
                  {/* Window Visibility */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                      <LayoutGrid className="h-3.5 w-3.5" />
                      Window Visibility
                    </h3>
                    <div className="space-y-2">
                      {[
                        { key: 'chart', label: 'Trading Chart', icon: LineChart, desc: 'Price chart & technical analysis' },
                        { key: 'aiTrader', label: 'AI Trading System', icon: Bot, desc: 'Automated trading engine' },
                        { key: 'trades', label: 'Trades & Analysis', icon: Layers, desc: 'Open positions & history' },
                        { key: 'signals', label: 'Signal Scanner', icon: Scan, desc: 'Trade signal detection' },
                        { key: 'patterns', label: 'Pattern Recognition', icon: Shapes, desc: 'Candlestick pattern alerts' },
                        { key: 'manualExecution', label: 'Manual Execution', icon: Monitor, desc: 'Direct trade placement' },
                      ].map(item => (
                        <div key={item.key} className="p-3 rounded-xl bg-secondary/30 border border-border/30">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <item.icon className="h-4 w-4 text-cyan-400" />
                              <div>
                                <p className="text-sm font-medium">{item.label}</p>
                                <p className="text-[10px] text-muted-foreground">{item.desc}</p>
                              </div>
                            </div>
                            <Switch 
                              checked={windowVisibility?.[item.key as keyof WindowVisibility] ?? true}
                              onCheckedChange={(checked) => {
                                if (onWindowVisibilityChange && windowVisibility) {
                                  onWindowVisibilityChange({
                                    ...windowVisibility,
                                    [item.key]: checked
                                  });
                                }
                              }}
                              data-testid={`switch-visibility-${item.key}`}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Appearance */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Appearance</h3>
                    <div className="p-3 rounded-xl bg-secondary/30 border border-border/30">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          {theme === 'dark' ? <Moon className="h-4 w-4 text-cyan-400" /> : <Sun className="h-4 w-4 text-yellow-400" />}
                          <div>
                            <p className="text-sm font-medium">Dark Mode</p>
                            <p className="text-[10px] text-muted-foreground">Use dark theme</p>
                          </div>
                        </div>
                        <Switch checked={theme === 'dark'} onCheckedChange={toggleTheme} />
                      </div>
                    </div>
                  </div>

                  {/* Notifications */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Notifications</h3>
                    <div className="space-y-2">
                      <div className="p-3 rounded-xl bg-secondary/30 border border-border/30">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <Bell className="h-4 w-4 text-muted-foreground" />
                            <div>
                              <p className="text-sm font-medium">Trade Alerts</p>
                              <p className="text-[10px] text-muted-foreground">Notify on trade execution</p>
                            </div>
                          </div>
                          <Switch defaultChecked />
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-secondary/30 border border-border/30">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <Volume2 className="h-4 w-4 text-muted-foreground" />
                            <div>
                              <p className="text-sm font-medium">Sound Effects</p>
                              <p className="text-[10px] text-muted-foreground">Play sounds on events</p>
                            </div>
                          </div>
                          <Switch />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Trading */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Trading</h3>
                    <div className="space-y-2">
                      <div className="p-3 rounded-xl bg-secondary/30 border border-border/30">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <Shield className="h-4 w-4 text-muted-foreground" />
                            <div>
                              <p className="text-sm font-medium">Risk Management</p>
                              <p className="text-[10px] text-muted-foreground">Enforce position limits</p>
                            </div>
                          </div>
                          <Switch defaultChecked />
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-secondary/30 border border-border/30">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <Eye className="h-4 w-4 text-muted-foreground" />
                            <div>
                              <p className="text-sm font-medium">Show P/L</p>
                              <p className="text-[10px] text-muted-foreground">Display profit/loss values</p>
                            </div>
                          </div>
                          <Switch defaultChecked />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Save Settings Button */}
                  <div className="pt-4 border-t border-border/30">
                    <Button 
                      className="w-full bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-600 hover:to-blue-600"
                      onClick={() => {
                        onSaveSettings?.();
                        toast({
                          title: "Settings Saved",
                          description: "Your preferences have been saved successfully.",
                        });
                      }}
                      data-testid="button-save-settings"
                    >
                      <Save className="h-4 w-4 mr-2" />
                      Save Settings
                    </Button>
                  </div>

                  {/* Info */}
                  <div className="pt-4 border-t border-border/30 text-center">
                    <p className="text-[10px] text-muted-foreground">Quantum AI Trader v1.0.0</p>
                    <p className="text-[10px] text-muted-foreground/70">Professional Trading Terminal</p>
                  </div>
                </div>
              )}
            </ScrollArea>
          </div>
        )}
      </aside>

      {/* MT5 Connect Dialog */}
      <Dialog open={connectDialogOpen} onOpenChange={setConnectDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LinkIcon className="h-5 w-5 text-primary" />
              Connect MT5 Account
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            {/* Broker Selection */}
            <div className="space-y-2">
              <Label>Select Broker</Label>
              <div className="grid grid-cols-2 gap-2">
                {BROKERS.slice(0, 4).map(broker => (
                  <button
                    key={broker.id}
                    onClick={() => handleBrokerSelect(broker.id)}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      selectedBroker === broker.id 
                        ? 'border-primary bg-primary/10' 
                        : 'border-border hover:border-primary/50'
                    }`}
                  >
                    <p className="text-sm font-medium">{broker.name}</p>
                    <p className="text-[10px] text-muted-foreground">{broker.server || 'Custom'}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Credentials */}
            <div className="grid gap-3">
              <div className="space-y-2">
                <Label htmlFor="login">Login ID</Label>
                <Input
                  id="login"
                  placeholder="Your MT5 login ID"
                  value={formData.login}
                  onChange={e => setFormData(prev => ({ ...prev, login: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="Your MT5 password"
                  value={formData.password}
                  onChange={e => setFormData(prev => ({ ...prev, password: e.target.value }))}
                />
              </div>
              {selectedBroker === 'custom' && (
                <div className="space-y-2">
                  <Label htmlFor="server">Server</Label>
                  <Input
                    id="server"
                    placeholder="MT5 server address"
                    value={formData.server}
                    onChange={e => setFormData(prev => ({ ...prev, server: e.target.value }))}
                  />
                </div>
              )}
            </div>

            {/* Connect Button */}
            <Button
              className="w-full"
              onClick={() => connectMutation.mutate(formData)}
              disabled={!formData.login || !formData.password || !formData.server || connectMutation.isPending}
            >
              {connectMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Connecting...
                </>
              ) : (
                <>
                  <LinkIcon className="h-4 w-4 mr-2" />
                  Connect Account
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
