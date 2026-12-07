export interface RawFillInput {
  externalFillId: string;
  broker: "IBKR" | "Futu" | "Demo" | "Manual";
  ticker: string;
  side: "BUY" | "SELL";
  quantity: number;
  price: number;
  commission?: number;
  executedAt: Date;
}

export interface GroupedRoundTrip {
  tradeKey: string;
  ticker: string;
  broker: "IBKR" | "Futu" | "Demo" | "Manual";
  direction: "LONG" | "SHORT";
  status: "OPEN" | "CLOSED";
  entryDate: Date;
  exitDate: Date | null;
  entryPrice: number;
  exitPrice: number | null;
  openShares: number;
  totalEntryShares: number;
  realizedPnl: number;
  fills: RawFillInput[];
}

export function groupFillsIntoRoundTrips(
  rawFills: RawFillInput[]
): GroupedRoundTrip[] {
  if (rawFills.length === 0) return [];

  const byKey = new Map<string, RawFillInput[]>();
  for (const fill of rawFills) {
    if (fill.quantity <= 0 || fill.price <= 0) continue;
    const ticker = fill.ticker.trim().toUpperCase();
    const key = `${fill.broker}::${ticker}`;
    const list = byKey.get(key) ?? [];
    list.push({ ...fill, ticker, commission: fill.commission ?? 0 });
    byKey.set(key, list);
  }

  const results: GroupedRoundTrip[] = [];

  for (const [key, list] of byKey.entries()) {
    list.sort((a, b) => {
      const diff = a.executedAt.getTime() - b.executedAt.getTime();
      if (diff !== 0) return diff;
      return a.externalFillId.localeCompare(b.externalFillId);
    });

    let seq = 0;
    let current: GroupedRoundTrip | null = null;
    let openCost = 0;
    let totalEntryNotional = 0;
    let exitShares = 0;
    let exitNotional = 0;

    const finalize = () => {
      if (!current) return;
      current.entryPrice =
        current.totalEntryShares > 0
          ? totalEntryNotional / current.totalEntryShares
          : 0;
      current.exitPrice = exitShares > 0 ? exitNotional / exitShares : null;
      results.push(current);
      current = null;
      openCost = 0;
      totalEntryNotional = 0;
      exitShares = 0;
      exitNotional = 0;
    };

    for (const fill of list) {
      const signedQty = fill.side === "BUY" ? fill.quantity : -fill.quantity;
      const commission = fill.commission ?? 0;

      if (!current) {
        seq += 1;
        const direction: "LONG" | "SHORT" = fill.side === "BUY" ? "LONG" : "SHORT";
        current = {
          tradeKey: `${key}::${seq}`,
          ticker: fill.ticker,
          broker: fill.broker,
          direction,
          status: "OPEN",
          entryDate: fill.executedAt,
          exitDate: null,
          entryPrice: fill.price,
          exitPrice: null,
          openShares: fill.quantity,
          totalEntryShares: fill.quantity,
          realizedPnl: -commission,
          fills: [fill],
        };
        openCost = fill.quantity * fill.price;
        totalEntryNotional = fill.quantity * fill.price;
        continue;
      }

      const isLong = current.direction === "LONG";
      const isAdding =
        (isLong && fill.side === "BUY") || (!isLong && fill.side === "SELL");

      if (isAdding) {
        current.fills.push(fill);
        current.openShares += fill.quantity;
        current.totalEntryShares += fill.quantity;
        openCost += fill.quantity * fill.price;
        totalEntryNotional += fill.quantity * fill.price;
        current.entryPrice = totalEntryNotional / current.totalEntryShares;
        current.realizedPnl -= commission;
        continue;
      }

      // Reducing or closing (or flipping if exit exceeds openShares)
      const avgOpenPrice =
        current.openShares > 0 ? openCost / current.openShares : fill.price;
      const closingQty = Math.min(fill.quantity, current.openShares);
      const remainderQty = fill.quantity - closingQty;

      const grossPnl = isLong
        ? (fill.price - avgOpenPrice) * closingQty
        : (avgOpenPrice - fill.price) * closingQty;

      current.fills.push({
        ...fill,
        quantity: closingQty,
        commission: remainderQty > 0 ? (commission * closingQty) / fill.quantity : commission,
      });
      current.openShares -= closingQty;
      openCost = Math.max(0, openCost - closingQty * avgOpenPrice);
      exitShares += closingQty;
      exitNotional += closingQty * fill.price;
      current.realizedPnl +=
        grossPnl - (remainderQty > 0 ? (commission * closingQty) / fill.quantity : commission);

      if (current.openShares <= 1e-8) {
        current.openShares = 0;
        current.status = "CLOSED";
        current.exitDate = fill.executedAt;
        finalize();
      }

      // Handle flip (e.g. long 100, sell 150 -> close 100 + open short 50)
      if (remainderQty > 1e-8) {
        seq += 1;
        const flipDirection: "LONG" | "SHORT" = signedQty > 0 ? "LONG" : "SHORT";
        const remCommission = (commission * remainderQty) / fill.quantity;
        current = {
          tradeKey: `${key}::${seq}`,
          ticker: fill.ticker,
          broker: fill.broker,
          direction: flipDirection,
          status: "OPEN",
          entryDate: fill.executedAt,
          exitDate: null,
          entryPrice: fill.price,
          exitPrice: null,
          openShares: remainderQty,
          totalEntryShares: remainderQty,
          realizedPnl: -remCommission,
          fills: [
            {
              ...fill,
              externalFillId: `${fill.externalFillId}#flip`,
              quantity: remainderQty,
              commission: remCommission,
            },
          ],
        };
        openCost = remainderQty * fill.price;
        totalEntryNotional = remainderQty * fill.price;
      }
    }

    finalize();
  }

  return results.sort((a, b) => b.entryDate.getTime() - a.entryDate.getTime());
}
