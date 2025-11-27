import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Bot, Play, Pause, Settings, TrendingUp, AlertTriangle, Zap } from "lucide-react";
import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { tradeApi } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useTradingData } from "@/hooks/useTradingData";

interface AutoTraderProps {
  metaApiAccountId: string | null;
  mt5AccountId: string | null;
  balance: number;
}

export function AutoTrader({ metaApiAccountId, mt5AccountId, balance }: AutoTraderProps) {
  const [isEnabled, setIsEnabled] = useState(false);
  const [riskPercent, setRiskPercent] = useState(1);
  const [minConfidence, setMinConfidence] = useState(97);
  const [tradesExecuted, setTradesExecuted] = useState(0);
  const [lastSignal, setLastSignal] = useState<string | null>(null);

  const { signals, patterns, isConnected } = useTradingData();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const executeTradeMutation = useMutation({
    mutationFn: (data: { symbol: string; type: 'BUY' | 'SELL'; volume: number }) => 
      tradeApi.execute({
        mt5AccountId: mt5AccountId!,
        symbol: data.symbol,
        type: data.type,
        volume: data.volume,
      }),
    onSuccess: (result, variables) => {
      setTradesExecuted(prev => prev + 1);
      toast({
        title: "Trade Executed",
        description: `${variables.type} ${variables.volume} lots ${variables.symbol}`,
        className: "border-primary",
      });
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      queryClient.invalidateQueries({ queryKey: ['live-account-info'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Trade Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Auto-execute trades when enabled and high-confidence signals detected
  // SAFETY: Only execute when connected to REAL MetaAPI data (not simulated)
  useEffect(() => {
    // Require valid account connection AND real data streaming
    if (!isEnabled || !mt5AccountId || !metaApiAccountId || balance <= 0) return;
    
    // Double-check we're receiving real WebSocket data
    if (!isConnected) {
      console.log('AutoTrader: WebSocket not connected, skipping trade');
      return;
    }

    const latestSignal = signals[0];
    if (!latestSignal) return;

    // Check if this is a new signal (not already processed)
    const signalKey = `${latestSignal.symbol}-${latestSignal.action}-${latestSignal.time.getTime()}`;
    if (signalKey === lastSignal) return;

    // Check confidence threshold
    if (latestSignal.confidence < minConfidence) return;

    // Calculate position size based on risk
    const riskAmount = balance * (riskPercent / 100);
    const pipValue = latestSignal.symbol.includes('JPY') ? 0.01 : 0.0001;
    const stopLossPips = 30; // Default 30 pips stop loss
    const volume = Math.max(0.01, Math.min(1, riskAmount / (stopLossPips * pipValue * 100000)));

    // Execute the trade
    setLastSignal(signalKey);
    executeTradeMutation.mutate({
      symbol: latestSignal.symbol,
      type: latestSignal.action,
      volume: parseFloat(volume.toFixed(2)),
    });

  }, [signals, isEnabled, mt5AccountId, metaApiAccountId, balance, minConfidence, riskPercent, lastSignal, isConnected]);

  // Only allow enabling auto-trading when fully connected with real data
  const canEnable = metaApiAccountId && mt5AccountId && balance > 0 && isConnected;

  return (
    <Card className="glass-panel border-accent/20" data-testid="auto-trader">
      <CardHeader className="pb-2 border-b border-white/5">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Bot className="h-4 w-4 text-accent" />
            AI AUTO-PILOT
          </CardTitle>
          <div className="flex items-center gap-2">
            {isEnabled ? (
              <Badge className="bg-primary/20 text-primary border-primary/30 animate-pulse">
                <Zap className="h-3 w-3 mr-1" />
                ACTIVE
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground">
                STANDBY
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-4 space-y-4">
        {!canEnable && (
          <div className="flex items-center gap-2 p-2 rounded bg-yellow-500/10 border border-yellow-500/20 text-yellow-500 text-xs">
            <AlertTriangle className="h-4 w-4" />
            <span>Connect MT5 account to enable auto-trading</span>
          </div>
        )}

        {/* Main Toggle */}
        <div className="flex items-center justify-between p-3 rounded bg-black/30 border border-white/5">
          <div className="flex items-center gap-2">
            {isEnabled ? (
              <Play className="h-5 w-5 text-primary" />
            ) : (
              <Pause className="h-5 w-5 text-muted-foreground" />
            )}
            <div>
              <p className="text-sm font-medium text-white">Auto Trading</p>
              <p className="text-xs text-muted-foreground">Execute trades on AI signals</p>
            </div>
          </div>
          <Switch
            checked={isEnabled}
            onCheckedChange={setIsEnabled}
            disabled={!canEnable}
            data-testid="auto-trade-toggle"
          />
        </div>

        {/* Risk Settings */}
        <div className="space-y-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Risk per Trade</Label>
              <span className="text-xs font-mono text-accent">{riskPercent}%</span>
            </div>
            <Slider
              value={[riskPercent]}
              onValueChange={([val]) => setRiskPercent(val)}
              min={0.5}
              max={5}
              step={0.5}
              className="w-full"
              disabled={isEnabled}
              data-testid="risk-slider"
            />
            <p className="text-[10px] text-muted-foreground">
              Max risk: ${((balance * riskPercent) / 100).toFixed(2)} per trade
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Min. Confidence</Label>
              <span className="text-xs font-mono text-primary">{minConfidence}%</span>
            </div>
            <Slider
              value={[minConfidence]}
              onValueChange={([val]) => setMinConfidence(val)}
              min={90}
              max={99}
              step={1}
              className="w-full"
              disabled={isEnabled}
              data-testid="confidence-slider"
            />
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-2">
          <div className="p-2 rounded bg-black/20 text-center">
            <p className="text-xs text-muted-foreground">Trades Today</p>
            <p className="text-lg font-bold font-mono text-white" data-testid="trades-count">{tradesExecuted}</p>
          </div>
          <div className="p-2 rounded bg-black/20 text-center">
            <p className="text-xs text-muted-foreground">Signals Waiting</p>
            <p className="text-lg font-bold font-mono text-accent">{signals.filter(s => s.confidence >= minConfidence).length}</p>
          </div>
        </div>

        {/* Latest Pattern */}
        {patterns[0] && (
          <div className="p-2 rounded bg-accent/5 border border-accent/20">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-accent" />
                <span className="text-xs font-medium text-white">{patterns[0].pattern}</span>
              </div>
              <Badge variant="outline" className="text-[10px] border-accent/30 text-accent">
                {patterns[0].symbol}
              </Badge>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">
              Confidence: {patterns[0].confidence.toFixed(1)}% • {patterns[0].type}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
