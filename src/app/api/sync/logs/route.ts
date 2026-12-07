import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { ensureSchema, getDb } from "@/db";
import { syncLogs } from "@/db/schema";

export async function GET() {
  await ensureSchema();
  const db = getDb();
  const logs = await db
    .select()
    .from(syncLogs)
    .orderBy(desc(syncLogs.createdAt))
    .limit(20);
  return NextResponse.json({ logs });
}
