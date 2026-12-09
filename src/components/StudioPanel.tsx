"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookMarked,
  BrainCircuit,
  FileQuestion,
  Headphones,
  Layers,
  Loader2,
  PanelRightClose,
  Presentation,
  Trash2,
  X,
} from "lucide-react";
import type {
  ArtifactType,
  AudioScriptData,
  FlashcardsData,
  MindMapData,
  PresentationData,
  QuizData,
  SourceSummary,
  StudioArtifact,
  StudyGuideData,
} from "@/lib/types";
import type { ClientSettings } from "@/lib/client-settings";
import { ModalShell, SPRING_SNAPPY } from "./ui/MotionPrimitives";
import { QuizViewer } from "./studio/QuizViewer";
import { FlashcardsViewer } from "./studio/FlashcardsViewer";
import { MindMapViewer } from "./studio/MindMapViewer";
import { PresentationViewer } from "./studio/PresentationViewer";
import { StudyGuideViewer } from "./studio/StudyGuideViewer";
import { AudioOverviewViewer } from "./studio/AudioOverviewViewer";

interface StudioPanelProps {
  notebookId: string;
  sources: SourceSummary[];
  artifacts: StudioArtifact[];
  settings: ClientSettings;
  externalTrigger?: { type: ArtifactType; nonce: number } | null;
  externalOpenArtifact?: StudioArtifact | null;
  onClearExternalArtifact?: () => void;
  onCollapse?: () => void;
  onArtifactsChange: () => Promise<void>;
  onAskInChat: (prompt: string) => void;
  onOpenSettings: () => void;
}

const STUDIO_TOOLS: Array<{
  type: ArtifactType;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: typeof FileQuestion;
  tileClass: string;
  iconColor: string;
  badgeClass: string;
  defaultCount: number;
  countLabel?: string;
}> = [
  {
    type: "quiz",
    label: "Quiz",
    shortLabel: "Quiz",
    subtitle: "Practice test",
    icon: FileQuestion,
    tileClass: "bg-blue-50/80 hover:bg-blue-100/70 text-blue-950",
    iconColor: "text-blue-600",
    badgeClass: "bg-blue-50 text-blue-600",
    defaultCount: 8,
    countLabel: "Questions",
  },
  {
    type: "flashcards",
    label: "Flashcards",
    shortLabel: "Cards",
    subtitle: "Active recall",
    icon: Layers,
    tileClass: "bg-violet-50/80 hover:bg-violet-100/70 text-violet-950",
    iconColor: "text-violet-600",
    badgeClass: "bg-violet-50 text-violet-600",
    defaultCount: 12,
    countLabel: "Cards",
  },
  {
    type: "mindmap",
    label: "Mind map",
    shortLabel: "Map",
    subtitle: "Concept graph",
    icon: BrainCircuit,
    tileClass: "bg-emerald-50/80 hover:bg-emerald-100/70 text-emerald-950",
    iconColor: "text-emerald-600",
    badgeClass: "bg-emerald-50 text-emerald-600",
    defaultCount: 1,
  },
  {
    type: "presentation",
    label: "Slide deck",
    shortLabel: "Slides",
    subtitle: "Export .pptx",
    icon: Presentation,
    tileClass: "bg-amber-50/85 hover:bg-amber-100/70 text-amber-950",
    iconColor: "text-amber-600",
    badgeClass: "bg-amber-50 text-amber-600",
    defaultCount: 8,
    countLabel: "Slides",
  },
  {
    type: "study_guide",
    label: "Study guide",
    shortLabel: "Guide",
    subtitle: "Notes & glossary",
    icon: BookMarked,
    tileClass: "bg-sky-50/80 hover:bg-sky-100/70 text-sky-950",
    iconColor: "text-sky-600",
    badgeClass: "bg-sky-50 text-sky-600",
    defaultCount: 1,
  },
  {
    type: "audio_script",
    label: "Audio dive",
    shortLabel: "Audio",
    subtitle: "2-host podcast",
    icon: Headphones,
    tileClass: "bg-rose-50/80 hover:bg-rose-100/70 text-rose-950",
    iconColor: "text-rose-600",
    badgeClass: "bg-rose-50 text-rose-600",
    defaultCount: 1,
  },
];

