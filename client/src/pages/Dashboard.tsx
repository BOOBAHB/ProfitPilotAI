import { TradingChart } from "@/components/dashboard/TradingChart";
import { TradePanel } from "@/components/dashboard/TradePanel";
import { ActiveTrades } from "@/components/dashboard/ActiveTrades";
import { SignalScanner } from "@/components/dashboard/SignalScanner";
import { AIPerformance } from "@/components/dashboard/AIPerformance";
import { MetaTraderConnect } from "@/components/dashboard/MetaTraderConnect";
import { PatternRecognition } from "@/components/dashboard/PatternRecognition";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Bell, Menu, Settings, Cpu } from "lucide-react";
import aiBg from "@assets/generated_images/futuristic_glowing_ai_neural_network_node.png";

export default function Dashboard() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col overflow-hidden">
      {/* Top Navigation */}
      <header className="h-16 border-b border-white/5 bg-black/20 backdrop-blur-xl flex items-center justify-between px-6 z-50">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-accent/20 p-1 flex items-center justify-center border border-accent/50 shadow-[0_0_15px_hsl(var(--accent)/0.5)]">
            <Cpu className="h-6 w-6 text-accent" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-widest text-white flex items-center gap-2">
              QUANTUM <span className="text-primary">AI</span>
            </h1>
            <p className="text-[10px] text-muted-foreground tracking-[0.2em]">AUTONOMOUS TRADING SYSTEM</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <MetaTraderConnect />
          
          <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-white">
            <Bell className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-white">
            <Settings className="h-5 w-5" />
          </Button>
          <div className="h-8 w-px bg-white/10 mx-2" />
          <div className="flex items-center gap-3">
            <div className="text-right hidden md:block">
              <div className="text-sm font-bold text-white">Alex Trader</div>
              <div className="text-xs text-primary">Pro License Active</div>
            </div>
            <Avatar className="h-9 w-9 border border-white/10">
              <AvatarImage src="https://github.com/shadcn.png" />
              <AvatarFallback>AT</AvatarFallback>
            </Avatar>
          </div>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-6 grid grid-cols-12 gap-6 overflow-hidden">
        {/* Left Column - Scanner & AI Stats */}
        <div className="col-span-12 md:col-span-3 flex flex-col gap-6 h-[calc(100vh-7rem)] overflow-y-auto pb-10 scrollbar-hide">
          <div className="relative rounded-xl overflow-hidden border border-accent/30 shadow-[0_0_30px_hsl(var(--accent)/0.2)] shrink-0">
            <div className="absolute inset-0 bg-accent/10 z-0"></div>
            <img src={aiBg} alt="AI Core" className="w-full h-48 object-cover opacity-60 mix-blend-screen" />
            <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black to-transparent z-10">
              <div className="text-xs font-mono text-accent mb-1">SYSTEM STATUS</div>
              <div className="text-lg font-bold text-white flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-primary animate-pulse-fast" />
                ONLINE • OPTIMIZED
              </div>
            </div>
          </div>
          
          <AIPerformance />
          <PatternRecognition />
        </div>

        {/* Middle Column - Main Chart & Controls */}
        <div className="col-span-12 md:col-span-6 flex flex-col gap-6 h-[calc(100vh-7rem)]">
          <div className="flex-1 min-h-0">
            <TradingChart />
          </div>
          <div className="h-64 shrink-0">
            <TradePanel />
          </div>
        </div>

        {/* Right Column - Active Trades */}
        <div className="col-span-12 md:col-span-3 flex flex-col gap-6 h-[calc(100vh-7rem)] overflow-y-auto pb-10 scrollbar-hide">
          <div className="h-[50%]">
             <ActiveTrades />
          </div>
          <div className="h-[50%]">
             <SignalScanner />
          </div>
        </div>
      </main>
    </div>
  );
}
