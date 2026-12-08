import { describe, it, expect, vi, afterEach } from "vitest";
import {
  AiAgentError,
  buildExitReviewPrompt,
  chatTradeExitCoach,
  generateTradeExitReview,
  getAiConfigStatus,
} from "./ai-exit-agent";
import { computeTradeMetrics } from "./trade-math";
import type { TradeRow } from "@/db/schema";

const sampleTrade: TradeRow = {
  id: "IBKR::NVDA::1",
  ticker: "NVDA",
  broker: "IBKR",
  direction: "LONG",
  status: "OPEN",
  entryStrategy: "ORH Breakout",
  entryThesis: "Tight flag above base",
  entryDate: new Date("2026-12-01T14:30:00Z"),
  exitDate: null,
  entryPrice: 124.5,
  exitPrice: null,
  openShares: 100,
  totalEntryShares: 100,
  realizedPnl: 0,
  stopLossPrice: 120.8,
  initialStopLossPrice: 120.8,
  currentPrice: 136.0,
  entryAdrPct: 4.1,
  currentAdrPct: 4.2,
  ema9: null,
  ema10: null,
  ema20: null,
  ema50: null,
  sma200: null,
  rsi14: null,
  nextEarningsDate: "2027-02-24",
  sector: "Semiconductors",
  executionGrade: "A",
  disciplineTags: ["Followed Plan"],
  disciplineNotes: "",
  telemetryUpdatedAt: null,
  createdAt: new Date("2026-12-01T14:30:00Z"),
  updatedAt: new Date("2026-12-01T14:30:00Z"),
};

const sampleSettings = {
  accountEquity: 100000,
  defaultRiskPct: 1,
  trailEma: "none",
  firstTrimR: 3,
};

describe("ai-exit-agent", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.AI_BASE_URL;
    delete process.env.AI_API_KEY;
    delete process.env.AI_MODEL;
  });

  it("redacts API key and auto-appends Groq rotation models", async () => {
    delete process.env.AI_API_KEY;
    delete process.env.AI_MODEL;
    expect(getAiConfigStatus().configured).toBe(false);

    const metrics = computeTradeMetrics(sampleTrade, sampleSettings);
    await expect(
      generateTradeExitReview(sampleTrade, metrics, sampleSettings, [])
    ).rejects.toMatchObject({ code: "AI_NOT_CONFIGURED" });

    process.env.AI_BASE_URL = "https://api.groq.com/openai/v1";
    process.env.AI_API_KEY = "gsk_super_secret";
    process.env.AI_MODEL = "llama-3.3-70b-versatile";

    const status = getAiConfigStatus();
    expect(status.configured).toBe(true);
    expect(status.providerHost).toBe("api.groq.com");
    expect(status.models).toEqual([
      "llama-3.3-70b-versatile",
      "llama-3.1-8b-instant",
    ]);
    expect(JSON.stringify(status)).not.toContain("gsk_super_secret");
  });

  it("builds prompt without EMA/RSI noise and includes deterministic position sizing & news", () => {
    const metrics = computeTradeMetrics(sampleTrade, sampleSettings);
    const prompt = buildExitReviewPrompt(sampleTrade, metrics, sampleSettings, [
      {
        title: "NVDA ships Blackwell cluster",
        publisher: "Reuters",
        link: "https://example.com/1",
        publishedAt: null,
      },
    ]);
    expect(prompt.user).toContain("Direction: LONG");
    expect(prompt.user).toContain("Position Size:");
    expect(prompt.user).toContain("NVDA ships Blackwell cluster");
    expect(prompt.user).not.toContain("RSI14=");
    expect(prompt.user).not.toContain("EMA9=");
  });

  it("auto-rotates on 429 during chatTradeExitCoach and returns reply + modelUsed", async () => {
    process.env.AI_BASE_URL = "https://api.groq.com/openai/v1";
    process.env.AI_API_KEY = "gsk_test";
    process.env.AI_MODEL = "llama-3.3-70b-versatile";

    const metrics = computeTradeMetrics(sampleTrade, sampleSettings);

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("Rate Limited", { status: 429 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: "• Tighten Stop-Loss to **$128.50**\n• Trim 25% near **$143.00 (+5R)**",
                },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const res = await chatTradeExitCoach(
      sampleTrade,
      metrics,
      sampleSettings,
      [],
      [],
      "Should I hold or tighten stop?"
    );
    expect(res.modelUsed).toBe("llama-3.1-8b-instant");
    expect(res.reply).toContain("$128.50");
  });

  it("passes reasoning effort none for OpenRouter, skips empty completions, and returns resolved model", async () => {
    process.env.AI_BASE_URL = "https://openrouter.ai/api/v1";
    process.env.AI_API_KEY = "sk-or-v1-test";
    process.env.AI_MODEL = "nvidia/nemotron-3.5-lightning:free";

    const metrics = computeTradeMetrics(sampleTrade, sampleSettings);

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: null,
                  reasoning: "Thinking...",
                },
                finish_reason: "length",
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            model: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
            choices: [
              {
                message: {
                  content: "• Hold position, keep Stop-Loss at **$120.80**",
                },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const res = await chatTradeExitCoach(
      sampleTrade,
      metrics,
      sampleSettings,
      [],
      [],
      "Hold or exit?"
    );

    expect(res.modelUsed).toBe("nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free");
    expect(res.reply).toContain("$120.80");

    const firstInit = fetchSpy.mock.calls[0]?.[1];
    const parsedBody = JSON.parse(String(firstInit?.body ?? "{}")) as {
      reasoning?: { effort?: string };
    };
    expect(parsedBody.reasoning).toEqual({ effort: "none" });
  });

  it("auto-configures OpenRouter when only an sk-or-* AI_API_KEY is provided", () => {
    delete process.env.AI_BASE_URL;
    delete process.env.AI_MODEL;
    process.env.AI_API_KEY = "sk-or-v1-only-key-test";

    const status = getAiConfigStatus();
    expect(status.configured).toBe(true);
    expect(status.providerHost).toBe("openrouter.ai");
    expect(status.models[0]).toBe("nvidia/nemotron-3.5-lightning:free");
  });

  it("throws AiAgentError when all candidate models fail", async () => {
    process.env.AI_BASE_URL = "https://api.openai.com/v1";
    process.env.AI_API_KEY = "sk-test";
    process.env.AI_MODEL = "model-a";

    const metrics = computeTradeMetrics(sampleTrade, sampleSettings);
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Too Many Requests", { status: 429 })
    );
    await expect(
      generateTradeExitReview(sampleTrade, metrics, sampleSettings, [])
    ).rejects.toBeInstanceOf(AiAgentError);
  });
});
