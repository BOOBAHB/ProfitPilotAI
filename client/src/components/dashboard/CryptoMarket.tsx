import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TrendingUp, TrendingDown, Bitcoin, Coins, Sparkles, Zap, BarChart3, Activity } from "lucide-react";
import { useTradingData } from "@/hooks/useTradingData";
import { useState, useEffect } from "react";

interface CryptoData {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  category: 'major' | 'defi' | 'meme' | 'layer1' | 'other';
}

const CRYPTO_INFO: Record<string, { name: string; category: CryptoData['category'] }> = {
  'BTCUSD': { name: 'Bitcoin', category: 'major' },
  'ETHUSD': { name: 'Ethereum', category: 'major' },
  'LTCUSD': { name: 'Litecoin', category: 'major' },
  'XRPUSD': { name: 'Ripple', category: 'major' },
  'BCHUSD': { name: 'Bitcoin Cash', category: 'major' },
  'ADAUSD': { name: 'Cardano', category: 'defi' },
  'DOTUSD': { name: 'Polkadot', category: 'defi' },
  'SOLUSD': { name: 'Solana', category: 'layer1' },
  'AVAXUSD': { name: 'Avalanche', category: 'layer1' },
  'MATICUSD': { name: 'Polygon', category: 'layer1' },
  'LINKUSD': { name: 'Chainlink', category: 'defi' },
  'UNIUSD': { name: 'Uniswap', category: 'defi' },
  'AAVEUSD': { name: 'Aave', category: 'defi' },
  'DOGEUSD': { name: 'Dogecoin', category: 'meme' },
  'SHIBUSD': { name: 'Shiba Inu', category: 'meme' },
  'PEPEUSD': { name: 'Pepe', category: 'meme' },
  'FLOKIUSD': { name: 'Floki', category: 'meme' },
  'BNBUSD': { name: 'BNB', category: 'layer1' },
  'ATOMUSD': { name: 'Cosmos', category: 'layer1' },
  'NEOUSD': { name: 'Neo', category: 'layer1' },
  'EOSUSD': { name: 'EOS', category: 'layer1' },
  'ALGOUSD': { name: 'Algorand', category: 'layer1' },
  'NEARUSD': { name: 'Near Protocol', category: 'layer1' },
  'APTOUSD': { name: 'Aptos', category: 'layer1' },
  'SUIUSD': { name: 'Sui', category: 'layer1' },
  'ARBUSD': { name: 'Arbitrum', category: 'layer1' },
  'OPUSD': { name: 'Optimism', category: 'layer1' },
  'ICPUSD': { name: 'Internet Computer', category: 'layer1' },
  'XLMUSD': { name: 'Stellar', category: 'other' },
  'XMRUSD': { name: 'Monero', category: 'other' },
  'TRXUSD': { name: 'Tron', category: 'other' },
  'ETCUSD': { name: 'Ethereum Classic', category: 'other' },
  'FILUSD': { name: 'Filecoin', category: 'other' },
  'VETUSD': { name: 'VeChain', category: 'other' },
  'SANDUSD': { name: 'Sandbox', category: 'other' },
  'MANAUSD': { name: 'Decentraland', category: 'other' },
  'AXSUSD': { name: 'Axie Infinity', category: 'other' },
  'FTMUSD': { name: 'Fantom', category: 'layer1' },
  'INJUSD': { name: 'Injective', category: 'defi' },
  'RUNEUSD': { name: 'THORChain', category: 'defi' },
  'GMXUSD': { name: 'GMX', category: 'defi' },
  'LDOUSD': { name: 'Lido DAO', category: 'defi' },
  'MKRUSD': { name: 'Maker', category: 'defi' },
  'SNXUSD': { name: 'Synthetix', category: 'defi' },
  'COMPUSD': { name: 'Compound', category: 'defi' },
  'CRVUSD': { name: 'Curve', category: 'defi' },
  'ENSUSD': { name: 'ENS', category: 'other' },
};

const CRYPTO_SYMBOLS = Object.keys(CRYPTO_INFO);

function getCategoryIcon(category: CryptoData['category']) {
  switch (category) {
    case 'major': return <Bitcoin className="w-3 h-3" />;
    case 'defi': return <Sparkles className="w-3 h-3" />;
    case 'meme': return <Zap className="w-3 h-3" />;
    case 'layer1': return <Coins className="w-3 h-3" />;
    default: return <BarChart3 className="w-3 h-3" />;
  }
}

function getCategoryColor(category: CryptoData['category']) {
  switch (category) {
    case 'major': return 'bg-orange-500/20 text-orange-400 border-orange-500/30';
    case 'defi': return 'bg-purple-500/20 text-purple-400 border-purple-500/30';
    case 'meme': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
    case 'layer1': return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
    default: return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
  }
}

interface CryptoMarketProps {
  metaApiAccountId?: string | null;
  onSelectSymbol?: (symbol: string) => void;
}

