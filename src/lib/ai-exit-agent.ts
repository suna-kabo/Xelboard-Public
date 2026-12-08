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
  models: string[];
}

export const OPENROUTER_FREE_ROTATION = [
  "google/gemma-4-26b-a4b-it:free",
  "google/gemma-4-31b-it:free",
  "nvidia/nemotron-3.5-lightning:free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
];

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
  const rawModels = (process.env.AI_MODEL?.trim() || "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

  const isOpenRouter = baseUrl.toLowerCase().includes("openrouter.ai");
  const models = isOpenRouter
    ? [...new Set([...rawModels, ...OPENROUTER_FREE_ROTATION])]
    : rawModels;

  return { baseUrl, apiKey, models };
}

export function getAiConfigStatus(): AiConfigStatus {
  const { baseUrl, apiKey, models } = readAiEnv();
  let providerHost: string | null = null;
  try {
    providerHost = new URL(baseUrl).host;
  } catch {
    providerHost = null;
  }
  const configured = Boolean(apiKey && models.length > 0 && providerHost);
  return {
    configured,
    providerHost,
    model: models[0] ?? null,
    models,
  };
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export async function testAiConnection(): Promise<{
  ok: boolean;
  latencyMs: number | null;
  model: string | null;
  error?: string;
}> {
  const { baseUrl, apiKey, models } = readAiEnv();
  if (!apiKey || models.length === 0) {
    return {
      ok: false,
      latencyMs: null,
      model: models[0] ?? null,
      error: "AI_API_KEY and AI_MODEL must be configured in server environment variables.",
    };
  }

  let lastError = "Connection failed.";
  const started = Date.now();

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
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

      if (res.ok) {
        return {
          ok: true,
          latencyMs: Date.now() - started,
          model,
        };
      }
      lastError = `${model} returned HTTP ${res.status}.`;
    } catch (err) {
      lastError = `${model}: ${err instanceof Error ? err.message : "timeout/network error"}`;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    latencyMs: Date.now() - started,
    model: models[0] ?? null,
    error: lastError,
  };
}

export function buildExitReviewPrompt(
  trade: TradeRow,
  metrics: ComputedTradeMetrics,
  settings: Pick<SettingsRow, "firstTrimR" | "defaultRiskPct">,
  newsItems: NewsItem[]
): { system: string; user: string } {
  const system = [
    "You are a concise US equities swing-trading exit execution and entry review analyst.",
    "Do NOT invent numbers or recalculate P&L/R-multiples; trust the deterministic telemetry provided.",
    "Adapt to the trader's direction (LONG or SHORT), strategy, ADR%, stop distance, and trim threshold.",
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
    `Trader Playbook Preferences: First Trim Target=${settings.firstTrimR}R, Default Risk=${settings.defaultRiskPct}%`,
    `Next Earnings Date: ${trade.nextEarningsDate || "unknown"}`,
    `Recent News:\n${newsBlock}`,
  ].join("\n");

  return { system, user };
}

export async function generateTradeExitReview(
  trade: TradeRow,
  metrics: ComputedTradeMetrics,
  settings: Pick<SettingsRow, "firstTrimR" | "defaultRiskPct">,
  newsItems: NewsItem[],
  timeoutPerModelMs = 12000
): Promise<{ output: AiReviewOutput; modelUsed: string }> {
  const { baseUrl, apiKey, models } = readAiEnv();
  if (!apiKey || models.length === 0) {
    throw new AiAgentError(
      "AI_NOT_CONFIGURED",
      "Server-side AI environment variables (AI_API_KEY / AI_MODEL) are not configured."
    );
  }

  const { system, user } = buildExitReviewPrompt(trade, metrics, settings, newsItems);
  let lastError: AiAgentError | null = null;

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutPerModelMs);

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
        lastError = new AiAgentError(
          "AI_UPSTREAM_ERROR",
          `${model} returned HTTP ${res.status}.`
        );
        continue;
      }

      const payload = (await res.json()) as {
        choices?: Array<{ message?: { content?: string | null } }>;
      };
      const content = payload.choices?.[0]?.message?.content;
      if (!content) {
        lastError = new AiAgentError(
          "AI_INVALID_RESPONSE",
          `${model} returned an empty completion.`
        );
        continue;
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(stripJsonFences(content));
      } catch {
        lastError = new AiAgentError(
          "AI_INVALID_RESPONSE",
          `${model} response was not valid JSON.`
        );
        continue;
      }

      const validated = aiReviewOutputSchema.safeParse(parsedJson);
      if (!validated.success) {
        lastError = new AiAgentError(
          "AI_INVALID_RESPONSE",
          `${model} JSON did not match expected exit review schema.`
        );
        continue;
      }

      return { output: validated.data, modelUsed: model };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        lastError = new AiAgentError("AI_TIMEOUT", `${model} timed out.`);
      } else {
        lastError = new AiAgentError(
          "AI_UPSTREAM_ERROR",
          err instanceof Error ? err.message : `${model} request failed.`
        );
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw (
    lastError ??
    new AiAgentError("AI_UPSTREAM_ERROR", "All configured AI models failed.")
  );
}
