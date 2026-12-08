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
