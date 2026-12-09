"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  Headphones,
  KeyRound,
  Loader2,
  Pause,
  Play,
  Sparkles,
  Square,
  Volume2,
} from "lucide-react";
import type { AudioScriptData } from "@/lib/types";
import type { ClientSettings } from "@/lib/client-settings";
import {
  CURATED_FALLBACK_VOICES,
  DEFAULT_ELEVENLABS_MODEL,
  ELEVENLABS_MODELS,
  type ElevenLabsVoiceOption,
} from "@/lib/elevenlabs";
import { EqualizerBars } from "../ui/MotionPrimitives";

interface AudioOverviewViewerProps {
  data: AudioScriptData;
  settings?: ClientSettings;
  onOpenSettings?: () => void;
}

const ALEX_VOICE_STORAGE = "neonbook_elevenlabs_alex_voice";
const SAM_VOICE_STORAGE = "neonbook_elevenlabs_sam_voice";
const MODEL_STORAGE = "neonbook_elevenlabs_model";

export function AudioOverviewViewer({
  data,
  settings,
  onOpenSettings,
}: AudioOverviewViewerProps) {
  const segments = useMemo(
    () => (Array.isArray(data?.segments) ? data.segments : []),
    [data?.segments]
  );

  const hasElevenLabsKey = Boolean(
    settings?.hasServerElevenLabsKey || settings?.elevenLabsKey?.trim()
  );

  const [voices, setVoices] = useState<ElevenLabsVoiceOption[]>(
    CURATED_FALLBACK_VOICES
  );
  const [alexVoiceId, setAlexVoiceId] = useState<string>(
    CURATED_FALLBACK_VOICES[0].id
  );
  const [samVoiceId, setSamVoiceId] = useState<string>(
    CURATED_FALLBACK_VOICES[1].id
  );
  const [modelId, setModelId] = useState<string>(DEFAULT_ELEVENLABS_MODEL);
  const [loadingVoices, setLoadingVoices] = useState(false);

  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [bufferingIndex, setBufferingIndex] = useState<number | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [rate, setRate] = useState(1.0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<string | null>(null);

  // Quick inline key setup inside Audio Deep Dive if not configured yet
  const [inlineKey, setInlineKey] = useState("");
  const [showInlineKeyBox, setShowInlineKeyBox] = useState(false);

  const cancelledRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rateRef = useRef(rate);
  // In-memory Blob cache keyed by `${idx}:${voiceId}:${modelId}` so replays & MP3 export cost 0 extra credits
  const blobCacheRef = useRef<Map<string, Blob>>(new Map());
  const inflightRef = useRef<Map<string, Promise<Blob>>>(new Map());
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    rateRef.current = rate;
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, [rate]);

  // Load saved model preference
  useEffect(() => {
    try {
      const savedModel = localStorage.getItem(MODEL_STORAGE);
      if (savedModel) setModelId(savedModel);
    } catch {
      // ignore
    }
  }, []);

  // Fetch user's real ElevenLabs account voices whenever key becomes available
  useEffect(() => {
    if (!hasElevenLabsKey) return;
    let active = true;
    setLoadingVoices(true);
    setErrorMsg(null);

    const headers: Record<string, string> = {};
    if (settings?.elevenLabsKey?.trim()) {
      headers["x-elevenlabs-api-key"] = settings.elevenLabsKey.trim();
    }

    fetch("/api/audio/voices", { headers })
      .then((r) => r.json())
      .then(
        (res: {
          voices?: ElevenLabsVoiceOption[];
          recommendedAlex?: string;
          recommendedSam?: string;
          error?: string;
        }) => {
          if (!active) return;
          if (res.error) {
            setErrorMsg(res.error);
          }
          const list =
            Array.isArray(res.voices) && res.voices.length > 0
              ? res.voices
              : CURATED_FALLBACK_VOICES;
          setVoices(list);

          const validIds = new Set(list.map((v) => v.id));
          let savedAlex = "";
          let savedSam = "";
          try {
            savedAlex = localStorage.getItem(ALEX_VOICE_STORAGE) || "";
            savedSam = localStorage.getItem(SAM_VOICE_STORAGE) || "";
          } catch {
            // ignore
          }

          setAlexVoiceId(
            validIds.has(savedAlex)
              ? savedAlex
              : res.recommendedAlex || list[0].id
          );
          setSamVoiceId(
            validIds.has(savedSam)
              ? savedSam
              : res.recommendedSam || list[1]?.id || list[0].id
          );
        }
      )
      .catch(() => {
        // keep curated fallback voices
      })
      .finally(() => {
        if (active) setLoadingVoices(false);
      });

    return () => {
      active = false;
    };
  }, [hasElevenLabsKey, settings?.elevenLabsKey]);

  const stopPlayback = useCallback(() => {
    cancelledRef.current = true;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
    setPaused(false);
    setBufferingIndex(null);
    setActiveIndex(null);
  }, []);

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      cancelledRef.current = true;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const getVoiceForSpeaker = useCallback(
    (speaker: string) => (speaker === "Sam" ? samVoiceId : alexVoiceId),
    [alexVoiceId, samVoiceId]
  );

  const fetchSegmentBlob = useCallback(
    async (idx: number): Promise<Blob> => {
      const seg = segments[idx];
      const voiceId = getVoiceForSpeaker(seg.speaker);
      const cacheKey = `${idx}:${voiceId}:${modelId}`;

      const cached = blobCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const inflight = inflightRef.current.get(cacheKey);
      if (inflight) return inflight;

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (settings?.elevenLabsKey?.trim()) {
        headers["x-elevenlabs-api-key"] = settings.elevenLabsKey.trim();
      }

      const promise = (async () => {
        const res = await fetch("/api/audio/tts", {
          method: "POST",
          headers,
          body: JSON.stringify({
            text: seg.text,
            speaker: seg.speaker,
            voiceId,
            modelId,
            previousText: idx > 0 ? segments[idx - 1].text : undefined,
            nextText:
              idx < segments.length - 1 ? segments[idx + 1].text : undefined,
          }),
        });

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            errJson.error || `ElevenLabs audio error (${res.status})`
          );
        }

        const blob = await res.blob();
        blobCacheRef.current.set(cacheKey, blob);
        return blob;
      })();

      inflightRef.current.set(cacheKey, promise);
      try {
        return await promise;
      } finally {
        inflightRef.current.delete(cacheKey);
      }
    },
    [getVoiceForSpeaker, modelId, segments, settings?.elevenLabsKey]
  );

  // Fallback browser TTS (only if user has no ElevenLabs key yet)
  const speakWithBrowserFallback = (startIndex: number) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setErrorMsg("Browser speech synthesis is unavailable.");
      return;
    }
    window.speechSynthesis.cancel();
    cancelledRef.current = false;
    setPlaying(true);
    setPaused(false);

    const allVoices = window.speechSynthesis.getVoices();
    const sampleText = segments.map((s) => s.text).join(" ");
    const looksFrench =
      /[éèêàçùôî]/i.test(sampleText) ||
      /\b(bonjour|merci|dans|avec|pour|nous|vous|c'est)\b/i.test(sampleText);
    const langPrefix = looksFrench ? "fr" : "en";

    const matching = allVoices
      .filter((v) => v.lang.toLowerCase().startsWith(langPrefix))
      .sort((a, b) => {
        const score = (v: SpeechSynthesisVoice) =>
          /natural|neural|online|google|denise|henri|aria|guy/i.test(v.name)
            ? 0
            : 1;
        return score(a) - score(b);
      });

    const alexVoice = matching[0] || allVoices[0];
    const samVoice = matching[1] || matching[0] || allVoices[0];

    const playBrowserSegment = (idx: number) => {
      if (cancelledRef.current || idx >= segments.length) {
        setPlaying(false);
        setActiveIndex(null);
        return;
      }
      const seg = segments[idx];
      setActiveIndex(idx);

      const utter = new SpeechSynthesisUtterance(seg.text);
      utter.rate = rateRef.current;
      utter.pitch = seg.speaker === "Alex" ? 1.04 : 0.96;
      if (seg.speaker === "Alex" && alexVoice) utter.voice = alexVoice;
      if (seg.speaker === "Sam" && samVoice) utter.voice = samVoice;

      utter.onend = () => {
        if (!cancelledRef.current) playBrowserSegment(idx + 1);
      };
      utter.onerror = () => setPlaying(false);
      window.speechSynthesis.speak(utter);
    };

    playBrowserSegment(startIndex);
  };

  // Studio-quality ElevenLabs Neural Playback with zero-gap next-turn pre-fetching
  const playWithElevenLabs = async (startIndex: number) => {
    stopPlayback();
    cancelledRef.current = false;
    setErrorMsg(null);
    setPlaying(true);
    setPaused(false);

    const playTurn = async (idx: number) => {
      if (cancelledRef.current || idx >= segments.length) {
        setPlaying(false);
        setPaused(false);
        setBufferingIndex(null);
        setActiveIndex(null);
        return;
      }

      setActiveIndex(idx);
      setBufferingIndex(idx);

      try {
        const blob = await fetchSegmentBlob(idx);
        if (cancelledRef.current) return;

        // Immediately pre-fetch the next speaker turn in the background for seamless transitions!
        if (idx + 1 < segments.length) {
          void fetchSegmentBlob(idx + 1).catch(() => {});
        }

        const url = URL.createObjectURL(blob);
        objectUrlsRef.current.push(url);

        const audio = new Audio(url);
        audio.playbackRate = rateRef.current;
        audioRef.current = audio;

        setBufferingIndex(null);

        audio.onended = () => {
          if (!cancelledRef.current) {
            void playTurn(idx + 1);
          }
        };
        audio.onerror = () => {
          if (!cancelledRef.current) {
            setErrorMsg("Audio playback interrupted.");
            setPlaying(false);
            setBufferingIndex(null);
          }
        };

        await audio.play();
      } catch (err) {
        if (cancelledRef.current) return;
        setBufferingIndex(null);
        setPlaying(false);
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "ElevenLabs synthesis failed. Check your API key."
        );
      }
    };

    void playTurn(startIndex);
  };

  const handlePlayFrom = (idx: number) => {
    if (hasElevenLabsKey) {
      void playWithElevenLabs(idx);
    } else {
      speakWithBrowserFallback(idx);
    }
  };

  const handleTogglePause = () => {
    if (!hasElevenLabsKey || !audioRef.current) return;
    if (paused) {
      void audioRef.current.play();
      setPaused(false);
    } else {
      audioRef.current.pause();
      setPaused(true);
    }
  };

  const handleDownloadFullMp3 = async () => {
    if (!hasElevenLabsKey || downloading || segments.length === 0) return;
    setDownloading(true);
    setErrorMsg(null);
    try {
      const parts: Blob[] = [];
      for (let i = 0; i < segments.length; i++) {
        setDownloadProgress(`Synthesizing ${i + 1}/${segments.length}...`);
        const blob = await fetchSegmentBlob(i);
        parts.push(blob);
      }
      const merged = new Blob(parts, { type: "audio/mpeg" });
      const url = URL.createObjectURL(merged);
      const a = document.createElement("a");
      const safeTitle = (data.title || "neonbook-audio-dive")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      a.href = url;
      a.download = `${safeTitle || "neonbook-audio-dive"}.mp3`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to export MP3 episode."
      );
    } finally {
      setDownloading(false);
      setDownloadProgress(null);
    }
  };

  const handleSaveInlineKey = () => {
    if (!inlineKey.trim() || !settings) return;
    settings.setElevenLabsKey(inlineKey.trim());
    setInlineKey("");
    setShowInlineKeyBox(false);
    setErrorMsg(null);
  };

  const handleAlexVoiceChange = (id: string) => {
    setAlexVoiceId(id);
    try {
      localStorage.setItem(ALEX_VOICE_STORAGE, id);
    } catch {
      // ignore
    }
  };

  const handleSamVoiceChange = (id: string) => {
    setSamVoiceId(id);
    try {
      localStorage.setItem(SAM_VOICE_STORAGE, id);
    } catch {
      // ignore
    }
  };

  const handleModelChange = (nextModel: string) => {
    setModelId(nextModel);
    try {
      localStorage.setItem(MODEL_STORAGE, nextModel);
    } catch {
      // ignore
    }
  };

  if (segments.length === 0) {
    return (
      <div className="p-10 text-center text-sm text-slate-500">
        No audio segments found.
      </div>
    );
  }

  const progressPct =
    activeIndex !== null
      ? Math.round(((activeIndex + 1) / segments.length) * 100)
      : 0;

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-6">
      {/* Studio Player Deck */}
      <div className="sheet-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`h-12 w-12 rounded-2xl border flex items-center justify-center shrink-0 ${
                hasElevenLabsKey
                  ? "bg-emerald-50 border-emerald-200"
                  : "bg-blue-50 border-blue-100"
              }`}
            >
              {bufferingIndex !== null ? (
                <Loader2 className="h-5 w-5 text-emerald-600 animate-spin" />
              ) : playing && !paused ? (
                <EqualizerBars active={true} />
              ) : (
                <Headphones
                  className={`h-5 w-5 ${
                    hasElevenLabsKey ? "text-emerald-600" : "text-blue-600"
                  }`}
                />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-lg font-semibold text-slate-900 truncate">
                  {data.title}
                </h3>
                {hasElevenLabsKey ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <Sparkles className="h-3 w-3" /> ElevenLabs HD
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                    Browser TTS
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                2 hosts · {segments.length} turns ·{" "}
                {data.durationEstimate || "3 min"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={rate}
              onChange={(e) => setRate(Number(e.target.value))}
              className="cursor-pointer rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-2 text-xs font-mono text-slate-700"
              title="Playback speed"
            >
              <option value={0.85}>0.85x</option>
              <option value={1.0}>1.0x</option>
              <option value={1.15}>1.15x</option>
              <option value={1.3}>1.3x</option>
            </select>

            {playing && hasElevenLabsKey && (
              <button
                onClick={handleTogglePause}
                className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-200/70 transition"
              >
                {paused ? (
                  <>
                    <Play className="h-3 w-3 fill-current" /> Resume
                  </>
                ) : (
                  <>
                    <Pause className="h-3 w-3 fill-current" /> Pause
                  </>
                )}
              </button>
            )}

            {playing ? (
              <button
                onClick={stopPlayback}
                className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition"
              >
                <Square className="h-3 w-3 fill-current" /> Stop
              </button>
            ) : (
              <button
                onClick={() => handlePlayFrom(activeIndex ?? 0)}
                className={`cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-semibold transition shadow-sm ${
                  hasElevenLabsKey
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-blue-600 hover:bg-blue-700"
                }`}
              >
                <Play className="h-3 w-3 fill-current" /> Play episode
              </button>
            )}

            {hasElevenLabsKey && (
              <button
                onClick={handleDownloadFullMp3}
                disabled={downloading}
                className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition disabled:opacity-60"
                title="Download full studio podcast as MP3"
              >
                {downloading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                    <span>{downloadProgress || "Exporting..."}</span>
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5 text-emerald-600" />
                    <span>.MP3</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Episode Progress Bar */}
        {activeIndex !== null && (
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  hasElevenLabsKey ? "bg-emerald-500" : "bg-blue-500"
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
              <span>
                Turn {activeIndex + 1} / {segments.length}
              </span>
              <span>
                {bufferingIndex !== null
                  ? "Generating neural voice..."
                  : paused
                  ? "Paused"
                  : "Playing"}
              </span>
            </div>
          </div>
        )}

        {/* Voice Casting Controls (ElevenLabs HD) OR Quick Key Setup */}
        {hasElevenLabsKey ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-slate-100">
            <label className="block">
              <span className="block text-[11px] font-semibold text-blue-700 mb-1">
                Host 1 · Alex
              </span>
              <select
                value={alexVoiceId}
                onChange={(e) => handleAlexVoiceChange(e.target.value)}
                disabled={loadingVoices}
                className="w-full cursor-pointer rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
              >
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.accent})
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-semibold text-emerald-700 mb-1">
                Host 2 · Sam
              </span>
              <select
                value={samVoiceId}
                onChange={(e) => handleSamVoiceChange(e.target.value)}
                disabled={loadingVoices}
                className="w-full cursor-pointer rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
              >
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.accent})
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                Voice quality
              </span>
              <select
                value={modelId}
                onChange={(e) => handleModelChange(e.target.value)}
                className="w-full cursor-pointer rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
              >
                {ELEVENLABS_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-emerald-900">
                <Sparkles className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>
                  <strong>Upgrade to natural ElevenLabs voices:</strong> add your
                  ElevenLabs API key for warm studio podcast audio &amp; MP3 export.
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {settings && (
                  <button
                    type="button"
                    onClick={() => setShowInlineKeyBox((v) => !v)}
                    className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition"
                  >
                    <KeyRound className="h-3 w-3" /> Add key
                  </button>
                )}
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="cursor-pointer px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-emerald-800 text-xs font-medium hover:bg-emerald-50 transition"
                  >
                    Settings
                  </button>
                )}
              </div>
            </div>

            {showInlineKeyBox && settings && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="password"
                  value={inlineKey}
                  onChange={(e) => setInlineKey(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSaveInlineKey()}
                  placeholder="Paste your ElevenLabs API key (sk_...)"
                  className="flex-1 rounded-xl bg-white border border-emerald-300 px-3 py-1.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                <button
                  type="button"
                  onClick={handleSaveInlineKey}
                  disabled={!inlineKey.trim()}
                  className="cursor-pointer px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 transition"
                >
                  Activate HD
                </button>
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex items-center gap-2 text-xs text-slate-500 pt-1">
          <Volume2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          <span>
            Click any line below to start listening from that exchange
            {hasElevenLabsKey ? " (next turn pre-loads automatically)." : "."}
          </span>
        </div>
      </div>

      {/* Transcript */}
      <div className="space-y-2.5">
        {segments.map((seg, i) => {
          const isAlex = seg.speaker === "Alex";
          const isActive = activeIndex === i;
          const isBuffering = bufferingIndex === i;
          return (
            <button
              key={i}
              onClick={() => handlePlayFrom(i)}
              className={`cursor-pointer w-full text-left rounded-2xl border p-4 transition flex gap-3.5 ${
                isActive
                  ? hasElevenLabsKey
                    ? "border-emerald-400 bg-emerald-50/70 shadow-sm"
                    : "border-blue-400 bg-blue-50/70 shadow-sm"
                  : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60"
              }`}
            >
              <div
                className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 mt-0.5 ${
                  isAlex
                    ? "bg-blue-100 text-blue-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {seg.speaker[0]}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`text-xs font-semibold ${
                      isAlex ? "text-blue-700" : "text-emerald-700"
                    }`}
                  >
                    {seg.speaker}
                  </span>
                  {isBuffering ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                  ) : isActive && !paused ? (
                    <EqualizerBars active={true} />
                  ) : null}
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {seg.text}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
