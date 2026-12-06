"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookMarked,
  BookOpen,
  BrainCircuit,
  Compass,
  FileQuestion,
  Headphones,
  KeyRound,
  Layers,
  Plus,
  Presentation,
  Search,
} from "lucide-react";
import type { ArtifactType, SourceSummary, StudioArtifact } from "@/lib/types";
import { ModalShell } from "./ui/MotionPrimitives";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  sources: SourceSummary[];
  artifacts: StudioArtifact[];
  onAddSource: () => void;
  onDiscoverWeb: () => void;
  onTriggerStudio: (type: ArtifactType) => void;
  onInspectSource: (sourceId: string) => void;
  onOpenArtifact: (artifact: StudioArtifact) => void;
  onOpenSettings: () => void;
}

interface ActionItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: typeof Search;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  sources,
  artifacts,
  onAddSource,
  onDiscoverWeb,
  onTriggerStudio,
  onInspectSource,
  onOpenArtifact,
  onOpenSettings,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIdx(0);
    }
  }, [open]);

  const actions = useMemo<ActionItem[]>(() => {
    const base: ActionItem[] = [
      {
        id: "add-source",
        group: "Sources",
        label: "Upload or add a study source",
        hint: "PDF, DOCX, MD, URL",
        icon: Plus,
        run: onAddSource,
      },
      {
        id: "discover-web",
        group: "Sources",
        label: "Discover additional web resources",
        hint: "Claude Web Search",
        icon: Compass,
        run: onDiscoverWeb,
      },
      {
        id: "gen-quiz",
        group: "Studio",
        label: "Create a practice quiz",
        icon: FileQuestion,
        run: () => onTriggerStudio("quiz"),
      },
      {
        id: "gen-flashcards",
        group: "Studio",
        label: "Create flashcards deck",
        icon: Layers,
        run: () => onTriggerStudio("flashcards"),
      },
      {
        id: "gen-mindmap",
        group: "Studio",
        label: "Create an interactive mind map",
        icon: BrainCircuit,
        run: () => onTriggerStudio("mindmap"),
      },
      {
        id: "gen-presentation",
        group: "Studio",
        label: "Create a presentation slide deck (.pptx)",
        icon: Presentation,
        run: () => onTriggerStudio("presentation"),
      },
      {
        id: "gen-guide",
        group: "Studio",
        label: "Create a study guide & glossary",
        icon: BookMarked,
        run: () => onTriggerStudio("study_guide"),
      },
      {
        id: "gen-audio",
        group: "Studio",
        label: "Create an audio overview podcast",
        icon: Headphones,
        run: () => onTriggerStudio("audio_script"),
      },
      {
        id: "settings",
        group: "Settings",
        label: "Configure Claude API key & model",
        icon: KeyRound,
        run: onOpenSettings,
      },
    ];

    const srcActions: ActionItem[] = sources.map((s) => ({
      id: `src-${s.id}`,
      group: "Source",
      label: s.title,
      hint: `${s.chunk_count} passages`,
      icon: BookOpen,
      run: () => onInspectSource(s.id),
    }));

    const artActions: ActionItem[] = artifacts.map((a) => ({
      id: `art-${a.id}`,
      group: "Saved item",
      label: a.title,
      hint: a.type.replace("_", " "),
      icon: Layers,
      run: () => onOpenArtifact(a),
    }));

    return [...base, ...artActions, ...srcActions];
  }, [
    sources,
    artifacts,
    onAddSource,
    onDiscoverWeb,
    onTriggerStudio,
    onInspectSource,
    onOpenArtifact,
    onOpenSettings,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 12);
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        (a.hint && a.hint.toLowerCase().includes(q))
    );
  }, [actions, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter" && filtered[selectedIdx]) {
        e.preventDefault();
        onClose();
        filtered[selectedIdx].run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, filtered, selectedIdx, onClose]);

  return (
    <ModalShell open={open} onClose={onClose} maxWidthClass="max-w-xl">
      <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200/80">
        <Search className="h-4 w-4 text-slate-400 shrink-0" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search actions, sources, or study items..."
          className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <kbd className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-500">
          Esc
        </kbd>
      </div>

      <div className="max-h-[360px] overflow-y-auto p-2">
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            No matching items found.
          </div>
        ) : (
          filtered.map((item, i) => {
            const Icon = item.icon;
            const active = i === selectedIdx;
            return (
              <button
                key={item.id}
                onMouseEnter={() => setSelectedIdx(i)}
                onClick={() => {
                  onClose();
                  item.run();
                }}
                className={`cursor-pointer w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition ${
                  active
                    ? "bg-blue-50 text-blue-950"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-blue-600" : "text-slate-400"
                    }`}
                  />
                  <span className="text-xs font-medium truncate">
                    {item.label}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {item.hint && (
                    <span className="text-[11px] text-slate-400">
                      {item.hint}
                    </span>
                  )}
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                    {item.group}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </ModalShell>
  );
}
