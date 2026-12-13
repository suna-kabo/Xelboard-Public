import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureSchema, getDb } from "@/db";
import { fills, trades } from "@/db/schema";
import { getOrCreateSettings } from "@/lib/sync-service";
import { computeTradeMetrics } from "@/lib/trade-math";

const patchTradeSchema = z.object({
  stopLossPrice: z.number().positive().nullable().optional(),
  initialStopLossPrice: z.number().positive().nullable().optional(),
  entryAccountEquity: z.number().positive().nullable().optional(),
  entryStrategy: z.string().min(1).max(60).optional(),
  theme: z.string().max(60).nullable().optional(),
  entryThesis: z.string().max(4000).optional(),
  executionGrade: z.enum(["A+", "A", "B", "C", "F"]).nullable().optional(),
  disciplineTags: z.array(z.string().max(40)).max(12).optional(),
  disciplineNotes: z.string().max(4000).optional(),
  nextEarningsDate: z.string().max(32).nullable().optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const decodedId = decodeURIComponent(id);
  await ensureSchema();
  const db = getDb();
  const currentSettings = await getOrCreateSettings();

  const [trade] = await db.select().from(trades).where(eq(trades.id, decodedId));
  if (!trade) {
    return NextResponse.json({ error: "Trade not found." }, { status: 404 });
  }

  const tradeFills = await db
    .select()
    .from(fills)
    .where(eq(fills.tradeId, decodedId))
    .orderBy(asc(fills.executedAt));

  return NextResponse.json({
    trade: {
      ...trade,
      fills: tradeFills,
      metrics: computeTradeMetrics(trade, currentSettings),
    },
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const decodedId = decodeURIComponent(id);
    const body = await request.json();
    const parsed = patchTradeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid trade update payload." },
        { status: 400 }
      );
    }

    await ensureSchema();
    const db = getDb();
    const [existing] = await db.select().from(trades).where(eq(trades.id, decodedId));
    if (!existing) {
      return NextResponse.json({ error: "Trade not found." }, { status: 404 });
    }

    const nextStop =
      parsed.data.stopLossPrice !== undefined
        ? parsed.data.stopLossPrice
        : existing.stopLossPrice;
    const nextInitialStop =
      parsed.data.initialStopLossPrice !== undefined
        ? parsed.data.initialStopLossPrice
        : existing.initialStopLossPrice ?? nextStop;
    const nextEntryAccountEquity =
      parsed.data.entryAccountEquity !== undefined
        ? parsed.data.entryAccountEquity
        : existing.entryAccountEquity;

    const [updated] = await db
      .update(trades)
      .set({
        stopLossPrice: nextStop,
        initialStopLossPrice: nextInitialStop,
        entryAccountEquity: nextEntryAccountEquity,
        entryStrategy: parsed.data.entryStrategy ?? existing.entryStrategy,
        theme:
          parsed.data.theme !== undefined
            ? parsed.data.theme?.trim() || null
            : existing.theme,
        entryThesis: parsed.data.entryThesis ?? existing.entryThesis,
        executionGrade:
          parsed.data.executionGrade !== undefined
            ? parsed.data.executionGrade
            : existing.executionGrade,
        disciplineTags: parsed.data.disciplineTags ?? existing.disciplineTags,
        disciplineNotes: parsed.data.disciplineNotes ?? existing.disciplineNotes,
        nextEarningsDate:
          parsed.data.nextEarningsDate !== undefined
            ? parsed.data.nextEarningsDate
            : existing.nextEarningsDate,
        updatedAt: new Date(),
      })
      .where(eq(trades.id, decodedId))
      .returning();

    const currentSettings = await getOrCreateSettings();
    const tradeFills = await db
      .select()
      .from(fills)
      .where(eq(fills.tradeId, decodedId))
      .orderBy(asc(fills.executedAt));

    return NextResponse.json({
      trade: {
        ...updated,
        fills: tradeFills,
        metrics: computeTradeMetrics(updated, currentSettings),
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to update trade." },
      { status: 500 }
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

  const deleted = await db
    .delete(trades)
    .where(eq(trades.id, decodedId))
    .returning();

  if (deleted.length === 0) {
    return NextResponse.json({ error: "Trade not found." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
