import { NextResponse } from "next/server";
import { DEMO_FILLS } from "@/lib/demo-fills";
import { ingestBrokerFills } from "@/lib/sync-service";

export async function POST() {
  try {
    const result = await ingestBrokerFills({
      brokerLabel: "Demo",
      incomingFills: DEMO_FILLS,
      fetchTelemetry: false,
      useDemoPresets: true,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch {
    return NextResponse.json(
      { error: "Demo sync failed." },
      { status: 500 }
    );
  }
}
