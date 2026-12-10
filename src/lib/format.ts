export type DisplayCurrency = "USD" | "HKD";
export const USD_TO_HKD = 7.78;

export function formatMoney(
  value: number | null | undefined,
  signed = false,
  currency: DisplayCurrency = "USD"
): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const converted = currency === "HKD" ? value * USD_TO_HKD : value;
  const symbol = currency === "HKD" ? "HK$" : "$";
  const abs = Math.abs(converted);
  const formatted = abs.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (converted < 0) return `-${symbol}${formatted}`;
  if (signed && converted > 0) return `+${symbol}${formatted}`;
  return `${symbol}${formatted}`;
}

export function formatPrice(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `$${value.toFixed(2)}`;
}

export function formatPct(
  value: number | null | undefined,
  decimals = 2,
  signed = false
): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const prefix = signed && value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(decimals)}%`;
}

export function formatR(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(2)}R`;
}

export function formatTradeR(trade: {
  direction: string;
  status?: string;
  entryPrice: number;
  stopLossPrice: number | null;
  initialStopLossPrice: number | null;
  metrics: { rr: number | null; pnlPct: number | null };
}): string {
  const { rr, pnlPct } = trade.metrics;
  const isClosed = trade.status === "CLOSED";
  if (rr != null) {
    if (Math.abs(rr) <= (isClosed ? 0.15 : 0.05)) return "BE";
    return formatR(rr);
  }
  const anchorStop = trade.initialStopLossPrice ?? trade.stopLossPrice;
  if (anchorStop != null) {
    const isLong = trade.direction === "LONG";
    const initialRisk = isLong
      ? trade.entryPrice - anchorStop
      : anchorStop - trade.entryPrice;
    if (initialRisk <= 0) return "BE";
  }
  if (pnlPct != null && Math.abs(pnlPct) <= (isClosed ? 1.0 : 0.5)) return "BE";
  return "—";
}

export function formatDateShort(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toISOString().slice(0, 10);
}

export function getPnlColorClass(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value === 0) return "";
  return value > 0 ? "text-[var(--signal-bull)]" : "text-[var(--signal-bear)]";
}
