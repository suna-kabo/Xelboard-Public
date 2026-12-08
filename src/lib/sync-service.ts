import { and, asc, desc, eq, lt } from "drizzle-orm";
import { ensureSchema, getDb } from "@/db";
import {
  aiReviews,
  fills,
  settings,
  syncLogs,
  trades,
  type AiReviewRow,
  type SettingsRow,
  type TradeRow,
} from "@/db/schema";
import { groupFillsIntoRoundTrips, type RawFillInput } from "./round-trip";
import { fetchTickerTelemetry } from "./market-data";
import { DEMO_PRESETS } from "./demo-fills";

export async function getOrCreateSettings(): Promise<SettingsRow> {
  await ensureSchema();
  const db = getDb();
  const rows = await db.select().from(settings).where(eq(settings.id, 1));
  if (rows[0]) return rows[0];

  const [created] = await db
    .insert(settings)
    .values({
      id: 1,
      accountEquity: 100000,
      defaultRiskPct: 1.0,
      trailEma: "10",
      firstTrimR: 3.0,
    })
    .returning();
  return created;
}

export interface IngestFillsOptions {
  brokerLabel: string;
  incomingFills: RawFillInput[];
  openStops?: Record<string, number>;
  pruneBefore?: Date;
  accountEquity?: number;
  fetchTelemetry?: boolean;
  useDemoPresets?: boolean;
}

export interface IngestResult {
  fillsImported: number;
  tradesUpdated: number;
  message: string;
}

