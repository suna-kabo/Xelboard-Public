import { NextRequest, NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { eq } from "drizzle-orm";
import { ensureSchema, getDb } from "@/db";
import { trades } from "@/db/schema";
import { fetchTickerTelemetry } from "@/lib/market-data";

export const maxDuration = 60;

const execFileAsync = promisify(execFile);

async function tryLocalBrokerSync(): Promise<{
  brokerSynced: boolean;
  brokerNote: string | null;
}> {
  if (process.env.VERCEL === "1" || process.env.NODE_ENV === "test") {
    return { brokerSynced: false, brokerNote: null };
  }

  try {
    const tsxBin = path.join(
      process.cwd(),
      "node_modules",
      ".bin",
      process.platform === "win32" ? "tsx.cmd" : "tsx"
    );
    const { stdout } = await execFileAsync(
      tsxBin,
      ["scripts/sync-brokers.ts", "--broker=futu"],
      {
        cwd: process.cwd(),
        timeout: 40_000,
        shell: process.platform === "win32",
      }
    );
    const synced = stdout.includes("[Futu] Synced Futu:");
    return {
      brokerSynced: synced,
      brokerNote: synced ? "Futu synced" : null,
    };
  } catch {
    return { brokerSynced: false, brokerNote: null };
  }
}

export async function POST(request: NextRequest) {
  try {
    await ensureSchema();
    const quotesOnly = request.nextUrl.searchParams.get("mode") === "quotes";
    const { brokerSynced } = quotesOnly
      ? { brokerSynced: false }
      : await tryLocalBrokerSync();

    const db = getDb();
    const openTrades = await db
      .select()
      .from(trades)
      .where(eq(trades.status, "OPEN"));

    let refreshedCount = 0;
    await Promise.all(
      openTrades.map(async (trade) => {
        const telemetry = await fetchTickerTelemetry(trade.ticker);
        if (!telemetry.ok) return;

        const now = new Date();
        await db
          .update(trades)
          .set({
            // Keep fresh Futu nominal_price when local broker sync just updated this request
            currentPrice: brokerSynced
              ? trade.currentPrice
              : telemetry.currentPrice ?? trade.currentPrice,
            currentAdrPct: telemetry.currentAdrPct ?? trade.currentAdrPct,
            entryAdrPct: trade.entryAdrPct ?? telemetry.currentAdrPct,
            telemetryUpdatedAt: now,
            updatedAt: now,
          })
          .where(eq(trades.id, trade.id));
        refreshedCount += 1;
      })
    );

    const message = brokerSynced
      ? `Futu synced & refreshed ${refreshedCount} open positions`
      : `Refreshed live quotes & ADR for ${refreshedCount} open positions`;

    return NextResponse.json({
      ok: true,
      refreshedCount,
      brokerSynced,
      message,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Refresh failed." },
      { status: 500 }
    );
  }
}
