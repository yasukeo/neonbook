"use client";

import { useEffect, useRef, useState } from "react";
import { Headphones, Play, Square, Volume2 } from "lucide-react";
import type { AudioScriptData } from "@/lib/types";
import { EqualizerBars } from "../ui/MotionPrimitives";

interface AudioOverviewViewerProps {
  data: AudioScriptData;
}

export function AudioOverviewViewer({ data }: AudioOverviewViewerProps) {
  const segments = Array.isArray(data?.segments) ? data.segments : [];
  const [playing, setPlaying] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [rate, setRate] = useState(1.05);
  const cancelledRef = useRef(false);

  const stopPlayback = () => {
    cancelledRef.current = true;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
    setActiveIndex(null);
  };

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakFrom = (startIndex: number) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      alert("Your browser does not support Web Speech synthesis.");
      return;
    }

    window.speechSynthesis.cancel();
    cancelledRef.current = false;
    setPlaying(true);

    const voices = window.speechSynthesis.getVoices();
    const englishVoices = voices.filter((v) => v.lang.startsWith("en"));
    const alexVoice = englishVoices[0] || voices[0];
    const samVoice = englishVoices[1] || englishVoices[0] || voices[0];

    const playSegment = (idx: number) => {
      if (cancelledRef.current || idx >= segments.length) {
        setPlaying(false);
        setActiveIndex(null);
        return;
      }

      const seg = segments[idx];
      setActiveIndex(idx);

      const utter = new SpeechSynthesisUtterance(seg.text);
      utter.rate = rate;
      utter.pitch = seg.speaker === "Alex" ? 1.06 : 0.94;
      if (seg.speaker === "Alex" && alexVoice) utter.voice = alexVoice;
      if (seg.speaker === "Sam" && samVoice) utter.voice = samVoice;

      utter.onend = () => {
        if (!cancelledRef.current) {
          playSegment(idx + 1);
        }
      };
      utter.onerror = () => {
        setPlaying(false);
      };

      window.speechSynthesis.speak(utter);
    };

    playSegment(startIndex);
  };

  if (segments.length === 0) {
    return (
      <div className="p-10 text-center text-sm text-slate-500">
        No audio segments found.
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-6">
      {/* Player Deck */}
      <div className="sheet-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center">
              {playing ? (
                <EqualizerBars active={true} />
              ) : (
                <Headphones className="h-5 w-5 text-blue-600" />
              )}
            </div>
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                {data.title}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                2 hosts · {segments.length} turns ·{" "}
                {data.durationEstimate || "3 min"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={rate}
              onChange={(e) => setRate(Number(e.target.value))}
              className="cursor-pointer rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-2 text-xs font-mono text-slate-700"
              title="Playback speed"
            >
              <option value={0.9}>0.9x</option>
              <option value={1.05}>1.0x</option>
              <option value={1.2}>1.2x</option>
              <option value={1.4}>1.4x</option>
            </select>

            {playing ? (
              <button
                onClick={stopPlayback}
                className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition"
              >
                <Square className="h-3 w-3 fill-current" /> Stop
              </button>
            ) : (
              <button
                onClick={() => speakFrom(activeIndex ?? 0)}
                className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition shadow-sm"
              >
                <Play className="h-3 w-3 fill-current" /> Play episode
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
          <Volume2 className="h-3.5 w-3.5 text-blue-600 shrink-0" />
          <span>
            Click any line below to start listening from that exchange.
          </span>
        </div>
      </div>

      {/* Transcript */}
      <div className="space-y-2.5">
        {segments.map((seg, i) => {
          const isAlex = seg.speaker === "Alex";
          const isActive = activeIndex === i;
          return (
            <button
              key={i}
              onClick={() => speakFrom(i)}
              className={`cursor-pointer w-full text-left rounded-2xl border p-4 transition flex gap-3.5 ${
                isActive
                  ? "border-blue-400 bg-blue-50/70 shadow-sm"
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
                  {isActive && <EqualizerBars active={true} />}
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
