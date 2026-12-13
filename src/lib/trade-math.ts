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
  | "Reduced Risk"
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
  initialStopPct: number | null;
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

  const equityAtEntry = trade.entryAccountEquity ?? settings.accountEquity;
  const activePrice = isOpen ? trade.currentPrice : trade.exitPrice;
  const sharesForValue = isOpen ? trade.openShares : trade.totalEntryShares;
  const basisPrice = isOpen && activePrice != null ? activePrice : trade.entryPrice;
  const positionValue = sharesForValue > 0 ? sharesForValue * basisPrice : null;
  const sizeBasisEquity = isOpen ? settings.accountEquity : equityAtEntry;
  const positionSizePct =
    positionValue != null && sizeBasisEquity > 0
      ? (positionValue / sizeBasisEquity) * 100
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
    riskDollar != null && equityAtEntry > 0
      ? (riskDollar / equityAtEntry) * 100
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

  const initialStopPct =
    anchorStop != null && trade.entryPrice > 0
      ? (Math.abs(trade.entryPrice - anchorStop) / trade.entryPrice) * 100
      : null;

  let stopLossAdrPct: number | null = null;
  const refAdr = trade.entryAdrPct ?? trade.currentAdrPct;
  if (initialStopPct != null && refAdr != null && refAdr > 0) {
    stopLossAdrPct = (initialStopPct / refAdr) * 100;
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

    const isReducedRisk =
      activeStop != null &&
      trade.initialStopLossPrice != null &&
      (isLong
        ? activeStop > trade.initialStopLossPrice + 0.0001
        : activeStop < trade.initialStopLossPrice - 0.0001);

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
    } else if (isReducedRisk) {
      exitStatus = "Reduced Risk";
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
    initialStopPct,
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
  avgSizePct: number | null;
  avgHoldDays: number | null;
  totalPnl: number;
}

export interface AnalyticsTradeLike {
  id: string;
  ticker: string;
  direction: string;
  status: string;
  entryDate: string | Date;
  exitDate: string | Date | null;
  entryAdrPct: number | null;
  currentAdrPct: number | null;
  realizedPnl: number;
  entryStrategy: string;
  theme?: string | null;
  executionGrade: string | null;
  disciplineTags: string[];
  metrics: ComputedTradeMetrics;
}

export type EntryWindowKey = "FIRST_15M" | "OPEN_2H" | "MIDDAY_CLOSE" | "EXTENDED";

export interface LastTenFeedbackItem {
  id: string;
  ticker: string;
  outcome: "W" | "L" | "BE";
  pnl: number;
  rr: number | null;
}

export interface LastTenFeedback {
  items: LastTenFeedbackItem[];
  wins: number;
  losses: number;
  bes: number;
  status: "HOT" | "NEUTRAL" | "CAUTION";
}

export interface CGameDragSummary {
  cfCount: number;
  gradedCount: number;
  cfPctOfGraded: number | null;
  cfPnl: number;
  cfR: number | null;
  aGamePnl: number;
  pnlWithoutCf: number;
}

export interface EquityCurvePoint {
  label: string;
  date: string;
  ticker: string;
  tradePnl: number;
  cumulativePnl: number;
  tradeR: number | null;
  cumulativeR: number;
}

export interface DailyPnlPoint {
  date: string;
  pnl: number;
  count: number;
}

export interface DetailedAnalytics {
  tradeCount: number;
  closedCount: number;
  openCount: number;
  winCount: number;
  lossCount: number;
  beCount: number;
  expectancyR: number | null;
  winRate: number | null;
  profitFactor: number | null;
  avgWinR: number | null;
  avgLossR: number | null;
  avgWinPct: number | null;
  avgLossPct: number | null;
  avgWinDollar: number | null;
  avgLossDollar: number | null;
  totalPnl: number;
  totalRealizedPnl: number;
  totalUnrealizedPnl: number;
  maxDrawdownDollar: number;
  maxDrawdownPct: number | null;
  largestWinDollar: number | null;
  largestLossDollar: number | null;
  avgPositionSizePct: number | null;
  avgPositionValue: number | null;
  avgHoldDays: number | null;
  avgWinHoldDays: number | null;
  avgLossHoldDays: number | null;
  avgStopLossAdrPct: number | null;
  avgStopDistancePct: number | null;
  avgInitialStopPct: number | null;
  medianInitialStopPct: number | null;
  stopUnder2PctRate: number | null;
  stopAdrUnder50Rate: number | null;
  avgRiskPct: number | null;
  avgAdrPct: number | null;
  maxWinStreak: number;
  maxLossStreak: number;
  rDistribution: Array<{ bucket: string; count: number }>;
  equityCurve: EquityCurvePoint[];
  dailyPnl: DailyPnlPoint[];
  stopAdrComparison: {
    tight: AnalyticsGroupRow | null;
    wide: AnalyticsGroupRow | null;
  };
  lastTenFeedback: LastTenFeedback;
  cGameDrag: CGameDragSummary;
  entryWindowBreakdown: AnalyticsGroupRow[];
  dayZeroStopOutCount: number;
  dayZeroStopOutRate: number | null;
  themeBreakdown: AnalyticsGroupRow[];
  themeEdge: {
    inTheme: AnalyticsGroupRow | null;
    isolated: AnalyticsGroupRow | null;
  };
}

