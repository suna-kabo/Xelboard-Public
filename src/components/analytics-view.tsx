"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import type { EnrichedTradeDto, PortfolioSummary } from "@/types/journal";
import {
  aggregateAnalyticsGroup,
  computeDetailedAnalytics,
  computeDirectionBreakdown,
  computeTagBreakdown,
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
type PeriodFilter = "ALL" | "7D" | "30D" | "MONTH";
type ChartMode = "R_DIST" | "EQUITY_CURVE";

function BreakdownTable({
  title,
  labelHeader,
  rows,
}: {
  title: string;
  labelHeader: string;
  rows: AnalyticsGroupRow[];
}) {
  const { t, money } = useAppPrefs();

  return (
    <section className="surface-panel rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b hairline-border text-sm font-semibold">
        {title}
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
            <tbody className="divide-y hairline-border">
              {rows.map((row) => (
                <tr key={row.key}>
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
      <div className="h-40 flex items-center justify-center text-xs text-[var(--ink-secondary)]">
        {t.analytics.noClosedHint}
      </div>
    );
  }

  const width = 760;
  const height = 160;
  const padX = 16;
  const padY = 18;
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
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-mono-num text-[var(--ink-secondary)]">
        <span>
          {points[0]?.date} → {points[points.length - 1]?.date}
        </span>
        <span className={getPnlColorClass(lastPnl)}>
          {money(lastPnl, true)}
        </span>
      </div>
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-40 min-w-[360px]"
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
              strokeWidth="2.2"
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
              r={3.5}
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
  const [chartMode, setChartMode] = useState<ChartMode>("R_DIST");

  const brokers = useMemo(
    () =>
      Array.from(new Set(trades.map((tr) => tr.broker).filter(Boolean))).sort(),
    [trades]
  );

  const filteredTrades = useMemo(() => {
    const now = new Date();
    const monthPrefix = now.toISOString().slice(0, 7);
    const cutoff7d = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const cutoff30d = now.getTime() - 30 * 24 * 60 * 60 * 1000;

    return trades.filter((tr) => {
      if (statusFilter !== "ALL" && tr.status !== statusFilter) return false;
      if (directionFilter !== "ALL" && tr.direction !== directionFilter) return false;
      if (brokerFilter !== "ALL" && tr.broker !== brokerFilter) return false;

      if (periodFilter !== "ALL") {
        const refVal = tr.exitDate ?? tr.entryDate;
        const refDate = typeof refVal === "string" ? new Date(refVal) : refVal;
        const refMs = refDate.getTime();
        if (periodFilter === "7D" && refMs < cutoff7d) return false;
        if (periodFilter === "30D" && refMs < cutoff30d) return false;
        if (
          periodFilter === "MONTH" &&
          !refDate.toISOString().startsWith(monthPrefix)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [trades, statusFilter, directionFilter, brokerFilter, periodFilter]);

  const detailed = useMemo(
    () => computeDetailedAnalytics(filteredTrades),
    [filteredTrades]
  );

  const { strategyRows, gradeRows, directionRows, tagRows } = useMemo(() => {
    const closedOnly = statusFilter === "CLOSED";
    return {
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
      tagRows: computeTagBreakdown(filteredTrades, closedOnly),
    };
  }, [filteredTrades, statusFilter]);

  const maxBucket = Math.max(1, ...detailed.rDistribution.map((b) => b.count));

  const formatDays = (val: number | null) =>
    val != null ? `${val.toFixed(1)}${t.columns.daysUnit}` : "—";

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="surface-panel rounded-lg p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 rounded-md surface-elevated text-xs">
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
                className={`px-2.5 py-1 rounded transition ${
                  statusFilter === opt.id
                    ? "surface-panel font-medium text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center p-1 rounded-md surface-elevated text-xs">
            {(["ALL", "LONG", "SHORT"] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => setDirectionFilter(dir)}
                className={`px-2.5 py-1 rounded transition ${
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
              className="px-2.5 py-1.5 text-xs rounded-md surface-elevated border hairline-border text-[var(--ink-primary)]"
            >
              <option value="ALL">{t.analytics.allBrokers}</option>
              {brokers.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center p-1 rounded-md surface-elevated text-xs">
            {(
              [
                { id: "ALL", label: t.analytics.periodAll },
                { id: "7D", label: t.analytics.period7d },
                { id: "30D", label: t.analytics.period30d },
                { id: "MONTH", label: t.analytics.periodMonth },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriodFilter(p.id)}
                className={`px-2.5 py-1 rounded transition ${
                  periodFilter === p.id
                    ? "surface-panel font-medium text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <span className="text-xs font-mono-num text-[var(--ink-secondary)] px-2">
          {detailed.tradeCount} {t.analytics.tradesCount}
        </span>
      </div>

      {/* Row 1: Core Performance Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-px surface-panel rounded-lg overflow-hidden bg-[var(--border-hairline)]">
        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.expectancy}
          </div>
          <div
            className={`mt-1 text-lg font-semibold font-mono-num ${getPnlColorClass(
              detailed.expectancyR
            )}`}
          >
            {formatR(detailed.expectancyR)}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.winRate}
          </div>
          <div className="mt-1 text-lg font-semibold font-mono-num">
            {formatPct(detailed.winRate, 1)}
          </div>
          <div className="mt-0.5 text-[11px] font-mono-num text-[var(--ink-secondary)]">
            {detailed.winCount}W · {detailed.lossCount}L
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.profitFactor}
          </div>
          <div className="mt-1 text-lg font-semibold font-mono-num">
            {detailed.profitFactor != null ? detailed.profitFactor.toFixed(2) : "—"}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.avgWinLossR}
          </div>
          <div className="mt-1 text-sm font-semibold font-mono-num">
            <span className="text-[var(--signal-bull)]">
              {formatR(detailed.avgWinR)}
            </span>{" "}
            /{" "}
            <span className="text-[var(--signal-bear)]">
              {formatR(detailed.avgLossR)}
            </span>
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.totalPnl}
          </div>
          <div
            className={`mt-1 text-lg font-semibold font-mono-num ${getPnlColorClass(
              detailed.totalPnl
            )}`}
          >
            {money(detailed.totalPnl, true)}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.largestWinLoss}
          </div>
          <div className="mt-1 text-sm font-semibold font-mono-num">
            <span className="text-[var(--signal-bull)]">
              {money(detailed.largestWinDollar, true)}
            </span>{" "}
            /{" "}
            <span className="text-[var(--signal-bear)]">
              {money(detailed.largestLossDollar, true)}
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Sizing, Holding & Risk Discipline Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-px surface-panel rounded-lg overflow-hidden bg-[var(--border-hairline)]">
        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.avgPositionSize}
          </div>
          <div className="mt-1 text-lg font-semibold font-mono-num">
            {formatPct(detailed.avgPositionSizePct, 1)}
          </div>
          <div className="mt-0.5 text-[11px] font-mono-num text-[var(--ink-secondary)]">
            {money(detailed.avgPositionValue)}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.avgHoldDays}
          </div>
          <div className="mt-1 text-lg font-semibold font-mono-num">
            {formatDays(detailed.avgHoldDays)}
          </div>
          <div className="mt-0.5 text-[11px] font-mono-num text-[var(--ink-secondary)]">
            W {formatDays(detailed.avgWinHoldDays)} · L{" "}
            {formatDays(detailed.avgLossHoldDays)}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.avgStopAdr}
          </div>
          <div className="mt-1 text-lg font-semibold font-mono-num">
            {formatPct(detailed.avgStopLossAdrPct, 0)}
          </div>
          <div className="mt-0.5 text-[11px] font-mono-num text-[var(--ink-secondary)]">
            {t.analytics.avgStopDist}: {formatPct(detailed.avgStopDistancePct, 1)}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.avgRiskPct}
          </div>
          <div className="mt-1 text-lg font-semibold font-mono-num">
            {formatPct(detailed.avgRiskPct, 2)}
          </div>
          <div className="mt-0.5 text-[11px] font-mono-num text-[var(--ink-secondary)]">
            {t.analytics.avgAdrPct}: {formatPct(detailed.avgAdrPct, 1)}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.avgWinLossDollar}
          </div>
          <div className="mt-1 text-sm font-semibold font-mono-num">
            <span className="text-[var(--signal-bull)]">
              {money(detailed.avgWinDollar, true)}
            </span>{" "}
            /{" "}
            <span className="text-[var(--signal-bear)]">
              {money(detailed.avgLossDollar, true)}
            </span>
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.maxStreak}
          </div>
          <div className="mt-1 text-lg font-semibold font-mono-num">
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

      {/* Interactive Chart Card */}
      <section className="surface-panel rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            {chartMode === "R_DIST"
              ? t.analytics.chartRDist
              : t.analytics.chartEquityCurve}
          </h2>
          <div className="inline-flex items-center p-1 rounded-md surface-elevated text-xs">
            <button
              type="button"
              onClick={() => setChartMode("R_DIST")}
              className={`px-2.5 py-1 rounded transition ${
                chartMode === "R_DIST"
                  ? "surface-panel font-medium text-[var(--ink-primary)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {t.analytics.chartRDist}
            </button>
            <button
              type="button"
              onClick={() => setChartMode("EQUITY_CURVE")}
              className={`px-2.5 py-1 rounded transition ${
                chartMode === "EQUITY_CURVE"
                  ? "surface-panel font-medium text-[var(--ink-primary)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {t.analytics.chartEquityCurve}
            </button>
          </div>
        </div>

        {chartMode === "R_DIST" ? (
          <div className="grid grid-cols-5 gap-3 items-end h-36 pt-4">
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
                  <div className="w-full max-w-[64px] h-20 bg-[var(--bg-elevated)] rounded-sm flex items-end overflow-hidden">
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${b.count > 0 ? Math.max(14, pct) : 0}%` }}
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

      {/* Breakdown Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <BreakdownTable
          title={t.analytics.strategyBreakdown}
          labelHeader={t.analytics.colStrategy}
          rows={strategyRows}
        />
        <BreakdownTable
          title={t.analytics.gradeBreakdown}
          labelHeader={t.analytics.colGrade}
          rows={gradeRows}
        />
        <BreakdownTable
          title={t.analytics.directionBreakdown}
          labelHeader={t.analytics.colDirection}
          rows={directionRows}
        />
        <BreakdownTable
          title={t.analytics.tagBreakdown}
          labelHeader={t.analytics.colTag}
          rows={tagRows}
        />
      </div>
    </div>
  );
}
