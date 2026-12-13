import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureSchema, getDb } from "@/db";
import { fills, trades } from "@/db/schema";
import { listTradesWithFills, getOrCreateSettings } from "@/lib/sync-service";
import { computePortfolioSummary, computeTradeMetrics } from "@/lib/trade-math";
import { fetchTickerTelemetry } from "@/lib/market-data";

const createManualTradeSchema = z.object({
  ticker: z.string().min(1).max(12),
  broker: z.enum(["IBKR", "Futu", "Demo", "Manual"]).default("Manual"),
  direction: z.enum(["LONG", "SHORT"]).default("LONG"),
  entryPrice: z.number().positive(),
  shares: z.number().positive(),
  stopLossPrice: z.number().positive().nullable().optional(),
  entryStrategy: z.string().min(1).max(60).default("Breakout"),
  theme: z.string().max(60).nullable().optional(),
  entryThesis: z.string().max(2000).default(""),
  entryDate: z.string().optional(),
});

export async function GET() {
  const { tradeRows, fillsByTrade, currentSettings } =
    await listTradesWithFills();

  const chronological = [...tradeRows].sort((a, b) => {
    const diff = a.entryDate.getTime() - b.entryDate.getTime();
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });
  const tradeNumberById = new Map<string, number>();
  chronological.forEach((row, idx) => {
    tradeNumberById.set(row.id, idx + 1);
  });

  const enriched = tradeRows.map((row) => ({
    ...row,
    tradeNumber: tradeNumberById.get(row.id) ?? 1,
    fills: fillsByTrade.get(row.id) ?? [],
    metrics: computeTradeMetrics(row, currentSettings),
  }));

  const summary = computePortfolioSummary(enriched);
  return NextResponse.json({
    trades: enriched,
    summary,
    settings: currentSettings,
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createManualTradeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid trade input.", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    await ensureSchema();
    const db = getDb();
    const currentSettings = await getOrCreateSettings();

    const ticker = parsed.data.ticker.trim().toUpperCase();
    const id = `manual-${ticker}-${Date.now()}`;
    const entryDate = parsed.data.entryDate ? new Date(parsed.data.entryDate) : new Date();
    const now = new Date();

    const telemetry = await fetchTickerTelemetry(ticker);
    const stop = parsed.data.stopLossPrice ?? null;

    const [created] = await db
      .insert(trades)
      .values({
        id,
        ticker,
        broker: parsed.data.broker,
        direction: parsed.data.direction,
        status: "OPEN",
        entryStrategy: parsed.data.entryStrategy.trim(),
        theme: parsed.data.theme?.trim() || null,
        entryThesis: parsed.data.entryThesis.trim(),
        entryDate,
        exitDate: null,
        entryPrice: parsed.data.entryPrice,
        exitPrice: null,
        openShares: parsed.data.shares,
        totalEntryShares: parsed.data.shares,
        realizedPnl: 0,
        stopLossPrice: stop,
        initialStopLossPrice: stop,
        entryAccountEquity: currentSettings.accountEquity,
        currentPrice: telemetry.currentPrice,
        entryAdrPct: telemetry.currentAdrPct,
        currentAdrPct: telemetry.currentAdrPct,
        ema9: telemetry.ema9,
        ema10: telemetry.ema10,
        ema20: telemetry.ema20,
        ema50: telemetry.ema50,
        sma200: telemetry.sma200,
        rsi14: telemetry.rsi14,
        telemetryUpdatedAt: telemetry.ok ? now : null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    const [fill] = await db
      .insert(fills)
      .values({
        id: `${id}::entry`,
        tradeId: id,
        externalFillId: `${id}::entry`,
        broker: parsed.data.broker,
        ticker,
        side: parsed.data.direction === "LONG" ? "BUY" : "SELL",
        quantity: parsed.data.shares,
        price: parsed.data.entryPrice,
        commission: 0,
        executedAt: entryDate,
      })
      .returning();

    const allTradesCount = (await db.select({ id: trades.id }).from(trades)).length;

    return NextResponse.json(
      {
        trade: {
          ...created,
          tradeNumber: allTradesCount,
          fills: [fill],
          metrics: computeTradeMetrics(created, currentSettings),
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to log trade." },
      { status: 500 }
    );
  }
}
