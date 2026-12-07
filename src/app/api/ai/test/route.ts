import { NextResponse } from "next/server";
import { testAiConnection } from "@/lib/ai-exit-agent";

export async function POST() {
  const result = await testAiConnection();
  return NextResponse.json(result, { status: result.ok ? 200 : 503 });
}
