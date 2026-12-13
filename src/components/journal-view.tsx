"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Plus, Search } from "lucide-react";
import type { EnrichedTradeDto } from "@/types/journal";
import { useAppPrefs } from "./providers";
import { DirectionBadge, ExitStatusBadge } from "./status-badge";
import {
  formatDateShort,
  formatPct,
  formatPrice,
  formatTradeR,
  getPnlColorClass,
} from "@/lib/format";

export type JournalSortKey =
  | "number"
  | "date"
  | "ticker"
  | "size"
  | "rr"
  | "pnl"
  | "risk"
  | "stopPct"
  | "hold"
  | "grade";

export type SortDir = "asc" | "desc";

interface JournalViewProps {
  trades: EnrichedTradeDto[];
  onSelectTrade: (trade: EnrichedTradeDto) => void;
  onOpenNewTrade: () => void;
}

const GRADE_RANK: Record<string, number> = {
  "A+": 5,
  A: 4,
  B: 3,
  C: 2,
  F: 1,
};

function formatReadableDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    timeZone: "UTC",
  }).format(d);
}

function getTimestamp(value: string | Date | null | undefined): number {
  if (!value) return 0;
  const d = typeof value === "string" ? new Date(value) : value;
  const t = d.getTime();
  return Number.isNaN(t) ? 0 : t;
}

function getSortValue(tr: EnrichedTradeDto, key: JournalSortKey): number | string {
  switch (key) {
    case "number":
      return tr.tradeNumber;
    case "date":
      return getTimestamp(tr.entryDate);
    case "ticker":
      return tr.ticker;
    case "size":
      return tr.metrics.positionSizePct ?? -1;
    case "rr":
      return tr.metrics.rr ?? -999;
    case "pnl":
      return tr.metrics.pnlDollar ?? -999_999;
    case "risk":
      return tr.metrics.riskPct ?? -1;
    case "stopPct":
      return tr.metrics.initialStopPct ?? 999;
    case "hold":
      return tr.metrics.holdDays;
    case "grade":
      return tr.executionGrade ? (GRADE_RANK[tr.executionGrade] ?? 0) : 0;
  }
}

