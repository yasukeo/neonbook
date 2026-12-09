import { NextResponse } from "next/server";
import {
  CURATED_FALLBACK_VOICES,
  fetchAccountVoices,
  resolveElevenLabsKey,
} from "@/lib/elevenlabs";

export const maxDuration = 30;

export async function GET(request: Request) {
  const apiKey = resolveElevenLabsKey(request.headers.get("x-elevenlabs-api-key"));
  if (!apiKey) {
    return NextResponse.json({
      configured: false,
      voices: CURATED_FALLBACK_VOICES,
      recommendedAlex: CURATED_FALLBACK_VOICES[0].id,
      recommendedSam: CURATED_FALLBACK_VOICES[1].id,
    });
  }

  try {
    const result = await fetchAccountVoices(apiKey);
    return NextResponse.json({
      configured: true,
      ...result,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const isScopedKey =
      msg.includes("voices_read") ||
      msg.includes("missing_permissions") ||
      msg.includes("(401)") ||
      msg.includes("(403)");

    // Scoped TTS-only keys cannot list /v1/voices, so silently use our 10 curated studio voices with zero error!
    if (!isScopedKey) {
      console.error("GET /api/audio/voices fallback:", msg);
    }

    return NextResponse.json(
      {
        configured: true,
        voices: CURATED_FALLBACK_VOICES,
        recommendedAlex: CURATED_FALLBACK_VOICES[0].id,
        recommendedSam: CURATED_FALLBACK_VOICES[1].id,
      },
      { status: 200 }
    );
  }
}