export function isBreakevenTrade(trade: {
  status: string;
  realizedPnl: number;
  metrics: { rr: number | null; pnlPct: number | null };
}): boolean {
  if (trade.status !== "CLOSED") return false;
  const { rr, pnlPct } = trade.metrics;
  if (rr != null) return Math.abs(rr) <= 0.15;
  if (pnlPct != null && Math.abs(pnlPct) <= 1.0) return true;
  return trade.realizedPnl === 0;
}

function mean(values: Array<number | null | undefined>): number | null {
  let sum = 0;
  let count = 0;
  for (const v of values) {
    if (v != null && Number.isFinite(v)) {
      sum += v;
      count += 1;
    }
  }
  return count > 0 ? sum / count : null;
}

function median(values: Array<number | null | undefined>): number | null {
  const nums = values
    .filter((v): v is number => v != null && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

const ET_TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour12: false,
  hour: "2-digit",
  minute: "2-digit",
});

export function classifyEntryWindow(entryDate: string | Date): EntryWindowKey {
  const d = typeof entryDate === "string" ? new Date(entryDate) : entryDate;
  if (Number.isNaN(d.getTime())) return "EXTENDED";
  const parts = ET_TIME_FORMATTER.formatToParts(d);
  const rawHour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  const hour = rawHour === 24 ? 0 : rawHour;
  const mins = hour * 60 + minute;

  if (mins >= 570 && mins < 585) return "FIRST_15M"; // 09:30 - 09:44 ET
  if (mins >= 585 && mins < 690) return "OPEN_2H"; // 09:45 - 11:29 ET
  if (mins >= 690 && mins <= 960) return "MIDDAY_CLOSE"; // 11:30 - 16:00 ET
  return "EXTENDED";
}

export function normalizeTheme(theme: string | null | undefined): string {
  const clean = theme?.trim() ?? "";
  if (
    !clean ||
    clean.toLowerCase() === "none" ||
    clean.toLowerCase() === "isolated"
  ) {
    return "Isolated";
  }
  return clean;
}

export function isIsolatedTheme(theme: string | null | undefined): boolean {
  return normalizeTheme(theme) === "Isolated";
}

function getTradePnl(trade: AnalyticsTradeLike): number | null {
  return trade.status === "CLOSED" ? trade.realizedPnl : trade.metrics.pnlDollar;
}

function toTimestamp(value: string | Date | null | undefined): number {
  if (!value) return 0;
  const d = typeof value === "string" ? new Date(value) : value;
  const t = d.getTime();
  return Number.isNaN(t) ? 0 : t;
}

