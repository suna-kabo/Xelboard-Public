import { z } from "zod";
import type { NewsItem, SettingsRow, TradeRow } from "@/db/schema";
import type { ComputedTradeMetrics } from "./trade-math";

export type AiErrorCode =
  | "AI_NOT_CONFIGURED"
  | "AI_TIMEOUT"
  | "AI_UPSTREAM_ERROR"
  | "AI_INVALID_RESPONSE";

export class AiAgentError extends Error {
  code: AiErrorCode;

  constructor(code: AiErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface AiConfigStatus {
  configured: boolean;
  providerHost: string | null;
  model: string | null;
}

export const aiReviewOutputSchema = z.object({
  verdict: z.enum(["Hold", "Tighten Stop", "Trim Partial", "Exit"]),
  suggestedTrailingStop: z.number().positive().nullable(),
  trailingStopBasis: z.string().min(1).max(160),
  nextScaleOutPrice: z.number().positive().nullable(),
  nextScaleOutR: z.number().nullable(),
  scaleOutPlan: z.string().min(1).max(400),
  entryReview: z.string().min(1).max(600),
  rationale: z.string().min(1).max(800),
  riskFlags: z.array(z.string().max(160)).max(6).default([]),
});

export type AiReviewOutput = z.infer<typeof aiReviewOutputSchema>;

function readAiEnv() {
  const baseUrl = (
    process.env.AI_BASE_URL?.trim() || "https://api.openai.com/v1"
  ).replace(/\/+$/, "");
  const apiKey = process.env.AI_API_KEY?.trim() || "";
  const model = process.env.AI_MODEL?.trim() || "";
  return { baseUrl, apiKey, model };
}

export function getAiConfigStatus(): AiConfigStatus {
  const { baseUrl, apiKey, model } = readAiEnv();
  let providerHost: string | null = null;
  try {
    providerHost = new URL(baseUrl).host;
  } catch {
    providerHost = null;
  }
  const configured = Boolean(apiKey && model && providerHost);
  return {
    configured,
    providerHost,
    model: model || null,
  };
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export async function testAiConnection(): Promise<{
  ok: boolean;
  latencyMs: number | null;
  model: string | null;
  error?: string;
}> {
  const { baseUrl, apiKey, model } = readAiEnv();
  if (!apiKey || !model) {
    return {
      ok: false,
      latencyMs: null,
      model: model || null,
      error: "AI_API_KEY and AI_MODEL must be configured in server environment variables.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  const started = Date.now();

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: 8,
        temperature: 0,
        messages: [{ role: "user", content: "Reply OK" }],
      }),
    });

    if (!res.ok) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        model,
        error: `Upstream provider returned HTTP ${res.status}.`,
      };
    }

    return {
      ok: true,
      latencyMs: Date.now() - started,
      model,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      model,
      error: err instanceof Error ? err.message : "Connection failed.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export function buildExitReviewPrompt(
  trade: TradeRow,
  metrics: ComputedTradeMetrics,
  settings: Pick<SettingsRow, "trailEma" | "firstTrimR" | "defaultRiskPct">,
  newsItems: NewsItem[]
): { system: string; user: string } {
  const system = [
    "You are a disciplined US equities swing-trading exit execution and entry review analyst.",
    "Do NOT invent numbers or recalculate P&L/R-multiples; trust the deterministic telemetry provided.",
    "Do NOT hardcode a single rigid playbook — adapt to the trader's direction (LONG or SHORT), strategy, ADR%, stop distance, and configured trailing EMA / trim threshold.",
    "Prioritize concrete actionable price levels: suggestedTrailingStop and nextScaleOutPrice (in USD), with clear risk flags.",
    "Return ONLY valid JSON matching this schema:",
    "{",
    '  "verdict": "Hold" | "Tighten Stop" | "Trim Partial" | "Exit",',
    '  "suggestedTrailingStop": number | null,',
    '  "trailingStopBasis": string,',
    '  "nextScaleOutPrice": number | null,',
    '  "nextScaleOutR": number | null,',
    '  "scaleOutPlan": string,',
    '  "entryReview": string,',
    '  "rationale": string,',
    '  "riskFlags": string[]',
    "}",
  ].join("\n");

  const fmt = (v: number | null | undefined, suffix = "") =>
    v != null && Number.isFinite(v) ? `${v.toFixed(2)}${suffix}` : "unavailable";

  const newsBlock =
    newsItems.length > 0
      ? newsItems
          .map(
            (n, i) =>
              `${i + 1}. ${n.title} (${n.publisher}, ${n.publishedAt ?? "date unknown"})`
          )
          .join("\n")
      : "No recent news available.";

  const user = [
    `Ticker: ${trade.ticker} | Direction: ${trade.direction} | Status: ${trade.status}`,
    `Strategy: ${trade.entryStrategy} | Thesis: ${trade.entryThesis || "none recorded"}`,
    `Entry Price: ${fmt(trade.entryPrice)} | Current Price: ${fmt(trade.currentPrice)} | Active Stop: ${fmt(trade.stopLossPrice)} | Initial 1R Stop: ${fmt(trade.initialStopLossPrice)}`,
    `Open Shares: ${trade.openShares} / ${trade.totalEntryShares} | Hold Days: ${metrics.holdDays}`,
    `Deterministic RR: ${fmt(metrics.rr, "R")} | Initial Risk %: ${fmt(metrics.riskPct, "%")} | Open Heat %: ${fmt(metrics.openRiskPct, "%")}`,
    `Entry ADR %: ${fmt(trade.entryAdrPct, "%")} | Current ADR %: ${fmt(trade.currentAdrPct, "%")} | Stop-Loss ADR %: ${fmt(metrics.stopLossAdrPct, "%")} | Stop Dist %: ${fmt(metrics.stopDistancePct, "%")}`,
    `Moving Averages: EMA9=${fmt(trade.ema9)}, EMA10=${fmt(trade.ema10)}, EMA20=${fmt(trade.ema20)}, EMA50=${fmt(trade.ema50)}, SMA200=${fmt(trade.sma200)}, RSI14=${fmt(trade.rsi14)}`,
    `Trader Playbook Preferences: Trail EMA=${settings.trailEma}, First Trim Target=${settings.firstTrimR}R, Default Risk=${settings.defaultRiskPct}%`,
    `Next Earnings Date: ${trade.nextEarningsDate || "unknown"}`,
    `Recent News:\n${newsBlock}`,
  ].join("\n");

  return { system, user };
}

