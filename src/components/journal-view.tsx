"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Plus, Search } from "lucide-react";
import type { EnrichedTradeDto } from "@/types/journal";
import { useAppPrefs } from "./providers";
import { DirectionBadge, ExitStatusBadge } from "./status-badge";
import {
  formatDateShort,
  formatMoney,
  formatPct,
  formatPrice,
  formatR,
  getPnlColorClass,
} from "@/lib/format";

interface JournalViewProps {
  trades: EnrichedTradeDto[];
  onSelectTrade: (trade: EnrichedTradeDto) => void;
  onOpenNewTrade: () => void;
}

export function JournalView({
  trades,
  onSelectTrade,
  onOpenNewTrade,
}: JournalViewProps) {
  const { t } = useAppPrefs();
  const [statusFilter, setStatusFilter] = useState<"ALL" | "OPEN" | "CLOSED">("ALL");
  const [directionFilter, setDirectionFilter] = useState<"ALL" | "LONG" | "SHORT">("ALL");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trades.filter((tr) => {
      if (statusFilter !== "ALL" && tr.status !== statusFilter) return false;
      if (directionFilter !== "ALL" && tr.direction !== directionFilter) return false;
      if (
        q &&
        !tr.ticker.toLowerCase().includes(q) &&
        !tr.entryStrategy.toLowerCase().includes(q) &&
        !tr.entryThesis.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [trades, statusFilter, directionFilter, query]);

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 rounded-md surface-elevated text-xs">
            {(["ALL", "OPEN", "CLOSED"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-2.5 py-1 rounded transition ${
                  statusFilter === s
                    ? "surface-panel font-medium text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {s === "ALL"
                  ? t.journal.all
                  : s === "OPEN"
                  ? t.journal.open
                  : t.journal.closed}
              </button>
            ))}
          </div>

          <div className="flex items-center p-1 rounded-md surface-elevated text-xs">
            {(["ALL", "LONG", "SHORT"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDirectionFilter(d)}
                className={`px-2.5 py-1 rounded transition ${
                  directionFilter === d
                    ? "surface-panel font-medium text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {d === "ALL" ? t.journal.all : d}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-[var(--ink-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter ticker or setup..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md surface-panel focus:outline-none focus:border-[var(--ink-primary)]"
            />
          </div>
          <button
            type="button"
            onClick={onOpenNewTrade}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.actions.logTrade}</span>
          </button>
        </div>
      </div>

      {/* Ledger Table */}
      {filtered.length === 0 ? (
        <div className="surface-panel rounded-lg p-10 text-center text-sm text-[var(--ink-secondary)]">
          {t.journal.empty}
        </div>
      ) : (
        <div className="surface-panel rounded-lg overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b hairline-border text-xs text-[var(--ink-secondary)] bg-[var(--bg-elevated)]/60">
                <th className="py-3 px-4 font-medium">Ticker</th>
                <th className="py-3 px-4 font-medium">Strategy</th>
                <th className="py-3 px-4 font-medium">Entry → Exit</th>
                <th className="py-3 px-4 font-medium">Stop ADR %</th>
                <th className="py-3 px-4 font-medium">RR · P&L</th>
                <th className="py-3 px-4 font-medium">Hold</th>
                <th className="py-3 px-4 font-medium text-right">Grade / Status</th>
              </tr>
            </thead>
            <tbody className="divide-y hairline-border">
              {filtered.map((tr, idx) => {
                const pnlColor = getPnlColorClass(tr.metrics.pnlDollar);
                return (
                  <motion.tr
                    key={tr.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.02 }}
                    onClick={() => onSelectTrade(tr)}
                    className="cursor-pointer hover:bg-[var(--bg-elevated)]/60 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-sm font-semibold">
                          {tr.ticker}
                        </span>
                        <DirectionBadge direction={tr.direction} />
                      </div>
                      <div className="text-[11px] font-mono-num text-[var(--ink-secondary)] mt-0.5">
                        {formatDateShort(tr.entryDate)} →{" "}
                        {tr.status === "CLOSED" ? formatDateShort(tr.exitDate) : "Open"}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-medium">{tr.entryStrategy}</div>
                      <div className="text-[var(--ink-secondary)]">{tr.broker}</div>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-xs">
                      <div>
                        {formatPrice(tr.entryPrice)} →{" "}
                        {tr.status === "CLOSED"
                          ? formatPrice(tr.exitPrice)
                          : formatPrice(tr.currentPrice)}
                      </div>
                      <div className="text-[var(--ink-secondary)] mt-0.5">
                        Stop {formatPrice(tr.stopLossPrice)}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-xs">
                      {formatPct(tr.metrics.stopLossAdrPct, 0)}
                    </td>
                    <td className={`py-3 px-4 font-mono-num text-xs ${pnlColor}`}>
                      <div className="font-semibold text-sm">
                        {formatR(tr.metrics.rr)}
                      </div>
                      <div>{formatMoney(tr.metrics.pnlDollar, true)}</div>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-xs">
                      {tr.metrics.holdDays}d
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        {tr.executionGrade && (
                          <span className="px-2 py-0.5 text-xs font-mono-num rounded surface-elevated font-semibold">
                            {tr.executionGrade}
                          </span>
                        )}
                        <ExitStatusBadge status={tr.metrics.exitStatus} />
                      </div>
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
