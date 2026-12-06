"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  BookOpen,
  BrainCircuit,
  FileText,
  FlaskConical,
  Globe,
  KeyRound,
  Layers,
  Loader2,
  NotebookPen,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { Notebook } from "@/lib/types";
import { useClientSettings } from "@/lib/client-settings";
import { SettingsModal } from "@/components/SettingsModal";
import {
  EASE_OUT_EXPO,
  ModalShell,
  SPRING_SNAPPY,
} from "@/components/ui/MotionPrimitives";

const CARD_THEMES = [
  {
    band: "bg-blue-50 border-b border-blue-100",
    iconBg: "bg-white text-blue-600 border-blue-100",
    Icon: BrainCircuit,
  },
  {
    band: "bg-emerald-50 border-b border-emerald-100",
    iconBg: "bg-white text-emerald-600 border-emerald-100",
    Icon: BookOpen,
  },
  {
    band: "bg-violet-50 border-b border-violet-100",
    iconBg: "bg-white text-violet-600 border-violet-100",
    Icon: FlaskConical,
  },
  {
    band: "bg-amber-50 border-b border-amber-100",
    iconBg: "bg-white text-amber-600 border-amber-100",
    Icon: NotebookPen,
  },
  {
    band: "bg-sky-50 border-b border-sky-100",
    iconBg: "bg-white text-sky-600 border-sky-100",
    Icon: Globe,
  },
];

