import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";

const trades = [
  { id: "ORD-9928", pair: "EUR/USD", type: "BUY", price: 1.1205, current: 1.1248, profit: "+$430.00", pips: "+43", time: "14:30:05" },
  { id: "ORD-9929", pair: "GBP/JPY", type: "BUY", price: 182.40, current: 182.95, profit: "+$210.50", pips: "+55", time: "14:32:12" },
  { id: "ORD-9930", pair: "XAU/USD", type: "BUY", price: 2040.50, current: 2045.20, profit: "+$1,250.00", pips: "+470", time: "14:45:00" },
  { id: "ORD-9931", pair: "BTC/USD", type: "BUY", price: 64200, current: 64550, profit: "+$350.00", pips: "+350", time: "14:50:30" },
];

export function ActiveTrades() {
  return (
    <Card className="glass-panel flex flex-col h-full">
      <CardHeader className="py-3 border-b border-white/5">
        <div className="flex justify-between items-center">
          <CardTitle className="text-sm font-medium text-muted-foreground">OPEN POSITIONS</CardTitle>
          <Badge variant="outline" className="border-primary text-primary bg-primary/10 font-mono">
            TOTAL PNL: +$2,240.50
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="p-0 flex-1 overflow-auto">
        <Table>
          <TableHeader className="bg-black/20">
            <TableRow className="hover:bg-transparent border-white/5">
              <TableHead className="h-8 text-xs font-medium">Symbol</TableHead>
              <TableHead className="h-8 text-xs font-medium">Type</TableHead>
              <TableHead className="h-8 text-xs font-medium text-right">Entry</TableHead>
              <TableHead className="h-8 text-xs font-medium text-right">Current</TableHead>
              <TableHead className="h-8 text-xs font-medium text-right">Profit</TableHead>
              <TableHead className="h-8 w-[40px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {trades.map((trade) => (
              <TableRow key={trade.id} className="hover:bg-white/5 border-white/5 text-xs font-mono">
                <TableCell className="font-bold text-white">{trade.pair}</TableCell>
                <TableCell>
                  <span className={trade.type === 'BUY' ? "text-primary" : "text-destructive"}>
                    {trade.type}
                  </span>
                </TableCell>
                <TableCell className="text-right text-muted-foreground">{trade.price}</TableCell>
                <TableCell className="text-right">{trade.current}</TableCell>
                <TableCell className="text-right font-bold text-primary">{trade.profit}</TableCell>
                <TableCell>
                  <Button variant="ghost" size="icon" className="h-6 w-6 hover:text-destructive">
                    <X className="h-3 w-3" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
