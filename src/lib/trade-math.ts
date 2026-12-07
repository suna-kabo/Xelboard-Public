import type { SettingsRow, TradeRow } from "@/db/schema";

export interface DailyBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type TrailEmaOption = "9" | "10" | "20" | "none";

export type ExitStatus =
  | "No Stop"
  | "Stop Breached"
  | "Initial Risk"
  | "Ready to Trim"
  | "Breakeven"
  | "Trail Active"
  | "Closed";

export interface ComputedTradeMetrics {
  holdDays: number;
  positionValue: number | null;
  positionSizePct: number | null;
  pnlDollar: number | null;
  pnlPct: number | null;
  riskDollar: number | null;
  riskPct: number | null;
  openRiskPct: number | null;
  rr: number | null;
  stopDistancePct: number | null;
  stopLossAdrPct: number | null;
  trailEmaValue: number | null;
  trailEmaDistancePct: number | null;
  exitStatus: ExitStatus;
}

export interface EnrichedTrade extends TradeRow {
  metrics: ComputedTradeMetrics;
}

export interface PortfolioSummary {
  openCount: number;
  closedCount: number;
  totalOpenHeatPct: number;
  financedCount: number;
  totalUnrealizedPnl: number;
  totalRealizedPnl: number;
  winRate: number | null;
  expectancyR: number | null;
  avgWinR: number | null;
  avgLossR: number | null;
  profitFactor: number | null;
  rDistribution: Array<{ bucket: string; count: number }>;
}

export function computeAdrPct(bars: DailyBar[], period = 20): number | null {
  if (bars.length < period) return null;
  const slice = bars.slice(-period);
  let sum = 0;
  for (const bar of slice) {
    if (bar.low <= 0 || bar.high < bar.low) return null;
    sum += ((bar.high - bar.low) / bar.low) * 100;
  }
  return sum / period;
}

export function computeSma(values: number[], period: number): number | null {
  if (values.length < period || period <= 0) return null;
  const slice = values.slice(-period);
  return slice.reduce((acc, v) => acc + v, 0) / period;
}

export function computeEma(values: number[], period: number): number | null {
  if (values.length < period || period <= 0) return null;
  const k = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((acc, v) => acc + v, 0) / period;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }
  return ema;
}