export function computeDetailedAnalytics(
  trades: AnalyticsTradeLike[]
): DetailedAnalytics {
  const closed = trades.filter((t) => t.status === "CLOSED");
  const open = trades.filter((t) => t.status === "OPEN");

  // Use closed trades for win/loss/expectancy/streak when closed trades exist;
  // otherwise fall back to open mark-to-market trades when filtered exclusively to OPEN.
  const perfSet = closed.length > 0 || open.length === 0 ? closed : open;

  const pnls = perfSet
    .map((t) => ({ trade: t, pnl: getTradePnl(t) }))
    .filter((item): item is { trade: AnalyticsTradeLike; pnl: number } => item.pnl != null);

  const beItems = pnls.filter((p) => isBreakevenTrade(p.trade));
  const nonBeItems = pnls.filter((p) => !isBreakevenTrade(p.trade));
  const winners = nonBeItems.filter((p) => p.pnl > 0);
  const losers = nonBeItems.filter((p) => p.pnl < 0);

  const winRate =
    nonBeItems.length > 0 ? (winners.length / nonBeItems.length) * 100 : null;
  const expectancyR = mean(nonBeItems.map((p) => p.trade.metrics.rr));
  const avgWinR = mean(winners.map((w) => w.trade.metrics.rr));
  const avgLossR = mean(losers.map((l) => l.trade.metrics.rr));
  const avgWinPct = mean(winners.map((w) => w.trade.metrics.pnlPct));
  const avgLossPct = mean(losers.map((l) => l.trade.metrics.pnlPct));
  const avgWinDollar = mean(winners.map((w) => w.pnl));
  const avgLossDollar = mean(losers.map((l) => l.pnl));

  const grossProfit = winners.reduce((acc, w) => acc + w.pnl, 0);
  const grossLoss = Math.abs(losers.reduce((acc, l) => acc + l.pnl, 0));
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : null;

  const totalRealizedPnl = closed.reduce((acc, t) => acc + t.realizedPnl, 0);
  const totalUnrealizedPnl = open.reduce(
    (acc, t) => acc + (t.metrics.pnlDollar ?? 0),
    0
  );
  const totalPnl = trades.reduce((acc, t) => acc + (getTradePnl(t) ?? 0), 0);

  const largestWinDollar =
    winners.length > 0 ? Math.max(...winners.map((w) => w.pnl)) : null;
  const largestLossDollar =
    losers.length > 0 ? Math.min(...losers.map((l) => l.pnl)) : null;

  // Sizing, hold days, and stop discipline cover all filtered trades
  const avgPositionSizePct = mean(trades.map((t) => t.metrics.positionSizePct));
  const avgPositionValue = mean(trades.map((t) => t.metrics.positionValue));
  const avgHoldDays = mean(trades.map((t) => t.metrics.holdDays));
  const avgWinHoldDays = mean(winners.map((w) => w.trade.metrics.holdDays));
  const avgLossHoldDays = mean(losers.map((l) => l.trade.metrics.holdDays));
  const avgStopLossAdrPct = mean(trades.map((t) => t.metrics.stopLossAdrPct));
  const avgStopDistancePct = mean(trades.map((t) => t.metrics.stopDistancePct));
  const initialStops = trades
    .map((t) => t.metrics.initialStopPct)
    .filter((v): v is number => v != null && Number.isFinite(v));
  const avgInitialStopPct = mean(initialStops);
  const medianInitialStopPct = median(initialStops);
  const stopUnder2PctRate =
    initialStops.length > 0
      ? (initialStops.filter((v) => v <= 2.0).length / initialStops.length) * 100
      : null;
  const adrStops = trades
    .map((t) => t.metrics.stopLossAdrPct)
    .filter((v): v is number => v != null && Number.isFinite(v));
  const stopAdrUnder50Rate =
    adrStops.length > 0
      ? (adrStops.filter((v) => v <= 50.0).length / adrStops.length) * 100
      : null;
  const avgRiskPct = mean(trades.map((t) => t.metrics.riskPct));
  const avgAdrPct = mean(trades.map((t) => t.currentAdrPct ?? t.entryAdrPct));

  const orderedPerf = [...pnls].sort(
    (a, b) =>
      toTimestamp(a.trade.exitDate ?? a.trade.entryDate) -
      toTimestamp(b.trade.exitDate ?? b.trade.entryDate)
  );

  let curWin = 0;
  let curLoss = 0;
  let maxWinStreak = 0;
  let maxLossStreak = 0;
  let runningPnl = 0;
  let runningR = 0;
  let peakPnl = 0;
  let maxDrawdownDollar = 0;
  let maxDrawdownPct: number | null = null;
  const equityCurve: EquityCurvePoint[] = [];
  const dailyMap = new Map<string, { pnl: number; count: number }>();

  for (const item of orderedPerf) {
    if (!isBreakevenTrade(item.trade)) {
      if (item.pnl > 0) {
        curWin += 1;
        curLoss = 0;
        if (curWin > maxWinStreak) maxWinStreak = curWin;
      } else if (item.pnl < 0) {
        curLoss += 1;
        curWin = 0;
        if (curLoss > maxLossStreak) maxLossStreak = curLoss;
      }
    }

    runningPnl += item.pnl;
    if (runningPnl > peakPnl) peakPnl = runningPnl;
    const dd = runningPnl - peakPnl;
    if (dd < maxDrawdownDollar) {
      maxDrawdownDollar = dd;
      maxDrawdownPct = peakPnl > 0 ? (dd / peakPnl) * 100 : null;
    }

    const tradeR = item.trade.metrics.rr;
    if (tradeR != null && Number.isFinite(tradeR)) {
      runningR += tradeR;
    }

    const rawDate = item.trade.exitDate ?? item.trade.entryDate;
    const dateIso = new Date(toTimestamp(rawDate)).toISOString().slice(0, 10);
    const dayCur = dailyMap.get(dateIso) ?? { pnl: 0, count: 0 };
    dayCur.pnl += item.pnl;
    dayCur.count += 1;
    dailyMap.set(dateIso, dayCur);

    equityCurve.push({
      label: `${item.trade.ticker} (${dateIso.slice(5)})`,
      date: dateIso,
      ticker: item.trade.ticker,
      tradePnl: item.pnl,
      cumulativePnl: runningPnl,
      tradeR,
      cumulativeR: runningR,
    });
  }

  const dailyPnl: DailyPnlPoint[] = [...dailyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, val]) => ({ date, pnl: val.pnl, count: val.count }));

  const perfRs = nonBeItems
    .map((p) => p.trade.metrics.rr)
    .filter((r): r is number => r != null);

  const rDistribution = R_BUCKETS.map((b) => ({
    bucket: b.label,
    count: perfRs.filter(b.match).length,
  }));

  const stopAdrGroups = aggregateAnalyticsGroup(
    nonBeItems.map((p) => p.trade).filter((t) => t.metrics.stopLossAdrPct != null),
    (t) => [(t.metrics.stopLossAdrPct ?? 0) <= 50 ? "TIGHT" : "WIDE"],
    false
  );

  const lastTenRaw = orderedPerf.slice(-10);
  const lastTenItems: LastTenFeedbackItem[] = lastTenRaw.map((item) => {
    const outcome: "W" | "L" | "BE" = isBreakevenTrade(item.trade)
      ? "BE"
      : item.pnl > 0
      ? "W"
      : "L";
    return {
      id: item.trade.id,
      ticker: item.trade.ticker,
      outcome,
      pnl: item.pnl,
      rr: item.trade.metrics.rr,
    };
  });
  const lastTenWins = lastTenItems.filter((i) => i.outcome === "W").length;
  const lastTenLosses = lastTenItems.filter((i) => i.outcome === "L").length;
  const lastTenBes = lastTenItems.filter((i) => i.outcome === "BE").length;
  const lastTenStatus: LastTenFeedback["status"] =
    lastTenItems.length >= 5 &&
    lastTenLosses >= Math.ceil(lastTenItems.length * 0.7)
      ? "CAUTION"
      : lastTenWins > lastTenLosses
      ? "HOT"
      : "NEUTRAL";

  const gradedPerf = pnls.filter((p) => Boolean(p.trade.executionGrade));
  const cfItems = pnls.filter(
    (p) => p.trade.executionGrade === "C" || p.trade.executionGrade === "F"
  );
  const aGameItems = pnls.filter(
    (p) => p.trade.executionGrade === "A+" || p.trade.executionGrade === "A"
  );
  const cfPnl = cfItems.reduce((acc, p) => acc + p.pnl, 0);
  const cfRs = cfItems
    .map((p) => p.trade.metrics.rr)
    .filter((r): r is number => r != null && Number.isFinite(r));
  const perfSetTotalPnl = pnls.reduce((acc, p) => acc + p.pnl, 0);
  const cGameDrag: CGameDragSummary = {
    cfCount: cfItems.length,
    gradedCount: gradedPerf.length,
    cfPctOfGraded:
      gradedPerf.length > 0 ? (cfItems.length / gradedPerf.length) * 100 : null,
    cfPnl,
    cfR: cfRs.length > 0 ? cfRs.reduce((acc, r) => acc + r, 0) : null,
    aGamePnl: aGameItems.reduce((acc, p) => acc + p.pnl, 0),
    pnlWithoutCf: perfSetTotalPnl - cfPnl,
  };

  const windowOrder: EntryWindowKey[] = [
    "FIRST_15M",
    "OPEN_2H",
    "MIDDAY_CLOSE",
    "EXTENDED",
  ];
  const rawWindowRows = aggregateAnalyticsGroup(
    perfSet,
    (t) => [classifyEntryWindow(t.entryDate)],
    false
  );
  const entryWindowBreakdown = windowOrder
    .map((key) => rawWindowRows.find((r) => r.key === key))
    .filter((r): r is AnalyticsGroupRow => r != null);

  const dayZeroStopOutCount = nonBeItems.filter(
    (p) => p.pnl < 0 && p.trade.metrics.holdDays === 0
  ).length;
  const dayZeroStopOutRate =
    nonBeItems.length > 0
      ? (dayZeroStopOutCount / nonBeItems.length) * 100
      : null;

  const themeBreakdown = aggregateAnalyticsGroup(
    trades,
    (t) => [normalizeTheme(t.theme)],
    false
  );
  const themeEdgeRows = aggregateAnalyticsGroup(
    nonBeItems.map((p) => p.trade),
    (t) => [isIsolatedTheme(t.theme) ? "ISOLATED" : "IN_THEME"],
    false
  );

  return {
    tradeCount: trades.length,
    closedCount: closed.length,
    openCount: open.length,
    winCount: winners.length,
    lossCount: losers.length,
    beCount: beItems.length,
    expectancyR,
    winRate,
    profitFactor,
    avgWinR,
    avgLossR,
    avgWinPct,
    avgLossPct,
    avgWinDollar,
    avgLossDollar,
    totalPnl,
    totalRealizedPnl,
    totalUnrealizedPnl,
    maxDrawdownDollar,
    maxDrawdownPct,
    largestWinDollar,
    largestLossDollar,
    avgPositionSizePct,
    avgPositionValue,
    avgHoldDays,
    avgWinHoldDays,
    avgLossHoldDays,
    avgStopLossAdrPct,
    avgStopDistancePct,
    avgInitialStopPct,
    medianInitialStopPct,
    stopUnder2PctRate,
    stopAdrUnder50Rate,
    avgRiskPct,
    avgAdrPct,
    maxWinStreak,
    maxLossStreak,
    rDistribution,
    equityCurve,
    dailyPnl,
    stopAdrComparison: {
      tight: stopAdrGroups.find((g) => g.key === "TIGHT") ?? null,
      wide: stopAdrGroups.find((g) => g.key === "WIDE") ?? null,
    },
    lastTenFeedback: {
      items: lastTenItems,
      wins: lastTenWins,
      losses: lastTenLosses,
      bes: lastTenBes,
      status: lastTenStatus,
    },
    cGameDrag,
    entryWindowBreakdown,
    dayZeroStopOutCount,
    dayZeroStopOutRate,
    themeBreakdown,
    themeEdge: {
      inTheme: themeEdgeRows.find((r) => r.key === "IN_THEME") ?? null,
      isolated: themeEdgeRows.find((r) => r.key === "ISOLATED") ?? null,
    },
  };
}

