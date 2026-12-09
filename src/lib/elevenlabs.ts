export interface ElevenLabsVoiceOption {
  id: string;
  name: string;
  gender: "female" | "male" | "neutral";
  accent: string;
  description: string;
  category: string;
  previewUrl?: string | null;
}

export const DEFAULT_ELEVENLABS_MODEL = "eleven_multilingual_v2";

export const ELEVENLABS_MODELS = [
  {
    id: "eleven_multilingual_v2",
    label: "Studio HD (Multilingual v2)",
    description: "Richest, warmest podcast voices in French & English",
  },
  {
    id: "eleven_flash_v2_5",
    label: "Ultra Fast (Flash v2.5)",
    description: "Low-latency multilingual voices, 50% lower credit cost",
  },
] as const;

// Curated studio-quality ElevenLabs multilingual voices (work in FR & EN without needing voices_read scope)
export const CURATED_FALLBACK_VOICES: ElevenLabsVoiceOption[] = [
  {
    id: "EXAVITQu4vr4xnSDxMaL",
    name: "Sarah",
    gender: "female",
    accent: "Warm · Conversational",
    description: "Soft, reassuring, natural studio host voice",
    category: "premade",
  },
  {
    id: "JBFqnCBsd6RMkjVDRZzb",
    name: "George",
    gender: "male",
    accent: "Warm · Storyteller",
    description: "Smooth, engaging storyteller & co-host",
    category: "premade",
  },
  {
    id: "FGY2WhTYpPnrIDTdsKH5",
    name: "Laura",
    gender: "female",
    accent: "Upbeat · Friendly",
    description: "Bright, natural, engaging conversational host",
    category: "premade",
  },
  {
    id: "TX3LPaxmHKxFdv7VOQHJ",
    name: "Liam",
    gender: "male",
    accent: "Natural · Modern",
    description: "Young, upbeat, approachable podcast host",
    category: "premade",
  },
  {
    id: "Xb7hH8MSUJpSbSDYk0k2",
    name: "Alice",
    gender: "female",
    accent: "Clear · Educator",
    description: "Crisp, articulate educator & explainer",
    category: "premade",
  },
  {
    id: "nPczCjzI2devNBz1zQrb",
    name: "Brian",
    gender: "male",
    accent: "Deep · Calm Radio",
    description: "Relaxed, reassuring deep radio voice",
    category: "premade",
  },
  {
    id: "cgSgspJ2msm6clMCkdW9",
    name: "Jessica",
    gender: "female",
    accent: "Expressive · Lively",
    description: "Lively, warm conversational host",
    category: "premade",
  },
  {
    id: "onwK4e9ZLuTAKqWW03F9",
    name: "Daniel",
    gender: "male",
    accent: "Crisp · Presenter",
    description: "Authoritative, clear podcast presenter",
    category: "premade",
  },
  {
    id: "pFZP5JQG7iQjIQuC4Bku",
    name: "Lily",
    gender: "female",
    accent: "Velvety · Soft",
    description: "Warm, velvety narration voice",
    category: "premade",
  },
  {
    id: "iP95p4xoKVk53GoZ742B",
    name: "Chris",
    gender: "male",
    accent: "Casual · Warm",
    description: "Friendly, down-to-earth co-host",
    category: "premade",
  },
];

// Preferred pleasant voice names (ordered from warmest/most natural podcast hosts first)
const PREFERRED_FEMALE_NAMES = [
  "sarah",
  "jessica",
  "lily",
  "matilda",
  "alice",
  "charlotte",
  "laura",
  "aria",
  "rachel",
  "bella",
  "claire",
  "emma",
  "sophie",
  "chloe",
];

const PREFERRED_MALE_NAMES = [
  "george",
  "liam",
  "chris",
  "brian",
  "daniel",
  "eric",
  "will",
  "roger",
  "adam",
  "charlie",
  "callum",
  "thomas",
  "lucas",
  "paul",
];

export function resolveElevenLabsKey(headerKey?: string | null): string | null {
  const fromHeader = (headerKey || "").trim();
  if (fromHeader) return fromHeader;
  const fromEnv = (process.env.ELEVENLABS_API_KEY || "").trim();
  if (fromEnv) return fromEnv;
  return null;
}