export async function generateTradeExitReview(
  trade: TradeRow,
  metrics: ComputedTradeMetrics,
  settings: Pick<SettingsRow, "trailEma" | "firstTrimR" | "defaultRiskPct">,
  newsItems: NewsItem[],
  timeoutMs = 20000
): Promise<{ output: AiReviewOutput; modelUsed: string }> {
  const { baseUrl, apiKey, model } = readAiEnv();
  if (!apiKey || !model) {
    throw new AiAgentError(
      "AI_NOT_CONFIGURED",
      "Server-side AI environment variables (AI_API_KEY / AI_MODEL) are not configured."
    );
  }

  const { system, user } = buildExitReviewPrompt(trade, metrics, settings, newsItems);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });

    if (!res.ok) {
      throw new AiAgentError(
        "AI_UPSTREAM_ERROR",
        `AI provider returned HTTP ${res.status}.`
      );
    }

    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      throw new AiAgentError(
        "AI_INVALID_RESPONSE",
        "AI provider returned an empty completion."
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(stripJsonFences(content));
    } catch {
      throw new AiAgentError(
        "AI_INVALID_RESPONSE",
        "AI response was not valid JSON."
      );
    }

    const validated = aiReviewOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AiAgentError(
        "AI_INVALID_RESPONSE",
        "AI JSON did not match expected exit review schema."
      );
    }

    return { output: validated.data, modelUsed: model };
  } catch (err) {
    if (err instanceof AiAgentError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new AiAgentError("AI_TIMEOUT", "AI request timed out.");
    }
    throw new AiAgentError(
      "AI_UPSTREAM_ERROR",
      err instanceof Error ? err.message : "AI request failed."
    );
  } finally {
    clearTimeout(timer);
  }
}
