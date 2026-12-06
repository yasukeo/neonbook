"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Compass,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Globe,
  Loader2,
  PanelLeftClose,
  Plus,
  Search,
  StickyNote,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { SourceSummary } from "@/lib/types";
import type { ClientSettings } from "@/lib/client-settings";
import { ModalShell, SPRING_SNAPPY } from "./ui/MotionPrimitives";

interface SourcesPanelProps {
  notebookId: string;
  notebookTitle: string;
  sources: SourceSummary[];
  settings: ClientSettings;
  externalAddTrigger?: number;
  externalDiscoverTrigger?: number;
  onCollapse?: () => void;
  onSourcesChange: () => Promise<void>;
  onInspectSource: (sourceId: string, highlightChunkId?: string) => void;
  onOpenSettings: () => void;
}

interface DiscoveredItem {
  title: string;
  url: string;
  reason: string;
  resourceType: string;
}

export function SourcesPanel({
  notebookId,
  notebookTitle,
  sources,
  settings,
  externalAddTrigger,
  externalDiscoverTrigger,
  onCollapse,
  onSourcesChange,
  onInspectSource,
  onOpenSettings,
}: SourcesPanelProps) {
  const [filter, setFilter] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [addTab, setAddTab] = useState<"upload" | "paste" | "url">("upload");
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [discoverTopic, setDiscoverTopic] = useState("");
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [discoverSummary, setDiscoverSummary] = useState("");
  const [discovered, setDiscovered] = useState<DiscoveredItem[]>([]);
  const [importingUrl, setImportingUrl] = useState<string | null>(null);
  const [importedUrls, setImportedUrls] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (externalAddTrigger) {
      setUploadError(null);
      setAddOpen(true);
    }
  }, [externalAddTrigger]);

  useEffect(() => {
    if (externalDiscoverTrigger) {
      setDiscoverTopic(notebookTitle);
      setDiscoverError(null);
      setDiscoverOpen(true);
    }
  }, [externalDiscoverTrigger, notebookTitle]);

  const filteredSources = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return sources;
    return sources.filter(
      (s) =>
        s.title.toLowerCase().includes(q) || s.type.toLowerCase().includes(q)
    );
  }, [sources, filter]);

  const selectedCount = sources.filter((s) => s.selected).length;
  const allSelected = sources.length > 0 && selectedCount === sources.length;

  const handleFileUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setUploadError(null);
    try {
      const fd = new FormData();
      Array.from(fileList).forEach((f) => fd.append("files", f));
      const res = await fetch(`/api/notebooks/${notebookId}/sources`, {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Upload failed");
      await onSourcesChange();
      setAddOpen(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      setDragOver(false);
    }
  };

  const handlePasteSubmit = async () => {
    if (!pasteText.trim()) return;
    setUploading(true);
    setUploadError(null);
    try {
      const res = await fetch(`/api/notebooks/${notebookId}/sources`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "text",
          title: pasteTitle.trim() || "Study Notes",
          content: pasteText,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to add notes");
      setPasteTitle("");
      setPasteText("");
      await onSourcesChange();
      setAddOpen(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Failed to save text");
    } finally {
      setUploading(false);
    }
  };

  const handleUrlSubmit = async () => {
    if (!urlInput.trim()) return;
    setUploading(true);
    setUploadError(null);
    try {
      const res = await fetch(`/api/notebooks/${notebookId}/sources`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "url", url: urlInput.trim() }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to import URL");
      setUrlInput("");
      await onSourcesChange();
      setAddOpen(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Failed to fetch URL");
    } finally {
      setUploading(false);
    }
  };

  const handleToggleSource = async (sourceId: string, nextSelected: boolean) => {
    await fetch(`/api/notebooks/${notebookId}/sources/${sourceId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ selected: nextSelected }),
    });
    await onSourcesChange();
  };

  const handleToggleAll = async () => {
    const target = !allSelected;
    await Promise.all(
      sources.map((s) =>
        fetch(`/api/notebooks/${notebookId}/sources/${s.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ selected: target }),
        })
      )
    );
    await onSourcesChange();
  };

  const handleDeleteSource = async (sourceId: string) => {
    await fetch(`/api/notebooks/${notebookId}/sources/${sourceId}`, {
      method: "DELETE",
    });
    await onSourcesChange();
  };

  const handleDiscover = async () => {
    const query = discoverTopic.trim() || notebookTitle;
    setDiscoverLoading(true);
    setDiscoverError(null);
    try {
      const res = await fetch(`/api/notebooks/${notebookId}/discover`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...settings.getAuthHeaders(),
        },
        body: JSON.stringify({ topic: query, model: settings.model }),
      });
      const data = (await res.json()) as {
        error?: string;
        summary?: string;
        resources?: DiscoveredItem[];
      };
      if (res.status === 401) {
        setDiscoverError(data.error || "Please add your Claude API key first.");
        onOpenSettings();
        return;
      }
      if (!res.ok) throw new Error(data.error || "Discovery failed");
      setDiscoverSummary(data.summary || "");
      setDiscovered(data.resources || []);
    } catch (err) {
      setDiscoverError(err instanceof Error ? err.message : "Discovery failed");
    } finally {
      setDiscoverLoading(false);
    }
  };

  const handleImportDiscovered = async (item: DiscoveredItem) => {
    setImportingUrl(item.url);
    try {
      const res = await fetch(`/api/notebooks/${notebookId}/sources`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "url",
          title: item.title,
          url: item.url,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not import this URL directly");
      }
      setImportedUrls((prev) => new Set(prev).add(item.url));
      await onSourcesChange();
    } catch (err) {
      alert(
        err instanceof Error
          ? `${err.message} — Open the link directly to copy text.`
          : "Could not scrape URL directly."
      );
    } finally {
      setImportingUrl(null);
    }
  };

  const getIconBadge = (type: SourceSummary["type"]) => {
    switch (type) {
      case "url":
        return (
          <span className="h-7 w-7 rounded-lg bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center shrink-0">
            <Globe className="h-3.5 w-3.5" />
          </span>
        );
      case "csv":
        return (
          <span className="h-7 w-7 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="h-3.5 w-3.5" />
          </span>
        );
      case "note":
        return (
          <span className="h-7 w-7 rounded-lg bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center shrink-0">
            <StickyNote className="h-3.5 w-3.5" />
          </span>
        );
      default:
        return (
          <span className="h-7 w-7 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
            <FileText className="h-3.5 w-3.5" />
          </span>
        );
    }
  };

  return (
    <aside className="flex flex-col h-full sheet-card rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-100 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Sources
            </h2>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {selectedCount}/{sources.length}
            </span>
          </div>
          {onCollapse && (
            <button
              onClick={onCollapse}
              className="cursor-pointer hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              title="Collapse sources"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => {
              setUploadError(null);
              setAddOpen(true);
            }}
            className="cursor-pointer inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition shadow-sm"
          >
            <Plus className="h-3.5 w-3.5" /> Add source
          </button>
          <button
            onClick={() => {
              setDiscoverTopic(notebookTitle);
              setDiscoverError(null);
              setDiscoverOpen(true);
            }}
            className="cursor-pointer inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 hover:border-slate-300 transition"
          >
            <Compass className="h-3.5 w-3.5 text-blue-600" /> Discover
          </button>
        </div>

        {sources.length >= 3 && (
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter sources..."
              className="w-full rounded-xl bg-slate-50 border border-slate-200/90 pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-400 transition"
            />
          </div>
        )}
      </div>

      {/* Select All Strip */}
      {sources.length > 0 && (
        <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between text-xs">
          <button
            onClick={handleToggleAll}
            className="cursor-pointer inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 font-medium transition"
          >
            <span
              className={`h-4 w-4 rounded-md border flex items-center justify-center transition ${
                allSelected
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-slate-300 bg-white"
              }`}
            >
              {allSelected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
            </span>
            <span>Select all sources</span>
          </button>
          <span className="text-[11px] text-slate-400">
            {sources.reduce((sum, s) => sum + s.chunk_count, 0)} passages
          </span>
        </div>
      )}

      {/* Source List */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {sources.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-5 py-10">
            <div className="h-12 w-12 rounded-2xl bg-blue-50 flex items-center justify-center mb-3">
              <Upload className="h-5 w-5 text-blue-600" />
            </div>
            <p className="text-sm font-semibold text-slate-800">
              Add your study materials
            </p>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Upload PDFs, Word docs, Markdown notes, or web articles to ground
              every answer and quiz.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            <AnimatePresence initial={false}>
              {filteredSources.map((src) => (
                <motion.div
                  key={src.id}
                  layout
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  className={`group rounded-xl px-2.5 py-2.5 transition ${
                    src.selected
                      ? "hover:bg-slate-50"
                      : "opacity-50 hover:opacity-85 hover:bg-slate-50/70"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <button
                      onClick={() => handleToggleSource(src.id, !src.selected)}
                      className={`cursor-pointer mt-1.5 h-4 w-4 rounded-md border flex items-center justify-center shrink-0 transition ${
                        src.selected
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-300 bg-white hover:border-slate-400"
                      }`}
                      title={src.selected ? "Exclude from RAG" : "Include in RAG"}
                    >
                      {src.selected && (
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      )}
                    </button>

                    <button
                      onClick={() => onInspectSource(src.id)}
                      className="cursor-pointer min-w-0 flex-1 text-left flex items-start gap-2.5"
                    >
                      {getIconBadge(src.type)}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-800 group-hover:text-blue-700 line-clamp-2 leading-snug transition">
                          {src.title}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-400">
                          <span className="uppercase font-mono text-[10px]">
                            {src.type}
                          </span>
                          <span>·</span>
                          <span>{src.word_count.toLocaleString()} words</span>
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => handleDeleteSource(src.id)}
                      className="cursor-pointer opacity-0 group-hover:opacity-100 p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                      title="Remove source"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Add Source Modal */}
      <ModalShell open={addOpen} onClose={() => setAddOpen(false)}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/80">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Add study source
          </h3>
          <button
            onClick={() => setAddOpen(false)}
            className="cursor-pointer p-1 text-slate-400 hover:text-slate-700 rounded-lg"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 pt-4">
          <div className="grid grid-cols-3 p-1 rounded-xl bg-slate-100 text-xs font-semibold">
            {(
              [
                { id: "upload", label: "Upload files" },
                { id: "paste", label: "Paste notes" },
                { id: "url", label: "Web URL" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setAddTab(t.id);
                  setUploadError(null);
                }}
                className={`cursor-pointer relative py-2 rounded-lg transition ${
                  addTab === t.id
                    ? "text-slate-900"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {addTab === t.id && (
                  <motion.span
                    layoutId="add-source-tab"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-lg bg-white shadow-sm"
                  />
                )}
                <span className="relative z-10">{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 space-y-4">
          {uploadError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {uploadError}
            </div>
          )}

          {addTab === "upload" && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                handleFileUpload(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-9 text-center cursor-pointer transition ${
                dragOver
                  ? "border-blue-500 bg-blue-50"
                  : "border-slate-200 hover:border-blue-400 bg-slate-50/70"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.txt,.md,.markdown,.csv,.html,.json"
                className="hidden"
                onChange={(e) => handleFileUpload(e.target.files)}
              />
              {uploading ? (
                <div className="flex flex-col items-center gap-2.5 text-blue-700">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span className="text-xs font-medium">
                    Extracting text and indexing passages...
                  </span>
                </div>
              ) : (
                <>
                  <div className="h-11 w-11 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center mx-auto mb-3">
                    <Upload className="h-5 w-5 text-blue-600" />
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    Drop files here, or click to browse
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Supports PDF, DOCX, Markdown, TXT, CSV, and HTML
                  </p>
                </>
              )}
            </div>
          )}

          {addTab === "paste" && (
            <div className="space-y-3">
              <input
                type="text"
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
                placeholder="Note title (e.g., Chapter 4 summary)"
                className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500"
              />
              <textarea
                rows={7}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="Paste lecture transcripts, textbook sections, or class notes..."
                className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 resize-none"
              />
              <button
                disabled={uploading || !pasteText.trim()}
                onClick={handlePasteSubmit}
                className="cursor-pointer w-full py-2.5 rounded-xl bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 disabled:opacity-40 transition shadow-sm"
              >
                {uploading ? "Indexing..." : "Add to sources"}
              </button>
            </div>
          )}

          {addTab === "url" && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 leading-relaxed">
                Import any public article, Wikipedia page, open textbook, or
                documentation URL straight into your notebook.
              </p>
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleUrlSubmit()}
                placeholder="https://en.wikipedia.org/wiki/Transformer_(deep_learning)"
                className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500"
              />
              <button
                disabled={uploading || !urlInput.trim()}
                onClick={handleUrlSubmit}
                className="cursor-pointer w-full py-2.5 rounded-xl bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 disabled:opacity-40 inline-flex items-center justify-center gap-2 transition shadow-sm"
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Fetching...
                  </>
                ) : (
                  "Import webpage"
                )}
              </button>
            </div>
          )}
        </div>
      </ModalShell>

      {/* Discover Web Resources Modal */}
      <ModalShell
        open={discoverOpen}
        onClose={() => setDiscoverOpen(false)}
        maxWidthClass="max-w-xl"
      >
        <div className="flex flex-col max-h-[84vh]">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/80">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center">
                <Compass className="h-4 w-4 text-blue-600" />
              </div>
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Discover web resources
                </h3>
                <p className="text-xs text-slate-500">
                  Claude searches the live web for supplementary study reading
                </p>
              </div>
            </div>
            <button
              onClick={() => setDiscoverOpen(false)}
              className="cursor-pointer p-1 text-slate-400 hover:text-slate-700 rounded-lg"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-5 space-y-4 overflow-y-auto">
            <div className="flex gap-2">
              <input
                type="text"
                value={discoverTopic}
                onChange={(e) => setDiscoverTopic(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleDiscover()}
                placeholder="What topic should Claude find extra resources for?"
                className="flex-1 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500"
              />
              <button
                disabled={discoverLoading}
                onClick={handleDiscover}
                className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 disabled:opacity-50 shrink-0 transition shadow-sm"
              >
                {discoverLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                Search web
              </button>
            </div>

            {discoverError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                {discoverError}
              </div>
            )}

            {discoverSummary && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-950 leading-relaxed">
                {discoverSummary}
              </div>
            )}

            {discovered.length > 0 && (
              <div className="space-y-2.5">
                {discovered.map((item, i) => {
                  const isImported = importedUrls.has(item.url);
                  const isImporting = importingUrl === item.url;
                  return (
                    <div
                      key={i}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-start justify-between gap-3 hover:border-blue-300 transition"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            {item.resourceType}
                          </span>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-semibold text-slate-900 hover:text-blue-600 truncate inline-flex items-center gap-1 transition"
                          >
                            {item.title}
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {item.reason}
                        </p>
                        <div className="text-[11px] font-mono text-slate-400 truncate">
                          {item.url}
                        </div>
                      </div>
                      <button
                        disabled={isImported || isImporting}
                        onClick={() => handleImportDiscovered(item)}
                        className={`cursor-pointer shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                          isImported
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-blue-600 text-white hover:bg-blue-700"
                        }`}
                      >
                        {isImporting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : isImported ? (
                          "Imported"
                        ) : (
                          "+ Import"
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </ModalShell>
    </aside>
  );
}