export function CryptoMarket({ metaApiAccountId, onSelectSymbol }: CryptoMarketProps) {
  const { getPrice, isConnected, hasReceivedData } = useTradingData();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [sessionPrices, setSessionPrices] = useState<Record<string, { first: number; current: number }>>({});

  useEffect(() => {
    const interval = setInterval(() => {
      CRYPTO_SYMBOLS.forEach(symbol => {
        const priceData = getPrice(symbol);
        if (priceData && priceData.bid) {
          setSessionPrices(prev => {
            const existing = prev[symbol];
            if (!existing) {
              return { ...prev, [symbol]: { first: priceData.bid, current: priceData.bid } };
            }
            return { ...prev, [symbol]: { ...existing, current: priceData.bid } };
          });
        }
      });
    }, 3000);
    return () => clearInterval(interval);
  }, [getPrice]);

  const cryptoData: CryptoData[] = CRYPTO_SYMBOLS.map(symbol => {
    const info = CRYPTO_INFO[symbol];
    const priceData = getPrice(symbol);
    const currentPrice = priceData?.bid || 0;
    const sessionData = sessionPrices[symbol];
    const change = sessionData && sessionData.first > 0 
      ? ((sessionData.current - sessionData.first) / sessionData.first) * 100 
      : 0;

    return {
      symbol,
      name: info.name,
      price: currentPrice,
      change24h: change,
      category: info.category,
    };
  }).filter(c => c.price > 0);

  const filteredData = selectedCategory === 'all' 
    ? cryptoData 
    : cryptoData.filter(c => c.category === selectedCategory);

  const totalCryptos = cryptoData.length;
  const gainers = cryptoData.filter(c => c.change24h > 0).length;
  const losers = cryptoData.filter(c => c.change24h < 0).length;

  return (
    <Card className="glass-panel border-primary/20">
      <CardHeader className="pb-2 pt-3 px-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500/20 to-yellow-500/20 flex items-center justify-center">
              <Bitcoin className="w-4 h-4 text-orange-400" />
            </div>
            <div>
              <CardTitle className="text-sm font-semibold">Crypto Market</CardTitle>
              <p className="text-xs text-muted-foreground">24/7 Trading</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge 
              variant="outline" 
              className={`text-[10px] ${isConnected && hasReceivedData ? 'bg-green-500/20 text-green-400 border-green-500/30' : 'bg-red-500/20 text-red-400 border-red-500/30'}`}
            >
              <Activity className="w-2.5 h-2.5 mr-1" />
              {isConnected && hasReceivedData ? 'LIVE' : 'OFFLINE'}
            </Badge>
          </div>
        </div>

        <div className="flex items-center gap-3 mt-3 text-xs">
          <div className="flex items-center gap-1">
            <span className="text-muted-foreground">Active:</span>
            <span className="text-foreground font-medium">{totalCryptos}</span>
          </div>
          <div className="flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-green-400" />
            <span className="text-green-400">{gainers}</span>
          </div>
          <div className="flex items-center gap-1">
            <TrendingDown className="w-3 h-3 text-red-400" />
            <span className="text-red-400">{losers}</span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-2">
        <Tabs value={selectedCategory} onValueChange={setSelectedCategory}>
          <TabsList className="grid grid-cols-5 h-7 mb-2 bg-background/50">
            <TabsTrigger value="all" className="text-[10px] h-6" data-testid="tab-crypto-all">All</TabsTrigger>
            <TabsTrigger value="major" className="text-[10px] h-6" data-testid="tab-crypto-major">Major</TabsTrigger>
            <TabsTrigger value="defi" className="text-[10px] h-6" data-testid="tab-crypto-defi">DeFi</TabsTrigger>
            <TabsTrigger value="layer1" className="text-[10px] h-6" data-testid="tab-crypto-layer1">L1</TabsTrigger>
            <TabsTrigger value="meme" className="text-[10px] h-6" data-testid="tab-crypto-meme">Meme</TabsTrigger>
          </TabsList>

          <ScrollArea className="h-[200px]">
            <div className="space-y-1">
              {filteredData.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                  <Coins className="w-8 h-8 mb-2 opacity-30" />
                  <p className="text-xs">Connect MT5 for live prices</p>
                </div>
              ) : (
                filteredData.map(crypto => (
                  <div
                    key={crypto.symbol}
                    className="flex items-center justify-between p-2 rounded-md hover:bg-primary/5 cursor-pointer transition-colors"
                    onClick={() => onSelectSymbol?.(crypto.symbol)}
                    data-testid={`crypto-row-${crypto.symbol}`}
                  >
                    <div className="flex items-center gap-2">
                      <Badge 
                        variant="outline" 
                        className={`h-5 px-1.5 ${getCategoryColor(crypto.category)}`}
                      >
                        {getCategoryIcon(crypto.category)}
                      </Badge>
                      <div>
                        <div className="text-xs font-medium">{crypto.symbol.replace('USD', '')}</div>
                        <div className="text-[10px] text-muted-foreground">{crypto.name}</div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-xs font-mono font-medium">
                        ${crypto.price.toLocaleString(undefined, { 
                          minimumFractionDigits: crypto.price < 1 ? 4 : 2, 
                          maximumFractionDigits: crypto.price < 1 ? 6 : 2 
                        })}
                      </div>
                      <div className={`text-[10px] flex items-center justify-end gap-0.5 ${crypto.change24h >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {crypto.change24h !== 0 ? (
                          <>
                            {crypto.change24h >= 0 ? (
                              <TrendingUp className="w-2.5 h-2.5" />
                            ) : (
                              <TrendingDown className="w-2.5 h-2.5" />
                            )}
                            {Math.abs(crypto.change24h).toFixed(3)}%
                          </>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </Tabs>
      </CardContent>
    </Card>
  );
}
