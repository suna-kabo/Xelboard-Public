import { and, asc, desc, eq, inArray, like, lt } from "drizzle-orm";
import { ensureSchema, getDb } from "@/db";
import {
  fills,
  settings,
  syncLogs,
  trades,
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
      trailEma: "9",
      firstTrimR: 3.0,
    })
    .returning();
  return created;
}

export interface HistoricalStopInput {
  ticker: string;
  stopPrice: number;
  createdAt: Date;
  status?: string;
}

export interface IngestFillsOptions {
  brokerLabel: string;
  incomingFills: RawFillInput[];
  openStops?: Record<string, number>;
  historicalStops?: HistoricalStopInput[];
  livePrices?: Record<string, number>;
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
    historicalStops,
    livePrices,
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

  // Real broker sync supersedes any prior paper/demo snapshot data
  if (!useDemoPresets) {
    const demoFillRows = await db
      .select({ tradeId: fills.tradeId })
      .from(fills)
      .where(like(fills.externalFillId, "demo-%"));
    const demoTradeIds = [...new Set(demoFillRows.map((r) => r.tradeId))];
    if (demoTradeIds.length > 0) {
      await db.delete(trades).where(inArray(trades.id, demoTradeIds));
    }
    await db.delete(fills).where(like(fills.externalFillId, "demo-%"));
  }

  if (pruneBefore) {
    await db
      .delete(trades)
      .where(and(eq(trades.broker, brokerLabel), lt(trades.entryDate, pruneBefore)));
  }

  // Deduplicate against existing fills by externalFillId (queried after purge/prune)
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
  const activeIdsByPair = new Map<string, Set<string>>();
  for (const group of grouped) {
    const pairKey = `${group.broker}::${group.ticker}`;
    const set = activeIdsByPair.get(pairKey) ?? new Set<string>();
    set.add(group.tradeKey);
    activeIdsByPair.set(pairKey, set);
  }
  let tradesUpdated = 0;
  const currentSettings = await getOrCreateSettings();
  const snapshotEquity =
    accountEquity != null && accountEquity > 0
      ? accountEquity
      : currentSettings.accountEquity;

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
    const matchingHistStops = (historicalStops ?? [])
      .filter((s) => {
        if (s.ticker.trim().toUpperCase() !== group.ticker) return false;
        const ts = s.createdAt.getTime();
        const winStart = group.entryDate.getTime() - 10 * 60_000;
        const winEnd = (group.exitDate ?? now).getTime() + 5 * 60_000;
        return ts >= winStart && ts <= winEnd;
      })
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const histInitialStop = matchingHistStops[0]?.stopPrice;
    const histFinalStop =
      matchingHistStops[matchingHistStops.length - 1]?.stopPrice;

    const brokerStop =
      group.status === "OPEN" ? openStops?.[group.ticker] : undefined;
    const brokerLivePrice =
      group.status === "OPEN" ? livePrices?.[group.ticker] : undefined;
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
        brokerStop ??
        existing?.stopLossPrice ??
        histFinalStop ??
        preset?.stopLossPrice ??
        null,
      initialStopLossPrice:
        existing?.initialStopLossPrice ??
        histInitialStop ??
        brokerStop ??
        preset?.initialStopLossPrice ??
        null,
      entryAccountEquity: existing?.entryAccountEquity ?? snapshotEquity,
      currentPrice:
        brokerLivePrice ??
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
      theme: existing?.theme ?? preset?.theme ?? null,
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

  // Delete stale/re-numbered trades for touched pairs and any orphaned 0-fill broker trades
  for (const pairKey of touchedPairs) {
    const [pairBroker, pairTicker] = pairKey.split("::");
    const activeIds = activeIdsByPair.get(pairKey) ?? new Set<string>();
    const pairRows = await db
      .select({ id: trades.id })
      .from(trades)
      .where(and(eq(trades.broker, pairBroker), eq(trades.ticker, pairTicker)));
    for (const row of pairRows) {
      if (!row.id.startsWith("manual-") && !activeIds.has(row.id)) {
        await db.delete(trades).where(eq(trades.id, row.id));
      }
    }
  }

  const brokerTradeRows = await db
    .select({ id: trades.id })
    .from(trades)
    .where(eq(trades.broker, brokerLabel));
  const brokerFillRows = await db
    .select({ tradeId: fills.tradeId })
    .from(fills)
    .where(eq(fills.broker, brokerLabel));
  const populatedTradeIds = new Set(brokerFillRows.map((r) => r.tradeId));
  for (const row of brokerTradeRows) {
    if (!populatedTradeIds.has(row.id)) {
      await db.delete(trades).where(eq(trades.id, row.id));
    }
  }

  const touchedTickers = new Set(grouped.map((g) => g.ticker));
  const stateTickers = new Set([
    ...Object.keys(openStops ?? {}),
    ...Object.keys(livePrices ?? {}),
  ]);
  for (const ticker of stateTickers) {
    if (touchedTickers.has(ticker)) continue;
    const stopPx = openStops?.[ticker];
    const livePx = livePrices?.[ticker];
    const hasStop = stopPx != null && stopPx > 0;
    const hasPrice = livePx != null && livePx > 0;
    if (!hasStop && !hasPrice) continue;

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
          ...(hasStop
            ? {
                stopLossPrice: stopPx,
                initialStopLossPrice: row.initialStopLossPrice ?? stopPx,
              }
            : {}),
          ...(hasPrice ? { currentPrice: livePx } : {}),
          updatedAt: new Date(),
        })
        .where(eq(trades.id, row.id));
      tradesUpdated++;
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
  const [tradeRows, fillRows, currentSettings] = await Promise.all([
    db.select().from(trades).orderBy(desc(trades.entryDate)),
    db.select().from(fills).orderBy(asc(fills.executedAt)),
    getOrCreateSettings(),
  ]);

  const fillsByTrade = new Map<string, typeof fillRows>();
  for (const f of fillRows) {
    const arr = fillsByTrade.get(f.tradeId) ?? [];
    arr.push(f);
    fillsByTrade.set(f.tradeId, arr);
  }

  return { tradeRows, fillsByTrade, currentSettings };
}
