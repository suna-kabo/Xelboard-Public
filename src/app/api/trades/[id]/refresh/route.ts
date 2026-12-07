import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { ensureSchema, getDb } from "@/db";
import { fills, trades } from "@/db/schema";
import { fetchTickerTelemetry } from "@/lib/market-data";
import { getOrCreateSettings } from "@/lib/sync-service";
import { computeTradeMetrics } from "@/lib/trade-math";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const decodedId = decodeURIComponent(id);
  await ensureSchema();
  const db = getDb();

  const [existing] = await db.select().from(trades).where(eq(trades.id, decodedId));
  if (!existing) {
    return NextResponse.json({ error: "Trade not found." }, { status: 404 });
  }

  const telemetry = await fetchTickerTelemetry(existing.ticker);
  const now = new Date();

  const [updated] = await db
    .update(trades)
    .set({
      currentPrice: telemetry.ok ? telemetry.currentPrice : existing.currentPrice,
      currentAdrPct: telemetry.ok ? telemetry.currentAdrPct : existing.currentAdrPct,
      entryAdrPct: existing.entryAdrPct ?? telemetry.currentAdrPct,
      ema9: telemetry.ok ? telemetry.ema9 : existing.ema9,
      ema10: telemetry.ok ? telemetry.ema10 : existing.ema10,
      ema20: telemetry.ok ? telemetry.ema20 : existing.ema20,
      ema50: telemetry.ok ? telemetry.ema50 : existing.ema50,
      sma200: telemetry.ok ? telemetry.sma200 : existing.sma200,
      rsi14: telemetry.ok ? telemetry.rsi14 : existing.rsi14,
      telemetryUpdatedAt: telemetry.ok ? now : existing.telemetryUpdatedAt,
      updatedAt: now,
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
    ok: telemetry.ok,
    trade: {
      ...updated,
      fills: tradeFills,
      metrics: computeTradeMetrics(updated, currentSettings),
    },
  });
}
