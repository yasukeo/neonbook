"use client";

import { useEffect, useState } from "react";
import { BookOpen, ExternalLink, Layers, Loader2, X } from "lucide-react";
import type { Chunk, Source } from "@/lib/types";
import { ModalShell } from "./ui/MotionPrimitives";

interface SourceInspectorModalProps {
  notebookId: string;
  sourceId: string | null;
  highlightChunkId?: string | null;
  onClose: () => void;
}

export function SourceInspectorModal({
  notebookId,
  sourceId,
  highlightChunkId,
  onClose,
}: SourceInspectorModalProps) {
  const [loading, setLoading] = useState(false);
  const [source, setSource] = useState<Source | null>(null);
  const [chunks, setChunks] = useState<Chunk[]>([]);

  useEffect(() => {
    if (!sourceId) return;
    let active = true;
    setLoading(true);
    fetch(`/api/notebooks/${notebookId}/sources/${sourceId}`)
      .then((r) => r.json())
      .then((d: { source?: Source; chunks?: Chunk[] }) => {
        if (!active) return;
        setSource(d.source || null);
        setChunks(d.chunks || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [notebookId, sourceId]);

  return (
    <ModalShell
      open={Boolean(sourceId)}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
    >
      <div className="flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
              <BookOpen className="h-4.5 w-4.5 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                {source?.title || "Loading source..."}
              </h3>
              {source && (
                <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                  <span className="uppercase font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">
                    {source.type}
                  </span>
                  <span>{source.word_count.toLocaleString()} words</span>
                  <span>·</span>
                  <span>{chunks.length} passages</span>
                  {source.origin_url && (
                    <a
                      href={source.origin_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium"
                    >
                      Open link <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="cursor-pointer p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            aria-label="Close source viewer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-3 bg-slate-50/70">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
              <span className="text-xs">Loading indexed passages...</span>
            </div>
          ) : (
            chunks.map((chunk) => {
              const highlighted = highlightChunkId === chunk.id;
              return (
                <div
                  key={chunk.id}
                  className={`rounded-xl border p-4 transition ${
                    highlighted
                      ? "border-blue-400 bg-blue-50/70 ring-2 ring-blue-500/15"
                      : "border-slate-200/90 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 font-mono px-2 py-0.5 rounded-md text-[11px] font-medium ${
                          highlighted
                            ? "bg-blue-600 text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <Layers className="h-3 w-3" /> Passage{" "}
                        {chunk.chunk_index + 1}
                      </span>
                      {chunk.heading && (
                        <span className="text-slate-800 font-semibold truncate">
                          {chunk.heading}
                        </span>
                      )}
                    </div>
                    <span className="text-slate-400 font-mono text-[11px] shrink-0">
                      ~{chunk.token_estimate} tokens
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {chunk.content}
                  </p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </ModalShell>
  );
}
