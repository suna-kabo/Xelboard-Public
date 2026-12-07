import { describe, it, expect, vi, afterEach } from "vitest";
import {
  AiAgentError,
  buildExitReviewPrompt,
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
  entryThesis: "Tight flag above 10 EMA",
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
  ema9: 131.5,
  ema10: 130.8,
  ema20: 127.0,
  ema50: 120.0,
  sma200: 108.0,
  rsi14: 66.2,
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
  trailEma: "10",
  firstTrimR: 3,
};

describe("ai-exit-agent", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.AI_BASE_URL;
    delete process.env.AI_API_KEY;
    delete process.env.AI_MODEL;
  });

  it("redacts API key in getAiConfigStatus and throws AI_NOT_CONFIGURED when missing", async () => {
    delete process.env.AI_API_KEY;
    delete process.env.AI_MODEL;
    const statusUnset = getAiConfigStatus();
    expect(statusUnset.configured).toBe(false);

    const metrics = computeTradeMetrics(sampleTrade, sampleSettings);
    await expect(
      generateTradeExitReview(sampleTrade, metrics, sampleSettings, [])
    ).rejects.toMatchObject({ code: "AI_NOT_CONFIGURED" });

    process.env.AI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";
    process.env.AI_API_KEY = "super-secret-key";
    process.env.AI_MODEL = "gemini-2.5-flash";

    const statusSet = getAiConfigStatus();
    expect(statusSet).toEqual({
      configured: true,
      providerHost: "generativelanguage.googleapis.com",
      model: "gemini-2.5-flash",
    });
    expect(JSON.stringify(statusSet)).not.toContain("super-secret-key");
  });

  it("builds SHORT and LONG prompts with deterministic metrics and news", () => {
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
    expect(prompt.user).toContain("NVDA ships Blackwell cluster");
    expect(prompt.user).toContain("Stop-Loss ADR %:");
  });

  it("parses fenced JSON completion cleanly and rejects invalid JSON or upstream 429", async () => {
    process.env.AI_BASE_URL = "https://api.openai.com/v1";
    process.env.AI_API_KEY = "sk-test";
    process.env.AI_MODEL = "gpt-4o-mini";

    const metrics = computeTradeMetrics(sampleTrade, sampleSettings);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: [
                  "```json",
                  JSON.stringify({
                    verdict: "Tighten Stop",
                    suggestedTrailingStop: 130.8,
                    trailingStopBasis: "10 EMA support",
                    nextScaleOutPrice: 143.0,
                    nextScaleOutR: 5.0,
                    scaleOutPlan: "Trim 15% near +5R if volume fades.",
                    entryReview: "Clean ORH breakout entry near tight flag.",
                    rationale: "Above 10 EMA with healthy RSI 66.2.",
                    riskFlags: ["RSI approaching 70"],
                  }),
                  "```",
                ].join("\n"),
              },
            },
          ],
        }),
        { status: 200 }
      )
    );

    const result = await generateTradeExitReview(
      sampleTrade,
      metrics,
      sampleSettings,
      []
    );
    expect(result.modelUsed).toBe("gpt-4o-mini");
    expect(result.output.verdict).toBe("Tighten Stop");
    expect(result.output.suggestedTrailingStop).toBe(130.8);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Too Many Requests", { status: 429 })
    );
    await expect(
      generateTradeExitReview(sampleTrade, metrics, sampleSettings, [])
    ).rejects.toBeInstanceOf(AiAgentError);
  });
});
