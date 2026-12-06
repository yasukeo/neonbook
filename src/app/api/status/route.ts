import { NextResponse } from "next/server";

export async function GET() {
  const hasServerKey = Boolean((process.env.ANTHROPIC_API_KEY || "").trim());
  return NextResponse.json({
    hasServerKey,
    defaultModel: (process.env.CLAUDE_MODEL || "").trim() || "claude-sonnet-5-5",
  });
}
