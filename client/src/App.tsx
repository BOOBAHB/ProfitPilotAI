import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MarketProvider } from "@/contexts/MarketContext";
import Dashboard from "@/pages/Dashboard";
import MobileDashboard from "@/pages/MobileDashboard";
import NotFound from "@/pages/not-found";
import { useState, useEffect } from "react";

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      const width = window.innerWidth;
      const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      const isSmallScreen = width < 768;
      setIsMobile(isSmallScreen && isTouchDevice);
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  return isMobile;
}

function Router() {
  const isMobile = useIsMobile();
  
  return (
    <Switch>
      <Route path="/" component={isMobile ? MobileDashboard : Dashboard} />
      <Route path="/mobile" component={MobileDashboard} />
      <Route path="/desktop" component={Dashboard} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MarketProvider>
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </MarketProvider>
    </QueryClientProvider>
  );
}

export default App;
