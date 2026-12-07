import { describe, it, expect } from "vitest";
import { groupFillsIntoRoundTrips, type RawFillInput } from "./round-trip";

describe("groupFillsIntoRoundTrips", () => {
  it("groups scale-in and partial scale-out into one open LONG trade", () => {
    const fills: RawFillInput[] = [
      {
        externalFillId: "f1",
        broker: "IBKR",
        ticker: "NVDA",
        side: "BUY",
        quantity: 100,
        price: 100,
        commission: 1,
        executedAt: new Date("2026-12-01T14:35:00Z"),
      },
      {
        externalFillId: "f2",
        broker: "IBKR",
        ticker: "NVDA",
        side: "BUY",
        quantity: 100,
        price: 110,
        commission: 1,
        executedAt: new Date("2026-12-02T15:00:00Z"),
      },
      {
        externalFillId: "f3",
        broker: "IBKR",
        ticker: "NVDA",
        side: "SELL",
        quantity: 50,
        price: 125,
        commission: 1,
        executedAt: new Date("2026-12-04T16:00:00Z"),
      },
    ];

    const grouped = groupFillsIntoRoundTrips(fills);
    expect(grouped).toHaveLength(1);
    const trade = grouped[0];
    expect(trade.direction).toBe("LONG");
    expect(trade.status).toBe("OPEN");
    expect(trade.entryPrice).toBeCloseTo(105, 4);
    expect(trade.openShares).toBe(150);
    expect(trade.totalEntryShares).toBe(200);
    expect(trade.exitPrice).toBeCloseTo(125, 4);
    // Realized P&L on 50 shares sold at 125 vs 105 avg entry = +1000 - 3 commissions
    expect(trade.realizedPnl).toBeCloseTo(997, 4);
    expect(trade.fills).toHaveLength(3);
  });

  it("splits re-entry after going flat into two separate round-trip trades", () => {
    const fills: RawFillInput[] = [
      {
        externalFillId: "a1",
        broker: "Futu",
        ticker: "TSLA",
        side: "BUY",
        quantity: 50,
        price: 200,
        executedAt: new Date("2026-11-10T14:30:00Z"),
      },
      {
        externalFillId: "a2",
        broker: "Futu",
        ticker: "TSLA",
        side: "SELL",
        quantity: 50,
        price: 220,
        executedAt: new Date("2026-11-14T15:00:00Z"),
      },
      {
        externalFillId: "a3",
        broker: "Futu",
        ticker: "TSLA",
        side: "BUY",
        quantity: 40,
        price: 230,
        executedAt: new Date("2026-11-20T14:35:00Z"),
      },
    ];

    const grouped = groupFillsIntoRoundTrips(fills);
    expect(grouped).toHaveLength(2);
    expect(grouped[0].status).toBe("OPEN");
    expect(grouped[0].openShares).toBe(40);
    expect(grouped[1].status).toBe("CLOSED");
    expect(grouped[1].realizedPnl).toBeCloseTo(1000, 4);
  });

  it("handles SHORT round-trips accurately", () => {
    const fills: RawFillInput[] = [
      {
        externalFillId: "s1",
        broker: "IBKR",
        ticker: "SMCI",
        side: "SELL",
        quantity: 100,
        price: 50,
        executedAt: new Date("2026-12-01T14:40:00Z"),
      },
      {
        externalFillId: "s2",
        broker: "IBKR",
        ticker: "SMCI",
        side: "BUY",
        quantity: 100,
        price: 42,
        executedAt: new Date("2026-12-05T19:00:00Z"),
      },
    ];

    const grouped = groupFillsIntoRoundTrips(fills);
    expect(grouped).toHaveLength(1);
    expect(grouped[0].direction).toBe("SHORT");
    expect(grouped[0].status).toBe("CLOSED");
    expect(grouped[0].realizedPnl).toBeCloseTo(800, 4);
  });

  it("recalculates open cost basis accurately on trim followed by re-add", () => {
    const fills: RawFillInput[] = [
      {
        externalFillId: "tr1",
        broker: "IBKR",
        ticker: "AAPL",
        side: "BUY",
        quantity: 100,
        price: 100,
        executedAt: new Date("2026-12-01T14:30:00Z"),
      },
      {
        externalFillId: "tr2",
        broker: "IBKR",
        ticker: "AAPL",
        side: "SELL",
        quantity: 50,
        price: 120,
        executedAt: new Date("2026-12-02T14:30:00Z"),
      },
      {
        externalFillId: "tr3",
        broker: "IBKR",
        ticker: "AAPL",
        side: "BUY",
        quantity: 50,
        price: 130,
        executedAt: new Date("2026-12-03T14:30:00Z"),
      },
      {
        externalFillId: "tr4",
        broker: "IBKR",
        ticker: "AAPL",
        side: "SELL",
        quantity: 100,
        price: 140,
        executedAt: new Date("2026-12-05T14:30:00Z"),
      },
    ];

    const grouped = groupFillsIntoRoundTrips(fills);
    expect(grouped).toHaveLength(1);
    // Leg 1 profit: 50*(120-100) = 1000. Remaining 50@100 + 50@130 = 100@115. Exit 100@140 = 2500. Total = 3500.
    expect(grouped[0].status).toBe("CLOSED");
    expect(grouped[0].realizedPnl).toBeCloseTo(3500, 4);
  });
});
