import { NextResponse } from "next/server";
import {
  CURATED_FALLBACK_VOICES,
  DEFAULT_ELEVENLABS_MODEL,
  fetchAccountVoices,
  resolveElevenLabsKey,
  synthesizeElevenLabsSegment,
} from "@/lib/elevenlabs";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const apiKey = resolveElevenLabsKey(
      request.headers.get("x-elevenlabs-api-key")
    );
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "Missing ElevenLabs API key. Add ELEVENLABS_API_KEY in Settings or .env.local.",
        },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      text?: string;
      voiceId?: string;
      speaker?: "Alex" | "Sam";
      modelId?: string;
      previousText?: string;
      nextText?: string;
    };

    const text = (body.text || "").trim();
    if (!text) {
      return NextResponse.json(
        { error: "Text cannot be empty." },
        { status: 400 }
      );
    }

    const speaker = body.speaker === "Sam" ? "Sam" : "Alex";
    let voiceId =
      (body.voiceId || "").trim() ||
      (speaker === "Alex"
        ? CURATED_FALLBACK_VOICES[0].id
        : CURATED_FALLBACK_VOICES[1].id);
    const modelId = (body.modelId || DEFAULT_ELEVENLABS_MODEL).trim();

    let audioBuffer: ArrayBuffer;
    try {
      audioBuffer = await synthesizeElevenLabsSegment({
        apiKey,
        voiceId,
        text,
        modelId,
        previousText: body.previousText,
        nextText: body.nextText,
      });
    } catch (firstErr) {
      // If a legacy/default voice ID isn't available on this account, auto-resolve from live account voices!
      const msg = firstErr instanceof Error ? firstErr.message : "";
      if (msg.includes("404") || msg.toLowerCase().includes("voice")) {
        const live = await fetchAccountVoices(apiKey);
        voiceId = speaker === "Alex" ? live.recommendedAlex : live.recommendedSam;
        audioBuffer = await synthesizeElevenLabsSegment({
          apiKey,
          voiceId,
          text,
          modelId,
          previousText: body.previousText,
          nextText: body.nextText,
        });
      } else {
        throw firstErr;
      }
    }

    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "private, max-age=3600",
        "X-ElevenLabs-Voice": voiceId,
      },
    });
  } catch (err) {
    console.error("POST /api/audio/tts error:", err);
    const message =
      err instanceof Error
        ? err.message
        : "Failed to synthesize ElevenLabs audio.";
    const status = message.includes("(401)") ? 401 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
