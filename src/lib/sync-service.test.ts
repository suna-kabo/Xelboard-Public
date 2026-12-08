import { describe, it, expect } from "vitest";
import { DEMO_FILLS } from "./demo-fills";
import { ingestBrokerFills, listTradesWithFills } from "./sync-service";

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
});