interface RawElevenVoice {
  voice_id: string;
  name: string;
  category?: string;
  description?: string | null;
  preview_url?: string | null;
  labels?: Record<string, string | undefined>;
}

function normalizeGender(raw?: string): "female" | "male" | "neutral" {
  const g = (raw || "").toLowerCase().trim();
  if (g === "female" || g === "woman") return "female";
  if (g === "male" || g === "man") return "male";
  return "neutral";
}

function voiceRank(v: ElevenLabsVoiceOption): number {
  const lower = v.name.toLowerCase();
  const fIdx = PREFERRED_FEMALE_NAMES.findIndex((n) => lower.includes(n));
  if (fIdx !== -1) return fIdx;
  const mIdx = PREFERRED_MALE_NAMES.findIndex((n) => lower.includes(n));
  if (mIdx !== -1) return mIdx;
  // Prefer conversational / warm / narrative / calm descriptions
  const desc = `${v.description} ${v.accent}`.toLowerCase();
  if (
    desc.includes("conversational") ||
    desc.includes("warm") ||
    desc.includes("calm") ||
    desc.includes("podcast") ||
    desc.includes("friendly")
  ) {
    return 40;
  }
  return 100;
}

export async function fetchAccountVoices(
  apiKey: string
): Promise<{
  voices: ElevenLabsVoiceOption[];
  recommendedAlex: string;
  recommendedSam: string;
}> {
  const res = await fetch("https://api.elevenlabs.io/v1/voices", {
    headers: {
      "xi-api-key": apiKey,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `ElevenLabs voices error (${res.status}): ${errText.slice(0, 180) || res.statusText}`
    );
  }

  const json = (await res.json()) as { voices?: RawElevenVoice[] };
  const rawList = Array.isArray(json.voices) ? json.voices : [];

  const mapped: ElevenLabsVoiceOption[] = rawList
    .filter((v) => v.voice_id && v.name)
    .map((v) => {
      const labels = v.labels || {};
      const accentParts = [labels.descriptive, labels.accent, labels.use_case]
        .filter(Boolean)
        .map((s) => String(s))
        .slice(0, 2);
      return {
        id: v.voice_id,
        name: v.name,
        gender: normalizeGender(labels.gender),
        accent: accentParts.join(" · ") || v.category || "Studio",
        description:
          v.description ||
          [labels.age, labels.descriptive, labels.use_case]
            .filter(Boolean)
            .join(", ") ||
          "Natural ElevenLabs neural voice",
        category: v.category || "premade",
        previewUrl: v.preview_url || null,
      };
    });

  if (mapped.length === 0) {
    return {
      voices: CURATED_FALLBACK_VOICES,
      recommendedAlex: CURATED_FALLBACK_VOICES[0].id,
      recommendedSam: CURATED_FALLBACK_VOICES[1].id,
    };
  }

  mapped.sort((a, b) => voiceRank(a) - voiceRank(b));

  const females = mapped.filter((v) => v.gender === "female");
  const males = mapped.filter((v) => v.gender === "male");

  const recommendedAlex = females[0]?.id || mapped[0].id;
  const recommendedSam =
    males.find((v) => v.id !== recommendedAlex)?.id ||
    mapped.find((v) => v.id !== recommendedAlex)?.id ||
    recommendedAlex;

  return {
    voices: mapped,
    recommendedAlex,
    recommendedSam,
  };
}

export async function synthesizeElevenLabsSegment(params: {
  apiKey: string;
  voiceId: string;
  text: string;
  modelId?: string;
  previousText?: string;
  nextText?: string;
}): Promise<ArrayBuffer> {
  const modelId = (params.modelId || DEFAULT_ELEVENLABS_MODEL).trim();
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(
    params.voiceId
  )}?output_format=mp3_44100_128`;

  const body: Record<string, unknown> = {
    text: params.text,
    model_id: modelId,
    voice_settings: {
      stability: 0.45,
      similarity_boost: 0.78,
      style: 0.25,
      use_speaker_boost: true,
    },
  };

  if (params.previousText?.trim()) {
    body.previous_text = params.previousText.trim().slice(-300);
  }
  if (params.nextText?.trim()) {
    body.next_text = params.nextText.trim().slice(0, 300);
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": params.apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `ElevenLabs TTS error (${res.status}): ${errText.slice(0, 220) || res.statusText}`
    );
  }

  return res.arrayBuffer();
}
