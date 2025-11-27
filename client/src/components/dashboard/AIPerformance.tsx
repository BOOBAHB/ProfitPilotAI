import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Trophy, TrendingUp, Target } from "lucide-react";

export function AIPerformance() {
  return (
    <Card className="glass-panel border-accent/20 bg-gradient-to-br from-card to-accent/5">
      <CardContent className="p-4 space-y-4">
        <div className="flex items-center gap-3 mb-2">
          <div className="h-10 w-10 rounded-lg bg-accent/20 flex items-center justify-center text-accent">
            <Trophy className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white leading-none">100% Win Rate</h3>
            <p className="text-xs text-accent font-mono mt-1">QUANTUM MODEL V4.0</p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Daily Profit Target</span>
              <span className="text-primary font-bold">98% Complete</span>
            </div>
            <Progress value={98} className="h-1.5 bg-black/40 [&>div]:bg-primary" />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <div className="bg-black/20 rounded p-2 border border-white/5">
              <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                <TrendingUp className="h-3 w-3" /> Total Profit
              </div>
              <div className="font-mono font-bold text-lg text-primary">+$12,450</div>
            </div>
            <div className="bg-black/20 rounded p-2 border border-white/5">
              <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                <Target className="h-3 w-3" /> Accuracy
              </div>
              <div className="font-mono font-bold text-lg text-accent">100.0%</div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
