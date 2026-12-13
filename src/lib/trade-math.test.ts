import { describe, it, expect } from "vitest";
import {
  classifyEntryWindow,
  computeAdrPct,
  computeDetailedAnalytics,
  computeDirectionBreakdown,
  computeEma,
  computeRsi,
  computeTagBreakdown,
  computeTradeMetrics,
  computePortfolioSummary,
  type DailyBar,
} from "./trade-math";
import { formatMoney, formatTradeR } from "./format";
import type { TradeRow } from "@/db/schema";

function makeTrade(overrides: Partial<TradeRow> = {}): TradeRow {
  return {
    id: "t-1",
    ticker: "NVDA",
    broker: "IBKR",
    direction: "LONG",
    status: "OPEN",
    entryStrategy: "Breakout",
    entryThesis: "",
    entryDate: new Date("2026-12-01T14:30:00Z"),
    exitDate: null,
    entryPrice: 100,
    exitPrice: null,
    openShares: 100,
    totalEntryShares: 100,
    realizedPnl: 0,
    stopLossPrice: 96,
    initialStopLossPrice: 96,
    entryAccountEquity: null,
    currentPrice: 112,
    entryAdrPct: 4.0,
    currentAdrPct: 4.2,
    ema9: 106,
    ema10: 105,
    ema20: 101,
    ema50: 95,
    sma200: 85,
    rsi14: 68,
    nextEarningsDate: null,
    sector: "Semiconductors",
    theme: null,
    executionGrade: "A",
    disciplineTags: [],
    disciplineNotes: "",
    telemetryUpdatedAt: null,
    createdAt: new Date("2026-12-01T14:30:00Z"),
    updatedAt: new Date("2026-12-01T14:30:00Z"),
    ...overrides,
  };
}

const defaultSettings = {
  accountEquity: 100000,
  trailEma: "9",
  firstTrimR: 3,
};

describe("computeAdrPct", () => {
  it("computes 20-day ADR% as average of (high-low)/low * 100", () => {
    const bars: DailyBar[] = Array.from({ length: 20 }, (_, i) => ({
      date: `2026-11-${String(i + 1).padStart(2, "0")}`,
      open: 100,
      high: 105,
      low: 100,
      close: 103,
      volume: 1_000_000,
    }));
    expect(computeAdrPct(bars, 20)).toBeCloseTo(5.0, 5);
  });

  it("returns null when fewer than period bars exist", () => {
    const bars: DailyBar[] = [
      { date: "2026-12-01", open: 100, high: 104, low: 100, close: 102, volume: 100 },
    ];
    expect(computeAdrPct(bars, 20)).toBeNull();
  });
});

describe("computeEma and computeRsi", () => {
  it("computes EMA accurately for trending closes", () => {
    const closes = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
    const ema = computeEma(closes, 5);
    expect(ema).not.toBeNull();
    expect(ema!).toBeGreaterThan(16);
    expect(ema!).toBeLessThan(19);
  });

  it("returns 100 RSI on strictly rising series", () => {
    const closes = Array.from({ length: 20 }, (_, i) => 100 + i);
    expect(computeRsi(closes, 14)).toBe(100);
  });
});

