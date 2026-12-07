import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { ensureSchema, getDb } from "@/db";
import { settings } from "@/db/schema";
import { getOrCreateSettings } from "@/lib/sync-service";

const patchSettingsSchema = z.object({
  accountEquity: z.number().positive().max(100_000_000).optional(),
  defaultRiskPct: z.number().positive().max(25).optional(),
  trailEma: z.enum(["9", "10", "20", "none"]).optional(),
  firstTrimR: z.number().positive().max(50).optional(),
});

export async function GET() {
  const row = await getOrCreateSettings();
  return NextResponse.json({ settings: row });
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = patchSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid settings payload." },
        { status: 400 }
      );
    }

    await ensureSchema();
    const current = await getOrCreateSettings();
    const db = getDb();

    const [updated] = await db
      .update(settings)
      .set({
        accountEquity: parsed.data.accountEquity ?? current.accountEquity,
        defaultRiskPct: parsed.data.defaultRiskPct ?? current.defaultRiskPct,
        trailEma: parsed.data.trailEma ?? current.trailEma,
        firstTrimR: parsed.data.firstTrimR ?? current.firstTrimR,
        updatedAt: new Date(),
      })
      .where(eq(settings.id, 1))
      .returning();

    return NextResponse.json({ settings: updated });
  } catch {
    return NextResponse.json(
      { error: "Failed to update settings." },
      { status: 500 }
    );
  }
}
