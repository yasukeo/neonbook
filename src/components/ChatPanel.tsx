"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowUp,
  ArrowUpRight,
  BookmarkPlus,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Cpu,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import type { ChatMessage, RetrievedChunk, SourceSummary } from "@/lib/types";
import type { ClientSettings } from "@/lib/client-settings";
import { SPRING_SNAPPY, TypingPulse } from "./ui/MotionPrimitives";

interface ChatPanelProps {
  notebookId: string;
  notebookTitle: string;
  sources: SourceSummary[];
  messages: ChatMessage[];
  settings: ClientSettings;
  externalPrompt?: string | null;
  onClearExternalPrompt?: () => void;
  onMessagesChange: (messages: ChatMessage[]) => void;
  onSourcesChange: () => Promise<void>;
  onInspectCitation: (citation: RetrievedChunk) => void;
  onOpenSettings: () => void;
}

const STARTER_PROMPTS = [
  {
    text: "Summarize the central concepts across my active sources.",
    web: false,
  },
  {
    text: "Compare the key trade-offs, formulas, and failure modes in these notes.",
    web: false,
  },
  {
    text: "Walk me through the hardest concept step by step with an analogy.",
    web: false,
  },
  {
    text: "Search the web for recommended papers or tutorials that extend this topic.",
    web: true,
  },
];