describe("computeTradeMetrics", () => {
  it("computes LONG RR, Risk %, Stop-Loss ADR %, and Ready to Trim status", () => {
    const trade = makeTrade();
    const metrics = computeTradeMetrics(
      trade,
      defaultSettings,
      new Date("2026-12-08T14:30:00Z")
    );

    expect(metrics.holdDays).toBe(7);
    expect(metrics.pnlDollar).toBeCloseTo(1200, 4);
    expect(metrics.pnlPct).toBeCloseTo(12, 4);
    expect(metrics.rr).toBeCloseTo(3.0, 4);
    expect(metrics.riskDollar).toBeCloseTo(400, 4);
    expect(metrics.riskPct).toBeCloseTo(0.4, 4);
    expect(metrics.openRiskPct).toBeCloseTo(0.4, 4);
    // Stop distance at entry is 4%, entryAdrPct is 4.0% -> stopLossAdrPct = 100% of 1 ADR
    expect(metrics.stopLossAdrPct).toBeCloseTo(100, 4);
    expect(metrics.exitStatus).toBe("Ready to Trim");
  });

  it("drops openRiskPct to 0 and activates Trail Active once stop is moved to breakeven and 9 EMA > entry", () => {
    const trade = makeTrade({
      stopLossPrice: 100,
      initialStopLossPrice: 96,
      ema9: 105,
    });
    const metrics = computeTradeMetrics(trade, defaultSettings);
    expect(metrics.openRiskPct).toBe(0);
    expect(metrics.rr).toBeCloseTo(3.0, 4);
    expect(metrics.exitStatus).toBe("Trail Active");
  });

  it("marks open trades as Reduced Risk when stop is tightened above Initial 1R Stop but still below entry", () => {
    const longTightened = makeTrade({
      entryPrice: 100,
      currentPrice: 106, // +1.5R (below 3R firstTrimR)
      initialStopLossPrice: 96,
      stopLossPrice: 98,
    });
    expect(computeTradeMetrics(longTightened, defaultSettings).exitStatus).toBe(
      "Reduced Risk"
    );

    const shortTightened = makeTrade({
      direction: "SHORT",
      entryPrice: 100,
      currentPrice: 94, // +1.5R
      initialStopLossPrice: 104,
      stopLossPrice: 102,
    });
    expect(computeTradeMetrics(shortTightened, defaultSettings).exitStatus).toBe(
      "Reduced Risk"
    );
  });

  it("computes SHORT direction metrics accurately", () => {
    const shortTrade = makeTrade({
      direction: "SHORT",
      entryPrice: 100,
      stopLossPrice: 104,
      initialStopLossPrice: 104,
      currentPrice: 92,
      openShares: 100,
      totalEntryShares: 100,
      entryAdrPct: 4.0,
      ema10: 102,
    });
    const metrics = computeTradeMetrics(shortTrade, defaultSettings);
    expect(metrics.pnlDollar).toBeCloseTo(800, 4);
    expect(metrics.pnlPct).toBeCloseTo(8, 4);
    expect(metrics.rr).toBeCloseTo(2.0, 4);
    expect(metrics.stopDistancePct).toBeCloseTo(((104 - 92) / 92) * 100, 3);
    expect(metrics.openRiskPct).toBeCloseTo(0.4, 4);
    expect(metrics.exitStatus).toBe("Initial Risk");
  });

  it("returns null for RR and Risk % when stop-loss is missing", () => {
    const noStop = makeTrade({
      stopLossPrice: null,
      initialStopLossPrice: null,
    });
    const metrics = computeTradeMetrics(noStop, defaultSettings);
    expect(metrics.rr).toBeNull();
    expect(metrics.riskPct).toBeNull();
    expect(metrics.stopLossAdrPct).toBeNull();
    expect(metrics.exitStatus).toBe("No Stop");
  });
});

