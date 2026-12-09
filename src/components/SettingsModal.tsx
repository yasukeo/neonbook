"use client";

import { useEffect, useState } from "react";
import { Check, Eye, EyeOff, Headphones, KeyRound, ShieldCheck, X } from "lucide-react";
import { CLAUDE_MODELS } from "@/lib/types";
import type { ClientSettings } from "@/lib/client-settings";
import { ModalShell } from "./ui/MotionPrimitives";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: ClientSettings;
}

export function SettingsModal({ open, onClose, settings }: SettingsModalProps) {
  const [draftKey, setDraftKey] = useState(settings.apiKey);
  const [draftElevenKey, setDraftElevenKey] = useState(settings.elevenLabsKey);
  const [draftModel, setDraftModel] = useState(settings.model);
  const [customModel, setCustomModel] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [showElevenKey, setShowElevenKey] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    if (open) {
      setDraftKey(settings.apiKey);
      setDraftElevenKey(settings.elevenLabsKey);
      setDraftModel(settings.model);
    }
  }, [open, settings.apiKey, settings.elevenLabsKey, settings.model]);

  const handleSave = () => {
    settings.setApiKey(draftKey);
    settings.setElevenLabsKey(draftElevenKey);
    settings.setModel(customModel.trim() || draftModel);
    setSavedToast(true);
    setTimeout(() => {
      setSavedToast(false);
      onClose();
    }, 450);
  };

  return (
    <ModalShell open={open} onClose={onClose} maxWidthClass="max-w-lg">
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200/80">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center">
            <KeyRound className="h-4.5 w-4.5 text-blue-600" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Claude settings
            </h2>
            <p className="text-xs text-slate-500">
              API key and model used for chat, web search, and studio tools
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="cursor-pointer p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          aria-label="Close settings"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-6 space-y-5 max-h-[72vh] overflow-y-auto">
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2.5 ${
            settings.hasServerKey
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            {settings.hasServerKey ? (
              <span>
                Server <code className="font-mono font-medium">ANTHROPIC_API_KEY</code>{" "}
                is loaded from <code className="font-mono">.env.local</code>. Leave
                the field below empty to use it, or enter an override.
              </span>
            ) : (
              <span>
                No server key found in <code className="font-mono">.env.local</code>.
                Enter your Anthropic API key below to enable Claude features.
              </span>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Anthropic API key
          </label>
          <div className="relative">
            <input
              type={showKey ? "text" : "password"}
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder="sk-ant-api03-..."
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition font-mono"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 transition"
              aria-label={showKey ? "Hide API key" : "Show API key"}
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            Claude model
          </label>
          <div className="space-y-1.5">
            {CLAUDE_MODELS.map((m) => {
              const active = draftModel === m.id && !customModel.trim();
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setDraftModel(m.id);
                    setCustomModel("");
                  }}
                  className={`cursor-pointer w-full flex items-center justify-between text-left px-3.5 py-2.5 rounded-xl border transition ${
                    active
                      ? "border-blue-500 bg-blue-50/70"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {m.label}
                      </span>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                          active
                            ? "bg-blue-100 text-blue-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {m.tag}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{m.description}</p>
                  </div>
                  <div
                    className={`h-4.5 w-4.5 rounded-full border flex items-center justify-center shrink-0 transition ${
                      active
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-slate-300 bg-white"
                    }`}
                  >
                    {active && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">
            Custom model ID (optional)
          </label>
          <input
            type="text"
            value={customModel}
            onChange={(e) => setCustomModel(e.target.value)}
            placeholder="e.g. claude-fable-5-2"
            className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 font-mono"
          />
        </div>

        {/* ElevenLabs Studio Voices */}
        <div className="pt-4 border-t border-slate-200/80 space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <Headphones className="h-3.5 w-3.5 text-emerald-600" />
              ElevenLabs API key (Audio Dive HD)
            </label>
            {(settings.hasServerElevenLabsKey || draftElevenKey.trim()) && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                Neural Voices Active
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            {settings.hasServerElevenLabsKey
              ? "Server ELEVENLABS_API_KEY is configured. Leave blank to use it, or enter an override."
              : "Paste your ElevenLabs key for warm, studio-quality two-host podcast voices in Audio Deep Dive."}
          </p>
          <div className="relative">
            <input
              type={showElevenKey ? "text" : "password"}
              value={draftElevenKey}
              onChange={(e) => setDraftElevenKey(e.target.value)}
              placeholder="sk_..."
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 transition font-mono"
            />
            <button
              type="button"
              onClick={() => setShowElevenKey((v) => !v)}
              className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 transition"
              aria-label={showElevenKey ? "Hide ElevenLabs key" : "Show ElevenLabs key"}
            >
              {showElevenKey ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 px-6 py-3.5 border-t border-slate-200/80 bg-slate-50/70">
        <button
          onClick={onClose}
          className="cursor-pointer px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition"
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition shadow-sm"
        >
          {savedToast ? (
            <>
              <Check className="h-3.5 w-3.5" /> Saved
            </>
          ) : (
            "Save changes"
          )}
        </button>
      </div>
    </ModalShell>
  );
}
