import {
  computeAdrPct,
  computeEma,
  computeRsi,
  computeSma,
  type DailyBar,
} from "./trade-math";

export interface MarketTelemetrySnapshot {
  currentPrice: number | null;
  currentAdrPct: number | null;
  ema9: number | null;
  ema10: number | null;
  ema20: number | null;
  ema50: number | null;
  sma200: number | null;
  rsi14: number | null;
  ok: boolean;
}

const EMPTY_TELEMETRY: MarketTelemetrySnapshot = {
  currentPrice: null,
  currentAdrPct: null,
  ema9: null,
  ema10: null,
  ema20: null,
  ema50: null,
  sma200: null,
  rsi14: null,
  ok: false,
};

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: {
        regularMarketPrice?: number;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
  };
}

export async function fetchTickerTelemetry(
  ticker: string,
  timeoutMs = 8000
): Promise<MarketTelemetrySnapshot> {
  const cleanTicker = ticker.trim().toUpperCase();
  if (!cleanTicker) return EMPTY_TELEMETRY;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      cleanTicker
    )}?range=1y&interval=1d`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "SwingJournal/1.0" },
      cache: "no-store",
    });

    if (!res.ok) return EMPTY_TELEMETRY;
    const json = (await res.json()) as YahooChartResponse;
    const result = json.chart?.result?.[0];
    const timestamps = result?.timestamp ?? [];
    const quote = result?.indicators?.quote?.[0];
    if (!quote || timestamps.length === 0) return EMPTY_TELEMETRY;

    const bars: DailyBar[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const open = quote.open?.[i];
      const high = quote.high?.[i];
      const low = quote.low?.[i];
      const close = quote.close?.[i];
      const volume = quote.volume?.[i] ?? 0;
      if (
        typeof open === "number" &&
        typeof high === "number" &&
        typeof low === "number" &&
        typeof close === "number" &&
        low > 0
      ) {
        bars.push({
          date: new Date(timestamps[i] * 1000).toISOString().slice(0, 10),
          open,
          high,
          low,
          close,
          volume: typeof volume === "number" ? volume : 0,
        });
      }
    }

    if (bars.length === 0) return EMPTY_TELEMETRY;
    const closes = bars.map((b) => b.close);
    const metaPrice = result?.meta?.regularMarketPrice;
    const currentPrice =
      typeof metaPrice === "number" && metaPrice > 0
        ? metaPrice
        : closes[closes.length - 1];

    return {
      currentPrice,
      currentAdrPct: computeAdrPct(bars, 20),
      ema9: computeEma(closes, 9),
      ema10: computeEma(closes, 10),
      ema20: computeEma(closes, 20),
      ema50: computeEma(closes, 50),
      sma200: computeSma(closes, 200),
      rsi14: computeRsi(closes, 14),
      ok: true,
    };
  } catch {
    return EMPTY_TELEMETRY;
  } finally {
    clearTimeout(timer);
  }
}
