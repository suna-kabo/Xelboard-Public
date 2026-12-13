"use client";

import React from "react";
import type { LastTenFeedback } from "@/lib/trade-math";
import { useAppPrefs } from "./providers";
import { formatR } from "@/lib/format";

export function LastTenStrip({ feedback }: { feedback: LastTenFeedback }) {
  const { t, money } = useAppPrefs();

  if (feedback.items.length === 0) return null;

  const badgeStyle =
    feedback.status === "CAUTION"
      ? "bg-amber-500/15 text-amber-400 border-amber-500/35"
      : feedback.status === "HOT"
      ? "bg-[var(--signal-bull)]/15 text-[var(--signal-bull)] border-[var(--signal-bull)]/35"
      : "bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hairline-border";

  const statusLabel =
    feedback.status === "CAUTION"
      ? t.summary.regimeCaution
      : feedback.status === "HOT"
      ? t.summary.regimeHot
      : t.summary.regimeNeutral;

  return (
    <div className="surface-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs font-medium text-[var(--ink-secondary)]">
          {t.summary.lastTenTitle}
        </span>
        <div className="flex items-center gap-1.5 font-mono-num">
          {feedback.items.map((item) => {
            const pillClass =
              item.outcome === "W"
                ? "bg-[var(--signal-bull)]/15 text-[var(--signal-bull)] border-[var(--signal-bull)]/40"
                : item.outcome === "L"
                ? "bg-[var(--signal-bear)]/15 text-[var(--signal-bear)] border-[var(--signal-bear)]/40"
                : "bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hairline-border";
            return (
              <span
                key={item.id}
                title={`${item.ticker} · ${
                  item.rr != null ? formatR(item.rr) : money(item.pnl, true)
                }`}
                className={`w-6 h-6 rounded-full border text-[11px] font-semibold inline-flex items-center justify-center ${pillClass}`}
              >
                {item.outcome}
              </span>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-2.5 font-mono-num text-xs">
        <span className="text-[var(--ink-secondary)]">
          <span className="text-[var(--signal-bull)] font-medium">
            {feedback.wins}W
          </span>
          {feedback.bes > 0 ? ` · ${feedback.bes}BE` : ""}
          {" · "}
          <span className="text-[var(--signal-bear)] font-medium">
            {feedback.losses}L
          </span>
        </span>
        <span
          className={`px-2.5 py-0.5 rounded-full border text-[11px] font-sans font-medium ${badgeStyle}`}
        >
          {statusLabel}
        </span>
      </div>
    </div>
  );
}