export function JournalView({
  trades,
  onSelectTrade,
  onOpenNewTrade,
}: JournalViewProps) {
  const { t, money } = useAppPrefs();
  const [statusFilter, setStatusFilter] = useState<"ALL" | "OPEN" | "CLOSED">("ALL");
  const [directionFilter, setDirectionFilter] = useState<"ALL" | "LONG" | "SHORT">("ALL");
  const [needsReviewOnly, setNeedsReviewOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<JournalSortKey>("number");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const reviewCount = useMemo(
    () =>
      trades.filter(
        (tr) => !tr.executionGrade || tr.entryStrategy === "Unspecified"
      ).length,
    [trades]
  );

  const handleColumnSort = (key: JournalSortKey) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(key);
      setSortDir(key === "ticker" ? "asc" : "desc");
    }
  };

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = trades.filter((tr) => {
      if (statusFilter !== "ALL" && tr.status !== statusFilter) return false;
      if (directionFilter !== "ALL" && tr.direction !== directionFilter) return false;
      if (
        needsReviewOnly &&
        tr.executionGrade != null &&
        tr.entryStrategy !== "Unspecified"
      ) {
        return false;
      }
      if (
        q &&
        !tr.ticker.toLowerCase().includes(q) &&
        !tr.entryStrategy.toLowerCase().includes(q) &&
        !(tr.theme ?? "").toLowerCase().includes(q) &&
        !tr.entryThesis.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const va = getSortValue(a, sortBy);
      const vb = getSortValue(b, sortBy);
      let cmp = 0;
      if (typeof va === "string" && typeof vb === "string") {
        cmp = va.localeCompare(vb);
      } else {
        cmp = Number(va) - Number(vb);
      }
      if (cmp !== 0) {
        return sortDir === "asc" ? cmp : -cmp;
      }
      return a.tradeNumber - b.tradeNumber;
    });
  }, [trades, statusFilter, directionFilter, needsReviewOnly, query, sortBy, sortDir]);

  const handleExportCsv = () => {
    const escapeCell = (val: unknown): string => {
      const str = val == null ? "" : String(val);
      return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const headers = [
      "Trade#",
      "EntryDate",
      "ExitDate",
      "Ticker",
      "Direction",
      "Broker",
      "Strategy",
      "Theme",
      "EntryPrice",
      "ExitOrCurrentPrice",
      "StopLoss",
      "InitialStop",
      "StopLossPct",
      "EntryEquity",
      "Shares",
      "PositionSizePct",
      "InitialRiskPct",
      "StopAdrPct",
      "RR",
      "PnL_USD",
      "PnL_Pct",
      "Grade",
      "Status",
    ];
    const rows = sorted.map((tr) => [
      tr.tradeNumber,
      formatDateShort(tr.entryDate),
      tr.exitDate ? formatDateShort(tr.exitDate) : "",
      tr.ticker,
      tr.direction,
      tr.broker,
      tr.entryStrategy,
      tr.theme ?? "",
      tr.entryPrice,
      tr.status === "CLOSED" ? (tr.exitPrice ?? "") : (tr.currentPrice ?? ""),
      tr.stopLossPrice ?? "",
      tr.initialStopLossPrice ?? "",
      tr.metrics.initialStopPct != null ? tr.metrics.initialStopPct.toFixed(2) : "",
      tr.entryAccountEquity ?? "",
      tr.status === "OPEN" ? tr.openShares : tr.totalEntryShares,
      tr.metrics.positionSizePct != null ? tr.metrics.positionSizePct.toFixed(2) : "",
      tr.metrics.riskPct != null ? tr.metrics.riskPct.toFixed(2) : "",
      tr.metrics.stopLossAdrPct != null ? tr.metrics.stopLossAdrPct.toFixed(1) : "",
      formatTradeR(tr),
      tr.metrics.pnlDollar != null ? tr.metrics.pnlDollar.toFixed(2) : "",
      tr.metrics.pnlPct != null ? tr.metrics.pnlPct.toFixed(2) : "",
      tr.executionGrade ?? "",
      tr.metrics.exitStatus,
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escapeCell).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `xelboard-journal-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sortOptions: Array<{ key: JournalSortKey; label: string }> = [
    { key: "number", label: t.journal.sortNumber },
    { key: "date", label: t.journal.sortDate },
    { key: "ticker", label: t.journal.sortTicker },
    { key: "size", label: t.journal.sortSize },
    { key: "rr", label: t.journal.sortRr },
    { key: "pnl", label: t.journal.sortPnl },
    { key: "risk", label: t.journal.sortRisk },
    { key: "stopPct", label: t.journal.sortStopPct },
    { key: "hold", label: t.journal.sortHold },
    { key: "grade", label: t.journal.sortGrade },
  ];

  const SortIndicator = ({ columnKey }: { columnKey: JournalSortKey }) => {
    if (sortBy !== columnKey) {
      return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="w-3 h-3 text-[var(--ink-primary)]" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[var(--ink-primary)]" />
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 rounded-full surface-elevated text-xs">
            {(["ALL", "OPEN", "CLOSED"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1 rounded-full transition ${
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

          <div className="flex items-center p-1 rounded-full surface-elevated text-xs">
            {(["ALL", "LONG", "SHORT"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDirectionFilter(d)}
                className={`px-3 py-1 rounded-full transition ${
                  directionFilter === d
                    ? "surface-panel font-medium text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {d === "ALL" ? t.journal.all : d}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setNeedsReviewOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border transition ${
              needsReviewOnly
                ? "surface-panel border-[var(--ink-primary)] font-medium text-[var(--ink-primary)]"
                : "surface-elevated hairline-border text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <span>{t.journal.needsReview}</span>
            {reviewCount > 0 && (
              <span className="font-mono-num text-[10px] px-1.5 py-0.2 rounded-full bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
                {reviewCount}
              </span>
            )}
          </button>

          <div className="inline-flex items-center gap-1 rounded-full surface-elevated p-1 text-xs">
            <span className="pl-2 text-[var(--ink-secondary)]">
              {t.journal.sortBy}:
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as JournalSortKey)}
              aria-label={t.journal.sortBy}
              className="bg-transparent px-1.5 py-0.5 font-medium text-[var(--ink-primary)] focus:outline-none cursor-pointer"
            >
              {sortOptions.map((opt) => (
                <option
                  key={opt.key}
                  value={opt.key}
                  className="bg-[var(--bg-surface)] text-[var(--ink-primary)]"
                >
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
              aria-label="Toggle sort direction"
              className="p-1 rounded-full surface-panel text-[var(--ink-primary)] hover:opacity-80 transition"
            >
              {sortDir === "asc" ? (
                <ArrowUp className="w-3 h-3" />
              ) : (
                <ArrowDown className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-3.5 h-3.5 text-[var(--ink-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.journal.searchPlaceholder}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-full surface-panel focus:outline-none focus:border-[var(--ink-primary)]"
            />
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={sorted.length === 0}
            title={t.journal.exportCsv}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full surface-panel text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] active:scale-[0.98] transition disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{t.journal.exportCsv}</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewTrade}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-medium rounded-full bg-[var(--ink-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.98] transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.actions.logTrade}</span>
          </button>
        </div>
      </div>

      {sorted.length === 0 ? (
        <div className="surface-panel rounded-2xl p-10 text-center text-sm text-[var(--ink-secondary)]">
          {t.journal.empty}
        </div>
      ) : (
        <div className="surface-panel rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b hairline-border text-xs text-[var(--ink-secondary)] bg-[var(--bg-elevated)]/50">
                <th className="py-3.5 px-4 font-medium">
                  <button
                    type="button"
                    onClick={() => handleColumnSort("date")}
                    className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] transition"
                  >
                    <span>{t.journal.colNumDate}</span>
                    <SortIndicator columnKey="date" />
                  </button>
                </th>
                <th className="py-3.5 px-3 font-medium">
                  <button
                    type="button"
                    onClick={() => handleColumnSort("ticker")}
                    className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] transition"
                  >
                    <span>{t.journal.colTickerStrategy}</span>
                    <SortIndicator columnKey="ticker" />
                  </button>
                </th>
                <th className="py-3.5 px-3 font-medium">{t.journal.colPrices}</th>
                <th className="py-3.5 px-3 font-medium">{t.journal.colStopLoss}</th>
                <th className="py-3.5 px-3 font-medium">
                  <button
                    type="button"
                    onClick={() => handleColumnSort("size")}
                    className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] transition"
                  >
                    <span>{t.journal.colPosSize}</span>
                    <SortIndicator columnKey="size" />
                  </button>
                </th>
                <th className="py-3.5 px-3 font-medium">
                  <button
                    type="button"
                    onClick={() => handleColumnSort("risk")}
                    className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] transition"
                  >
                    <span>{t.journal.colRiskAdr}</span>
                    <SortIndicator columnKey="risk" />
                  </button>
                </th>
                <th className="py-3.5 px-3 font-medium">
                  <button
                    type="button"
                    onClick={() => handleColumnSort("pnl")}
                    className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] transition"
                  >
                    <span>{t.journal.colRrPnl}</span>
                    <SortIndicator columnKey="pnl" />
                  </button>
                </th>
                <th className="py-3.5 px-4 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => handleColumnSort("grade")}
                    className="inline-flex items-center gap-1 ml-auto hover:text-[var(--ink-primary)] transition"
                  >
                    <span>{t.journal.colGradeStatus}</span>
                    <SortIndicator columnKey="grade" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="row-divide">
              {sorted.map((tr, idx) => {
                const pnlColor = getPnlColorClass(tr.metrics.pnlDollar);
                const activeShares =
                  tr.status === "OPEN" ? tr.openShares : tr.totalEntryShares;
                return (
                  <motion.tr
                    key={tr.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(idx * 0.015, 0.2) }}
                    onClick={() => onSelectTrade(tr)}
                    className="cursor-pointer hover:bg-[var(--bg-elevated)]/50 transition-colors"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2 font-mono-num">
                        <span className="text-xs font-semibold px-1.5 py-0.5 rounded-md bg-[var(--bg-elevated)] text-[var(--ink-primary)]">
                          #{tr.tradeNumber}
                        </span>
                        <span className="text-sm font-medium text-[var(--ink-primary)]">
                          {formatReadableDate(tr.entryDate)}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-mono-num text-[var(--ink-secondary)]">
                        {tr.metrics.holdDays}
                        {t.columns.daysUnit}
                        {tr.status === "CLOSED" && tr.exitDate
                          ? ` → ${formatReadableDate(tr.exitDate)}`
                          : ""}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-num text-sm font-semibold">
                          {tr.ticker}
                        </span>
                        <DirectionBadge direction={tr.direction} />
                        <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-[var(--bg-elevated)] text-[var(--ink-secondary)]">
                          {tr.broker}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--ink-secondary)] mt-0.5 flex items-center gap-1.5">
                        <span>{tr.entryStrategy}</span>
                        {tr.theme && (
                          <span className="px-1.5 py-0.2 rounded bg-[var(--bg-elevated)] text-[10px]">
                            {tr.theme}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 font-mono-num text-xs whitespace-nowrap">
                      <div>
                        {formatPrice(tr.entryPrice)} →{" "}
                        <span className="font-semibold text-sm">
                          {tr.status === "CLOSED"
                            ? formatPrice(tr.exitPrice)
                            : formatPrice(tr.currentPrice)}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-3 font-mono-num text-xs whitespace-nowrap">
                      <div className="font-medium">
                        {formatPrice(tr.stopLossPrice)}
                      </div>
                      {(tr.metrics.initialStopPct != null ||
                        (tr.initialStopLossPrice != null &&
                          tr.stopLossPrice != null &&
                          Math.abs(tr.initialStopLossPrice - tr.stopLossPrice) >
                            0.001)) && (
                        <div className="text-[11px] text-[var(--ink-secondary)] flex items-center gap-1">
                          {tr.metrics.initialStopPct != null && (
                            <span
                              className={
                                tr.metrics.initialStopPct <= 2
                                  ? "text-[var(--signal-bull)]"
                                  : tr.metrics.initialStopPct > 5
                                  ? "text-amber-400"
                                  : ""
                              }
                            >
                              SL {formatPct(tr.metrics.initialStopPct, 1)}
                            </span>
                          )}
                          {tr.initialStopLossPrice != null &&
                            tr.stopLossPrice != null &&
                            Math.abs(tr.initialStopLossPrice - tr.stopLossPrice) >
                              0.001 && (
                              <span>
                                {tr.metrics.initialStopPct != null ? "· " : ""}
                                {t.columns.origStop}{" "}
                                {formatPrice(tr.initialStopLossPrice)}
                              </span>
                            )}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-3 font-mono-num text-xs whitespace-nowrap">
                      <div className="font-medium">
                        {formatPct(tr.metrics.positionSizePct, 1)} ·{" "}
                        {money(tr.metrics.positionValue)}
                      </div>
                      <div className="text-[11px] text-[var(--ink-secondary)]">
                        {activeShares} {t.columns.sharesUnit}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 font-mono-num text-xs whitespace-nowrap">
                      <div>{formatPct(tr.metrics.riskPct, 2)}</div>
                      <div className="text-[11px] text-[var(--ink-secondary)]">
                        Stop/ADR {formatPct(tr.metrics.stopLossAdrPct, 0)}
                      </div>
                    </td>

                    <td
                      className={`py-3.5 px-3 font-mono-num whitespace-nowrap ${pnlColor}`}
                    >
                      <div className="font-semibold text-base leading-tight">
                        {formatTradeR(tr)}
                      </div>
                      <div className="text-xs mt-0.5">
                        {money(tr.metrics.pnlDollar, true)} (
                        {formatPct(tr.metrics.pnlPct, 1, true)})
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {tr.executionGrade && (
                          <span className="px-2 py-0.5 text-xs font-mono-num rounded-md surface-elevated font-semibold">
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
