import { NextResponse } from "next/server";

export async function GET() {
  const hasServerKey = Boolean((process.env.ANTHROPIC_API_KEY || "").trim());
  const hasServerElevenLabsKey = Boolean(
    (process.env.ELEVENLABS_API_KEY || "").trim()
  );
  return NextResponse.json({
    hasServerKey,
    hasServerElevenLabsKey,
    defaultModel: (process.env.CLAUDE_MODEL || "").trim() || "claude-sonnet-5-5",
  });
}
