import { NextResponse } from "next/server";
import { testAiConnection } from "@/lib/ai-exit-agent";

export const maxDuration = 60;

export async function POST() {
  const result = await testAiConnection();
  return NextResponse.json(result, { status: result.ok ? 200 : 503 });
}
