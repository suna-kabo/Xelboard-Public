"use client";

import React from "react";
import { motion } from "framer-motion";
import { Plus, RefreshCw } from "lucide-react";
import type { EnrichedTradeDto, PortfolioSummary, SettingsRow } from "@/types/journal";
import { useAppPrefs } from "./providers";
import { DirectionBadge, ExitStatusBadge } from "./status-badge";
import {
  formatPct,
  formatPrice,
  formatR,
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

interface PositionsViewProps {
  trades: EnrichedTradeDto[];
  summary: PortfolioSummary;
  settings: SettingsRow;
  onSelectTrade: (trade: EnrichedTradeDto) => void;
  onOpenNewTrade: () => void;
  onRefreshTrade: (tradeId: string) => Promise<void>;
  refreshingId: string | null;
}

export function PositionsView({
  trades,
  summary,
  settings,
  onSelectTrade,
  onOpenNewTrade,
  onRefreshTrade,
  refreshingId,
}: PositionsViewProps) {
  const { t, money } = useAppPrefs();
  const openTrades = trades.filter((tr) => tr.status === "OPEN");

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

  return (
    <div className="space-y-5">
      {/* Portfolio Main Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-px surface-panel rounded-lg overflow-hidden bg-[var(--border-hairline)]">
        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.summary.accountValue}
          </div>
          <div className="mt-1 text-xl font-semibold font-mono-num">
            {money(settings.accountEquity)}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.summary.unrealizedPnl}
          </div>
          <div
            className={`mt-1 text-xl font-semibold font-mono-num ${getPnlColorClass(
              summary.totalUnrealizedPnl
            )}`}
          >
            {money(summary.totalUnrealizedPnl, true)}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.summary.realizedPnl}
          </div>
          <div
            className={`mt-1 text-xl font-semibold font-mono-num ${getPnlColorClass(
              summary.totalRealizedPnl
            )}`}
          >
            {money(summary.totalRealizedPnl, true)}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.summary.totalOpenHeat}
          </div>
          <div className="mt-1 text-xl font-semibold font-mono-num">
            {formatPct(summary.totalOpenHeatPct, 2)}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4 col-span-2 md:col-span-1">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.summary.investedCash}
          </div>
          <div className="mt-1 text-xl font-semibold font-mono-num">
            {investedPct != null && cashPct != null
              ? `${investedPct.toFixed(1)}% / ${cashPct.toFixed(1)}%`
              : "—"}
          </div>
        </div>
      </div>

      {/* Portfolio Allocation Bar */}
      {allocationSegments.length > 0 && (
        <div className="surface-panel rounded-lg p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--ink-secondary)]">
              {t.summary.allocation}
            </span>
            <span className="font-mono-num text-[var(--ink-secondary)]">
              {money(investedDollar)} / {money(settings.accountEquity)}
            </span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden flex">
            {allocationSegments.map((seg) => (
              <div
                key={seg.id}
                style={{ width: `${Math.min(100, seg.pct)}%` }}
                className={`${seg.color} h-full border-r border-[var(--bg-surface)] last:border-r-0`}
                title={`${seg.ticker}: ${seg.pct.toFixed(1)}%`}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
            {allocationSegments.map((seg) => (
              <div key={seg.id} className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${seg.color}`} />
                <span className="font-semibold">{seg.ticker}</span>
                <span className="text-[var(--ink-secondary)]">
                  {seg.pct.toFixed(1)}%
                </span>
              </div>
            ))}
            {cashPct != null && (
              <div className="flex items-center gap-1.5 text-[var(--ink-secondary)]">
                <span className="w-2 h-2 rounded-full bg-[var(--border-hairline)]" />
                <span>
                  {t.summary.cash} {cashPct.toFixed(1)}%
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {openTrades.length === 0 ? (
        <div className="surface-panel rounded-lg p-10 text-center space-y-3">
          <p className="text-sm text-[var(--ink-secondary)]">{t.journal.empty}</p>
          <button
            type="button"
            onClick={onOpenNewTrade}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.actions.logTrade}</span>
          </button>
        </div>
      ) : (
        <>
          <div className="hidden md:block surface-panel rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b hairline-border text-xs text-[var(--ink-secondary)] bg-[var(--bg-elevated)]/60">
                  <th className="py-3 px-4 font-medium">{t.columns.tickerStrategy}</th>
                  <th className="py-3 px-4 font-medium">{t.columns.levels}</th>
                  <th className="py-3 px-4 font-medium">{t.columns.pnlRr}</th>
                  <th className="py-3 px-4 font-medium">{t.columns.sizeRiskHold}</th>
                  <th className="py-3 px-4 font-medium text-right">
                    {t.columns.exitStatus}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y hairline-border">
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
                      className="cursor-pointer hover:bg-[var(--bg-elevated)]/60 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold font-mono-num">
                            {trade.ticker}
                          </span>
                          <DirectionBadge direction={trade.direction} />
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border hairline-border">
                            {trade.broker}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-[var(--ink-secondary)]">
                          {trade.entryStrategy}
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
                            className="p-1 rounded hover:bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition"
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
                          · Dist {formatPct(trade.metrics.stopDistancePct, 1)} · Stop ADR{" "}
                          {formatPct(trade.metrics.stopLossAdrPct, 0)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono-num">
                        <div className={`text-sm font-semibold ${pnlColor}`}>
                          {formatR(trade.metrics.rr)}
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

          <div className="md:hidden divide-y hairline-border surface-panel rounded-lg overflow-hidden">
            {openTrades.map((trade) => {
              const pnlColor = getPnlColorClass(trade.metrics.pnlDollar);
              return (
                <button
                  key={trade.id}
                  type="button"
                  onClick={() => onSelectTrade(trade)}
                  className="w-full text-left p-4 hover:bg-[var(--bg-elevated)]/60 active:scale-[0.99] transition space-y-2.5"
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
                        {formatR(trade.metrics.rr)} ({money(trade.metrics.pnlDollar, true)})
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
