"use client";

import React, { useMemo } from "react";
import { motion } from "framer-motion";
import type { EnrichedTradeDto, PortfolioSummary } from "@/types/journal";
import {
  computeDirectionBreakdown,
  computeTagBreakdown,
  type AnalyticsGroupRow,
} from "@/lib/trade-math";
import { useAppPrefs } from "./providers";
import { formatMoney, formatPct, formatR, getPnlColorClass } from "@/lib/format";

interface AnalyticsViewProps {
  trades: EnrichedTradeDto[];
  summary: PortfolioSummary;
}

function BreakdownTable({
  title,
  labelHeader,
  rows,
}: {
  title: string;
  labelHeader: string;
  rows: AnalyticsGroupRow[];
}) {
  return (
    <section className="surface-panel rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b hairline-border text-sm font-semibold">
        {title}
      </div>
      {rows.length === 0 ? (
        <p className="p-6 text-xs font-mono-num text-[var(--ink-secondary)]">—</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono-num">
            <thead>
              <tr className="border-b hairline-border text-[var(--ink-secondary)]">
                <th className="py-2.5 px-3 sm:px-4 font-medium">{labelHeader}</th>
                <th className="py-2.5 px-3 sm:px-4 font-medium">Trades</th>
                <th className="py-2.5 px-3 sm:px-4 font-medium">Win %</th>
                <th className="py-2.5 px-3 sm:px-4 font-medium">Avg R</th>
                <th className="py-2.5 px-3 sm:px-4 font-medium text-right">P&L</th>
              </tr>
            </thead>
            <tbody className="divide-y hairline-border">
              {rows.map((row) => (
                <tr key={row.key}>
                  <td className="py-2.5 px-3 sm:px-4 font-sans font-medium whitespace-nowrap">
                    {row.key}
                  </td>
                  <td className="py-2.5 px-3 sm:px-4">{row.count}</td>
                  <td className="py-2.5 px-3 sm:px-4">{formatPct(row.winRate, 0)}</td>
                  <td className="py-2.5 px-3 sm:px-4">{formatR(row.avgR)}</td>
                  <td
                    className={`py-2.5 px-3 sm:px-4 text-right whitespace-nowrap ${getPnlColorClass(
                      row.totalPnl
                    )}`}
                  >
                    {formatMoney(row.totalPnl, true)}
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

export function AnalyticsView({ trades, summary }: AnalyticsViewProps) {
  const { t } = useAppPrefs();
  const closed = useMemo(
    () => trades.filter((tr) => tr.status === "CLOSED"),
    [trades]
  );

  const { strategyRows, gradeRows, directionRows, tagRows } = useMemo(() => {
    const aggregate = (keyFn: (tr: EnrichedTradeDto) => string): AnalyticsGroupRow[] => {
      const map = new Map<
        string,
        { count: number; wins: number; rSum: number; rCount: number; pnl: number }
      >();
      for (const tr of closed) {
        const key = keyFn(tr);
        const cur = map.get(key) ?? {
          count: 0,
          wins: 0,
          rSum: 0,
          rCount: 0,
          pnl: 0,
        };
        cur.count += 1;
        if (tr.realizedPnl > 0) cur.wins += 1;
        if (tr.metrics.rr != null) {
          cur.rSum += tr.metrics.rr;
          cur.rCount += 1;
        }
        cur.pnl += tr.realizedPnl;
        map.set(key, cur);
      }
      return [...map.entries()].map(([key, s]) => ({
        key,
        count: s.count,
        winRate: (s.wins / s.count) * 100,
        avgR: s.rCount > 0 ? s.rSum / s.rCount : null,
        totalPnl: s.pnl,
      }));
    };

    return {
      strategyRows: aggregate((tr) => tr.entryStrategy || "Unspecified"),
      gradeRows: aggregate((tr) => tr.executionGrade || "Ungraded"),
      directionRows: computeDirectionBreakdown(trades),
      tagRows: computeTagBreakdown(trades),
    };
  }, [closed, trades]);

  const maxBucket = Math.max(1, ...summary.rDistribution.map((b) => b.count));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-px surface-panel rounded-lg overflow-hidden bg-[var(--border-hairline)]">
        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.expectancy}
          </div>
          <div className="mt-1 text-lg font-semibold font-mono-num">
            {formatR(summary.expectancyR)}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.winRate}
          </div>
          <div className="mt-1 text-lg font-semibold font-mono-num">
            {formatPct(summary.winRate, 1)}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.avgWinR}
          </div>
          <div className="mt-1 text-lg font-semibold font-mono-num text-[var(--signal-bull)]">
            {formatR(summary.avgWinR)}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.avgLossR}
          </div>
          <div className="mt-1 text-lg font-semibold font-mono-num text-[var(--signal-bear)]">
            {formatR(summary.avgLossR)}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.profitFactor}
          </div>
          <div className="mt-1 text-lg font-semibold font-mono-num">
            {summary.profitFactor != null ? summary.profitFactor.toFixed(2) : "—"}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--ink-secondary)]">
            {t.analytics.realizedPnl}
          </div>
          <div
            className={`mt-1 text-lg font-semibold font-mono-num ${getPnlColorClass(
              summary.totalRealizedPnl
            )}`}
          >
            {formatMoney(summary.totalRealizedPnl, true)}
          </div>
        </div>
      </div>

      <section className="surface-panel rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-semibold">{t.analytics.rDistribution}</h2>
        <div className="grid grid-cols-5 gap-3 items-end h-36 pt-4">
          {summary.rDistribution.map((b, idx) => {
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
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <BreakdownTable
          title={t.analytics.strategyBreakdown}
          labelHeader="Strategy"
          rows={strategyRows}
        />
        <BreakdownTable
          title={t.analytics.gradeBreakdown}
          labelHeader="Grade"
          rows={gradeRows}
        />
        <BreakdownTable
          title={t.analytics.directionBreakdown}
          labelHeader="Direction"
          rows={directionRows}
        />
        <BreakdownTable
          title={t.analytics.tagBreakdown}
          labelHeader="Tag"
          rows={tagRows}
        />
      </div>
    </div>
  );
}
