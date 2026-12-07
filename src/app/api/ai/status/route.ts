import { NextResponse } from "next/server";
import { getAiConfigStatus } from "@/lib/ai-exit-agent";

export async function GET() {
  return NextResponse.json(getAiConfigStatus());
}
