import { describe, it, expect } from "vitest";
import { DEMO_FILLS } from "./demo-fills";
import { ingestBrokerFills, listTradesWithFills } from "./sync-service";
import { getDb } from "@/db";
import { trades } from "@/db/schema";

describe("ingestBrokerFills (PGlite integration)", () => {
  it("groups demo fills into round-trip trades and deduplicates re-syncs", async () => {
    const first = await ingestBrokerFills({
      brokerLabel: "Demo",
      incomingFills: DEMO_FILLS,
      fetchTelemetry: false,
      useDemoPresets: true,
    });

    expect(first.fillsImported).toBe(DEMO_FILLS.length);
    expect(first.tradesUpdated).toBe(5);

    const second = await ingestBrokerFills({
      brokerLabel: "Demo",
      incomingFills: DEMO_FILLS,
      fetchTelemetry: false,
      useDemoPresets: true,
    });

    expect(second.fillsImported).toBe(0);

    const { tradeRows, fillsByTrade } = await listTradesWithFills();
    expect(tradeRows).toHaveLength(5);

    const nvda = tradeRows.find((t) => t.ticker === "NVDA");
    expect(nvda).toBeDefined();
    expect(nvda?.status).toBe("OPEN");
    expect(nvda?.openShares).toBe(100);
    expect(fillsByTrade.get(nvda!.id)).toHaveLength(2);
  });

  it("prunes pre-cutoff trades and auto-applies active broker stop orders", async () => {
    await ingestBrokerFills({
      brokerLabel: "Futu",
      incomingFills: [
        {
          externalFillId: "old-nov-1",
          broker: "Futu",
          ticker: "AMD",
          side: "BUY",
          quantity: 50,
          price: 140,
          executedAt: new Date("2026-11-20T15:00:00Z"),
        },
        {
          externalFillId: "new-dec-1",
          broker: "Futu",
          ticker: "TSLA",
          side: "BUY",
          quantity: 20,
          price: 350,
          executedAt: new Date("2026-12-03T15:00:00Z"),
        },
      ],
      openStops: { TSLA: 338.5 },
      pruneBefore: new Date("2026-12-01T00:00:00Z"),
      fetchTelemetry: false,
      useDemoPresets: false,
    });

    const { tradeRows } = await listTradesWithFills();
    const futuTrades = tradeRows.filter((t) => t.broker === "Futu");
    expect(futuTrades.some((t) => t.ticker === "AMD")).toBe(false);
    expect(futuTrades.some((t) => t.ticker === "HOOD")).toBe(false);
    const tsla = futuTrades.find((t) => t.ticker === "TSLA");
    expect(tsla).toBeDefined();
    expect(tsla?.stopLossPrice).toBe(338.5);
    expect(tsla?.initialStopLossPrice).toBe(338.5);
  });

  it("purges leftover demo trades on real sync, cleans orphaned re-numbered trades, and applies livePrices", async () => {
    // Re-insert demo fills so demo trades exist alongside Futu trades
    await ingestBrokerFills({
      brokerLabel: "Demo",
      incomingFills: DEMO_FILLS,
      fetchTelemetry: false,
      useDemoPresets: true,
    });

    // Inject a stale orphan trade row with 0 fills mimicking pre-prune renumbering (e.g. Futu::TSLA::3)
    const db = getDb();
    await db.insert(trades).values({
      id: "Futu::TSLA::3",
      ticker: "TSLA",
      broker: "Futu",
      direction: "LONG",
      status: "OPEN",
      entryDate: new Date("2026-12-03T15:00:00Z"),
      entryPrice: 350,
      openShares: 20,
      totalEntryShares: 20,
      realizedPnl: 0,
      stopLossPrice: null,
    });

    await ingestBrokerFills({
      brokerLabel: "Futu",
      incomingFills: [
        {
          externalFillId: "new-dec-1",
          broker: "Futu",
          ticker: "TSLA",
          side: "BUY",
          quantity: 20,
          price: 350,
          executedAt: new Date("2026-12-03T15:00:00Z"),
        },
      ],
      openStops: { TSLA: 340.0 },
      livePrices: { TSLA: 365.25 },
      pruneBefore: new Date("2026-12-01T00:00:00Z"),
      fetchTelemetry: false,
      useDemoPresets: false,
    });

    const { tradeRows } = await listTradesWithFills();
    expect(tradeRows.some((t) => t.ticker === "SMCI")).toBe(false);
    expect(tradeRows.some((t) => t.ticker === "COIN")).toBe(false);
    expect(tradeRows.some((t) => t.id === "Futu::TSLA::3")).toBe(false);

    const tslaTrades = tradeRows.filter((t) => t.ticker === "TSLA");
    expect(tslaTrades).toHaveLength(1);
    expect(tslaTrades[0]?.currentPrice).toBe(365.25);
    expect(tslaTrades[0]?.stopLossPrice).toBe(340.0);
  });

  it("backfills cancelled historical stop orders onto closed early-exit trades within their exact time window", async () => {
    await ingestBrokerFills({
      brokerLabel: "Futu",
      incomingFills: [
        // Trade 1 (Dec 08 closed early before stop was hit)
        {
          externalFillId: "ntap-1-buy",
          broker: "Futu",
          ticker: "NTAP",
          side: "BUY",
          quantity: 10,
          price: 190,
          executedAt: new Date("2026-12-08T09:35:00Z"),
        },
        {
          externalFillId: "ntap-1-sell",
          broker: "Futu",
          ticker: "NTAP",
          side: "SELL",
          quantity: 10,
          price: 187,
          executedAt: new Date("2026-12-08T11:15:00Z"),
        },
        // Trade 2 (Dec 10 new open trade with a different active stop)
        {
          externalFillId: "ntap-2-buy",
          broker: "Futu",
          ticker: "NTAP",
          side: "BUY",
          quantity: 10,
          price: 191,
          executedAt: new Date("2026-12-10T09:35:00Z"),
        },
      ],
      openStops: { NTAP: 184.0 },
      historicalStops: [
        {
          ticker: "NTAP",
          stopPrice: 183.0,
          createdAt: new Date("2026-12-08T09:44:27Z"),
          status: "CANCELLED_ALL",
        },
        {
          ticker: "NTAP",
          stopPrice: 184.0,
          createdAt: new Date("2026-12-10T09:36:24Z"),
          status: "WAITING_SUBMIT",
        },
      ],
      fetchTelemetry: false,
      useDemoPresets: false,
    });

    const { tradeRows } = await listTradesWithFills();
    const ntapTrades = tradeRows
      .filter((t) => t.broker === "Futu" && t.ticker === "NTAP")
      .sort((a, b) => a.entryDate.getTime() - b.entryDate.getTime());

    expect(ntapTrades).toHaveLength(2);
    expect(ntapTrades[0]?.status).toBe("CLOSED");
    expect(ntapTrades[0]?.initialStopLossPrice).toBe(183.0);
    expect(ntapTrades[0]?.stopLossPrice).toBe(183.0);

    expect(ntapTrades[1]?.status).toBe("OPEN");
    expect(ntapTrades[1]?.initialStopLossPrice).toBe(184.0);
    expect(ntapTrades[1]?.stopLossPrice).toBe(184.0);
  });
});
