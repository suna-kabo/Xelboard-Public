"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import type { EnrichedTradeDto, PortfolioSummary } from "@/types/journal";
import { useAppPrefs } from "./providers";
import { DirectionBadge, ExitStatusBadge } from "./status-badge";
import { formatMoney, formatPct, formatPrice, formatR, getPnlColorClass } from "@/lib/format";

interface PositionsViewProps {
  trades: EnrichedTradeDto[];
  summary: PortfolioSummary;
  onSelectTrade: (trade: EnrichedTradeDto) => void;
  onGoConnections: () => void;
  onRefreshTrade: (tradeId: string) => Promise<void>;
  refreshingId: string | null;
}

export function PositionsView({
  trades,
  summary,
  onSelectTrade,
  onGoConnections,
  onRefreshTrade,
  refreshingId,
}: PositionsViewProps) {
  const { t } = useAppPrefs();
  const openTrades = trades.filter((tr) => tr.status === "OPEN");

  return (
    <div className="space-y-5">
      {/* Portfolio Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px surface-panel rounded-lg overflow-hidden bg-[var(--border-hairline)]">
        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.summary.openPositions}
          </div>
          <div className="mt-1 text-xl font-semibold font-mono-num">
            {summary.openCount}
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
        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.summary.unrealizedPnl}
          </div>
          <div
            className={`mt-1 text-xl font-semibold font-mono-num ${
              summary.totalUnrealizedPnl > 0
                ? "text-[var(--signal-bull)]"
                : summary.totalUnrealizedPnl < 0
                ? "text-[var(--signal-bear)]"
                : ""
            }`}
          >
            {formatMoney(summary.totalUnrealizedPnl, true)}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.summary.financedPositions}
          </div>
          <div className="mt-1 text-xl font-semibold font-mono-num text-[var(--signal-bull)]">
            {summary.financedCount}
          </div>
        </div>
      </div>

      {/* Empty State */}
      {openTrades.length === 0 ? (
        <div className="surface-panel rounded-lg p-10 text-center space-y-3">
          <p className="text-sm text-[var(--ink-secondary)]">{t.journal.empty}</p>
          <button
            type="button"
            onClick={onGoConnections}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition"
          >
            <span>{t.tabs.connections}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <>
          {/* Desktop 5-Column Swiss-Obsidian Table */}
          <div className="hidden md:block surface-panel rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b hairline-border text-xs text-[var(--ink-secondary)] bg-[var(--bg-elevated)]/60">
                  <th className="py-3 px-4 font-medium">{t.columns.tickerStrategy}</th>
                  <th className="py-3 px-4 font-medium">{t.columns.levels}</th>
                  <th className="py-3 px-4 font-medium">{t.columns.pnlRr}</th>
                  <th className="py-3 px-4 font-medium">{t.columns.riskSizeHold}</th>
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
                      {/* 1. Ticker & Strategy */}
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

                      {/* 2. Entry / Current / Stop */}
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
                          Stop {formatPrice(trade.stopLossPrice)} · Dist{" "}
                          {formatPct(trade.metrics.stopDistancePct, 1)} · Stop ADR{" "}
                          {formatPct(trade.metrics.stopLossAdrPct, 0)}
                        </div>
                      </td>

                      {/* 3. Unrealized P&L & RR */}
                      <td className="py-3.5 px-4 font-mono-num">
                        <div className={`text-sm font-semibold ${pnlColor}`}>
                          {formatR(trade.metrics.rr)}
                        </div>
                        <div className={`mt-1 text-xs ${pnlColor}`}>
                          {formatMoney(trade.metrics.pnlDollar, true)} (
                          {formatPct(trade.metrics.pnlPct, 2, true)})
                        </div>
                      </td>

                      {/* 4. Risk % · Size · Hold */}
                      <td className="py-3.5 px-4 font-mono-num text-xs">
                        <div className="text-sm">
                          Risk {formatPct(trade.metrics.openRiskPct, 2)} ·{" "}
                          {trade.openShares} sh
                        </div>
                        <div className="mt-1 text-[var(--ink-secondary)]">
                          Size {formatPct(trade.metrics.positionSizePct, 1)} ·{" "}
                          {trade.metrics.holdDays}d · ADR{" "}
                          {formatPct(trade.currentAdrPct, 1)}
                        </div>
                      </td>

                      {/* 5. Exit Status */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex flex-col items-end gap-1">
                          <ExitStatusBadge status={trade.metrics.exitStatus} />
                          <span className="text-[11px] font-mono-num text-[var(--ink-secondary)]">
                            {trade.metrics.trailEmaValue != null
                              ? `EMA ${formatPrice(trade.metrics.trailEmaValue)}`
                              : "—"}
                          </span>
                          {trade.latestAiReview && (
                            <span className="text-[11px] font-mono-num text-[var(--signal-warn)]">
                              AI: {trade.latestAiReview.verdict} ·{" "}
                              {formatPrice(trade.latestAiReview.suggestedTrailingStop)}
                            </span>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Rows */}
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
                      <span className="text-xs text-[var(--ink-secondary)]">
                        {trade.entryStrategy}
                      </span>
                    </div>
                    <ExitStatusBadge status={trade.metrics.exitStatus} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 font-mono-num text-xs">
                    <div>
                      <div className="text-[var(--ink-secondary)]">RR / P&L</div>
                      <div className={`font-semibold ${pnlColor}`}>
                        {formatR(trade.metrics.rr)} ({formatMoney(trade.metrics.pnlDollar, true)})
                      </div>
                    </div>
                    <div>
                      <div className="text-[var(--ink-secondary)]">Price / Stop</div>
                      <div>
                        {formatPrice(trade.currentPrice)} / {formatPrice(trade.stopLossPrice)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[var(--ink-secondary)]">Risk · Hold</div>
                      <div>
                        {formatPct(trade.metrics.openRiskPct, 2)} · {trade.metrics.holdDays}d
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
