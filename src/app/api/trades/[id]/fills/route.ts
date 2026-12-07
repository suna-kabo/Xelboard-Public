import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureSchema, getDb } from "@/db";
import { fills, trades } from "@/db/schema";
import { groupFillsIntoRoundTrips, type RawFillInput } from "@/lib/round-trip";
import { getOrCreateSettings } from "@/lib/sync-service";
import { computeTradeMetrics } from "@/lib/trade-math";

const recordFillSchema = z.object({
  side: z.enum(["BUY", "SELL"]),
  quantity: z.number().positive(),
  price: z.number().positive(),
  commission: z.number().min(0).default(0),
  executedAt: z.string().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const decodedId = decodeURIComponent(id);
    const body = await request.json();
    const parsed = recordFillSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid fill payload." },
        { status: 400 }
      );
    }

    await ensureSchema();
    const db = getDb();
    const [trade] = await db
      .select()
      .from(trades)
      .where(eq(trades.id, decodedId));

    if (!trade) {
      return NextResponse.json({ error: "Trade not found." }, { status: 404 });
    }

    const isLong = trade.direction === "LONG";
    const isExitSide =
      (isLong && parsed.data.side === "SELL") ||
      (!isLong && parsed.data.side === "BUY");

    if (isExitSide && parsed.data.quantity > trade.openShares + 1e-8) {
      return NextResponse.json(
        {
          error: `Exit quantity (${parsed.data.quantity}) exceeds open shares (${trade.openShares}).`,
        },
        { status: 400 }
      );
    }

    const executedAt = parsed.data.executedAt
      ? new Date(parsed.data.executedAt)
      : new Date();
    const fillId = `${trade.id}::manual-${Date.now()}`;

    await db.insert(fills).values({
      id: fillId,
      tradeId: trade.id,
      externalFillId: fillId,
      broker: trade.broker,
      ticker: trade.ticker,
      side: parsed.data.side,
      quantity: parsed.data.quantity,
      price: parsed.data.price,
      commission: parsed.data.commission,
      executedAt,
    });

    const allFills = await db
      .select()
      .from(fills)
      .where(eq(fills.tradeId, trade.id))
      .orderBy(asc(fills.executedAt));

    const rawInputs: RawFillInput[] = allFills.map((f) => ({
      externalFillId: f.externalFillId,
      broker: f.broker as RawFillInput["broker"],
      ticker: f.ticker,
      side: f.side as RawFillInput["side"],
      quantity: f.quantity,
      price: f.price,
      commission: f.commission,
      executedAt: f.executedAt,
    }));

    const [recomputed] = groupFillsIntoRoundTrips(rawInputs);
    if (!recomputed) {
      return NextResponse.json(
        { error: "Failed to recompute round-trip." },
        { status: 500 }
      );
    }

    const [updated] = await db
      .update(trades)
      .set({
        entryPrice: recomputed.entryPrice,
        exitPrice: recomputed.exitPrice,
        openShares: recomputed.openShares,
        totalEntryShares: recomputed.totalEntryShares,
        realizedPnl: recomputed.realizedPnl,
        status: recomputed.status,
        exitDate: recomputed.exitDate,
        updatedAt: new Date(),
      })
      .where(eq(trades.id, trade.id))
      .returning();

    const currentSettings = await getOrCreateSettings();

    return NextResponse.json({
      trade: {
        ...updated,
        fills: allFills,
        metrics: computeTradeMetrics(updated, currentSettings),
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to record fill." },
      { status: 500 }
    );
  }
}
