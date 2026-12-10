import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifySyncToken } from "@/lib/auth";
import { ingestBrokerFills } from "@/lib/sync-service";

const syncPayloadSchema = z.object({
  broker: z.enum(["IBKR", "Futu"]),
  fills: z.array(
    z.object({
      externalFillId: z.string().min(1),
      broker: z.enum(["IBKR", "Futu"]),
      ticker: z.string().min(1),
      side: z.enum(["BUY", "SELL"]),
      quantity: z.number().positive(),
      price: z.number().positive(),
      commission: z.number().min(0).optional(),
      executedAt: z.string().datetime(),
    })
  ),
  openStops: z.record(z.string(), z.number().positive()).optional(),
  historicalStops: z
    .array(
      z.object({
        ticker: z.string().min(1),
        stopPrice: z.number().positive(),
        createdAt: z.string().datetime(),
        status: z.string().optional(),
      })
    )
    .optional(),
  livePrices: z.record(z.string(), z.number().positive()).optional(),
  pruneBefore: z.string().datetime().optional(),
  accountEquity: z.number().positive().max(100_000_000).optional(),
});

export async function POST(request: NextRequest) {
  if (!verifySyncToken(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Invalid sync token." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = syncPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid sync payload.", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await ingestBrokerFills({
      brokerLabel: parsed.data.broker,
      incomingFills: parsed.data.fills.map((f) => ({
        ...f,
        executedAt: new Date(f.executedAt),
      })),
      openStops: parsed.data.openStops,
      historicalStops: parsed.data.historicalStops?.map((s) => ({
        ...s,
        createdAt: new Date(s.createdAt),
      })),
      livePrices: parsed.data.livePrices,
      pruneBefore: parsed.data.pruneBefore
        ? new Date(parsed.data.pruneBefore)
        : undefined,
      accountEquity: parsed.data.accountEquity,
      fetchTelemetry: true,
      useDemoPresets: false,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch {
    return NextResponse.json(
      { error: "Sync ingestion failed." },
      { status: 500 }
    );
  }
}
