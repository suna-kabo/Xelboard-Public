"use client";

import React from "react";
import type { ExitStatus } from "@/lib/trade-math";

export function ExitStatusBadge({ status }: { status: ExitStatus }) {
  let colorStyle = "border-[var(--border-hairline)] text-[var(--ink-secondary)]";

  switch (status) {
    case "Ready to Trim":
    case "Trail Active":
      colorStyle =
        "border-[var(--signal-bull)]/40 text-[var(--signal-bull)] bg-[var(--signal-bull)]/10";
      break;
    case "Breakeven":
      colorStyle =
        "border-[var(--ink-primary)]/30 text-[var(--ink-primary)] bg-[var(--bg-elevated)]";
      break;
    case "Stop Breached":
    case "No Stop":
      colorStyle =
        "border-[var(--signal-bear)]/40 text-[var(--signal-bear)] bg-[var(--signal-bear)]/10";
      break;
    case "Initial Risk":
      colorStyle =
        "border-[var(--signal-warn)]/40 text-[var(--signal-warn)] bg-[var(--signal-warn)]/10";
      break;
    case "Reduced Risk":
      colorStyle =
        "border-sky-500/40 text-sky-600 dark:text-sky-400 bg-sky-500/10";
      break;
    default:
      break;
  }

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border whitespace-nowrap ${colorStyle}`}
    >
      {status}
    </span>
  );
}

export function DirectionBadge({ direction }: { direction: string }) {
  const isLong = direction === "LONG";
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono-num font-semibold border ${
        isLong
          ? "border-[var(--signal-bull)]/35 text-[var(--signal-bull)]"
          : "border-[var(--signal-bear)]/35 text-[var(--signal-bear)]"
      }`}
    >
      {direction}
    </span>
  );
}
