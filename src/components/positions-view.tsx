"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowDown, ArrowUp, ArrowUpDown, Plus, RefreshCw } from "lucide-react";
import type { EnrichedTradeDto, PortfolioSummary, SettingsRow } from "@/types/journal";
import { computeDetailedAnalytics } from "@/lib/trade-math";
import { useAppPrefs } from "./providers";
import { DirectionBadge, ExitStatusBadge } from "./status-badge";
import { LastTenStrip } from "./last-ten-strip";
import {
  formatDateShort,
  formatPct,
  formatPrice,
  formatTradeR,
  getPnlColorClass,
} from "@/lib/format";

const ALLOCATION_COLORS = [
  "bg-emerald-500",
  "bg-sky-500",
  "bg-amber-500",
  "bg-teal-500",
  "bg-rose-500",
  "bg-cyan-500",
];

type RealizedRange = "1D" | "1M" | "ALL";
type PosSortKey = "ticker" | "pnl" | "size" | "status";

interface PositionsViewProps {
  trades: EnrichedTradeDto[];
  summary: PortfolioSummary;
  settings: SettingsRow;
  onSelectTrade: (trade: EnrichedTradeDto) => void;
  onOpenNewTrade: () => void;
  onGoJournal?: () => void;
  onRefreshTrade: (tradeId: string) => Promise<void>;
  refreshingId: string | null;
}