export async function ingestBrokerFills(
  options: IngestFillsOptions
): Promise<IngestResult> {
  await ensureSchema();
  const db = getDb();
  const {
    brokerLabel,
    incomingFills,
    openStops,
    pruneBefore,
    accountEquity,
    fetchTelemetry = true,
    useDemoPresets = false,
  } = options;

  if (accountEquity != null && accountEquity > 0) {
    await getOrCreateSettings();
    await db
      .update(settings)
      .set({ accountEquity, updatedAt: new Date() })
      .where(eq(settings.id, 1));
  }

  if (pruneBefore) {
    await db
      .delete(trades)
      .where(and(eq(trades.broker, brokerLabel), lt(trades.entryDate, pruneBefore)));
  }

  // Deduplicate against existing fills by externalFillId
  const existingFillRows = await db.select().from(fills);
  const existingFillIds = new Set(existingFillRows.map((f) => f.externalFillId));

  const filteredIncoming = pruneBefore
    ? incomingFills.filter((f) => f.executedAt >= pruneBefore)
    : incomingFills;

  let fillsImported = 0;
  const newFills: RawFillInput[] = [];
  for (const fill of filteredIncoming) {
    if (!existingFillIds.has(fill.externalFillId)) {
      existingFillIds.add(fill.externalFillId);
      newFills.push(fill);
      fillsImported++;
    }
  }

  // Merge existing non-manual fills for touched (broker, ticker) pairs so round-trips recalculate cleanly
  const touchedPairs = new Set(
    filteredIncoming.map((f) => `${f.broker}::${f.ticker.trim().toUpperCase()}`)
  );

  const combinedFills: RawFillInput[] = [...newFills];
  for (const row of existingFillRows) {
    const key = `${row.broker}::${row.ticker}`;
    if (touchedPairs.has(key)) {
      combinedFills.push({
        externalFillId: row.externalFillId,
        broker: row.broker as RawFillInput["broker"],
        ticker: row.ticker,
        side: row.side as RawFillInput["side"],
        quantity: row.quantity,
        price: row.price,
        commission: row.commission,
        executedAt: row.executedAt,
      });
    }
  }

  const grouped = groupFillsIntoRoundTrips(combinedFills);
  let tradesUpdated = 0;

  // Pre-fetch telemetry once per touched ticker if enabled
  const telemetryMap = new Map<string, Awaited<ReturnType<typeof fetchTickerTelemetry>>>();
  if (fetchTelemetry && !useDemoPresets) {
    const uniqueTickers = [...new Set(grouped.map((g) => g.ticker))];
    await Promise.all(
      uniqueTickers.map(async (ticker) => {
        const data = await fetchTickerTelemetry(ticker);
        telemetryMap.set(ticker, data);
      })
    );
  }

  for (const group of grouped) {
    const tradeId = group.tradeKey;
    const existingTradeRows = await db
      .select()
      .from(trades)
      .where(eq(trades.id, tradeId));
    const existing = existingTradeRows[0] as TradeRow | undefined;

    const preset = useDemoPresets
      ? DEMO_PRESETS[`${group.broker}::${group.ticker}`]
      : undefined;
    const liveTelemetry = telemetryMap.get(group.ticker);

    const now = new Date();
    const brokerStop =
      group.status === "OPEN" ? openStops?.[group.ticker] : undefined;
    const tradeValues = {
      id: tradeId,
      ticker: group.ticker,
      broker: group.broker,
      direction: group.direction,
      status: group.status,
      entryStrategy: existing?.entryStrategy ?? preset?.entryStrategy ?? "Unspecified",
      entryThesis: existing?.entryThesis ?? preset?.entryThesis ?? "",
      entryDate: group.entryDate,
      exitDate: group.exitDate,
      entryPrice: group.entryPrice,
      exitPrice: group.exitPrice,
      openShares: group.openShares,
      totalEntryShares: group.totalEntryShares,
      realizedPnl: group.realizedPnl,
      stopLossPrice:
        brokerStop ?? existing?.stopLossPrice ?? preset?.stopLossPrice ?? null,
      initialStopLossPrice:
        existing?.initialStopLossPrice ??
        brokerStop ??
        preset?.initialStopLossPrice ??
        null,
      currentPrice:
        liveTelemetry?.currentPrice ??
        preset?.currentPrice ??
        existing?.currentPrice ??
        null,
      entryAdrPct:
        existing?.entryAdrPct ??
        preset?.entryAdrPct ??
        liveTelemetry?.currentAdrPct ??
        null,
      currentAdrPct:
        liveTelemetry?.currentAdrPct ??
        preset?.currentAdrPct ??
        existing?.currentAdrPct ??
        null,
      ema9: liveTelemetry?.ema9 ?? preset?.ema9 ?? existing?.ema9 ?? null,
      ema10: liveTelemetry?.ema10 ?? preset?.ema10 ?? existing?.ema10 ?? null,
      ema20: liveTelemetry?.ema20 ?? preset?.ema20 ?? existing?.ema20 ?? null,
      ema50: liveTelemetry?.ema50 ?? preset?.ema50 ?? existing?.ema50 ?? null,
      sma200: liveTelemetry?.sma200 ?? preset?.sma200 ?? existing?.sma200 ?? null,
      rsi14: liveTelemetry?.rsi14 ?? preset?.rsi14 ?? existing?.rsi14 ?? null,
      nextEarningsDate:
        existing?.nextEarningsDate ?? preset?.nextEarningsDate ?? null,
      sector: existing?.sector ?? preset?.sector ?? null,
      executionGrade: existing?.executionGrade ?? preset?.executionGrade ?? null,
      disciplineTags: existing?.disciplineTags ?? preset?.disciplineTags ?? [],
      disciplineNotes: existing?.disciplineNotes ?? preset?.disciplineNotes ?? "",
      telemetryUpdatedAt:
        liveTelemetry?.ok || preset ? now : existing?.telemetryUpdatedAt ?? null,
      updatedAt: now,
    };

    if (existing) {
      await db.update(trades).set(tradeValues).where(eq(trades.id, tradeId));
    } else {
      await db.insert(trades).values({ ...tradeValues, createdAt: now });
    }

    for (const fill of group.fills) {
      await db
        .insert(fills)
        .values({
          id: `${tradeId}::${fill.externalFillId}`,
          tradeId,
          externalFillId: fill.externalFillId,
          broker: fill.broker,
          ticker: fill.ticker,
          side: fill.side,
          quantity: fill.quantity,
          price: fill.price,
          commission: fill.commission ?? 0,
          executedAt: fill.executedAt,
        })
        .onConflictDoUpdate({
          target: fills.externalFillId,
          set: { tradeId, quantity: fill.quantity },
        });
    }

    tradesUpdated++;
  }

  if (openStops) {
    const touchedTickers = new Set(grouped.map((g) => g.ticker));
    for (const [ticker, stopPx] of Object.entries(openStops)) {
      if (touchedTickers.has(ticker) || !(stopPx > 0)) continue;
      const openRows = await db
        .select()
        .from(trades)
        .where(
          and(
            eq(trades.broker, brokerLabel),
            eq(trades.ticker, ticker),
            eq(trades.status, "OPEN")
          )
        );
      for (const row of openRows) {
        await db
          .update(trades)
          .set({
            stopLossPrice: stopPx,
            initialStopLossPrice: row.initialStopLossPrice ?? stopPx,
            updatedAt: new Date(),
          })
          .where(eq(trades.id, row.id));
        tradesUpdated++;
      }
    }
  }

  const message =
    fillsImported === 0
      ? `Synced ${brokerLabel}: up to date (${tradesUpdated} trades checked).`
      : `Synced ${brokerLabel}: imported ${fillsImported} fills across ${tradesUpdated} round-trip trades.`;

  await db.insert(syncLogs).values({
    id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    broker: brokerLabel,
    status: "SUCCESS",
    fillsImported,
    tradesUpdated,
    message,
  });

  return { fillsImported, tradesUpdated, message };
}

export async function listTradesWithFills() {
  await ensureSchema();
  const db = getDb();
  const [tradeRows, fillRows, reviewRows, currentSettings] = await Promise.all([
    db.select().from(trades).orderBy(desc(trades.entryDate)),
    db.select().from(fills).orderBy(asc(fills.executedAt)),
    db.select().from(aiReviews).orderBy(desc(aiReviews.createdAt)),
    getOrCreateSettings(),
  ]);

  const fillsByTrade = new Map<string, typeof fillRows>();
  for (const f of fillRows) {
    const arr = fillsByTrade.get(f.tradeId) ?? [];
    arr.push(f);
    fillsByTrade.set(f.tradeId, arr);
  }

  const latestReviewByTrade = new Map<string, AiReviewRow>();
  for (const r of reviewRows) {
    if (!latestReviewByTrade.has(r.tradeId)) {
      latestReviewByTrade.set(r.tradeId, r);
    }
  }

  return { tradeRows, fillsByTrade, latestReviewByTrade, currentSettings };
}
