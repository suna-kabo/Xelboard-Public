import { z } from "zod";
import type { AiChatMessageRow, NewsItem, SettingsRow, TradeRow } from "@/db/schema";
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

export const GROQ_FREE_ROTATION = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
];

export const OPENROUTER_FREE_ROTATION = [
  "nvidia/nemotron-3.5-lightning:free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
  "openrouter/free",
  "google/gemma-4-26b-a4b-it:free",
  "google/gemma-4-31b-it:free",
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
  const apiKey = process.env.AI_API_KEY?.trim() || "";
  const explicitBaseUrl = process.env.AI_BASE_URL?.trim();
  const baseUrl = (
    explicitBaseUrl ||
    (apiKey.startsWith("sk-or-")
      ? "https://openrouter.ai/api/v1"
      : "https://api.openai.com/v1")
  ).replace(/\/+$/, "");
  const rawModels = (process.env.AI_MODEL?.trim() || "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

  const lowerUrl = baseUrl.toLowerCase();
  let models = rawModels;
  if (lowerUrl.includes("groq.com")) {
    models = [...new Set([...rawModels, ...GROQ_FREE_ROTATION])];
  } else if (lowerUrl.includes("openrouter.ai")) {
    models = [...new Set([...rawModels, ...OPENROUTER_FREE_ROTATION])];
  }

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

interface ChatMessagePayload {
  role: "system" | "user" | "assistant";
  content: string;
}

async function callChatCompletionWithRotation<T>(options: {
  messages: ChatMessagePayload[];
  temperature: number;
  maxTokens?: number;
  timeoutPerModelMs: number;
  parseContent: (raw: string, model: string) => T;
}): Promise<{ result: T; modelUsed: string; latencyMs: number }> {
  const { baseUrl, apiKey, models } = readAiEnv();
  if (!apiKey || models.length === 0) {
    throw new AiAgentError(
      "AI_NOT_CONFIGURED",
      "Server-side AI environment variables (AI_API_KEY / AI_MODEL) are not configured."
    );
  }

  const isOpenRouter = baseUrl.toLowerCase().includes("openrouter.ai");
  const started = Date.now();
  let lastError: AiAgentError | null = null;

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutPerModelMs);

    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          ...(isOpenRouter
            ? {
                "HTTP-Referer":
                  process.env.JOURNAL_APP_URL?.trim() || "https://xelboard.vercel.app",
                "X-Title": "Xelboard",
              }
            : {}),
        },
        body: JSON.stringify({
          model,
          temperature: options.temperature,
          ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
          ...(isOpenRouter ? { reasoning: { effort: "none" } } : {}),
          messages: options.messages,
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
        model?: string;
        choices?: Array<{ message?: { content?: string | null } }>;
      };
      const content = payload.choices?.[0]?.message?.content;
      if (!content || !content.trim()) {
        lastError = new AiAgentError(
          "AI_INVALID_RESPONSE",
          `${model} returned an empty completion.`
        );
        continue;
      }

      const actualModel = payload.model || model;
      const parsed = options.parseContent(content, actualModel);
      return {
        result: parsed,
        modelUsed: actualModel,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      if (err instanceof AiAgentError) {
        lastError = err;
      } else if (err instanceof Error && err.name === "AbortError") {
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

export async function testAiConnection(): Promise<{
  ok: boolean;
  latencyMs: number | null;
  model: string | null;
  error?: string;
}> {
  const status = getAiConfigStatus();
  if (!status.configured) {
    return {
      ok: false,
      latencyMs: null,
      model: status.model,
      error:
        "AI_API_KEY and AI_MODEL must be configured in server environment variables.",
    };
  }

  try {
    const res = await callChatCompletionWithRotation({
      messages: [{ role: "user", content: "Reply OK" }],
      temperature: 0,
      maxTokens: 64,
      timeoutPerModelMs: 12000,
      parseContent: (raw) => raw.trim(),
    });
    return {
      ok: true,
      latencyMs: res.latencyMs,
      model: res.modelUsed,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: null,
      model: status.model,
      error: err instanceof Error ? err.message : "Connection failed.",
    };
  }
}

function buildTradeTelemetryContext(
  trade: TradeRow,
  metrics: ComputedTradeMetrics,
  settings: Pick<SettingsRow, "accountEquity" | "firstTrimR" | "defaultRiskPct">,
  newsItems: NewsItem[]
): string {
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

  return [
    `Ticker: ${trade.ticker} | Direction: ${trade.direction} | Status: ${trade.status}`,
    `Strategy: ${trade.entryStrategy} | Thesis: ${trade.entryThesis || "none recorded"}`,
    `Account Value: $${settings.accountEquity.toFixed(2)} | Position Size: ${fmt(metrics.positionValue)} (${fmt(metrics.positionSizePct, "%")} of account, ${trade.openShares} open shares / ${trade.totalEntryShares} total)`,
    `Entry Price: ${fmt(trade.entryPrice)} | Current Price: ${fmt(trade.currentPrice)} | Active Stop: ${fmt(trade.stopLossPrice)} | Initial 1R Stop: ${fmt(trade.initialStopLossPrice)}`,
    `Hold Days: ${metrics.holdDays} | Deterministic RR: ${fmt(metrics.rr, "R")} | Initial Risk %: ${fmt(metrics.riskPct, "%")} | Open Heat %: ${fmt(metrics.openRiskPct, "%")}`,
    `Entry ADR %: ${fmt(trade.entryAdrPct, "%")} | Current ADR %: ${fmt(trade.currentAdrPct, "%")} | Stop-Loss ADR %: ${fmt(metrics.stopLossAdrPct, "%")} | Stop Dist %: ${fmt(metrics.stopDistancePct, "%")}`,
    `Trader Preferences: First Trim Target=${settings.firstTrimR}R, Default Risk=${settings.defaultRiskPct}%`,
    `Silent Background News (use to judge catalyst/risk, do not dump raw URLs):\n${newsBlock}`,
  ].join("\n");
}

export function buildExitReviewPrompt(
  trade: TradeRow,
  metrics: ComputedTradeMetrics,
  settings: Pick<SettingsRow, "accountEquity" | "firstTrimR" | "defaultRiskPct">,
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

  return {
    system,
    user: buildTradeTelemetryContext(trade, metrics, settings, newsItems),
  };
}

export async function generateTradeExitReview(
  trade: TradeRow,
  metrics: ComputedTradeMetrics,
  settings: Pick<SettingsRow, "accountEquity" | "firstTrimR" | "defaultRiskPct">,
  newsItems: NewsItem[],
  timeoutPerModelMs = 12000
): Promise<{ output: AiReviewOutput; modelUsed: string }> {
  const { system, user } = buildExitReviewPrompt(trade, metrics, settings, newsItems);

  const { result, modelUsed } = await callChatCompletionWithRotation({
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature: 0.2,
    timeoutPerModelMs,
    parseContent: (raw, model) => {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(stripJsonFences(raw));
      } catch {
        throw new AiAgentError(
          "AI_INVALID_RESPONSE",
          `${model} response was not valid JSON.`
        );
      }
      const validated = aiReviewOutputSchema.safeParse(parsedJson);
      if (!validated.success) {
        throw new AiAgentError(
          "AI_INVALID_RESPONSE",
          `${model} JSON did not match expected exit review schema.`
        );
      }
      return validated.data;
    },
  });

  return { output: result, modelUsed };
}

export async function chatTradeExitCoach(
  trade: TradeRow,
  metrics: ComputedTradeMetrics,
  settings: Pick<SettingsRow, "accountEquity" | "firstTrimR" | "defaultRiskPct">,
  newsItems: NewsItem[],
  history: Pick<AiChatMessageRow, "role" | "content">[],
  userMessage: string,
  timeoutPerModelMs = 12000
): Promise<{ reply: string; modelUsed: string }> {
  const telemetryContext = buildTradeTelemetryContext(
    trade,
    metrics,
    settings,
    newsItems
  );

  const system = [
    "You are a fast, disciplined US equities swing-trading exit coach.",
    "Reply in short, scannable bullet points with concrete USD price levels (Hold / Tighten Stop / Trim Partial / Exit).",
    "Match the user's language: if the user writes in Chinese/Cantonese, reply in natural Cantonese keeping technical trading terms (Stop-Loss, R-multiple, ADR %, Trim, Hold, Breakout) in English; if English, reply in concise English.",
    "Trust the deterministic telemetry below — never invent or recalculate P&L/R-multiples. Do not print raw URLs from background news.",
    "",
    "CURRENT POSITION TELEMETRY:",
    telemetryContext,
  ].join("\n");

  const recentHistory: ChatMessagePayload[] = history.slice(-8).map((m) => ({
    role: m.role === "assistant" ? "assistant" : "user",
    content: m.content,
  }));

  const { result, modelUsed } = await callChatCompletionWithRotation({
    messages: [
      { role: "system", content: system },
      ...recentHistory,
      { role: "user", content: userMessage },
    ],
    temperature: 0.25,
    maxTokens: 700,
    timeoutPerModelMs,
    parseContent: (raw) => raw.trim(),
  });

  return { reply: result, modelUsed };
}