function getArtifactSummaryStat(art: StudioArtifact): string {
  switch (art.type) {
    case "quiz": {
      const q = (art.data as QuizData)?.questions?.length;
      return q ? `${q} questions` : "Quiz";
    }
    case "flashcards": {
      const c = (art.data as FlashcardsData)?.cards?.length;
      return c ? `${c} cards` : "Flashcards";
    }
    case "mindmap": {
      const branches = (art.data as MindMapData)?.root?.children?.length;
      return branches ? `${branches} branches` : "Mind map";
    }
    case "presentation": {
      const s = (art.data as PresentationData)?.slides?.length;
      return s ? `${s} slides` : "Slide deck";
    }
    case "study_guide": {
      const t = (art.data as StudyGuideData)?.keyTerms?.length;
      return t ? `${t} key terms` : "Study guide";
    }
    case "audio_script": {
      const segs = (art.data as AudioScriptData)?.segments?.length;
      return segs ? `${segs} turns` : "Audio dive";
    }
    default:
      return "";
  }
}

export function StudioPanel({
  notebookId,
  sources,
  artifacts,
  settings,
  externalTrigger,
  externalOpenArtifact,
  onClearExternalArtifact,
  onCollapse,
  onArtifactsChange,
  onAskInChat,
  onOpenSettings,
}: StudioPanelProps) {
  const [configuring, setConfiguring] = useState<ArtifactType | null>(null);
  const [customFocus, setCustomFocus] = useState("");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">(
    "medium"
  );
  const [itemCount, setItemCount] = useState(8);
  const [generatingType, setGeneratingType] = useState<ArtifactType | null>(
    null
  );
  const [genError, setGenError] = useState<string | null>(null);
  const [openArtifact, setOpenArtifact] = useState<StudioArtifact | null>(null);
  const [typeFilter, setTypeFilter] = useState<ArtifactType | "all">("all");

  const activeSources = sources.filter((s) => s.selected);

  const availableFilterTypes = useMemo(() => {
    const present = new Set(artifacts.map((a) => a.type));
    return STUDIO_TOOLS.filter((t) => present.has(t.type));
  }, [artifacts]);

  const filteredArtifacts = useMemo(() => {
    if (typeFilter === "all") return artifacts;
    return artifacts.filter((a) => a.type === typeFilter);
  }, [artifacts, typeFilter]);

  const openConfigFor = (type: ArtifactType) => {
    const tool = STUDIO_TOOLS.find((t) => t.type === type)!;
    setConfiguring(type);
    setCustomFocus("");
    setDifficulty("medium");
    setItemCount(tool.defaultCount);
    setGenError(null);
  };

  useEffect(() => {
    if (externalTrigger) {
      openConfigFor(externalTrigger.type);
    }
  }, [externalTrigger]);

  useEffect(() => {
    if (externalOpenArtifact) {
      setOpenArtifact(externalOpenArtifact);
      onClearExternalArtifact?.();
    }
  }, [externalOpenArtifact, onClearExternalArtifact]);

  const handleGenerate = async () => {
    if (!configuring) return;
    if (activeSources.length === 0) {
      setGenError("Upload and select at least one source document first.");
      return;
    }

    const type = configuring;
    setGeneratingType(type);
    setGenError(null);

    try {
      const res = await fetch(`/api/notebooks/${notebookId}/studio`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...settings.getAuthHeaders(),
        },
        body: JSON.stringify({
          type,
          customInstructions: customFocus.trim() || undefined,
          difficulty,
          itemCount,
          model: settings.model,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        artifact?: StudioArtifact;
      };

      if (res.status === 401) {
        setGenError(data.error || "Please enter your Claude API key first.");
        onOpenSettings();
        return;
      }

      if (!res.ok || !data.artifact) {
        throw new Error(data.error || "Generation failed");
      }

      await onArtifactsChange();
      setConfiguring(null);
      setOpenArtifact(data.artifact);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setGeneratingType(null);
    }
  };

  const handleDeleteArtifact = async (id: string) => {
    await fetch(`/api/notebooks/${notebookId}/artifacts/${id}`, {
      method: "DELETE",
    });
    if (openArtifact?.id === id) setOpenArtifact(null);
    await onArtifactsChange();
  };

  const getToolMeta = (type: ArtifactType) =>
    STUDIO_TOOLS.find((t) => t.type === type) || STUDIO_TOOLS[0];

  const activeConfigTool = configuring ? getToolMeta(configuring) : null;

  return (
    <aside className="flex flex-col h-full sheet-card rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Studio
          </h2>
          <span className="text-xs text-slate-400">{artifacts.length}</span>
        </div>
        {onCollapse && (
          <button
            onClick={onCollapse}
            className="cursor-pointer hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            title="Collapse studio"
          >
            <PanelRightClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Flat Tonal 2x3 Studio Generator Grid (No Nested Boxes) */}
      <div className="p-3 border-b border-slate-100">
        <div className="grid grid-cols-2 gap-2">
          {STUDIO_TOOLS.map((tool) => {
            const Icon = tool.icon;
            const isBusy = generatingType === tool.type;
            return (
              <motion.button
                key={tool.type}
                whileTap={{ scale: 0.98 }}
                disabled={Boolean(generatingType)}
                onClick={() => openConfigFor(tool.type)}
                className={`cursor-pointer rounded-xl px-3 py-2.5 text-left transition disabled:opacity-50 ${tool.tileClass}`}
              >
                <div className="flex items-center gap-2 mb-1">
                  {isBusy ? (
                    <Loader2
                      className={`h-4 w-4 animate-spin shrink-0 ${tool.iconColor}`}
                    />
                  ) : (
                    <Icon className={`h-4 w-4 shrink-0 ${tool.iconColor}`} />
                  )}
                  <span className="font-display text-xs font-semibold truncate">
                    {tool.label}
                  </span>
                </div>
                <div className="text-[11px] opacity-65 truncate pl-6">
                  {tool.subtitle}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Filterable Saved Items */}
      {availableFilterTypes.length > 1 && (
        <div className="px-3 pt-2.5 pb-1 flex items-center gap-1 overflow-x-auto shrink-0">
          <button
            onClick={() => setTypeFilter("all")}
            className={`cursor-pointer relative shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
              typeFilter === "all"
                ? "text-blue-700"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {typeFilter === "all" && (
              <motion.span
                layoutId="studio-filter-pill"
                transition={SPRING_SNAPPY}
                className="absolute inset-0 rounded-lg bg-blue-50"
              />
            )}
            <span className="relative z-10">All</span>
          </button>

          {availableFilterTypes.map((tool) => {
            const active = typeFilter === tool.type;
            return (
              <button
                key={tool.type}
                onClick={() => setTypeFilter(tool.type)}
                className={`cursor-pointer relative shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                  active
                    ? "text-blue-700"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="studio-filter-pill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-lg bg-blue-50"
                  />
                )}
                <span className="relative z-10">{tool.shortLabel}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Clean Borderless Two-Line Saved Artifact List */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {filteredArtifacts.length === 0 ? (
          <div className="rounded-xl bg-slate-50/80 p-6 mx-1 mt-2 text-center text-xs text-slate-500 leading-relaxed">
            Pick any tool above to turn your active sources into interactive
            study materials.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            <AnimatePresence initial={false}>
              {filteredArtifacts.map((art) => {
                const meta = getToolMeta(art.type);
                const Icon = meta.icon;
                const stat = getArtifactSummaryStat(art);
                return (
                  <motion.div
                    key={art.id}
                    layout
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={SPRING_SNAPPY}
                    className="group flex items-start gap-2.5 px-2.5 py-2.5 rounded-xl hover:bg-slate-50 transition"
                  >
                    <button
                      onClick={() => setOpenArtifact(art)}
                      className="cursor-pointer flex items-start gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <div
                        className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${meta.badgeClass}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-800 group-hover:text-blue-700 line-clamp-2 leading-snug transition">
                          {art.title}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-1">
                          <span className="font-medium text-slate-500">
                            {meta.label}
                          </span>
                          <span>·</span>
                          <span>{stat}</span>
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => handleDeleteArtifact(art.id)}
                      className="cursor-pointer opacity-0 group-hover:opacity-100 p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
                      title="Delete item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Configure & Generate Modal */}
      <ModalShell
        open={Boolean(configuring && activeConfigTool)}
        onClose={() => setConfiguring(null)}
        maxWidthClass="max-w-md"
      >
        {activeConfigTool && (
          <>
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/80">
              <div className="flex items-center gap-2.5">
                <div
                  className={`h-8 w-8 rounded-xl flex items-center justify-center ${activeConfigTool.badgeClass}`}
                >
                  <activeConfigTool.icon className="h-4 w-4" />
                </div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Create {activeConfigTool.label.toLowerCase()}
                </h3>
              </div>
              <button
                onClick={() => setConfiguring(null)}
                className="cursor-pointer p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 flex items-center justify-between">
                <span>
                  Using{" "}
                  <strong className="text-slate-900">
                    {activeSources.length} active source
                    {activeSources.length === 1 ? "" : "s"}
                  </strong>
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {settings.model}
                </span>
              </div>

              {genError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                  {genError}
                </div>
              )}

              {activeConfigTool.countLabel && (
                <div>
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="text-slate-700 font-semibold">
                      {activeConfigTool.countLabel}
                    </span>
                    <span className="font-mono text-blue-600 font-semibold">
                      {itemCount}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={configuring === "flashcards" ? 20 : 15}
                    value={itemCount}
                    onChange={(e) => setItemCount(Number(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
              )}

              {configuring === "quiz" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    Difficulty
                  </label>
                  <div className="grid grid-cols-3 p-1 rounded-xl bg-slate-100 text-xs">
                    {(["easy", "medium", "hard"] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setDifficulty(lvl)}
                        className={`cursor-pointer relative py-1.5 rounded-lg capitalize font-semibold transition ${
                          difficulty === lvl
                            ? "text-slate-900"
                            : "text-slate-500 hover:text-slate-700"
                        }`}
                      >
                        {difficulty === lvl && (
                          <motion.span
                            layoutId="quiz-difficulty-pill"
                            transition={SPRING_SNAPPY}
                            className="absolute inset-0 rounded-lg bg-white shadow-sm"
                          />
                        )}
                        <span className="relative z-10">{lvl}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Focus instructions (optional)
                </label>
                <textarea
                  rows={3}
                  value={customFocus}
                  onChange={(e) => setCustomFocus(e.target.value)}
                  placeholder="e.g., Focus on Chapter 3 derivations, exam edge cases, or keep slides concise for a 5-minute talk..."
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 resize-none"
                />
              </div>

              <button
                disabled={Boolean(generatingType)}
                onClick={handleGenerate}
                className="cursor-pointer w-full py-2.5 rounded-xl bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition shadow-sm"
              >
                {generatingType ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Creating
                    with Claude...
                  </>
                ) : (
                  `Create ${activeConfigTool.label.toLowerCase()}`
                )}
              </button>
            </div>
          </>
        )}
      </ModalShell>

      {/* Full Studio Artifact Modal */}
      <ModalShell
        open={Boolean(openArtifact)}
        onClose={() => setOpenArtifact(null)}
        maxWidthClass="max-w-5xl"
      >
        {openArtifact && (
          <div className="flex flex-col h-[88vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200/80 bg-white">
              <div className="flex items-center gap-3 min-w-0">
                {(() => {
                  const meta = getToolMeta(openArtifact.type);
                  const Icon = meta.icon;
                  return (
                    <div
                      className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${meta.badgeClass}`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                  );
                })()}
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                    {openArtifact.title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {getToolMeta(openArtifact.type).label} ·{" "}
                    {getArtifactSummaryStat(openArtifact)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setOpenArtifact(null)}
                className="cursor-pointer p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                aria-label="Close viewer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 md:p-7 bg-[#F4F6FA]">
              {openArtifact.type === "quiz" && (
                <QuizViewer data={openArtifact.data as QuizData} />
              )}
              {openArtifact.type === "flashcards" && (
                <FlashcardsViewer data={openArtifact.data as FlashcardsData} />
              )}
              {openArtifact.type === "mindmap" && (
                <MindMapViewer
                  data={openArtifact.data as MindMapData}
                  onAskAboutTopic={(topicPrompt) => {
                    setOpenArtifact(null);
                    onAskInChat(topicPrompt);
                  }}
                />
              )}
              {openArtifact.type === "presentation" && (
                <PresentationViewer
                  data={openArtifact.data as PresentationData}
                />
              )}
              {openArtifact.type === "study_guide" && (
                <StudyGuideViewer data={openArtifact.data as StudyGuideData} />
              )}
              {openArtifact.type === "audio_script" && (
                <AudioOverviewViewer
                  data={openArtifact.data as AudioScriptData}
                  settings={settings}
                  onOpenSettings={onOpenSettings}
                />
              )}
            </div>
          </div>
        )}
      </ModalShell>
    </aside>
  );
}
