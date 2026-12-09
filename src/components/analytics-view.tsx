"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import type { EnrichedTradeDto, PortfolioSummary } from "@/types/journal";
import {
  aggregateAnalyticsGroup,
  computeDetailedAnalytics,
  computeDirectionBreakdown,
  type AnalyticsGroupRow,
  type EquityCurvePoint,
} from "@/lib/trade-math";
import { useAppPrefs } from "./providers";
import { formatPct, formatR, getPnlColorClass } from "@/lib/format";

interface AnalyticsViewProps {
  trades: EnrichedTradeDto[];
  summary?: PortfolioSummary;
}

type StatusFilter = "ALL" | "CLOSED" | "OPEN";
type DirectionFilter = "ALL" | "LONG" | "SHORT";
type PeriodFilter = "ALL" | "7D" | "30D" | "90D" | "MONTH" | "YTD";
type ChartMode = "R_DIST" | "EQUITY_CURVE";
type StratOrGrade = "STRATEGY" | "GRADE";

function toRefIso(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

function BreakdownCard({
  title,
  headerRight,
  labelHeader,
  rows,
}: {
  title: string;
  headerRight?: React.ReactNode;
  labelHeader: string;
  rows: AnalyticsGroupRow[];
}) {
  const { t, money } = useAppPrefs();

  return (
    <section className="surface-panel rounded-2xl overflow-hidden">
      <div className="px-4 py-3 border-b hairline-border flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">{title}</span>
        {headerRight}
      </div>
      {rows.length === 0 ? (
        <p className="p-6 text-xs font-mono-num text-[var(--ink-secondary)]">
          {t.analytics.noClosedHint}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono-num">
            <thead>
              <tr className="border-b hairline-border text-[var(--ink-secondary)]">
                <th className="py-2.5 px-3 sm:px-4 font-medium">{labelHeader}</th>
                <th className="py-2.5 px-3 font-medium">{t.analytics.colTrades}</th>
                <th className="py-2.5 px-3 font-medium">{t.analytics.colWinRate}</th>
                <th className="py-2.5 px-3 font-medium">{t.analytics.colAvgSize}</th>
                <th className="py-2.5 px-3 font-medium">{t.analytics.colAvgHold}</th>
                <th className="py-2.5 px-3 font-medium">{t.analytics.colAvgR}</th>
                <th className="py-2.5 px-3 sm:px-4 font-medium text-right">
                  {t.analytics.colPnl}
                </th>
              </tr>
            </thead>
            <tbody className="row-divide">
              {rows.map((row) => (
                <tr
                  key={row.key}
                  className="hover:bg-[var(--bg-elevated)]/40 transition-colors"
                >
                  <td className="py-2.5 px-3 sm:px-4 font-sans font-medium whitespace-nowrap">
                    {row.key}
                  </td>
                  <td className="py-2.5 px-3">{row.count}</td>
                  <td className="py-2.5 px-3">{formatPct(row.winRate, 0)}</td>
                  <td className="py-2.5 px-3">{formatPct(row.avgSizePct, 1)}</td>
                  <td className="py-2.5 px-3">
                    {row.avgHoldDays != null
                      ? `${row.avgHoldDays.toFixed(1)}${t.columns.daysUnit}`
                      : "—"}
                  </td>
                  <td className="py-2.5 px-3">{formatR(row.avgR)}</td>
                  <td
                    className={`py-2.5 px-3 sm:px-4 text-right whitespace-nowrap ${getPnlColorClass(
                      row.totalPnl
                    )}`}
                  >
                    {money(row.totalPnl, true)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function EquityCurveChart({ points }: { points: EquityCurvePoint[] }) {
  const { t, money } = useAppPrefs();

  if (points.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-[var(--ink-secondary)]">
        {t.analytics.noClosedHint}
      </div>
    );
  }

  const width = 760;
  const height = 210;
  const padX = 16;
  const padY = 20;
  const values = [0, ...points.map((p) => p.cumulativePnl)];
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(1, maxVal - minVal);

  const toY = (val: number) =>
    padY + ((maxVal - val) / span) * (height - padY * 2);
  const stepX =
    points.length > 1 ? (width - padX * 2) / (points.length - 1) : 0;

  const coords = points.map((p, idx) => ({
    x: points.length === 1 ? width / 2 : padX + idx * stepX,
    y: toY(p.cumulativePnl),
    point: p,
  }));

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const zeroY = toY(0);
  const lastPnl = points[points.length - 1]?.cumulativePnl ?? 0;
  const strokeColor =
    lastPnl >= 0 ? "var(--signal-bull)" : "var(--signal-bear)";

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs font-mono-num text-[var(--ink-secondary)]">
        <span>
          {points[0]?.date} → {points[points.length - 1]?.date}
        </span>
        <span className={`font-semibold ${getPnlColorClass(lastPnl)}`}>
          {money(lastPnl, true)}
        </span>
      </div>
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-52 min-w-[360px]"
          role="img"
          aria-label={t.analytics.chartEquityCurve}
        >
          <line
            x1={padX}
            y1={zeroY}
            x2={width - padX}
            y2={zeroY}
            stroke="var(--border-hairline)"
            strokeDasharray="4 4"
            strokeWidth="1"
          />
          {coords.length > 1 && (
            <polyline
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polyline}
            />
          )}
          {coords.map((c, idx) => (
            <circle
              key={`${c.point.date}-${idx}`}
              cx={c.x}
              cy={c.y}
              r={4}
              fill={
                c.point.tradePnl >= 0
                  ? "var(--signal-bull)"
                  : "var(--signal-bear)"
              }
            >
              <title>{`${c.point.ticker} (${c.point.date}): ${money(
                c.point.tradePnl,
                true
              )} · Cum ${money(c.point.cumulativePnl, true)}`}</title>
            </circle>
          ))}
        </svg>
      </div>
    </div>
  );
}

export function AnalyticsView({ trades }: AnalyticsViewProps) {
  const { t, money } = useAppPrefs();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>("ALL");
  const [brokerFilter, setBrokerFilter] = useState<string>("ALL");
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("ALL");
  const [monthFilter, setMonthFilter] = useState<string>("ALL");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [chartMode, setChartMode] = useState<ChartMode>("EQUITY_CURVE");
  const [stratOrGrade, setStratOrGrade] = useState<StratOrGrade>("STRATEGY");

  const brokers = useMemo(
    () =>
      Array.from(new Set(trades.map((tr) => tr.broker).filter(Boolean))).sort(),
    [trades]
  );

  const months = useMemo(() => {
    const set = new Set<string>();
    for (const tr of trades) {
      const iso = toRefIso(tr.exitDate ?? tr.entryDate);
      if (iso) set.add(iso.slice(0, 7));
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [trades]);

  const hasCustomDate = Boolean(fromDate || toDate || monthFilter !== "ALL");

  const handleSelectPreset = (p: PeriodFilter) => {
    setPeriodFilter(p);
    setMonthFilter("ALL");
    setFromDate("");
    setToDate("");
  };

  const resetDateFilters = () => {
    setPeriodFilter("ALL");
    setMonthFilter("ALL");
    setFromDate("");
    setToDate("");
  };

  const filteredTrades = useMemo(() => {
    const now = new Date();
    const todayIso = now.toISOString();
    const monthPrefix = todayIso.slice(0, 7);
    const yearPrefix = todayIso.slice(0, 4);
    const cutoff7d = now.getTime() - 7 * 86400_000;
    const cutoff30d = now.getTime() - 30 * 86400_000;
    const cutoff90d = now.getTime() - 90 * 86400_000;

    return trades.filter((tr) => {
      if (statusFilter !== "ALL" && tr.status !== statusFilter) return false;
      if (directionFilter !== "ALL" && tr.direction !== directionFilter) return false;
      if (brokerFilter !== "ALL" && tr.broker !== brokerFilter) return false;

      const refIso = toRefIso(tr.exitDate ?? tr.entryDate);
      const refDateKey = refIso.slice(0, 10);
      const refMs = refIso ? new Date(refIso).getTime() : 0;

      if (monthFilter !== "ALL") {
        if (!refIso.startsWith(monthFilter)) return false;
      } else if (fromDate || toDate) {
        if (fromDate && refDateKey < fromDate) return false;
        if (toDate && refDateKey > toDate) return false;
      } else if (periodFilter !== "ALL") {
        if (periodFilter === "7D" && refMs < cutoff7d) return false;
        if (periodFilter === "30D" && refMs < cutoff30d) return false;
        if (periodFilter === "90D" && refMs < cutoff90d) return false;
        if (periodFilter === "MONTH" && !refIso.startsWith(monthPrefix)) return false;
        if (periodFilter === "YTD" && !refIso.startsWith(yearPrefix)) return false;
      }

      return true;
    });
  }, [
    trades,
    statusFilter,
    directionFilter,
    brokerFilter,
    periodFilter,
    monthFilter,
    fromDate,
    toDate,
  ]);

  const detailed = useMemo(
    () => computeDetailedAnalytics(filteredTrades),
    [filteredTrades]
  );

  const { monthlyRows, tickerRows, strategyRows, gradeRows, directionRows } =
    useMemo(() => {
      const closedOnly = statusFilter === "CLOSED";
      const monthly = aggregateAnalyticsGroup(
        filteredTrades,
        (tr) => {
          const iso = toRefIso(tr.exitDate ?? tr.entryDate);
          return [iso ? iso.slice(0, 7) : "Unknown"];
        },
        closedOnly
      ).sort((a, b) => b.key.localeCompare(a.key));

      return {
        monthlyRows: monthly,
        tickerRows: aggregateAnalyticsGroup(
          filteredTrades,
          (tr) => [tr.ticker],
          closedOnly
        ),
        strategyRows: aggregateAnalyticsGroup(
          filteredTrades,
          (tr) => [tr.entryStrategy || "Unspecified"],
          closedOnly
        ),
        gradeRows: aggregateAnalyticsGroup(
          filteredTrades,
          (tr) => [tr.executionGrade || "Ungraded"],
          closedOnly
        ),
        directionRows: computeDirectionBreakdown(filteredTrades, closedOnly),
      };
    }, [filteredTrades, statusFilter]);

  const maxBucket = Math.max(1, ...detailed.rDistribution.map((b) => b.count));

  const formatDays = (val: number | null) =>
    val != null ? `${val.toFixed(1)}${t.columns.daysUnit}` : "—";

  const totalWL = detailed.winCount + detailed.lossCount;
  const winBarPct = totalWL > 0 ? (detailed.winCount / totalWL) * 100 : 0;

  return (
    <div className="space-y-5">
      {/* Unified Filter & Date Range Toolbar */}
      <div className="surface-panel rounded-2xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-1 rounded-full surface-elevated text-xs">
              {(
                [
                  { id: "ALL", label: t.analytics.allTrades },
                  { id: "CLOSED", label: t.analytics.closedOnly },
                  { id: "OPEN", label: t.analytics.openOnly },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`px-3 py-1 rounded-full transition ${
                    statusFilter === opt.id
                      ? "surface-panel font-medium text-[var(--ink-primary)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center p-1 rounded-full surface-elevated text-xs">
              {(["ALL", "LONG", "SHORT"] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setDirectionFilter(dir)}
                  className={`px-3 py-1 rounded-full transition ${
                    directionFilter === dir
                      ? "surface-panel font-medium text-[var(--ink-primary)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {dir === "ALL" ? t.journal.all : dir}
                </button>
              ))}
            </div>

            {brokers.length > 1 && (
              <select
                value={brokerFilter}
                onChange={(e) => setBrokerFilter(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-full surface-elevated border hairline-border text-[var(--ink-primary)]"
              >
                <option value="ALL">{t.analytics.allBrokers}</option>
                {brokers.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            )}
          </div>

          <span className="text-xs font-mono-num text-[var(--ink-secondary)] px-2">
            {detailed.tradeCount} {t.analytics.tradesCount}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t hairline-border">
          <div className="flex flex-wrap items-center p-1 rounded-full surface-elevated text-xs">
            {(
              [
                { id: "ALL", label: t.analytics.periodAll },
                { id: "7D", label: t.analytics.period7d },
                { id: "30D", label: t.analytics.period30d },
                { id: "90D", label: t.analytics.period90d },
                { id: "MONTH", label: t.analytics.periodMonth },
                { id: "YTD", label: t.analytics.periodYtd },
              ] as const
            ).map((p) => {
              const active = !hasCustomDate && periodFilter === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPreset(p.id)}
                  className={`px-2.5 py-1 rounded-full transition ${
                    active
                      ? "surface-panel font-medium text-[var(--ink-primary)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <select
            value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value);
              if (e.target.value !== "ALL") {
                setFromDate("");
                setToDate("");
              }
            }}
            className="px-3 py-1.5 text-xs font-mono-num rounded-full surface-elevated border hairline-border text-[var(--ink-primary)]"
          >
            <option value="ALL">{t.analytics.allMonths}</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono-num">
            <span className="text-[var(--ink-secondary)]">{t.analytics.fromDate}</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setMonthFilter("ALL");
              }}
              className="px-2.5 py-1 rounded-full surface-elevated border hairline-border text-[var(--ink-primary)]"
            />
            <span className="text-[var(--ink-secondary)]">→</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setMonthFilter("ALL");
              }}
              className="px-2.5 py-1 rounded-full surface-elevated border hairline-border text-[var(--ink-primary)]"
            />
          </div>

          {(hasCustomDate || periodFilter !== "ALL") && (
            <button
              type="button"
              onClick={resetDateFilters}
              className="px-2.5 py-1 text-xs rounded-full surface-elevated text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition"
            >
              {t.analytics.clearDates}
            </button>
          )}
        </div>
      </div>

      {/* Hero Row: 4 Spotlight Performance Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface-panel rounded-2xl p-5">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.totalPnl}
          </div>
          <div
            className={`mt-2 text-2xl font-semibold font-mono-num ${getPnlColorClass(
              detailed.totalPnl
            )}`}
          >
            {money(detailed.totalPnl, true)}
          </div>
          <div className="mt-1.5 text-[11px] font-mono-num text-[var(--ink-secondary)]">
            {t.analytics.realizedPnl}: {money(detailed.totalRealizedPnl, true)}
          </div>
        </div>

        <div className="surface-panel rounded-2xl p-5">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.expectancy}
          </div>
          <div
            className={`mt-2 text-2xl font-semibold font-mono-num ${getPnlColorClass(
              detailed.expectancyR
            )}`}
          >
            {formatR(detailed.expectancyR)}
          </div>
          <div className="mt-1.5 text-[11px] font-mono-num text-[var(--ink-secondary)]">
            <span className="text-[var(--signal-bull)]">
              {formatR(detailed.avgWinR)}
            </span>{" "}
            /{" "}
            <span className="text-[var(--signal-bear)]">
              {formatR(detailed.avgLossR)}
            </span>
          </div>
        </div>

        <div className="surface-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
            <span>{t.analytics.winRate}</span>
            <span className="font-mono-num">
              {detailed.winCount}W · {detailed.lossCount}L
            </span>
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono-num">
            {formatPct(detailed.winRate, 1)}
          </div>
          <div className="mt-2.5 w-full h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden flex">
            {totalWL > 0 && (
              <>
                <div
                  style={{ width: `${winBarPct}%` }}
                  className="bg-[var(--signal-bull)] h-full"
                />
                <div
                  style={{ width: `${100 - winBarPct}%` }}
                  className="bg-[var(--signal-bear)] h-full"
                />
              </>
            )}
          </div>
        </div>

        <div className="surface-panel rounded-2xl p-5">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.profitFactor}
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono-num">
            {detailed.profitFactor != null ? detailed.profitFactor.toFixed(2) : "—"}
          </div>
          <div className="mt-1.5 text-[11px] font-mono-num text-[var(--ink-secondary)]">
            {t.analytics.maxStreak}:{" "}
            <span className="text-[var(--signal-bull)]">
              {detailed.maxWinStreak}W
            </span>{" "}
            /{" "}
            <span className="text-[var(--signal-bear)]">
              {detailed.maxLossStreak}L
            </span>
          </div>
        </div>
      </div>

      {/* Middle 2-Column Split: Chart + Execution & Sizing Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <section className="xl:col-span-8 surface-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">
              {chartMode === "R_DIST"
                ? t.analytics.chartRDist
                : t.analytics.chartEquityCurve}
            </h2>
            <div className="inline-flex items-center p-1 rounded-full surface-elevated text-xs">
              <button
                type="button"
                onClick={() => setChartMode("EQUITY_CURVE")}
                className={`px-3 py-1 rounded-full transition ${
                  chartMode === "EQUITY_CURVE"
                    ? "surface-panel font-medium text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {t.analytics.chartEquityCurve}
              </button>
              <button
                type="button"
                onClick={() => setChartMode("R_DIST")}
                className={`px-3 py-1 rounded-full transition ${
                  chartMode === "R_DIST"
                    ? "surface-panel font-medium text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {t.analytics.chartRDist}
              </button>
            </div>
          </div>

          {chartMode === "R_DIST" ? (
            <div className="grid grid-cols-5 gap-3 items-end h-56 pt-4">
              {detailed.rDistribution.map((b, idx) => {
                const pct = (b.count / maxBucket) * 100;
                const isLoss = b.bucket.startsWith("<") || b.bucket.startsWith("-1R");
                return (
                  <div
                    key={b.bucket}
                    className="flex flex-col items-center h-full justify-end gap-2"
                  >
                    <span className="text-xs font-mono-num text-[var(--ink-secondary)]">
                      {b.count}
                    </span>
                    <div className="w-full max-w-[68px] h-36 bg-[var(--bg-elevated)] rounded-lg flex items-end overflow-hidden">
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${b.count > 0 ? Math.max(12, pct) : 0}%` }}
                        transition={{
                          delay: idx * 0.05,
                          type: "spring",
                          stiffness: 260,
                          damping: 26,
                        }}
                        className={`w-full ${
                          isLoss
                            ? "bg-[var(--signal-bear)]"
                            : "bg-[var(--signal-bull)]"
                        }`}
                      />
                    </div>
                    <span className="text-[11px] font-mono-num text-[var(--ink-secondary)] text-center">
                      {b.bucket}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <EquityCurveChart points={detailed.equityCurve} />
          )}
        </section>

        <section className="xl:col-span-4 surface-panel rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b hairline-border text-sm font-semibold">
            {t.analytics.executionPanel}
          </div>
          <div className="row-divide flex-1 text-xs">
            <div className="px-5 py-3 flex items-center justify-between gap-2">
              <span className="text-[var(--ink-secondary)]">
                {t.analytics.avgPositionSize}
              </span>
              <span className="font-mono-num font-semibold text-right">
                {formatPct(detailed.avgPositionSizePct, 1)} ·{" "}
                {money(detailed.avgPositionValue)}
              </span>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-2">
              <span className="text-[var(--ink-secondary)]">
                {t.analytics.avgHoldDays}
              </span>
              <span className="font-mono-num font-semibold text-right">
                {formatDays(detailed.avgHoldDays)}{" "}
                <span className="font-normal text-[var(--ink-secondary)]">
                  (W {formatDays(detailed.avgWinHoldDays)} · L{" "}
                  {formatDays(detailed.avgLossHoldDays)})
                </span>
              </span>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-2">
              <span className="text-[var(--ink-secondary)]">
                {t.analytics.avgStopAdr}
              </span>
              <span className="font-mono-num font-semibold text-right">
                {formatPct(detailed.avgStopLossAdrPct, 0)}{" "}
                <span className="font-normal text-[var(--ink-secondary)]">
                  ({formatPct(detailed.avgStopDistancePct, 1)})
                </span>
              </span>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-2">
              <span className="text-[var(--ink-secondary)]">
                {t.analytics.avgRiskPct}
              </span>
              <span className="font-mono-num font-semibold text-right">
                {formatPct(detailed.avgRiskPct, 2)}{" "}
                <span className="font-normal text-[var(--ink-secondary)]">
                  (ADR {formatPct(detailed.avgAdrPct, 1)})
                </span>
              </span>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-2">
              <span className="text-[var(--ink-secondary)]">
                {t.analytics.avgWinLossDollar}
              </span>
              <span className="font-mono-num font-semibold text-right">
                <span className="text-[var(--signal-bull)]">
                  {money(detailed.avgWinDollar, true)}
                </span>{" "}
                /{" "}
                <span className="text-[var(--signal-bear)]">
                  {money(detailed.avgLossDollar, true)}
                </span>
              </span>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-2">
              <span className="text-[var(--ink-secondary)]">
                {t.analytics.largestWinLoss}
              </span>
              <span className="font-mono-num font-semibold text-right">
                <span className="text-[var(--signal-bull)]">
                  {money(detailed.largestWinDollar, true)}
                </span>{" "}
                /{" "}
                <span className="text-[var(--signal-bear)]">
                  {money(detailed.largestLossDollar, true)}
                </span>
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom 2x2 Breakdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <BreakdownCard
          title={t.analytics.monthlyBreakdown}
          labelHeader={t.analytics.colMonth}
          rows={monthlyRows}
        />
        <BreakdownCard
          title={t.analytics.tickerBreakdown}
          labelHeader={t.analytics.colTicker}
          rows={tickerRows}
        />
        <BreakdownCard
          title={
            stratOrGrade === "STRATEGY"
              ? t.analytics.strategyBreakdown
              : t.analytics.gradeBreakdown
          }
          headerRight={
            <div className="inline-flex items-center p-0.5 rounded-full surface-elevated text-[11px]">
              <button
                type="button"
                onClick={() => setStratOrGrade("STRATEGY")}
                className={`px-2.5 py-0.5 rounded-full transition ${
                  stratOrGrade === "STRATEGY"
                    ? "surface-panel font-medium text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {t.analytics.colStrategy}
              </button>
              <button
                type="button"
                onClick={() => setStratOrGrade("GRADE")}
                className={`px-2.5 py-0.5 rounded-full transition ${
                  stratOrGrade === "GRADE"
                    ? "surface-panel font-medium text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {t.analytics.colGrade}
              </button>
            </div>
          }
          labelHeader={
            stratOrGrade === "STRATEGY"
              ? t.analytics.colStrategy
              : t.analytics.colGrade
          }
          rows={stratOrGrade === "STRATEGY" ? strategyRows : gradeRows}
        />
        <BreakdownCard
          title={t.analytics.directionBreakdown}
          labelHeader={t.analytics.colDirection}
          rows={directionRows}
        />
      </div>
    </div>
  );
}
