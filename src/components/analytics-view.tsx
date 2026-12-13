"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { EnrichedTradeDto, PortfolioSummary } from "@/types/journal";
import {
  aggregateAnalyticsGroup,
  computeDetailedAnalytics,
  computeDirectionBreakdown,
  normalizeTheme,
  type AnalyticsGroupRow,
  type DailyPnlPoint,
  type EntryWindowKey,
  type EquityCurvePoint,
} from "@/lib/trade-math";
import { useAppPrefs } from "./providers";
import { LastTenStrip } from "./last-ten-strip";
import { formatPct, formatR, getPnlColorClass } from "@/lib/format";

interface AnalyticsViewProps {
  trades: EnrichedTradeDto[];
  summary?: PortfolioSummary;
}

type StatusFilter = "ALL" | "CLOSED" | "OPEN";
type DirectionFilter = "ALL" | "LONG" | "SHORT";
type PeriodFilter = "ALL" | "7D" | "30D" | "90D" | "MONTH" | "YTD";
type ChartMode = "R_DIST" | "EQUITY_CURVE";
type CurveUnit = "DOLLAR" | "R";
type StratThemeGrade = "STRATEGY" | "THEME" | "GRADE";

function toRefIso(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

function BreakdownCard({
  title,
  headerRight,
  topBanner,
  labelHeader,
  rows,
}: {
  title: string;
  headerRight?: React.ReactNode;
  topBanner?: React.ReactNode;
  labelHeader: string;
  rows: AnalyticsGroupRow[];
}) {
  const { t, money } = useAppPrefs();

  return (
    <section className="surface-panel rounded-2xl overflow-hidden h-full flex flex-col">
      <div className="h-[52px] px-4 border-b hairline-border flex items-center justify-between gap-2 shrink-0">
        <span className="text-sm font-semibold">{title}</span>
        {headerRight}
      </div>
      {topBanner}
      {rows.length === 0 ? (
        <p className="p-6 text-xs font-mono-num text-[var(--ink-secondary)]">
          {t.analytics.noClosedHint}
        </p>
      ) : (
        <div className="overflow-x-auto flex-1">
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

function EquityCurveChart({
  points,
  unit,
}: {
  points: EquityCurvePoint[];
  unit: CurveUnit;
}) {
  const { t, money } = useAppPrefs();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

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

  const getCum = (p: EquityCurvePoint) =>
    unit === "R" ? p.cumulativeR : p.cumulativePnl;
  const values = [0, ...points.map(getCum)];
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(unit === "R" ? 0.5 : 1, maxVal - minVal);

  const toY = (val: number) =>
    padY + ((maxVal - val) / span) * (height - padY * 2);
  const stepX =
    points.length > 1 ? (width - padX * 2) / (points.length - 1) : 0;

  const coords = points.map((p, idx) => ({
    x: points.length === 1 ? width / 2 : padX + idx * stepX,
    y: toY(getCum(p)),
    point: p,
  }));

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const zeroY = toY(0);
  const lastVal = getCum(points[points.length - 1]);
  const strokeColor =
    lastVal >= 0 ? "var(--signal-bull)" : "var(--signal-bear)";
  const hovered = hoverIdx != null ? coords[hoverIdx] ?? null : null;

  return (
    <div className="space-y-2.5 relative">
      <div className="flex items-center justify-between text-xs font-mono-num text-[var(--ink-secondary)] min-h-[20px]">
        <span>
          {points[0]?.date} → {points[points.length - 1]?.date}
        </span>
        {hovered ? (
          <span className="text-[var(--ink-primary)]">
            {hovered.point.ticker} ({hovered.point.date}) ·{" "}
            <span className={getPnlColorClass(hovered.point.tradePnl)}>
              {unit === "R"
                ? formatR(hovered.point.tradeR)
                : money(hovered.point.tradePnl, true)}
            </span>{" "}
            · Cum{" "}
            <span className={`font-semibold ${getPnlColorClass(getCum(hovered.point))}`}>
              {unit === "R"
                ? formatR(hovered.point.cumulativeR)
                : money(hovered.point.cumulativePnl, true)}
            </span>
          </span>
        ) : (
          <span className={`font-semibold ${getPnlColorClass(lastVal)}`}>
            {unit === "R" ? formatR(lastVal) : money(lastVal, true)}
          </span>
        )}
      </div>
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-52 min-w-[360px]"
          role="img"
          aria-label={t.analytics.chartEquityCurve}
          onMouseLeave={() => setHoverIdx(null)}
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
          {hovered && (
            <line
              x1={hovered.x}
              y1={padY / 2}
              x2={hovered.x}
              y2={height - padY / 2}
              stroke="var(--ink-secondary)"
              strokeDasharray="3 3"
              strokeWidth="1"
              opacity={0.45}
            />
          )}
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
          {coords.map((c, idx) => {
            const isHovered = hoverIdx === idx;
            return (
              <g key={`${c.point.date}-${idx}`}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isHovered ? 6 : 4}
                  fill={
                    c.point.tradePnl >= 0
                      ? "var(--signal-bull)"
                      : "var(--signal-bear)"
                  }
                  opacity={isHovered ? 1 : 0.9}
                />
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={16}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverIdx(idx)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function PnlCalendarCard({ dailyPnl }: { dailyPnl: DailyPnlPoint[] }) {
  const { t, money } = useAppPrefs();

  const monthsAvailable = useMemo(() => {
    const set = new Set(dailyPnl.map((d) => d.date.slice(0, 7)));
    return [...set].sort();
  }, [dailyPnl]);

  const defaultMonth =
    monthsAvailable[monthsAvailable.length - 1] ??
    new Date().toISOString().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);

  const activeMonth =
    monthsAvailable.length > 0 && !monthsAvailable.includes(selectedMonth)
      ? defaultMonth
      : selectedMonth;

  const dailyMap = useMemo(() => {
    const map = new Map<string, DailyPnlPoint>();
    for (const d of dailyPnl) {
      map.set(d.date, d);
    }
    return map;
  }, [dailyPnl]);

  const [yearStr, monthStr] = activeMonth.split("-");
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1;
  const firstDow = new Date(Date.UTC(year, monthIdx, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();

  const shiftMonth = (delta: number) => {
    const dt = new Date(Date.UTC(year, monthIdx + delta, 1));
    setSelectedMonth(dt.toISOString().slice(0, 7));
  };

  const weekHeaders = ["S", "M", "T", "W", "T", "F", "S"];

  return (
    <section className="surface-panel rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">{t.analytics.pnlCalendar}</span>
        <div className="inline-flex items-center gap-1 font-mono-num text-xs">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="p-1 rounded-md surface-elevated hover:opacity-80 transition"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="px-2 font-medium">{activeMonth}</span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="p-1 rounded-md surface-elevated hover:opacity-80 transition"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-mono-num text-[var(--ink-secondary)]">
        {weekHeaders.map((w, i) => (
          <div key={`${w}-${i}`} className="py-1">
            {w}
          </div>
        ))}
        {Array.from({ length: firstDow }).map((_, i) => (
          <div key={`empty-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }).map((_, idx) => {
          const day = idx + 1;
          const dateKey = `${activeMonth}-${String(day).padStart(2, "0")}`;
          const entry = dailyMap.get(dateKey);
          const bgClass = !entry
            ? "bg-[var(--bg-elevated)]/60 text-[var(--ink-secondary)]"
            : entry.pnl > 0
            ? "bg-[var(--signal-bull)]/15 border border-[var(--signal-bull)]/40 text-[var(--signal-bull)]"
            : entry.pnl < 0
            ? "bg-[var(--signal-bear)]/15 border border-[var(--signal-bear)]/40 text-[var(--signal-bear)]"
            : "bg-[var(--bg-elevated)] text-[var(--ink-primary)]";

          return (
            <div
              key={dateKey}
              title={
                entry
                  ? `${dateKey}: ${money(entry.pnl, true)} (${entry.count})`
                  : dateKey
              }
              className={`rounded-lg py-1.5 px-1 min-h-[42px] flex flex-col items-center justify-center transition ${bgClass}`}
            >
              <span className="text-[10px] opacity-75">{day}</span>
              {entry && (
                <span className="text-[10px] font-semibold leading-tight truncate max-w-full">
                  {entry.pnl >= 0 ? "+" : "-"}
                  {Math.abs(Math.round(entry.pnl))}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function AnalyticsView({ trades }: AnalyticsViewProps) {
  const { t, money } = useAppPrefs();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>("ALL");
  const [brokerFilter, setBrokerFilter] = useState<string>("ALL");
  const [strategyFilter, setStrategyFilter] = useState<string>("ALL");
  const [themeFilter, setThemeFilter] = useState<string>("ALL");
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("ALL");
  const [monthFilter, setMonthFilter] = useState<string>("ALL");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [chartMode, setChartMode] = useState<ChartMode>("EQUITY_CURVE");
  const [curveUnit, setCurveUnit] = useState<CurveUnit>("DOLLAR");
  const [stratOrGrade, setStratOrGrade] = useState<StratThemeGrade>("STRATEGY");

  const brokers = useMemo(
    () =>
      Array.from(new Set(trades.map((tr) => tr.broker).filter(Boolean))).sort(),
    [trades]
  );

  const strategies = useMemo(
    () =>
      Array.from(
        new Set(trades.map((tr) => tr.entryStrategy || "Unspecified"))
      ).sort(),
    [trades]
  );

  const themes = useMemo(
    () =>
      Array.from(new Set(trades.map((tr) => normalizeTheme(tr.theme)))).sort(),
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
      if (
        strategyFilter !== "ALL" &&
        (tr.entryStrategy || "Unspecified") !== strategyFilter
      ) {
        return false;
      }
      if (themeFilter !== "ALL" && normalizeTheme(tr.theme) !== themeFilter) {
        return false;
      }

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
    strategyFilter,
    themeFilter,
    periodFilter,
    monthFilter,
    fromDate,
    toDate,
  ]);

  const detailed = useMemo(
    () => computeDetailedAnalytics(filteredTrades),
    [filteredTrades]
  );

  const { monthlyRows, strategyRows, gradeRows, directionRows } = useMemo(() => {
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

            {strategies.length > 0 && (
              <select
                value={strategyFilter}
                onChange={(e) => setStrategyFilter(e.target.value)}
                aria-label={t.analytics.allStrategies}
                className="px-3 py-1.5 text-xs rounded-full surface-elevated border hairline-border text-[var(--ink-primary)]"
              >
                <option value="ALL">{t.analytics.allStrategies}</option>
                {strategies.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}

            {themes.length > 0 && (
              <select
                value={themeFilter}
                onChange={(e) => setThemeFilter(e.target.value)}
                aria-label={t.analytics.allThemes}
                className="px-3 py-1.5 text-xs rounded-full surface-elevated border hairline-border text-[var(--ink-primary)]"
              >
                <option value="ALL">{t.analytics.allThemes}</option>
                {themes.map((th) => (
                  <option key={th} value={th}>
                    {th}
                  </option>
                ))}
              </select>
            )}

            {brokers.length > 1 && (
              <select
                value={brokerFilter}
                onChange={(e) => setBrokerFilter(e.target.value)}
                aria-label={t.analytics.allBrokers}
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

          {(hasCustomDate ||
            periodFilter !== "ALL" ||
            strategyFilter !== "ALL" ||
            themeFilter !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                resetDateFilters();
                setStrategyFilter("ALL");
                setThemeFilter("ALL");
              }}
              className="px-2.5 py-1 text-xs rounded-full surface-elevated text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition"
            >
              {t.analytics.clearDates}
            </button>
          )}
        </div>
      </div>

      <LastTenStrip feedback={detailed.lastTenFeedback} />

      {/* Row 1: 4 Hero Spotlight Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface-panel rounded-2xl p-5">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.totalPnl}
          </div>
          <div
            className={`mt-2 text-lg sm:text-2xl font-semibold font-mono-num truncate ${getPnlColorClass(
              detailed.totalPnl
            )}`}
          >
            {money(detailed.totalPnl, true)}
          </div>
          <div className="mt-1.5 text-[11px] font-mono-num text-[var(--ink-secondary)]">
            {t.analytics.maxDrawdown}:{" "}
            <span className="text-[var(--signal-bear)]">
              {detailed.maxDrawdownDollar < 0
                ? money(detailed.maxDrawdownDollar)
                : "$0.00"}
            </span>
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
              {detailed.winCount}W
              {detailed.beCount > 0 ? ` · ${detailed.beCount}${t.analytics.beUnit}` : ""}
              {` · ${detailed.lossCount}L`}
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
            {t.analytics.realizedPnl}: {money(detailed.totalRealizedPnl, true)}
          </div>
        </div>
      </div>

      {/* Row 2: Interactive Chart + Winners vs Losers Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <section className="xl:col-span-8 surface-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">
              {chartMode === "R_DIST"
                ? t.analytics.chartRDist
                : t.analytics.chartEquityCurve}
            </h2>
            <div className="flex items-center gap-2">
              {chartMode === "EQUITY_CURVE" && (
                <div className="inline-flex items-center p-0.5 rounded-full surface-elevated text-[11px] font-mono-num">
                  <button
                    type="button"
                    onClick={() => setCurveUnit("DOLLAR")}
                    className={`px-2.5 py-0.5 rounded-full transition ${
                      curveUnit === "DOLLAR"
                        ? "surface-panel font-medium text-[var(--ink-primary)]"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {t.analytics.curveDollar}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurveUnit("R")}
                    className={`px-2.5 py-0.5 rounded-full transition ${
                      curveUnit === "R"
                        ? "surface-panel font-medium text-[var(--ink-primary)]"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {t.analytics.curveR}
                  </button>
                </div>
              )}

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
            <EquityCurveChart points={detailed.equityCurve} unit={curveUnit} />
          )}
        </section>

        {/* Right: Winners vs Losers Side-by-Side Card */}
        <section className="xl:col-span-4 surface-panel rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b hairline-border flex items-center justify-between">
            <span className="text-sm font-semibold">{t.analytics.winnersVsLosers}</span>
            <div className="flex items-center gap-3 text-[11px] font-mono-num">
              <span className="text-[var(--signal-bull)] font-medium">
                {t.analytics.winners}
              </span>
              <span className="text-[var(--signal-bear)] font-medium">
                {t.analytics.losers}
              </span>
            </div>
          </div>

          <div className="row-divide flex-1 text-xs">
            <div className="px-5 py-3 flex items-center justify-between gap-2">
              <span className="text-[var(--ink-secondary)]">
                {t.analytics.avgMovePct}
              </span>
              <span className="font-mono-num font-semibold text-right">
                <span className="text-[var(--signal-bull)]">
                  {formatPct(detailed.avgWinPct, 1, true)}
                </span>{" "}
                /{" "}
                <span className="text-[var(--signal-bear)]">
                  {formatPct(detailed.avgLossPct, 1)}
                </span>
              </span>
            </div>

            <div className="px-5 py-3 flex items-center justify-between gap-2">
              <span className="text-[var(--ink-secondary)]">
                {t.analytics.avgWinLossR}
              </span>
              <span className="font-mono-num font-semibold text-right">
                <span className="text-[var(--signal-bull)]">
                  {formatR(detailed.avgWinR)}
                </span>{" "}
                /{" "}
                <span className="text-[var(--signal-bear)]">
                  {formatR(detailed.avgLossR)}
                </span>
              </span>
            </div>

            <div className="px-5 py-3 flex items-center justify-between gap-2">
              <span className="text-[var(--ink-secondary)]">
                {t.analytics.winLossHold}
              </span>
              <span className="font-mono-num font-semibold text-right">
                <span className="text-[var(--signal-bull)]">
                  {formatDays(detailed.avgWinHoldDays)}
                </span>{" "}
                /{" "}
                <span className="text-[var(--signal-bear)]">
                  {formatDays(detailed.avgLossHoldDays)}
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

            <div className="px-5 py-3 flex items-center justify-between gap-2">
              <span className="text-[var(--ink-secondary)]">
                {t.analytics.maxStreak}
              </span>
              <span className="font-mono-num font-semibold text-right">
                <span className="text-[var(--signal-bull)]">
                  {detailed.maxWinStreak}W
                </span>{" "}
                /{" "}
                <span className="text-[var(--signal-bear)]">
                  {detailed.maxLossStreak}L
                </span>
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: 4-Card Execution & Sizing Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface-panel rounded-2xl p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.avgPositionSize}
          </div>
          <div className="mt-1.5 text-lg font-semibold font-mono-num">
            {formatPct(detailed.avgPositionSizePct, 1)} ·{" "}
            {money(detailed.avgPositionValue)}
          </div>
        </div>
        <div className="surface-panel rounded-2xl p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.avgHoldDays}
          </div>
          <div className="mt-1.5 text-lg font-semibold font-mono-num">
            {formatDays(detailed.avgHoldDays)}
          </div>
        </div>
        <div className="surface-panel rounded-2xl p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.medianStopPct}
          </div>
          <div className="mt-1.5 text-lg font-semibold font-mono-num">
            {formatPct(detailed.medianInitialStopPct, 2)}
          </div>
          <div className="mt-1 text-[11px] font-mono-num text-[var(--ink-secondary)]">
            {t.analytics.stopUnder2}: {formatPct(detailed.stopUnder2PctRate, 0)} ·{" "}
            {t.analytics.adrUnder50}: {formatPct(detailed.stopAdrUnder50Rate, 0)}
          </div>
        </div>
        <div className="surface-panel rounded-2xl p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.avgRiskPct}
          </div>
          <div className="mt-1.5 text-lg font-semibold font-mono-num">
            {formatPct(detailed.avgRiskPct, 2)}
          </div>
          <div className="mt-1 text-[11px] font-mono-num text-[var(--ink-secondary)]">
            ADR {formatPct(detailed.avgAdrPct, 1)} · {t.analytics.dayZeroStop}{" "}
            {formatPct(detailed.dayZeroStopOutRate, 0)}
          </div>
        </div>
      </div>

      {/* Row 4: P&L Calendar Heatmap + Stop/ADR Edge Insight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7">
          <PnlCalendarCard dailyPnl={detailed.dailyPnl} />
        </div>

        <section className="lg:col-span-5 surface-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">{t.analytics.stopAdrEdge}</span>
            <span className="text-[11px] font-mono-num text-[var(--ink-secondary)]">
              ≤ 50% vs &gt; 50%
            </span>
          </div>

          <div className="space-y-3">
            {[
              {
                label: t.analytics.tightStop,
                row: detailed.stopAdrComparison.tight,
              },
              {
                label: t.analytics.wideStop,
                row: detailed.stopAdrComparison.wide,
              },
            ].map((bucket) => (
              <div
                key={bucket.label}
                className="rounded-xl surface-elevated p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--ink-primary)]">
                    {bucket.label}
                  </span>
                  <span className="font-mono-num text-[var(--ink-secondary)]">
                    {bucket.row?.count ?? 0} {t.analytics.tradesCount}
                  </span>
                </div>
                {bucket.row ? (
                  <div className="grid grid-cols-3 gap-2 font-mono-num text-xs pt-1">
                    <div>
                      <span className="text-[10px] text-[var(--ink-secondary)] block">
                        {t.analytics.colWinRate}
                      </span>
                      <span className="font-semibold">
                        {formatPct(bucket.row.winRate, 0)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--ink-secondary)] block">
                        {t.analytics.colAvgR}
                      </span>
                      <span className={`font-semibold ${getPnlColorClass(bucket.row.avgR)}`}>
                        {formatR(bucket.row.avgR)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-[var(--ink-secondary)] block">
                        {t.analytics.colPnl}
                      </span>
                      <span
                        className={`font-semibold ${getPnlColorClass(
                          bucket.row.totalPnl
                        )}`}
                      >
                        {money(bucket.row.totalPnl, true)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs font-mono-num text-[var(--ink-secondary)]">
                    —
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Row 4.5: C/F-Game Drag + Entry Window (ET) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="surface-panel rounded-2xl overflow-hidden h-full flex flex-col">
          <div className="h-[52px] px-4 border-b hairline-border flex items-center justify-between gap-2 shrink-0">
            <span className="text-sm font-semibold">{t.analytics.cGameDrag}</span>
            <span className="text-[11px] font-mono-num text-[var(--ink-secondary)]">
              {detailed.cGameDrag.cfCount} / {detailed.cGameDrag.gradedCount} (
              {formatPct(detailed.cGameDrag.cfPctOfGraded, 0)})
            </span>
          </div>
          {detailed.cGameDrag.gradedCount === 0 ? (
            <p className="p-6 text-xs text-[var(--ink-secondary)]">
              {t.analytics.noCfHint}
            </p>
          ) : (
            <div className="row-divide flex-1 text-xs">
              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <span className="text-[var(--ink-secondary)]">
                  {t.analytics.cfTrades}
                </span>
                <span className="font-mono-num font-semibold">
                  {detailed.cGameDrag.cfCount} (
                  {formatPct(detailed.cGameDrag.cfPctOfGraded, 1)})
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <span className="text-[var(--ink-secondary)]">
                  {t.analytics.cfCost}
                </span>
                <span
                  className={`font-mono-num font-semibold ${getPnlColorClass(
                    detailed.cGameDrag.cfPnl
                  )}`}
                >
                  {money(detailed.cGameDrag.cfPnl, true)}
                  {detailed.cGameDrag.cfR != null
                    ? ` (${formatR(detailed.cGameDrag.cfR)})`
                    : ""}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <span className="text-[var(--ink-secondary)]">
                  {t.analytics.aGamePnl}
                </span>
                <span
                  className={`font-mono-num font-semibold ${getPnlColorClass(
                    detailed.cGameDrag.aGamePnl
                  )}`}
                >
                  {money(detailed.cGameDrag.aGamePnl, true)}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-2 bg-[var(--bg-elevated)]/40">
                <span className="font-medium text-[var(--ink-primary)]">
                  {t.analytics.withoutCf}
                </span>
                <span
                  className={`font-mono-num font-semibold ${getPnlColorClass(
                    detailed.cGameDrag.pnlWithoutCf
                  )}`}
                >
                  {money(detailed.cGameDrag.pnlWithoutCf, true)}
                </span>
              </div>
            </div>
          )}
        </section>

        <BreakdownCard
          title={t.analytics.entryWindow}
          headerRight={
            <span className="text-[11px] font-mono-num text-[var(--ink-secondary)]">
              {t.analytics.dayZeroStop}:{" "}
              {formatPct(detailed.dayZeroStopOutRate, 0)} (
              {detailed.dayZeroStopOutCount})
            </span>
          }
          labelHeader={t.analytics.entryWindow}
          rows={detailed.entryWindowBreakdown.map((row) => {
            const labelMap: Record<EntryWindowKey, string> = {
              FIRST_15M: t.analytics.windowFirst15m,
              OPEN_2H: t.analytics.windowOpen2h,
              MIDDAY_CLOSE: t.analytics.windowMidday,
              EXTENDED: t.analytics.windowExtended,
            };
            return {
              ...row,
              key: labelMap[row.key as EntryWindowKey] ?? row.key,
            };
          })}
        />
      </div>

      {/* Row 5: Full-Width Monthly Breakdown + 2-Column Strategy/Theme/Grade & Direction */}
      <BreakdownCard
        title={t.analytics.monthlyBreakdown}
        labelHeader={t.analytics.colMonth}
        rows={monthlyRows}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <BreakdownCard
          title={
            stratOrGrade === "STRATEGY"
              ? t.analytics.strategyBreakdown
              : stratOrGrade === "THEME"
              ? t.analytics.themeBreakdown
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
                onClick={() => setStratOrGrade("THEME")}
                className={`px-2.5 py-0.5 rounded-full transition ${
                  stratOrGrade === "THEME"
                    ? "surface-panel font-medium text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {t.analytics.colTheme}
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
          topBanner={
            stratOrGrade === "THEME" ? (
              <div className="px-4 py-2.5 border-b hairline-border grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-[var(--bg-elevated)]/30">
                {[
                  {
                    label: t.analytics.inTheme,
                    row: detailed.themeEdge.inTheme,
                  },
                  {
                    label: t.analytics.isolated,
                    row: detailed.themeEdge.isolated,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-lg surface-elevated px-3 py-2 flex items-center justify-between gap-2 font-mono-num"
                  >
                    <span className="font-sans text-[11px] text-[var(--ink-secondary)] truncate">
                      {item.label}
                    </span>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap ${getPnlColorClass(
                        item.row?.totalPnl ?? null
                      )}`}
                    >
                      {item.row
                        ? `${formatR(item.row.avgR)} · ${money(
                            item.row.totalPnl,
                            true
                          )}`
                        : "—"}
                    </span>
                  </div>
                ))}
              </div>
            ) : undefined
          }
          labelHeader={
            stratOrGrade === "STRATEGY"
              ? t.analytics.colStrategy
              : stratOrGrade === "THEME"
              ? t.analytics.colTheme
              : t.analytics.colGrade
          }
          rows={
            stratOrGrade === "STRATEGY"
              ? strategyRows
              : stratOrGrade === "THEME"
              ? detailed.themeBreakdown
              : gradeRows
          }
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