function InlineCitationBadge({
  citation,
  onInspect,
}: {
  citation: RetrievedChunk;
  onInspect: (c: RetrievedChunk) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const numLabel = citation.citationId.replace(/^C/i, "");

  return (
    <span
      className="relative inline-flex align-baseline mx-0.5"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onInspect(citation);
        }}
        className="cursor-pointer inline-flex items-center justify-center min-w-[1.25rem] h-[1.2rem] px-1.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200/90 hover:bg-blue-600 hover:text-white hover:border-blue-600 font-mono text-[10px] font-semibold leading-none transition -translate-y-[1px]"
        aria-label={`Inspect citation ${citation.citationId} from ${citation.sourceTitle}`}
      >
        {numLabel}
      </button>

      <AnimatePresence>
        {hovered && (
          <motion.span
            initial={{ opacity: 0, y: 4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="pointer-events-none absolute z-40 bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 rounded-xl sheet-elevated p-3 text-left block"
          >
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-900 mb-1">
              <BookOpen className="h-3 w-3 text-blue-600 shrink-0" />
              <span className="truncate">{citation.sourceTitle}</span>
            </span>
            <span className="block text-[10px] font-mono text-slate-400 mb-1.5">
              Passage #{citation.chunkIndex + 1}
              {citation.heading ? ` · ${citation.heading}` : ""}
            </span>
            <span className="block text-xs text-slate-600 line-clamp-3 leading-relaxed">
              {citation.content}
            </span>
            <span className="block text-[10px] font-medium text-blue-600 mt-2">
              Click to open passage
            </span>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

/**
 * Turns inline [C1], [C4] tags inside markdown into safe internal #cite-C1 links
 * so ReactMarkdown renders interactive inline citation pills everywhere (paragraphs, lists, quotes).
 */
function linkifyCitations(
  markdown: string,
  citations: RetrievedChunk[]
): string {
  if (!citations || citations.length === 0) return markdown;
  const validIds = new Set(citations.map((c) => c.citationId.toUpperCase()));
  return markdown.replace(/\[(C\d+)\]/gi, (match, id: string) => {
    const upper = id.toUpperCase();
    if (!validIds.has(upper)) return match;
    return `[${upper}](#cite-${upper})`;
  });
}

function AssistantMarkdown({
  content,
  citations,
  onInspectCitation,
}: {
  content: string;
  citations: RetrievedChunk[];
  onInspectCitation: (c: RetrievedChunk) => void;
}) {
  const citationMap = useMemo(() => {
    const map = new Map<string, RetrievedChunk>();
    for (const c of citations || []) {
      map.set(c.citationId.toUpperCase(), c);
    }
    return map;
  }, [citations]);

  const processed = useMemo(
    () => linkifyCitations(content, citations),
    [content, citations]
  );

  return (
    <div className="neon-prose text-[15px]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children, ...props }) => {
            if (href && href.startsWith("#cite-")) {
              const id = href.replace("#cite-", "").toUpperCase();
              const matched = citationMap.get(id);
              if (matched) {
                return (
                  <InlineCitationBadge
                    citation={matched}
                    onInspect={onInspectCitation}
                  />
                );
              }
            }
            return (
              <a href={href} target="_blank" rel="noreferrer" {...props}>
                {children}
              </a>
            );
          },
        }}
      >
        {processed}
      </ReactMarkdown>
    </div>
  );
}

export function ChatPanel({
  notebookId,
  notebookTitle,
  sources,
  messages,
  settings,
  externalPrompt,
  onClearExternalPrompt,
  onMessagesChange,
  onSourcesChange,
  onInspectCitation,
  onOpenSettings,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const [enableWebSearch, setEnableWebSearch] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedRag, setExpandedRag] = useState<Record<string, boolean>>({});
  const [savedNoteIds, setSavedNoteIds] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [importingWebUrl, setImportingWebUrl] = useState<string | null>(null);
  const [importedWebUrls, setImportedWebUrls] = useState<Set<string>>(
    new Set()
  );

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const activeSourcesCount = sources.filter((s) => s.selected).length;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  useEffect(() => {
    if (externalPrompt) {
      setInput(externalPrompt);
      onClearExternalPrompt?.();
    }
  }, [externalPrompt, onClearExternalPrompt]);

  const handleSend = async (customText?: string, forceWeb?: boolean) => {
    const text = (customText ?? input).trim();
    if (!text || sending) return;

    const useWeb = forceWeb !== undefined ? forceWeb : enableWebSearch;
    setError(null);
    setSending(true);
    setInput("");

    const tempUser: ChatMessage = {
      id: `temp_${Date.now()}`,
      notebook_id: notebookId,
      role: "user",
      content: text,
      citations: [],
      web_results: [],
      used_web_search: useWeb,
      created_at: new Date().toISOString(),
    };
    onMessagesChange([...messages, tempUser]);

    try {
      const res = await fetch(`/api/notebooks/${notebookId}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...settings.getAuthHeaders(),
        },
        body: JSON.stringify({
          message: text,
          enableWebSearch: useWeb,
          model: settings.model,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        userMessage?: ChatMessage;
        assistantMessage?: ChatMessage;
      };

      if (res.status === 401) {
        onMessagesChange(messages);
        setError(data.error || "Please configure your Claude API key first.");
        onOpenSettings();
        return;
      }

      if (!res.ok || !data.assistantMessage || !data.userMessage) {
        throw new Error(data.error || "Chat request failed");
      }

      onMessagesChange([...messages, data.userMessage, data.assistantMessage]);
    } catch (err) {
      onMessagesChange(messages);
      setError(
        err instanceof Error ? err.message : "Failed to reach Claude API."
      );
    } finally {
      setSending(false);
    }
  };

  const handleClearChat = async () => {
    if (!confirm("Clear the conversation history for this notebook?")) return;
    await fetch(`/api/notebooks/${notebookId}/chat`, { method: "DELETE" });
    onMessagesChange([]);
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    await navigator.clipboard.writeText(msg.content);
    setCopiedId(msg.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleSaveAsNote = async (msg: ChatMessage) => {
    try {
      const firstLine = msg.content.split("\n")[0].replace(/[#*`]/g, "").trim();
      const title = `Note — ${firstLine.slice(0, 48) || "Study Summary"}`;
      const res = await fetch(`/api/notebooks/${notebookId}/sources`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "note",
          title,
          content: msg.content,
        }),
      });
      if (res.ok) {
        setSavedNoteIds((prev) => new Set(prev).add(msg.id));
        await onSourcesChange();
      }
    } catch {
      // ignore
    }
  };

  const handleImportWebSource = async (url: string, title: string) => {
    setImportingWebUrl(url);
    try {
      const res = await fetch(`/api/notebooks/${notebookId}/sources`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "url", url, title }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not import page");
      setImportedWebUrls((prev) => new Set(prev).add(url));
      await onSourcesChange();
    } catch (err) {
      alert(
        err instanceof Error
          ? `${err.message} — Open the link directly to copy text.`
          : "Import failed."
      );
    } finally {
      setImportingWebUrl(null);
    }
  };

  return (
    <section className="flex flex-col h-full sheet-card rounded-2xl overflow-hidden min-w-0">
      {/* Calm Header */}
      <div className="px-6 py-3 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Chat
          </h2>
          <span className="text-slate-300">·</span>
          <span>
            {activeSourcesCount} active source
            {activeSourcesCount === 1 ? "" : "s"}
          </span>
          {enableWebSearch && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
              <Globe className="h-3 w-3" /> Web on
            </span>
          )}
        </div>

        {messages.length > 0 && (
          <button
            onClick={handleClearChat}
            className="cursor-pointer inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear
          </button>
        )}
      </div>

      {/* Reading Stream */}
      <div className="flex-1 overflow-y-auto px-6 md:px-12 py-7">
        <div className="max-w-[680px] mx-auto space-y-8">
          {messages.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING_SNAPPY}
              className="pt-8 md:pt-14 space-y-7"
            >
              <div className="space-y-2.5">
                <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-slate-900 leading-tight">
                  {notebookTitle}
                </h1>
                <p className="text-sm text-slate-500 leading-relaxed max-w-xl">
                  Ask anything about your uploaded documents and click inline
                  citation numbers to inspect exact passages. Toggle Web search
                  whenever you want Claude to pull extra online references.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {STARTER_PROMPTS.map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      if (item.web) setEnableWebSearch(true);
                      handleSend(item.text, item.web);
                    }}
                    className="cursor-pointer group rounded-2xl bg-slate-50/90 hover:bg-blue-50/70 p-4 text-left transition flex flex-col justify-between gap-3"
                  >
                    <span className="text-xs md:text-sm font-medium text-slate-800 group-hover:text-blue-950 leading-snug">
                      {item.text}
                    </span>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-slate-400">
                        {item.web ? "Uses web search" : "From your sources"}
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-blue-600 transition" />
                    </div>
                  </button>
                ))}
              </div>
            </motion.div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === "user";
              const ragOpen = Boolean(expandedRag[msg.id]);

              if (isUser) {
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={SPRING_SNAPPY}
                    className="flex justify-end"
                  >
                    <div className="max-w-[82%] rounded-2xl rounded-br-md bg-blue-50/90 px-4 py-3 text-sm text-slate-900 leading-relaxed">
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                      {msg.used_web_search && (
                        <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                          <Globe className="h-3 w-3" /> Web search enabled
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              }

              // Deduplicate source pills for clean footer summary
              const uniqueSources = Array.from(
                new Map(
                  (msg.citations || []).map((c) => [c.sourceId, c])
                ).values()
              );

              return (
                <motion.article
                  key={msg.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={SPRING_SNAPPY}
                  className="space-y-3"
                >
                  {/* Assistant Meta */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="h-5 w-5 rounded-md bg-blue-600 text-white font-display text-[11px] font-bold flex items-center justify-center">
                        N
                      </span>
                      <span className="font-semibold text-slate-900">
                        NeonBook
                      </span>
                      {msg.model && (
                        <span className="font-mono text-[11px] text-slate-400">
                          {msg.model}
                        </span>
                      )}
                      {msg.used_web_search && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                          <Globe className="h-2.5 w-2.5" /> Web
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleCopyMessage(msg)}
                        className="cursor-pointer inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition"
                        title="Copy response"
                      >
                        {copiedId === msg.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        onClick={() => handleSaveAsNote(msg)}
                        disabled={savedNoteIds.has(msg.id)}
                        className="cursor-pointer inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-slate-500 hover:text-blue-600 hover:bg-blue-50/70 disabled:text-emerald-700 transition"
                      >
                        {savedNoteIds.has(msg.id) ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> Saved
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="h-3.5 w-3.5" /> Save note
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Interactive Inline-Citation Markdown */}
                  <div className="pl-0 sm:pl-7">
                    <AssistantMarkdown
                      content={msg.content}
                      citations={msg.citations || []}
                      onInspectCitation={onInspectCitation}
                    />
                  </div>

                  {/* Compact Grounded Sources + Collapsible RAG Trace */}
                  {msg.citations && msg.citations.length > 0 && (
                    <div className="pt-2 pl-0 sm:pl-7 space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {uniqueSources.map((cit) => (
                          <button
                            key={cit.sourceId}
                            onClick={() => onInspectCitation(cit)}
                            className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100/90 hover:bg-blue-50 text-xs text-slate-700 hover:text-blue-700 transition max-w-[230px]"
                          >
                            <BookOpen className="h-3 w-3 text-blue-600 shrink-0" />
                            <span className="truncate font-medium">
                              {cit.sourceTitle}
                            </span>
                          </button>
                        ))}

                        <button
                          onClick={() =>
                            setExpandedRag((prev) => ({
                              ...prev,
                              [msg.id]: !prev[msg.id],
                            }))
                          }
                          className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-slate-400 hover:text-slate-700 hover:bg-slate-100 font-medium transition"
                        >
                          <Cpu className="h-3 w-3" />
                          RAG trace ({msg.citations.length})
                          <ChevronDown
                            className={`h-3 w-3 transition-transform ${
                              ragOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      </div>

                      <AnimatePresence>
                        {ragOpen && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="grid grid-cols-1 gap-1.5 pt-1.5">
                              {msg.citations.map((cit) => (
                                <button
                                  key={cit.citationId}
                                  onClick={() => onInspectCitation(cit)}
                                  className="cursor-pointer text-left rounded-xl bg-slate-50 hover:bg-blue-50/50 p-3 transition"
                                >
                                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono mb-1">
                                    <span className="text-blue-700 font-semibold truncate">
                                      [{cit.citationId}] {cit.sourceTitle} · #
                                      {cit.chunkIndex + 1}
                                    </span>
                                    <span className="text-slate-500 shrink-0">
                                      BM25 {cit.bm25Score} · Vec{" "}
                                      {cit.vectorScore} ·{" "}
                                      <strong className="text-emerald-700">
                                        {cit.hybridScore}
                                      </strong>
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                                    {cit.content}
                                  </p>
                                </button>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}

                  {/* Web Search Results */}
                  {msg.web_results && msg.web_results.length > 0 && (
                    <div className="pt-2 pl-0 sm:pl-7 space-y-2">
                      <span className="text-xs font-semibold text-slate-500">
                        Web resources found
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {msg.web_results.slice(0, 6).map((w, idx) => {
                          const imported = importedWebUrls.has(w.url);
                          const importing = importingWebUrl === w.url;
                          return (
                            <div
                              key={idx}
                              className="rounded-xl bg-slate-50/90 hover:bg-slate-100/80 p-2.5 flex items-start justify-between gap-2 transition"
                            >
                              <a
                                href={w.url}
                                target="_blank"
                                rel="noreferrer"
                                className="min-w-0 flex-1 group"
                              >
                                <div className="text-xs font-semibold text-slate-800 group-hover:text-blue-600 truncate flex items-center gap-1 transition">
                                  {w.title}
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                </div>
                                <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                                  {w.url}
                                </div>
                              </a>
                              <button
                                disabled={imported || importing}
                                onClick={() =>
                                  handleImportWebSource(w.url, w.title)
                                }
                                className="cursor-pointer shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-400 hover:text-blue-700 text-[11px] font-semibold text-slate-700 disabled:opacity-60 transition"
                              >
                                {importing ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : imported ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <Plus className="h-3 w-3" />
                                )}
                                {imported ? "Saved" : "Add"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </motion.article>
              );
            })
          )}

          {sending && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-3 text-xs text-slate-500 pl-0 sm:pl-7"
            >
              <TypingPulse />
              <span>
                {enableWebSearch
                  ? "Searching your sources and the live web with Claude..."
                  : "Retrieving source passages and writing answer..."}
              </span>
            </motion.div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Floating Dock Composer */}
      <div className="px-5 md:px-10 pb-4 pt-2 bg-white">
        <div className="max-w-[680px] mx-auto rounded-2xl border border-slate-200 bg-slate-50/70 focus-within:bg-white focus-within:border-blue-400 focus-within:ring-4 focus-within:ring-blue-500/10 transition p-2.5">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={
              enableWebSearch
                ? "Ask anything — combining your sources with live web search..."
                : "Ask a question about your uploaded sources..."
            }
            className="w-full bg-transparent px-2 pt-0.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none resize-none"
          />

          <div className="flex items-center justify-between gap-2 pt-1.5 px-1">
            <button
              type="button"
              onClick={() => setEnableWebSearch((v) => !v)}
              className={`cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                enableWebSearch
                  ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-slate-900"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Web search</span>
              <span
                className={`h-4 w-7 rounded-full p-0.5 flex items-center transition-colors ${
                  enableWebSearch
                    ? "bg-emerald-500 justify-end"
                    : "bg-slate-300 justify-start"
                }`}
              >
                <motion.span
                  layout
                  transition={SPRING_SNAPPY}
                  className="h-3 w-3 rounded-full bg-white shadow-sm block"
                />
              </span>
            </button>

            <motion.button
              whileTap={{ scale: 0.94 }}
              disabled={sending || !input.trim()}
              onClick={() => handleSend()}
              className="cursor-pointer disabled:cursor-not-allowed h-8 w-8 rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-35 flex items-center justify-center transition shadow-sm"
              title="Send message"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-4 w-4 stroke-[2.5]" />
              )}
            </motion.button>
          </div>
        </div>
      </div>
    </section>
  );
}