export default function DashboardPage() {
  const router = useRouter();
  const settings = useClientSettings();

  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const loadNotebooks = useCallback(async () => {
    try {
      const res = await fetch("/api/notebooks");
      const data = (await res.json()) as { notebooks?: Notebook[] };
      setNotebooks(data.notebooks || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotebooks();
  }, [loadNotebooks]);

  const filteredNotebooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notebooks;
    return notebooks.filter(
      (nb) =>
        nb.title.toLowerCase().includes(q) ||
        (nb.description || "").toLowerCase().includes(q)
    );
  }, [notebooks, search]);

  const handleCreate = async () => {
    if (!title.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/notebooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, description, emoji: "" }),
      });
      const data = (await res.json()) as { notebook?: Notebook };
      if (data.notebook) {
        router.push(`/notebook/${data.notebook.id}`);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleCreateDemo = async () => {
    setSeedingDemo(true);
    try {
      const res = await fetch("/api/notebooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demo: true }),
      });
      const data = (await res.json()) as { notebook?: Notebook };
      if (data.notebook) {
        router.push(`/notebook/${data.notebook.id}`);
      }
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm("Delete this notebook and all its sources and study items?")) {
      return;
    }
    await fetch(`/api/notebooks/${id}`, { method: "DELETE" });
    await loadNotebooks();
  };

  const keyReady = Boolean(settings.apiKey || settings.hasServerKey);

  return (
    <div className="min-h-screen bg-[#F3F6FA] text-slate-900 flex flex-col">
      {/* Crisp Daylight Navigation */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-blue-600 text-white font-display text-base font-bold flex items-center justify-center shadow-xs">
              N
            </div>
            <span className="font-display text-base font-bold tracking-tight text-slate-900">
              NeonBook
            </span>
          </div>

          <div className="hidden sm:block relative w-72 md:w-80">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notebooks..."
              className="w-full rounded-xl bg-slate-100/80 border border-transparent focus:border-blue-400 focus:bg-white pl-9 pr-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none transition"
            />
          </div>

          <button
            onClick={() => setSettingsOpen(true)}
            className={`cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${
              keyReady
                ? "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5 text-blue-600" />
            <span className="font-mono text-[11px]">
              {keyReady ? settings.model : "Add Claude API key"}
            </span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-5 py-10 md:py-12 space-y-9">
        {/* Clean Welcome Header */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-5"
        >
          <div className="space-y-2 max-w-2xl">
            <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-slate-900">
              Your study notebooks
            </h1>
            <p className="text-sm md:text-[15px] text-slate-600 leading-relaxed">
              Upload course readings, ask grounded questions with live Claude
              web search, and generate quizzes, flashcards, mind maps, and
              PowerPoint presentations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <motion.button
              whileTap={{ scale: 0.98 }}
              disabled={seedingDemo}
              onClick={handleCreateDemo}
              className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/40 text-slate-700 font-semibold text-xs transition shadow-2xs disabled:opacity-50"
            >
              {seedingDemo ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
              ) : (
                <BookOpen className="h-3.5 w-3.5 text-blue-600" />
              )}
              Load CS 301 demo
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={() => setCreateOpen(true)}
              className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 transition shadow-sm"
            >
              <Plus className="h-4 w-4" /> New notebook
            </motion.button>
          </div>
        </motion.section>

        {/* Mobile Search */}
        <div className="sm:hidden relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notebooks..."
            className="w-full rounded-xl bg-white border border-slate-200 pl-9 pr-3.5 py-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-400"
          />
        </div>

        {/* Notebooks Grid */}
        {loading ? (
          <div className="py-20 flex items-center justify-center text-slate-500 gap-2 text-xs font-medium">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" /> Loading
            notebooks...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* Inline Create Card (NotebookLM Daylight Signature) */}
            <button
              onClick={() => setCreateOpen(true)}
              className="cursor-pointer group rounded-2xl border-2 border-dashed border-slate-300/90 hover:border-blue-500 bg-white/60 hover:bg-blue-50/40 p-6 transition flex flex-col items-center justify-center text-center min-h-[216px] gap-3"
            >
              <div className="h-12 w-12 rounded-2xl bg-blue-50 border border-blue-100 group-hover:bg-blue-600 group-hover:text-white text-blue-600 flex items-center justify-center transition">
                <Plus className="h-5 w-5" />
              </div>
              <div>
                <div className="font-display text-sm font-semibold text-slate-900">
                  Create new notebook
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Start from PDFs, notes, or web articles
                </p>
              </div>
            </button>

            <AnimatePresence>
              {filteredNotebooks.map((nb, index) => {
                const theme = CARD_THEMES[index % CARD_THEMES.length];
                const SubjectIcon = theme.Icon;
                return (
                  <motion.div
                    key={nb.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={SPRING_SNAPPY}
                    whileHover={{ y: -3 }}
                    onClick={() => router.push(`/notebook/${nb.id}`)}
                    className="group cursor-pointer sheet-card rounded-2xl hover:border-blue-300 transition flex flex-col justify-between min-h-[216px] overflow-hidden"
                  >
                    {/* Soft Pastel Top Header Band */}
                    <div
                      className={`px-5 py-4 flex items-center justify-between ${theme.band}`}
                    >
                      <div
                        className={`h-10 w-10 rounded-xl border flex items-center justify-center shadow-2xs ${theme.iconBg}`}
                      >
                        <SubjectIcon className="h-5 w-5" />
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={(e) => handleDelete(e, nb.id)}
                          className="cursor-pointer opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-white/80 transition"
                          title="Delete notebook"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <span className="p-1.5 rounded-lg text-slate-400 group-hover:text-blue-600 transition">
                          <ArrowUpRight className="h-4 w-4" />
                        </span>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        <h2 className="font-display text-lg font-semibold text-slate-900 group-hover:text-blue-700 leading-snug line-clamp-2 transition">
                          {nb.title}
                        </h2>
                        {nb.description && (
                          <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">
                            {nb.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100 text-xs text-slate-500">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <FileText className="h-3.5 w-3.5 text-slate-400" />
                            {nb.source_count ?? 0} sources
                          </span>
                          <span className="inline-flex items-center gap-1 font-medium">
                            <Layers className="h-3.5 w-3.5 text-slate-400" />
                            {nb.artifact_count ?? 0} items
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {new Date(nb.updated_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200/70 bg-white/60 mt-auto">
        <div className="max-w-6xl mx-auto px-5 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>NeonBook · Local Hybrid RAG & Claude API</span>
          <span>
            Quizzes · Flashcards · Mind maps · Presentations · Live web search
          </span>
        </div>
      </footer>

      {/* New Notebook Modal */}
      <ModalShell
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        maxWidthClass="max-w-md"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/80">
          <h3 className="font-display text-base font-semibold text-slate-900">
            New notebook
          </h3>
          <button
            onClick={() => setCreateOpen(false)}
            className="cursor-pointer p-1 text-slate-400 hover:text-slate-700 rounded-lg"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Notebook title
            </label>
            <input
              autoFocus
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              placeholder="e.g., Organic Chemistry — Exam 2"
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Course or description (optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Lecture notes, chapters, and articles..."
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 resize-none"
            />
          </div>

          <button
            disabled={creating || !title.trim()}
            onClick={handleCreate}
            className="cursor-pointer w-full py-2.5 rounded-xl bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 disabled:opacity-40 inline-flex items-center justify-center gap-2 transition shadow-sm"
          >
            {creating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Create notebook
          </button>
        </div>
      </ModalShell>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
      />
    </div>
  );
}
