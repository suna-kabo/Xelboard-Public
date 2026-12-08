import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureSchema, getDb } from "@/db";
import { aiChatMessages, trades } from "@/db/schema";
import { getOrCreateSettings } from "@/lib/sync-service";
import { computeTradeMetrics } from "@/lib/trade-math";
import { fetchTickerNews } from "@/lib/news";
import { AiAgentError, chatTradeExitCoach } from "@/lib/ai-exit-agent";

export const maxDuration = 60;

const postChatSchema = z.object({
  message: z.string().trim().min(1).max(2000),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const decodedId = decodeURIComponent(id);
  await ensureSchema();
  const db = getDb();

  const messages = await db
    .select()
    .from(aiChatMessages)
    .where(eq(aiChatMessages.tradeId, decodedId))
    .orderBy(asc(aiChatMessages.createdAt));

  return NextResponse.json({ messages });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const decodedId = decodeURIComponent(id);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = postChatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Message is required." }, { status: 400 });
  }

  await ensureSchema();
  const db = getDb();

  const [trade] = await db.select().from(trades).where(eq(trades.id, decodedId));
  if (!trade) {
    return NextResponse.json({ error: "Trade not found." }, { status: 404 });
  }

  const [currentSettings, history, news] = await Promise.all([
    getOrCreateSettings(),
    db
      .select()
      .from(aiChatMessages)
      .where(eq(aiChatMessages.tradeId, decodedId))
      .orderBy(asc(aiChatMessages.createdAt)),
    fetchTickerNews(trade.ticker, 4, 3500),
  ]);

  const metrics = computeTradeMetrics(trade, currentSettings);

  try {
    const { reply, modelUsed } = await chatTradeExitCoach(
      trade,
      metrics,
      currentSettings,
      news.items,
      history,
      parsed.data.message
    );

    const now = Date.now();
    const [userMsg] = await db
      .insert(aiChatMessages)
      .values({
        id: `msg-${now}-u-${Math.random().toString(36).slice(2, 6)}`,
        tradeId: trade.id,
        role: "user",
        content: parsed.data.message,
        modelUsed: null,
        createdAt: new Date(now),
      })
      .returning();

    const [assistantMsg] = await db
      .insert(aiChatMessages)
      .values({
        id: `msg-${now + 1}-a-${Math.random().toString(36).slice(2, 6)}`,
        tradeId: trade.id,
        role: "assistant",
        content: reply,
        modelUsed,
        createdAt: new Date(now + 1),
      })
      .returning();

    return NextResponse.json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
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
        { code: err.code, error: err.message },
        { status }
      );
    }
    return NextResponse.json(
      { code: "AI_UPSTREAM_ERROR", error: "AI chat failed." },
      { status: 502 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const decodedId = decodeURIComponent(id);
  await ensureSchema();
  const db = getDb();

  await db.delete(aiChatMessages).where(eq(aiChatMessages.tradeId, decodedId));
  return NextResponse.json({ ok: true });
}
