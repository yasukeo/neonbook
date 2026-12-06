"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Group, Panel, Separator } from "react-resizable-panels";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Command,
  KeyRound,
  Layers,
  Loader2,
  MessageSquare,
  PanelLeftOpen,
  PanelRightOpen,
} from "lucide-react";
import type {
  ArtifactType,
  ChatMessage,
  Notebook,
  RetrievedChunk,
  SourceSummary,
  StudioArtifact,
} from "@/lib/types";
import { useClientSettings } from "@/lib/client-settings";
import { SourcesPanel } from "./SourcesPanel";
import { ChatPanel } from "./ChatPanel";
import { StudioPanel } from "./StudioPanel";
import { SettingsModal } from "./SettingsModal";
import { SourceInspectorModal } from "./SourceInspectorModal";
import { CommandPalette } from "./CommandPalette";
import { SPRING_SNAPPY } from "./ui/MotionPrimitives";

interface NotebookWorkspaceProps {
  notebookId: string;
}

export function NotebookWorkspace({ notebookId }: NotebookWorkspaceProps) {
  const settings = useClientSettings();

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [notebook, setNotebook] = useState<Notebook | null>(null);
  const [sources, setSources] = useState<SourceSummary[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [artifacts, setArtifacts] = useState<StudioArtifact[]>([]);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"sources" | "chat" | "studio">(
    "chat"
  );

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);

  const [addSourceNonce, setAddSourceNonce] = useState(0);
  const [discoverNonce, setDiscoverNonce] = useState(0);
  const [studioTrigger, setStudioTrigger] = useState<{
    type: ArtifactType;
    nonce: number;
  } | null>(null);
  const [externalArtifact, setExternalArtifact] =
    useState<StudioArtifact | null>(null);

  const [inspectingSource, setInspectingSource] = useState<{
    sourceId: string;
    highlightChunkId?: string;
  } | null>(null);

  const [externalChatPrompt, setExternalChatPrompt] = useState<string | null>(
    null
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const loadNotebook = useCallback(async () => {
    try {
      const res = await fetch(`/api/notebooks/${notebookId}`);
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      const data = (await res.json()) as {
        notebook: Notebook;
        sources: SourceSummary[];
        messages: ChatMessage[];
        artifacts: StudioArtifact[];
      };
      setNotebook(data.notebook);
      setTitleDraft(data.notebook.title);
      setSources(data.sources || []);
      setMessages(data.messages || []);
      setArtifacts(data.artifacts || []);
    } catch (err) {
      console.error("Failed to load notebook:", err);
    } finally {
      setLoading(false);
    }
  }, [notebookId]);

  useEffect(() => {
    loadNotebook();
  }, [loadNotebook]);

  const handleSaveTitle = async () => {
    if (!notebook || !titleDraft.trim()) {
      setEditingTitle(false);
      return;
    }
    const res = await fetch(`/api/notebooks/${notebookId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: titleDraft.trim() }),
    });
    if (res.ok) {
      const d = (await res.json()) as { notebook: Notebook };
      setNotebook(d.notebook);
    }
    setEditingTitle(false);
  };

  const handleInspectCitation = (citation: RetrievedChunk) => {
    setInspectingSource({
      sourceId: citation.sourceId,
      highlightChunkId: citation.chunkId,
    });
  };

  if (loading) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-[#F3F6FA] gap-3 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
        <span className="text-xs font-medium">Opening notebook...</span>
      </div>
    );
  }

  if (notFound || !notebook) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-[#F3F6FA] gap-4 text-center px-4">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Notebook not found
        </h1>
        <p className="text-sm text-slate-500">
          This notebook may have been deleted.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to notebooks
        </Link>
      </div>
    );
  }

  const keyReady = Boolean(settings.apiKey || settings.hasServerKey);

  return (
    <div className="h-screen flex flex-col bg-[#F3F6FA] overflow-hidden">
      {/* Light, Uncluttered Top Bar */}
      <header className="h-13 shrink-0 px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-white/80 text-xs font-semibold text-slate-700 hover:text-slate-950 transition shrink-0"
          >
            <span className="h-6 w-6 rounded-lg bg-blue-600 text-white font-display text-xs font-bold flex items-center justify-center shadow-2xs">
              N
            </span>
            <span className="hidden sm:inline">NeonBook</span>
          </Link>

          <span className="text-slate-300 select-none">/</span>

          {!leftOpen && (
            <button
              onClick={() => setLeftOpen(true)}
              className="cursor-pointer hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/90 hover:bg-white text-xs font-medium text-slate-700 shadow-2xs transition shrink-0"
              title="Show sources"
            >
              <PanelLeftOpen className="h-3.5 w-3.5 text-blue-600" />
              <span>Sources ({sources.length})</span>
            </button>
          )}

          {editingTitle ? (
            <div className="flex items-center gap-1.5">
              <input
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveTitle();
                  if (e.key === "Escape") setEditingTitle(false);
                }}
                className="rounded-xl bg-white border border-blue-500 px-3 py-1 text-sm font-semibold text-slate-900 focus:outline-none shadow-xs"
              />
              <button
                onClick={handleSaveTitle}
                className="cursor-pointer p-1.5 rounded-xl bg-blue-600 text-white"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setEditingTitle(true)}
              className="cursor-pointer font-display text-sm md:text-base font-semibold text-slate-900 hover:text-blue-700 truncate transition text-left px-1"
              title="Click to rename notebook"
            >
              {notebook.title}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setCommandOpen(true)}
            className="cursor-pointer hidden md:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/80 text-xs text-slate-500 hover:text-slate-900 transition"
          >
            <Command className="h-3.5 w-3.5" />
            <span>Quick actions</span>
            <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-600">
              ⌘K
            </kbd>
          </button>

          <button
            onClick={() => setSettingsOpen(true)}
            className={`cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              keyReady
                ? "bg-white/85 hover:bg-white text-slate-700 shadow-2xs"
                : "bg-amber-100 text-amber-900 hover:bg-amber-200/80"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5 text-blue-600" />
            <span className="hidden sm:inline font-mono text-[11px]">
              {settings.model}
            </span>
            {!keyReady && <span className="text-[11px]">Set key</span>}
          </button>

          {!rightOpen && (
            <button
              onClick={() => setRightOpen(true)}
              className="cursor-pointer hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/90 hover:bg-white text-xs font-medium text-slate-700 shadow-2xs transition"
              title="Show studio"
            >
              <PanelRightOpen className="h-3.5 w-3.5 text-blue-600" />
              <span>Studio ({artifacts.length})</span>
            </button>
          )}
        </div>
      </header>

      {/* Mobile Tab Switcher */}
      <div className="lg:hidden px-3 pb-2">
        <div className="grid grid-cols-3 p-1 rounded-xl bg-slate-200/70 text-xs font-semibold">
          {(
            [
              {
                id: "sources",
                label: `Sources (${sources.length})`,
                icon: BookOpen,
              },
              { id: "chat", label: "Chat", icon: MessageSquare },
              {
                id: "studio",
                label: `Studio (${artifacts.length})`,
                icon: Layers,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setMobileTab(tab.id)}
                className={`cursor-pointer relative py-2 rounded-lg inline-flex items-center justify-center gap-1.5 transition ${
                  active ? "text-slate-900" : "text-slate-500"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-pane-pill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-lg bg-white shadow-xs"
                  />
                )}
                <Icon className="h-3.5 w-3.5 relative z-10" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Draggable Split Panes */}
      <main className="hidden lg:flex flex-1 min-h-0 px-3 pb-3 overflow-hidden">
        <Group orientation="horizontal" className="h-full w-full">
          {leftOpen && (
            <>
              <Panel
                id="sources"
                defaultSize="21%"
                minSize="16%"
                maxSize="34%"
                className="min-h-0 h-full"
              >
                <SourcesPanel
                  notebookId={notebookId}
                  notebookTitle={notebook.title}
                  sources={sources}
                  settings={settings}
                  externalAddTrigger={addSourceNonce}
                  externalDiscoverTrigger={discoverNonce}
                  onCollapse={() => setLeftOpen(false)}
                  onSourcesChange={loadNotebook}
                  onInspectSource={(sourceId, highlightChunkId) =>
                    setInspectingSource({ sourceId, highlightChunkId })
                  }
                  onOpenSettings={() => setSettingsOpen(true)}
                />
              </Panel>
              <Separator className="group relative w-3 flex items-center justify-center cursor-col-resize focus:outline-none">
                <span className="h-8 w-1 rounded-full bg-slate-300/60 group-hover:bg-blue-500 group-data-[separator=active]:bg-blue-600 transition-colors" />
              </Separator>
            </>
          )}

          <Panel id="chat" minSize="36%" className="min-h-0 h-full">
            <ChatPanel
              notebookId={notebookId}
              notebookTitle={notebook.title}
              sources={sources}
              messages={messages}
              settings={settings}
              externalPrompt={externalChatPrompt}
              onClearExternalPrompt={() => setExternalChatPrompt(null)}
              onMessagesChange={setMessages}
              onSourcesChange={loadNotebook}
              onInspectCitation={handleInspectCitation}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          </Panel>

          {rightOpen && (
            <>
              <Separator className="group relative w-3 flex items-center justify-center cursor-col-resize focus:outline-none">
                <span className="h-8 w-1 rounded-full bg-slate-300/60 group-hover:bg-blue-500 group-data-[separator=active]:bg-blue-600 transition-colors" />
              </Separator>
              <Panel
                id="studio"
                defaultSize="23%"
                minSize="18%"
                maxSize="35%"
                className="min-h-0 h-full"
              >
                <StudioPanel
                  notebookId={notebookId}
                  sources={sources}
                  artifacts={artifacts}
                  settings={settings}
                  externalTrigger={studioTrigger}
                  externalOpenArtifact={externalArtifact}
                  onClearExternalArtifact={() => setExternalArtifact(null)}
                  onCollapse={() => setRightOpen(false)}
                  onArtifactsChange={loadNotebook}
                  onAskInChat={(prompt) => {
                    setExternalChatPrompt(prompt);
                    setMobileTab("chat");
                  }}
                  onOpenSettings={() => setSettingsOpen(true)}
                />
              </Panel>
            </>
          )}
        </Group>
      </main>

      {/* Mobile Single-Pane View */}
      <main className="flex lg:hidden flex-1 min-h-0 px-3 pb-3 overflow-hidden">
        <div className="w-full h-full min-h-0">
          {mobileTab === "sources" && (
            <SourcesPanel
              notebookId={notebookId}
              notebookTitle={notebook.title}
              sources={sources}
              settings={settings}
              externalAddTrigger={addSourceNonce}
              externalDiscoverTrigger={discoverNonce}
              onSourcesChange={loadNotebook}
              onInspectSource={(sourceId, highlightChunkId) =>
                setInspectingSource({ sourceId, highlightChunkId })
              }
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}
          {mobileTab === "chat" && (
            <ChatPanel
              notebookId={notebookId}
              notebookTitle={notebook.title}
              sources={sources}
              messages={messages}
              settings={settings}
              externalPrompt={externalChatPrompt}
              onClearExternalPrompt={() => setExternalChatPrompt(null)}
              onMessagesChange={setMessages}
              onSourcesChange={loadNotebook}
              onInspectCitation={handleInspectCitation}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}
          {mobileTab === "studio" && (
            <StudioPanel
              notebookId={notebookId}
              sources={sources}
              artifacts={artifacts}
              settings={settings}
              externalTrigger={studioTrigger}
              externalOpenArtifact={externalArtifact}
              onClearExternalArtifact={() => setExternalArtifact(null)}
              onArtifactsChange={loadNotebook}
              onAskInChat={(prompt) => {
                setExternalChatPrompt(prompt);
                setMobileTab("chat");
              }}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}
        </div>
      </main>

      {/* Modals */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
      />

      <SourceInspectorModal
        notebookId={notebookId}
        sourceId={inspectingSource?.sourceId || null}
        highlightChunkId={inspectingSource?.highlightChunkId || null}
        onClose={() => setInspectingSource(null)}
      />

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        sources={sources}
        artifacts={artifacts}
        onAddSource={() => {
          setLeftOpen(true);
          setAddSourceNonce((n) => n + 1);
        }}
        onDiscoverWeb={() => {
          setLeftOpen(true);
          setDiscoverNonce((n) => n + 1);
        }}
        onTriggerStudio={(type) => {
          setRightOpen(true);
          setStudioTrigger({ type, nonce: Date.now() });
        }}
        onInspectSource={(sourceId) => setInspectingSource({ sourceId })}
        onOpenArtifact={(artifact) => {
          setRightOpen(true);
          setExternalArtifact(artifact);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />
    </div>
  );
}