export function PositionsView({
  trades,
  summary,
  settings,
  onSelectTrade,
  onOpenNewTrade,
  onGoJournal,
  onRefreshTrade,
  refreshingId,
}: PositionsViewProps) {
  const { t, money } = useAppPrefs();
  const [realizedRange, setRealizedRange] = useState<RealizedRange>("ALL");
  const [sortKey, setSortKey] = useState<PosSortKey | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const openTrades = useMemo(() => {
    const base = trades.filter((tr) => tr.status === "OPEN");
    if (!sortKey) return base;
    return [...base].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "ticker") {
        cmp = a.ticker.localeCompare(b.ticker);
      } else if (sortKey === "pnl") {
        cmp = (a.metrics.pnlDollar ?? -999999) - (b.metrics.pnlDollar ?? -999999);
      } else if (sortKey === "size") {
        cmp = (a.metrics.positionSizePct ?? -1) - (b.metrics.positionSizePct ?? -1);
      } else if (sortKey === "status") {
        cmp = a.metrics.exitStatus.localeCompare(b.metrics.exitStatus);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [trades, sortKey, sortDir]);

  const handleSort = (key: PosSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir(key === "ticker" ? "asc" : "desc");
    }
  };

  const SortIcon = ({ col }: { col: PosSortKey }) => {
    if (sortKey !== col) return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    return sortDir === "asc" ? (
      <ArrowUp className="w-3 h-3 text-[var(--ink-primary)]" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[var(--ink-primary)]" />
    );
  };

  const openPnlPctOfEquity =
    settings.accountEquity > 0
      ? (summary.totalUnrealizedPnl / settings.accountEquity) * 100
      : null;

  const { realizedValue, realizedCount } = useMemo(() => {
    const now = new Date();
    const todayKey = now.toISOString().slice(0, 10);
    const monthPrefix = todayKey.slice(0, 7);

    const closed = trades.filter((tr) => tr.status === "CLOSED");
    const matching = closed.filter((tr) => {
      if (realizedRange === "ALL") return true;
      const d = formatDateShort(tr.exitDate ?? tr.entryDate);
      if (realizedRange === "1D") return d === todayKey;
      return d.startsWith(monthPrefix);
    });

    return {
      realizedValue: matching.reduce((sum, tr) => sum + tr.realizedPnl, 0),
      realizedCount: matching.length,
    };
  }, [trades, realizedRange]);

  const investedDollar = openTrades.reduce(
    (sum, tr) => sum + (tr.metrics.positionValue ?? 0),
    0
  );
  const investedPct =
    settings.accountEquity > 0
      ? (investedDollar / settings.accountEquity) * 100
      : null;
  const cashPct =
    investedPct != null ? Math.max(0, 100 - investedPct) : null;

  const allocationSegments = openTrades
    .filter((tr) => (tr.metrics.positionSizePct ?? 0) > 0)
    .map((tr, i) => ({
      id: tr.id,
      ticker: tr.ticker,
      pct: tr.metrics.positionSizePct ?? 0,
      color: ALLOCATION_COLORS[i % ALLOCATION_COLORS.length],
    }));

  const lastTenFeedback = useMemo(
    () =>
      computeDetailedAnalytics(trades.filter((tr) => tr.status === "CLOSED"))
        .lastTenFeedback,
    [trades]
  );

  return (
    <div className="space-y-5">
      {/* Portfolio Main Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="surface-panel rounded-2xl p-4 flex flex-col">
          <div className="h-6 flex items-center text-xs text-[var(--ink-secondary)]">
            {t.summary.accountValue}
          </div>
          <div className="mt-1.5 text-xl font-semibold font-mono-num">
            {money(settings.accountEquity)}
          </div>
          <div className="mt-1.5 min-h-[16px]" aria-hidden="true" />
        </div>

        <div className="surface-panel rounded-2xl p-4 flex flex-col">
          <div className="h-6 flex items-center text-xs text-[var(--ink-secondary)]">
            {t.summary.openUnrealizedPnl}
          </div>
          <div
            className={`mt-1.5 text-xl font-semibold font-mono-num ${getPnlColorClass(
              summary.totalUnrealizedPnl
            )}`}
          >
            {money(summary.totalUnrealizedPnl, true)}
          </div>
          <div className="mt-1.5 min-h-[16px] text-[11px] font-mono-num text-[var(--ink-secondary)]">
            {openTrades.length} {t.summary.openPositionsUnit}
            {openPnlPctOfEquity != null
              ? ` · ${formatPct(openPnlPctOfEquity, 2, true)}`
              : ""}
          </div>
        </div>

        <div className="surface-panel rounded-2xl p-4 flex flex-col">
          <div className="h-6 flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--ink-secondary)] truncate">
              {t.summary.closedRealizedPnl}
            </span>
            <div className="inline-flex items-center p-0.5 rounded-full surface-elevated text-[10px] font-mono-num shrink-0">
              {(
                [
                  { id: "1D", label: t.summary.range1d },
                  { id: "1M", label: t.summary.range1m },
                  { id: "ALL", label: t.summary.rangeAll },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRealizedRange(opt.id)}
                  className={`px-2 py-0.5 rounded-full transition ${
                    realizedRange === opt.id
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] font-semibold shadow-2xs"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div
            className={`mt-1.5 text-xl font-semibold font-mono-num ${getPnlColorClass(
              realizedValue
            )}`}
          >
            {money(realizedValue, true)}
          </div>
          <div className="mt-1.5 min-h-[16px] text-[11px] font-mono-num text-[var(--ink-secondary)]">
            {realizedCount} {t.summary.closedTradesUnit}
          </div>
        </div>

        <div className="surface-panel rounded-2xl p-4 flex flex-col">
          <div className="h-6 flex items-center text-xs text-[var(--ink-secondary)]">
            {t.summary.totalOpenHeat}
          </div>
          <div className="mt-1.5 text-xl font-semibold font-mono-num">
            {formatPct(summary.totalOpenHeatPct, 2)}
          </div>
          <div className="mt-1.5 min-h-[16px]" aria-hidden="true" />
        </div>

        <div className="surface-panel rounded-2xl p-4 flex flex-col col-span-2 md:col-span-1">
          <div className="h-6 flex items-center text-xs text-[var(--ink-secondary)]">
            {t.summary.investedCash}
          </div>
          <div className="mt-1.5 text-xl font-semibold font-mono-num">
            {investedPct != null && cashPct != null
              ? `${investedPct.toFixed(1)}% / ${cashPct.toFixed(1)}%`
              : "—"}
          </div>
          <div className="mt-1.5 min-h-[16px]" aria-hidden="true" />
        </div>
      </div>

      {/* Portfolio Allocation Bar */}
      {(allocationSegments.length > 0 || cashPct != null) && (
        <div className="surface-panel rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--ink-secondary)]">
              {t.summary.allocation}
            </span>
            <span className="font-mono-num text-[var(--ink-secondary)]">
              {money(investedDollar)} / {money(settings.accountEquity)}
            </span>
          </div>

          <div className="w-full h-3 rounded-full bg-[var(--bg-elevated)] overflow-hidden flex">
            {allocationSegments.map((seg) => (
              <div
                key={seg.id}
                style={{ width: `${Math.min(100, seg.pct)}%` }}
                className={`${seg.color} h-full border-r border-[var(--bg-surface)]`}
                title={`${seg.ticker}: ${seg.pct.toFixed(1)}%`}
              />
            ))}
            {cashPct != null && cashPct > 0 && (
              <div
                style={{
                  width: `${Math.min(100, cashPct)}%`,
                  backgroundColor: "var(--cash-bar)",
                }}
                className="h-full"
                title={`${t.summary.cash}: ${cashPct.toFixed(1)}%`}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3.5 text-xs font-mono-num">
            {allocationSegments.map((seg) => (
              <div key={seg.id} className="flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${seg.color}`} />
                <span className="font-semibold">{seg.ticker}</span>
                <span className="text-[var(--ink-secondary)]">
                  {seg.pct.toFixed(1)}%
                </span>
              </div>
            ))}
            {cashPct != null && (
              <div className="flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: "var(--cash-bar)" }}
                />
                <span className="font-medium">{t.summary.cash}</span>
                <span className="text-[var(--ink-secondary)]">
                  {cashPct.toFixed(1)}%
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      <LastTenStrip feedback={lastTenFeedback} />

      {openTrades.length === 0 ? (
        trades.length > 0 ? (
          <div className="surface-panel rounded-2xl p-10 text-center space-y-3">
            <p className="text-base font-medium text-[var(--ink-primary)]">
              {t.summary.fullCashTitle}
            </p>
            <p className="text-xs text-[var(--ink-secondary)] max-w-md mx-auto">
              {t.summary.fullCashHint}
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              {onGoJournal && (
                <button
                  type="button"
                  onClick={onGoJournal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full surface-elevated border hairline-border text-[var(--ink-primary)] hover:opacity-85 active:scale-[0.98] transition"
                >
                  <span>{t.summary.viewJournal}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenNewTrade}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.actions.logTrade}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="surface-panel rounded-2xl p-10 text-center space-y-3">
            <p className="text-sm text-[var(--ink-secondary)]">{t.journal.empty}</p>
            <button
              type="button"
              onClick={onOpenNewTrade}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.actions.logTrade}</span>
            </button>
          </div>
        )
      ) : (
        <>
          <div className="hidden md:block surface-panel rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b hairline-border text-xs text-[var(--ink-secondary)] bg-[var(--bg-elevated)]/50">
                  <th className="py-3.5 px-4 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("ticker")}
                      className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] transition"
                    >
                      <span>{t.columns.tickerStrategy}</span>
                      <SortIcon col="ticker" />
                    </button>
                  </th>
                  <th className="py-3.5 px-4 font-medium">{t.columns.levels}</th>
                  <th className="py-3.5 px-4 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("pnl")}
                      className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] transition"
                    >
                      <span>{t.columns.pnlRr}</span>
                      <SortIcon col="pnl" />
                    </button>
                  </th>
                  <th className="py-3.5 px-4 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("size")}
                      className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] transition"
                    >
                      <span>{t.columns.sizeRiskHold}</span>
                      <SortIcon col="size" />
                    </button>
                  </th>
                  <th className="py-3.5 px-4 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => handleSort("status")}
                      className="inline-flex items-center gap-1 ml-auto hover:text-[var(--ink-primary)] transition"
                    >
                      <span>{t.columns.exitStatus}</span>
                      <SortIcon col="status" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="row-divide">
                {openTrades.map((trade, idx) => {
                  const pnlColor = getPnlColorClass(trade.metrics.pnlDollar);

                  return (
                    <motion.tr
                      key={trade.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        delay: idx * 0.03,
                        type: "spring",
                        stiffness: 380,
                        damping: 30,
                      }}
                      onClick={() => onSelectTrade(trade)}
                      className="cursor-pointer hover:bg-[var(--bg-elevated)]/50 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold font-mono-num">
                            {trade.ticker}
                          </span>
                          <DirectionBadge direction={trade.direction} />
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--ink-secondary)]">
                            {trade.broker}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-[var(--ink-secondary)] flex items-center gap-1.5">
                          <span>{trade.entryStrategy}</span>
                          {trade.theme && (
                            <span className="px-1.5 py-0.2 rounded bg-[var(--bg-elevated)] text-[10px]">
                              {trade.theme}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono-num text-xs">
                        <div className="flex items-center gap-1.5 text-sm">
                          <span>{formatPrice(trade.entryPrice)}</span>
                          <span className="text-[var(--ink-secondary)]">→</span>
                          <span className="font-semibold">
                            {formatPrice(trade.currentPrice)}
                          </span>
                          <button
                            type="button"
                            aria-label={`Refresh ${trade.ticker}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onRefreshTrade(trade.id);
                            }}
                            className="p-1 rounded-full hover:bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition"
                          >
                            <RefreshCw
                              className={`w-3 h-3 ${
                                refreshingId === trade.id ? "animate-spin" : ""
                              }`}
                            />
                          </button>
                        </div>
                        <div className="mt-1 text-[var(--ink-secondary)]">
                          Stop {formatPrice(trade.stopLossPrice)}
                          {trade.initialStopLossPrice != null &&
                            trade.stopLossPrice != null &&
                            Math.abs(trade.initialStopLossPrice - trade.stopLossPrice) >
                              0.001 && (
                              <span>
                                {" "}· {t.columns.origStop}{" "}
                                {formatPrice(trade.initialStopLossPrice)}
                              </span>
                            )}{" "}
                          · SL {formatPct(trade.metrics.initialStopPct, 1)} · Stop ADR{" "}
                          {formatPct(trade.metrics.stopLossAdrPct, 0)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono-num">
                        <div className={`text-sm font-semibold ${pnlColor}`}>
                          {formatTradeR(trade)}
                        </div>
                        <div className={`mt-1 text-xs ${pnlColor}`}>
                          {money(trade.metrics.pnlDollar, true)} (
                          {formatPct(trade.metrics.pnlPct, 2, true)})
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono-num text-xs">
                        <div className="text-sm font-medium">
                          {formatPct(trade.metrics.positionSizePct, 1)} ·{" "}
                          {money(trade.metrics.positionValue)} ·{" "}
                          {trade.openShares} {t.columns.sharesUnit}
                        </div>
                        <div className="mt-1 text-[var(--ink-secondary)]">
                          Risk {formatPct(trade.metrics.openRiskPct, 2)} ·{" "}
                          {trade.metrics.holdDays}
                          {t.columns.daysUnit} · ADR{" "}
                          {formatPct(trade.currentAdrPct, 1)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex flex-col items-end gap-1">
                          <ExitStatusBadge status={trade.metrics.exitStatus} />
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden row-divide surface-panel rounded-2xl overflow-hidden">
            {openTrades.map((trade) => {
              const pnlColor = getPnlColorClass(trade.metrics.pnlDollar);
              return (
                <button
                  key={trade.id}
                  type="button"
                  onClick={() => onSelectTrade(trade)}
                  className="w-full text-left p-4 hover:bg-[var(--bg-elevated)]/50 active:scale-[0.99] transition space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold font-mono-num text-sm">
                        {trade.ticker}
                      </span>
                      <DirectionBadge direction={trade.direction} />
                      <span className="text-xs font-mono-num text-[var(--ink-secondary)]">
                        {formatPct(trade.metrics.positionSizePct, 1)}
                      </span>
                    </div>
                    <ExitStatusBadge status={trade.metrics.exitStatus} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 font-mono-num text-xs">
                    <div>
                      <div className="text-[var(--ink-secondary)]">RR / P&L</div>
                      <div className={`font-semibold ${pnlColor}`}>
                        {formatTradeR(trade)} ({money(trade.metrics.pnlDollar, true)})
                      </div>
                    </div>
                    <div>
                      <div className="text-[var(--ink-secondary)]">Price / Stop</div>
                      <div>
                        {formatPrice(trade.currentPrice)} / {formatPrice(trade.stopLossPrice)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[var(--ink-secondary)]">Size · Risk</div>
                      <div>
                        {trade.openShares} {t.columns.sharesUnit} ·{" "}
                        {formatPct(trade.metrics.openRiskPct, 2)}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
