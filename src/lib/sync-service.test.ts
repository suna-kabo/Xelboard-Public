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
});