export function aggregateAnalyticsGroup(
  trades: AnalyticsTradeLike[],
  extractKeys: (trade: AnalyticsTradeLike) => string[],
  closedOnly = true
): AnalyticsGroupRow[] {
  const source = closedOnly
    ? trades.filter((t) => t.status === "CLOSED")
    : trades;
  const buckets = new Map<
    string,
    {
      count: number;
      wins: number;
      rVals: Array<number | null>;
      sizeVals: Array<number | null>;
      holdVals: number[];
      totalPnl: number;
    }
  >();

  for (const tr of source) {
    const pnl = getTradePnl(tr) ?? 0;
    for (const key of extractKeys(tr)) {
      const cur = buckets.get(key) ?? {
        count: 0,
        wins: 0,
        rVals: [],
        sizeVals: [],
        holdVals: [],
        totalPnl: 0,
      };
      cur.count += 1;
      if (pnl > 0) cur.wins += 1;
      cur.rVals.push(tr.metrics.rr);
      cur.sizeVals.push(tr.metrics.positionSizePct);
      cur.holdVals.push(tr.metrics.holdDays);
      cur.totalPnl += pnl;
      buckets.set(key, cur);
    }
  }

  return [...buckets.entries()]
    .map(([key, s]) => ({
      key,
      count: s.count,
      winRate: (s.wins / s.count) * 100,
      avgR: mean(s.rVals),
      avgSizePct: mean(s.sizeVals),
      avgHoldDays: mean(s.holdVals),
      totalPnl: s.totalPnl,
    }))
    .sort((a, b) => b.count - a.count);
}

export function computeTagBreakdown(
  trades: AnalyticsTradeLike[],
  closedOnly = true
): AnalyticsGroupRow[] {
  return aggregateAnalyticsGroup(
    trades,
    (t) => (t.disciplineTags.length > 0 ? t.disciplineTags : ["Untagged"]),
    closedOnly
  );
}

export function computeDirectionBreakdown(
  trades: AnalyticsTradeLike[],
  closedOnly = true
): AnalyticsGroupRow[] {
  return aggregateAnalyticsGroup(trades, (t) => [t.direction], closedOnly);
}