describe("computePortfolioSummary", () => {
  it("sums open heat excluding breakeven positions and computes expectancy", () => {
    const openRiskTrade = makeTrade({ id: "t-open-1", stopLossPrice: 96 });
    const financedTrade = makeTrade({
      id: "t-open-2",
      stopLossPrice: 101,
      initialStopLossPrice: 96,
    });
    const closedWin = makeTrade({
      id: "t-closed-1",
      status: "CLOSED",
      openShares: 0,
      exitPrice: 116,
      realizedPnl: 1600,
      exitDate: new Date("2026-12-05T14:30:00Z"),
    });
    const closedLoss = makeTrade({
      id: "t-closed-2",
      status: "CLOSED",
      openShares: 0,
      exitPrice: 96,
      realizedPnl: -400,
      exitDate: new Date("2026-12-04T14:30:00Z"),
    });

    const enriched = [openRiskTrade, financedTrade, closedWin, closedLoss].map(
      (t) => ({
        ...t,
        metrics: computeTradeMetrics(t, defaultSettings),
      })
    );

    const summary = computePortfolioSummary(enriched);
    expect(summary.openCount).toBe(2);
    expect(summary.financedCount).toBe(1);
    expect(summary.totalOpenHeatPct).toBeCloseTo(0.4, 4);
    expect(summary.winRate).toBeCloseTo(50, 4);
    expect(summary.expectancyR).toBeCloseTo(1.5, 4);
    expect(summary.profitFactor).toBeCloseTo(4.0, 4);
  });

  it("computes discipline tag and direction breakdowns for closed trades", () => {
    const longWin = makeTrade({
      id: "c1",
      direction: "LONG",
      status: "CLOSED",
      openShares: 0,
      exitPrice: 112,
      realizedPnl: 1200,
      disciplineTags: ["Followed Plan"],
    });
    const shortLoss = makeTrade({
      id: "c2",
      direction: "SHORT",
      status: "CLOSED",
      openShares: 0,
      entryPrice: 100,
      stopLossPrice: 104,
      initialStopLossPrice: 104,
      exitPrice: 106,
      realizedPnl: -600,
      disciplineTags: ["FOMO"],
    });

    const enriched = [longWin, shortLoss].map((t) => ({
      ...t,
      metrics: computeTradeMetrics(t, defaultSettings),
    }));

    const byTag = computeTagBreakdown(enriched);
    expect(byTag).toHaveLength(2);
    expect(byTag.find((r) => r.key === "Followed Plan")?.avgR).toBeCloseTo(3.0, 4);
    expect(byTag.find((r) => r.key === "FOMO")?.avgR).toBeCloseTo(-1.5, 4);

    const byDir = computeDirectionBreakdown(enriched);
    expect(byDir).toHaveLength(2);
    expect(byDir.find((r) => r.key === "LONG")?.winRate).toBe(100);
    expect(byDir.find((r) => r.key === "SHORT")?.winRate).toBe(0);
  });

  it("computes detailed analytics including avg sizing, avg hold days, avg stop ADR, streaks, and HKD formatting", () => {
    const win1 = makeTrade({
      id: "d1",
      ticker: "AAPL",
      status: "CLOSED",
      openShares: 0,
      entryPrice: 100,
      exitPrice: 110,
      totalEntryShares: 100, // $10,000 -> 10% of $100k
      stopLossPrice: 96,
      initialStopLossPrice: 96,
      entryAdrPct: 4.0,
      realizedPnl: 1000,
      entryDate: new Date("2026-12-01T14:30:00Z"),
      exitDate: new Date("2026-12-03T14:30:00Z"), // 2d
    });
    const win2 = makeTrade({
      id: "d2",
      ticker: "MSFT",
      status: "CLOSED",
      openShares: 0,
      entryPrice: 200,
      exitPrice: 212,
      totalEntryShares: 100, // $20,000 -> 20% of $100k
      stopLossPrice: 196, // 2% stop on 4% ADR -> 50% ADR
      initialStopLossPrice: 196,
      entryAdrPct: 4.0,
      realizedPnl: 1200,
      entryDate: new Date("2026-12-02T14:30:00Z"),
      exitDate: new Date("2026-12-06T14:30:00Z"), // 4d
    });
    const loss1 = makeTrade({
      id: "d3",
      ticker: "TSLA",
      status: "CLOSED",
      openShares: 0,
      entryPrice: 150,
      exitPrice: 144,
      totalEntryShares: 100, // $15,000 -> 15% of $100k
      stopLossPrice: 144,
      initialStopLossPrice: 144,
      entryAdrPct: 4.0,
      realizedPnl: -600,
      entryDate: new Date("2026-12-04T14:30:00Z"),
      exitDate: new Date("2026-12-07T14:30:00Z"), // 3d
    });

    const enriched = [win1, win2, loss1].map((t) => ({
      ...t,
      metrics: computeTradeMetrics(t, defaultSettings),
    }));

    const detailed = computeDetailedAnalytics(enriched);
    expect(detailed.avgPositionSizePct).toBeCloseTo(15, 4);
    expect(detailed.avgPositionValue).toBeCloseTo(15000, 4);
    expect(detailed.avgHoldDays).toBeCloseTo(3, 4);
    expect(detailed.avgWinHoldDays).toBeCloseTo(3, 4);
    expect(detailed.avgLossHoldDays).toBeCloseTo(3, 4);
    expect(detailed.avgStopLossAdrPct).toBeCloseTo(83.333, 2);
    expect(detailed.maxWinStreak).toBe(2);
    expect(detailed.maxLossStreak).toBe(1);
    expect(detailed.largestWinDollar).toBeCloseTo(1200, 4);
    expect(detailed.largestLossDollar).toBeCloseTo(-600, 4);
    expect(detailed.equityCurve).toHaveLength(3);
    expect(detailed.equityCurve[2].cumulativePnl).toBeCloseTo(1600, 4);

    expect(formatMoney(100, true, "HKD")).toBe("+HK$778.00");
    expect(formatMoney(-100, false, "USD")).toBe("-$100.00");
  });

  it("locks initial riskPct to entryAccountEquity when account balance later changes", () => {
    const trade = makeTrade({
      entryPrice: 100,
      totalEntryShares: 100,
      openShares: 100,
      stopLossPrice: 96,
      initialStopLossPrice: 96,
      entryAccountEquity: 20000, // $400 risk / $20,000 = 2.00%
    });

    // User deposits money so current equity doubles to $40,000
    const metrics = computeTradeMetrics(trade, {
      ...defaultSettings,
      accountEquity: 40000,
    });

    expect(metrics.riskPct).toBeCloseTo(2.0, 4); // Still 2.00% of original $20k portfolio
    expect(metrics.openRiskPct).toBeCloseTo(1.0, 4); // Live open heat reflects current $40k equity
  });

  it("formats breakeven stops, near-zero R, and near-zero PnL trades as BE via formatTradeR", () => {
    expect(
      formatTradeR({
        direction: "LONG",
        entryPrice: 100,
        stopLossPrice: 100,
        initialStopLossPrice: 100,
        metrics: { rr: null, pnlPct: 1.2 },
      })
    ).toBe("BE");

    expect(
      formatTradeR({
        direction: "LONG",
        entryPrice: 100,
        stopLossPrice: 96,
        initialStopLossPrice: 96,
        metrics: { rr: 0.02, pnlPct: 0.08 },
      })
    ).toBe("BE");

    expect(
      formatTradeR({
        direction: "LONG",
        entryPrice: 100,
        stopLossPrice: null,
        initialStopLossPrice: null,
        metrics: { rr: null, pnlPct: 0.25 },
      })
    ).toBe("BE");

    expect(
      formatTradeR({
        direction: "LONG",
        entryPrice: 100,
        stopLossPrice: 96,
        initialStopLossPrice: 96,
        metrics: { rr: 2.0, pnlPct: 8.0 },
      })
    ).toBe("+2.00R");

    expect(
      formatTradeR({
        direction: "LONG",
        status: "OPEN",
        entryPrice: 100,
        stopLossPrice: null,
        initialStopLossPrice: null,
        metrics: { rr: null, pnlPct: 5.5 },
      })
    ).toBe("—");

    expect(
      formatTradeR({
        direction: "LONG",
        status: "CLOSED",
        entryPrice: 100,
        stopLossPrice: 96,
        initialStopLossPrice: 96,
        metrics: { rr: -0.12, pnlPct: -0.48 },
      })
    ).toBe("BE");

    expect(
      formatTradeR({
        direction: "LONG",
        status: "CLOSED",
        entryPrice: 100,
        stopLossPrice: null,
        initialStopLossPrice: null,
        metrics: { rr: null, pnlPct: -0.8 },
      })
    ).toBe("BE");

    expect(
      formatTradeR({
        direction: "LONG",
        status: "OPEN",
        entryPrice: 100,
        stopLossPrice: 96,
        initialStopLossPrice: 96,
        metrics: { rr: 0.12, pnlPct: 0.48 },
      })
    ).toBe("+0.12R");
  });

  it("excludes BE trades from Win Rate / Avg Win & Loss % / Streaks while preserving total PnL, drawdown, daily PnL, and Stop/ADR edge", () => {
    const win = makeTrade({
      id: "e1",
      ticker: "NVDA",
      status: "CLOSED",
      openShares: 0,
      entryPrice: 100,
      exitPrice: 112,
      totalEntryShares: 100,
      stopLossPrice: 98, // 2% stop on 4% ADR -> 50% ADR (Tight)
      initialStopLossPrice: 98,
      entryAdrPct: 4.0,
      realizedPnl: 1200,
      entryDate: new Date("2026-12-01T14:30:00Z"),
      exitDate: new Date("2026-12-05T14:30:00Z"), // 4d
    });
    const loss = makeTrade({
      id: "e2",
      ticker: "TSLA",
      status: "CLOSED",
      openShares: 0,
      entryPrice: 100,
      exitPrice: 96,
      totalEntryShares: 100,
      stopLossPrice: 96, // 4% stop on 4% ADR -> 100% ADR (Wide)
      initialStopLossPrice: 96,
      entryAdrPct: 4.0,
      realizedPnl: -400,
      entryDate: new Date("2026-12-02T14:30:00Z"),
      exitDate: new Date("2026-12-06T14:30:00Z"), // 4d
    });
    const beTrade = makeTrade({
      id: "e3",
      ticker: "NBIS",
      status: "CLOSED",
      openShares: 0,
      entryPrice: 100,
      exitPrice: 100.4,
      totalEntryShares: 100,
      stopLossPrice: 96,
      initialStopLossPrice: 96,
      entryAdrPct: 4.0,
      realizedPnl: 40, // +0.10R -> BE
      entryDate: new Date("2026-12-03T14:30:00Z"),
      exitDate: new Date("2026-12-07T14:30:00Z"),
    });

    const enriched = [win, loss, beTrade].map((t) => ({
      ...t,
      metrics: computeTradeMetrics(t, defaultSettings),
    }));

    const detailed = computeDetailedAnalytics(enriched);
    expect(detailed.winCount).toBe(1);
    expect(detailed.lossCount).toBe(1);
    expect(detailed.beCount).toBe(1);
    expect(detailed.winRate).toBeCloseTo(50, 4); // BE excluded (1 / 2 = 50%)
    expect(detailed.avgWinPct).toBeCloseTo(12, 4);
    expect(detailed.avgLossPct).toBeCloseTo(-4, 4);
    expect(detailed.avgWinR).toBeCloseTo(6, 4);
    expect(detailed.avgLossR).toBeCloseTo(-1, 4);
    expect(detailed.totalPnl).toBeCloseTo(840, 4); // Total PnL still includes all trades
    expect(detailed.maxDrawdownDollar).toBeCloseTo(-400, 4);
    expect(detailed.dailyPnl).toHaveLength(3);
    expect(detailed.stopAdrComparison.tight?.count).toBe(1);
    expect(detailed.stopAdrComparison.tight?.winRate).toBe(100);
    expect(detailed.stopAdrComparison.wide?.count).toBe(1);
    expect(detailed.stopAdrComparison.wide?.winRate).toBe(0);
  });

  it("computes Martin Luk playbook metrics: initialStopPct, median stop, last10 regime, C/F drag, entry window, day-0 stop-out, and theme edge", () => {
    // 2026-12-01 is EST (UTC-5): 14:35Z = 09:35 ET (FIRST_15M), 15:00Z = 10:00 ET (OPEN_2H), 18:00Z = 13:00 ET (MIDDAY_CLOSE)
    expect(classifyEntryWindow("2026-12-01T14:35:00Z")).toBe("FIRST_15M");
    expect(classifyEntryWindow("2026-12-01T15:00:00Z")).toBe("OPEN_2H");
    expect(classifyEntryWindow("2026-12-01T18:00:00Z")).toBe("MIDDAY_CLOSE");
    expect(classifyEntryWindow("2026-12-01T12:00:00Z")).toBe("EXTENDED");

    const t1 = makeTrade({
      id: "m1",
      ticker: "NVDA",
      status: "CLOSED",
      openShares: 0,
      entryPrice: 100,
      exitPrice: 112,
      totalEntryShares: 100,
      stopLossPrice: 99,
      initialStopLossPrice: 98.5, // 1.5% initialStopPct even after stop moved to 99
      entryAdrPct: 5.0, // 1.5% / 5.0% = 30% ADR (<= 50%)
      realizedPnl: 1200,
      theme: "Semis",
      executionGrade: "A+",
      entryDate: new Date("2026-12-01T15:00:00Z"), // 10:00 ET -> OPEN_2H
      exitDate: new Date("2026-12-05T15:00:00Z"),
    });

    const t2 = makeTrade({
      id: "m2",
      ticker: "CHOP",
      status: "CLOSED",
      openShares: 0,
      entryPrice: 100,
      exitPrice: 96,
      totalEntryShares: 100,
      stopLossPrice: 96,
      initialStopLossPrice: 96, // 4.0% initialStopPct (> 2%)
      entryAdrPct: 5.0, // 80% ADR (> 50%)
      realizedPnl: -400,
      theme: "Isolated",
      executionGrade: "C",
      entryDate: new Date("2026-12-02T14:35:00Z"), // 09:35 ET -> FIRST_15M
      exitDate: new Date("2026-12-02T15:10:00Z"), // same-day stop out (holdDays = 0)
    });

    const t3 = makeTrade({
      id: "m3",
      ticker: "PLTR",
      status: "CLOSED",
      openShares: 0,
      entryPrice: 100,
      exitPrice: 98,
      totalEntryShares: 100,
      stopLossPrice: 98,
      initialStopLossPrice: 98, // 2.0% initialStopPct (<= 2%)
      entryAdrPct: 4.0, // 50% ADR (<= 50%)
      realizedPnl: -200,
      theme: "AI / Software",
      executionGrade: "F",
      entryDate: new Date("2026-12-03T18:00:00Z"), // 13:00 ET -> MIDDAY_CLOSE
      exitDate: new Date("2026-12-04T18:00:00Z"),
    });

    const enriched = [t1, t2, t3].map((t) => ({
      ...t,
      metrics: computeTradeMetrics(t, defaultSettings),
    }));

    expect(enriched[0].metrics.initialStopPct).toBeCloseTo(1.5, 4);
    expect(enriched[1].metrics.initialStopPct).toBeCloseTo(4.0, 4);
    expect(enriched[2].metrics.initialStopPct).toBeCloseTo(2.0, 4);

    const d = computeDetailedAnalytics(enriched);
    // initial stops sorted: [1.5, 2.0, 4.0] -> median 2.0
    expect(d.medianInitialStopPct).toBeCloseTo(2.0, 4);
    expect(d.stopUnder2PctRate).toBeCloseTo((2 / 3) * 100, 3);
    expect(d.stopAdrUnder50Rate).toBeCloseTo((2 / 3) * 100, 3);

    // 50% ADR threshold puts t1 (30%) and t3 (50%) in TIGHT, t2 (80%) in WIDE
    expect(d.stopAdrComparison.tight?.count).toBe(2);
    expect(d.stopAdrComparison.wide?.count).toBe(1);

    // C/F drag
    expect(d.cGameDrag.cfCount).toBe(2);
    expect(d.cGameDrag.gradedCount).toBe(3);
    expect(d.cGameDrag.cfPnl).toBeCloseTo(-600, 4);
    expect(d.cGameDrag.cfR).toBeCloseTo(-2.0, 4);
    expect(d.cGameDrag.aGamePnl).toBeCloseTo(1200, 4);
    expect(d.cGameDrag.pnlWithoutCf).toBeCloseTo(1200, 4);

    // Day-0 stop-out rate (1 out of 3 non-BE trades)
    expect(d.dayZeroStopOutCount).toBe(1);
    expect(d.dayZeroStopOutRate).toBeCloseTo((1 / 3) * 100, 3);

    // Entry windows & theme edge
    expect(d.entryWindowBreakdown.map((r) => r.key)).toEqual([
      "FIRST_15M",
      "OPEN_2H",
      "MIDDAY_CLOSE",
    ]);
    expect(d.themeEdge.inTheme?.count).toBe(2);
    expect(d.themeEdge.inTheme?.totalPnl).toBeCloseTo(1000, 4);
    expect(d.themeEdge.isolated?.count).toBe(1);
    expect(d.themeEdge.isolated?.totalPnl).toBeCloseTo(-400, 4);

    // Last 10 CAUTION signal when >= 70% of >= 5 closed trades lose
    const sevenLosses = Array.from({ length: 7 }, (_, idx) =>
      makeTrade({
        id: `loss-${idx}`,
        ticker: `L${idx}`,
        status: "CLOSED",
        openShares: 0,
        realizedPnl: -100,
        entryDate: new Date(`2026-12-${String(idx + 1).padStart(2, "0")}T15:00:00Z`),
        exitDate: new Date(`2026-12-${String(idx + 1).padStart(2, "0")}T16:00:00Z`),
      })
    ).map((t) => ({ ...t, metrics: computeTradeMetrics(t, defaultSettings) }));
    const caution = computeDetailedAnalytics(sevenLosses).lastTenFeedback;
    expect(caution.losses).toBe(7);
    expect(caution.status).toBe("CAUTION");
  });
});
