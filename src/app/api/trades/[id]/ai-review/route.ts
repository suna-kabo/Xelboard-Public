import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { ensureSchema, getDb } from "@/db";
import { aiReviews, trades } from "@/db/schema";
import { getOrCreateSettings } from "@/lib/sync-service";
import { computeTradeMetrics } from "@/lib/trade-math";
import { fetchTickerNews } from "@/lib/news";
import { AiAgentError, generateTradeExitReview } from "@/lib/ai-exit-agent";

export const maxDuration = 60;

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const decodedId = decodeURIComponent(id);
  await ensureSchema();
  const db = getDb();

  const [review] = await db
    .select()
    .from(aiReviews)
    .where(eq(aiReviews.tradeId, decodedId))
    .orderBy(desc(aiReviews.createdAt))
    .limit(1);

  return NextResponse.json({ review: review ?? null });
}

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const decodedId = decodeURIComponent(id);
  await ensureSchema();
  const db = getDb();

  const [trade] = await db.select().from(trades).where(eq(trades.id, decodedId));
  if (!trade) {
    return NextResponse.json({ error: "Trade not found." }, { status: 404 });
  }

  const currentSettings = await getOrCreateSettings();
  const metrics = computeTradeMetrics(trade, currentSettings);
  const news = await fetchTickerNews(trade.ticker, 5);

  try {
    const { output, modelUsed } = await generateTradeExitReview(
      trade,
      metrics,
      currentSettings,
      news.items
    );

    const [saved] = await db
      .insert(aiReviews)
      .values({
        id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tradeId: trade.id,
        verdict: output.verdict,
        suggestedTrailingStop: output.suggestedTrailingStop,
        trailingStopBasis: output.trailingStopBasis,
        nextScaleOutPrice: output.nextScaleOutPrice,
        nextScaleOutR: output.nextScaleOutR,
        scaleOutPlan: output.scaleOutPlan,
        entryReview: output.entryReview,
        rationale: output.rationale,
        riskFlags: output.riskFlags,
        newsItems: news.items,
        modelUsed,
      })
      .returning();

    return NextResponse.json({
      review: saved,
      newsOk: news.ok,
    });
  } catch (err) {
    if (err instanceof AiAgentError) {
      const status =
        err.code === "AI_NOT_CONFIGURED"
          ? 503
          : err.code === "AI_TIMEOUT"
          ? 504
          : 502;
      return NextResponse.json(
        { code: err.code, error: err.message, newsItems: news.items, newsOk: news.ok },
        { status }
      );
    }
    return NextResponse.json(
      { code: "AI_UPSTREAM_ERROR", error: "AI review failed.", newsItems: news.items, newsOk: news.ok },
      { status: 502 }
    );
  }
}