export function computeRsi(closes: number[], period = 14): number | null {
  if (closes.length <= period) return null;
  let gainSum = 0;
  let lossSum = 0;

  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function getSelectedTrailEma(trade: TradeRow, trailEma: string): number | null {
  switch (trailEma) {
    case "9":
      return trade.ema9;
    case "10":
      return trade.ema10;
    case "20":
      return trade.ema20;
    default:
      return null;
  }
}

export function computeTradeMetrics(
  trade: TradeRow,
  settings: Pick<SettingsRow, "accountEquity" | "trailEma" | "firstTrimR">,
  now: Date = new Date()
): ComputedTradeMetrics {
  const isLong = trade.direction === "LONG";
  const isOpen = trade.status === "OPEN";
  const endTime = isOpen ? now.getTime() : (trade.exitDate ?? now).getTime();
  const holdDays = Math.max(
    0,
    Math.round((endTime - trade.entryDate.getTime()) / (1000 * 60 * 60 * 24))
  );

  const activePrice = isOpen ? trade.currentPrice : trade.exitPrice;
  const sharesForValue = isOpen ? trade.openShares : trade.totalEntryShares;
  const basisPrice = isOpen && activePrice != null ? activePrice : trade.entryPrice;
  const positionValue = sharesForValue > 0 ? sharesForValue * basisPrice : null;
  const positionSizePct =
    positionValue != null && settings.accountEquity > 0
      ? (positionValue / settings.accountEquity) * 100
      : null;

  let pnlDollar: number | null = null;
  let pnlPct: number | null = null;

  if (!isOpen) {
    pnlDollar = trade.realizedPnl;
    const costBasis = trade.entryPrice * trade.totalEntryShares;
    pnlPct = costBasis > 0 ? (trade.realizedPnl / costBasis) * 100 : null;
  } else if (activePrice != null) {
    const unrealized = isLong
      ? (activePrice - trade.entryPrice) * trade.openShares
      : (trade.entryPrice - activePrice) * trade.openShares;
    pnlDollar = trade.realizedPnl + unrealized;
    const openBasis = trade.entryPrice * trade.openShares;
    pnlPct =
      openBasis > 0
        ? (isLong
            ? (activePrice - trade.entryPrice) / trade.entryPrice
            : (trade.entryPrice - activePrice) / trade.entryPrice) * 100
        : null;
  }

  const anchorStop = trade.initialStopLossPrice ?? trade.stopLossPrice;
  const activeStop = trade.stopLossPrice;

  const validAnchorRiskPerShare =
    anchorStop != null
      ? isLong
        ? trade.entryPrice - anchorStop
        : anchorStop - trade.entryPrice
      : null;

  const riskPerShare =
    validAnchorRiskPerShare != null && validAnchorRiskPerShare > 0
      ? validAnchorRiskPerShare
      : null;

  const riskDollar =
    riskPerShare != null ? riskPerShare * trade.totalEntryShares : null;
  const riskPct =
    riskDollar != null && settings.accountEquity > 0
      ? (riskDollar / settings.accountEquity) * 100
      : null;

  // Open Risk % drops to 0 once current stop-loss is at or beyond breakeven
  let openRiskPct: number | null = null;
  if (!isOpen) {
    openRiskPct = 0;
  } else if (activeStop != null && settings.accountEquity > 0) {
    const remainingRiskPerShare = isLong
      ? trade.entryPrice - activeStop
      : activeStop - trade.entryPrice;
    if (remainingRiskPerShare <= 0) {
      openRiskPct = 0;
    } else {
      openRiskPct =
        ((remainingRiskPerShare * trade.openShares) / settings.accountEquity) * 100;
    }
  }

  let rr: number | null = null;
  if (riskPerShare != null && riskPerShare > 0) {
    if (!isOpen && trade.totalEntryShares > 0) {
      rr = trade.realizedPnl / (riskPerShare * trade.totalEntryShares);
    } else if (isOpen && activePrice != null) {
      const movePerShare = isLong
        ? activePrice - trade.entryPrice
        : trade.entryPrice - activePrice;
      rr = movePerShare / riskPerShare;
    }
  }

  let stopDistancePct: number | null = null;
  if (activeStop != null) {
    const refPrice = activePrice ?? trade.entryPrice;
    if (refPrice > 0) {
      stopDistancePct = isLong
        ? ((refPrice - activeStop) / refPrice) * 100
        : ((activeStop - refPrice) / refPrice) * 100;
    }
  }

  let stopLossAdrPct: number | null = null;
  const refAdr = trade.entryAdrPct ?? trade.currentAdrPct;
  const stopForAdr = activeStop ?? anchorStop;
  if (stopForAdr != null && refAdr != null && refAdr > 0 && trade.entryPrice > 0) {
    const entryStopPct =
      (Math.abs(trade.entryPrice - stopForAdr) / trade.entryPrice) * 100;
    stopLossAdrPct = (entryStopPct / refAdr) * 100;
  }

  const trailEmaValue = getSelectedTrailEma(trade, settings.trailEma);
  const trailEmaDistancePct =
    trailEmaValue != null && activePrice != null && activePrice > 0
      ? isLong
        ? ((activePrice - trailEmaValue) / activePrice) * 100
        : ((trailEmaValue - activePrice) / activePrice) * 100
      : null;

  let exitStatus: ExitStatus = "Closed";
  if (isOpen) {
    const isBreakevenOrBetter =
      activeStop != null &&
      (isLong ? activeStop >= trade.entryPrice : activeStop <= trade.entryPrice);
    const isStopBreached =
      activeStop != null &&
      activePrice != null &&
      (isLong ? activePrice <= activeStop : activePrice >= activeStop);
    const isEmaPastEntry =
      trailEmaValue != null &&
      (isLong
        ? trailEmaValue >= trade.entryPrice
        : trailEmaValue <= trade.entryPrice);

    if (activeStop == null) {
      exitStatus = "No Stop";
    } else if (isStopBreached) {
      exitStatus = "Stop Breached";
    } else if (isBreakevenOrBetter && isEmaPastEntry) {
      exitStatus = "Trail Active";
    } else if (isBreakevenOrBetter) {
      exitStatus = "Breakeven";
    } else if (rr != null && rr >= settings.firstTrimR) {
      exitStatus = "Ready to Trim";
    } else {
      exitStatus = "Initial Risk";
    }
  }

  return {
    holdDays,
    positionValue,
    positionSizePct,
    pnlDollar,
    pnlPct,
    riskDollar,
    riskPct,
    openRiskPct,
    rr,
    stopDistancePct,
    stopLossAdrPct,
    trailEmaValue,
    trailEmaDistancePct,
    exitStatus,
  };
}

const R_BUCKETS = [
  { label: "< -1R", match: (r: number) => r < -1 },
  { label: "-1R to 0R", match: (r: number) => r >= -1 && r < 0 },
  { label: "0R to 2R", match: (r: number) => r >= 0 && r < 2 },
  { label: "2R to 5R", match: (r: number) => r >= 2 && r < 5 },
  { label: "5R+", match: (r: number) => r >= 5 },
];

export function computePortfolioSummary(trades: EnrichedTrade[]): PortfolioSummary {
  const open = trades.filter((t) => t.status === "OPEN");
  const closed = trades.filter((t) => t.status === "CLOSED");

  let totalOpenHeatPct = 0;
  let financedCount = 0;
  let totalUnrealizedPnl = 0;

  for (const t of open) {
    if (t.metrics.openRiskPct != null) {
      totalOpenHeatPct += t.metrics.openRiskPct;
      if (t.metrics.openRiskPct === 0) financedCount++;
    }
    if (t.metrics.pnlDollar != null) {
      totalUnrealizedPnl += t.metrics.pnlDollar;
    }
  }

  const totalRealizedPnl = closed.reduce((acc, t) => acc + t.realizedPnl, 0);

  const winners = closed.filter((t) => t.realizedPnl > 0);
  const losers = closed.filter((t) => t.realizedPnl < 0);
  const winRate =
    closed.length > 0 ? (winners.length / closed.length) * 100 : null;

  const closedRs = closed
    .map((t) => t.metrics.rr)
    .filter((r): r is number => r != null);
  const expectancyR =
    closedRs.length > 0
      ? closedRs.reduce((acc, r) => acc + r, 0) / closedRs.length
      : null;

  const winRs = winners
    .map((t) => t.metrics.rr)
    .filter((r): r is number => r != null);
  const lossRs = losers
    .map((t) => t.metrics.rr)
    .filter((r): r is number => r != null);

  const avgWinR =
    winRs.length > 0 ? winRs.reduce((a, b) => a + b, 0) / winRs.length : null;
  const avgLossR =
    lossRs.length > 0 ? lossRs.reduce((a, b) => a + b, 0) / lossRs.length : null;

  const grossProfit = winners.reduce((a, t) => a + t.realizedPnl, 0);
  const grossLoss = Math.abs(losers.reduce((a, t) => a + t.realizedPnl, 0));
  const profitFactor =
    grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? null : null;

  const rDistribution = R_BUCKETS.map((b) => ({
    bucket: b.label,
    count: closedRs.filter(b.match).length,
  }));

  return {
    openCount: open.length,
    closedCount: closed.length,
    totalOpenHeatPct,
    financedCount,
    totalUnrealizedPnl,
    totalRealizedPnl,
    winRate,
    expectancyR,
    avgWinR,
    avgLossR,
    profitFactor,
    rDistribution,
  };
}

export interface AnalyticsGroupRow {
  key: string;
  count: number;
  winRate: number;
  avgR: number | null;
  totalPnl: number;
}

function aggregateClosedTrades(
  trades: EnrichedTrade[],
  extractKeys: (trade: EnrichedTrade) => string[]
): AnalyticsGroupRow[] {
  const closed = trades.filter((t) => t.status === "CLOSED");
  const buckets = new Map<
    string,
    { count: number; wins: number; rSum: number; rCount: number; totalPnl: number }
  >();

  for (const tr of closed) {
    for (const key of extractKeys(tr)) {
      const cur = buckets.get(key) ?? {
        count: 0,
        wins: 0,
        rSum: 0,
        rCount: 0,
        totalPnl: 0,
      };
      cur.count += 1;
      if (tr.realizedPnl > 0) cur.wins += 1;
      if (tr.metrics.rr != null) {
        cur.rSum += tr.metrics.rr;
        cur.rCount += 1;
      }
      cur.totalPnl += tr.realizedPnl;
      buckets.set(key, cur);
    }
  }

  return [...buckets.entries()]
    .map(([key, s]) => ({
      key,
      count: s.count,
      winRate: (s.wins / s.count) * 100,
      avgR: s.rCount > 0 ? s.rSum / s.rCount : null,
      totalPnl: s.totalPnl,
    }))
    .sort((a, b) => b.count - a.count);
}

export function computeTagBreakdown(trades: EnrichedTrade[]): AnalyticsGroupRow[] {
  return aggregateClosedTrades(trades, (t) =>
    t.disciplineTags.length > 0 ? t.disciplineTags : ["Untagged"]
  );
}

export function computeDirectionBreakdown(trades: EnrichedTrade[]): AnalyticsGroupRow[] {
  return aggregateClosedTrades(trades, (t) => [t.direction]);
}
