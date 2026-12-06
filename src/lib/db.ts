import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type {
  ArtifactType,
  ChatMessage,
  Chunk,
  Notebook,
  RetrievedChunk,
  Source,
  SourceSummary,
  SourceType,
  StudioArtifact,
  WebResult,
} from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "neonbook.sqlite");

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS notebooks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      emoji TEXT NOT NULL DEFAULT '📘',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY,
      notebook_id TEXT NOT NULL,
      title TEXT NOT NULL,
      type TEXT NOT NULL,
      origin_url TEXT,
      content TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      word_count INTEGER NOT NULL DEFAULT 0,
      chunk_count INTEGER NOT NULL DEFAULT 0,
      selected INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (notebook_id) REFERENCES notebooks(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chunks (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL,
      notebook_id TEXT NOT NULL,
      chunk_index INTEGER NOT NULL,
      heading TEXT,
      content TEXT NOT NULL,
      token_estimate INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE,
      FOREIGN KEY (notebook_id) REFERENCES notebooks(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_chunks_notebook ON chunks(notebook_id);
    CREATE INDEX IF NOT EXISTS idx_chunks_source ON chunks(source_id);

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      notebook_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      citations_json TEXT NOT NULL DEFAULT '[]',
      web_results_json TEXT NOT NULL DEFAULT '[]',
      used_web_search INTEGER NOT NULL DEFAULT 0,
      model TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (notebook_id) REFERENCES notebooks(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_messages_notebook ON messages(notebook_id);

    CREATE TABLE IF NOT EXISTS artifacts (
      id TEXT PRIMARY KEY,
      notebook_id TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      data_json TEXT NOT NULL,
      source_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      FOREIGN KEY (notebook_id) REFERENCES notebooks(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_artifacts_notebook ON artifacts(notebook_id);
  `);

  dbInstance = db;
  return db;
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

// ─── Notebooks ────────────────────────────────────────────────────────────────

export function listNotebooks(): Notebook[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        n.*,
        (SELECT COUNT(*) FROM sources s WHERE s.notebook_id = n.id) AS source_count,
        (SELECT COUNT(*) FROM artifacts a WHERE a.notebook_id = n.id) AS artifact_count
      FROM notebooks n
      ORDER BY n.updated_at DESC
    `
    )
    .all() as unknown as Notebook[];
  return rows;
}

export function getNotebook(id: string): Notebook | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT
        n.*,
        (SELECT COUNT(*) FROM sources s WHERE s.notebook_id = n.id) AS source_count,
        (SELECT COUNT(*) FROM artifacts a WHERE a.notebook_id = n.id) AS artifact_count
      FROM notebooks n
      WHERE n.id = ?
    `
    )
    .get(id) as unknown as Notebook | undefined;
  return row ?? null;
}

export function createNotebook(params: {
  title: string;
  description?: string;
  emoji?: string;
}): Notebook {
  const db = getDb();
  const id = newId("nb");
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO notebooks (id, title, description, emoji, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.title.trim() || "Untitled Notebook",
    params.description?.trim() || "",
    params.emoji || "📘",
    now,
    now
  );
  return getNotebook(id)!;
}

export function updateNotebook(
  id: string,
  updates: { title?: string; description?: string; emoji?: string }
): Notebook | null {
  const existing = getNotebook(id);
  if (!existing) return null;
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE notebooks
     SET title = ?, description = ?, emoji = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    updates.title !== undefined ? updates.title.trim() || existing.title : existing.title,
    updates.description !== undefined ? updates.description : existing.description,
    updates.emoji !== undefined ? updates.emoji : existing.emoji,
    now,
    id
  );
  return getNotebook(id);
}

export function touchNotebook(id: string): void {
  const db = getDb();
  db.prepare(`UPDATE notebooks SET updated_at = ? WHERE id = ?`).run(
    new Date().toISOString(),
    id
  );
}

export function deleteNotebook(id: string): boolean {
  const db = getDb();
  const result = db.prepare(`DELETE FROM notebooks WHERE id = ?`).run(id);
  return Number(result.changes) > 0;
}

// ─── Sources & Chunks ─────────────────────────────────────────────────────────

export function listSources(notebookId: string): SourceSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, notebook_id, title, type, origin_url, summary, word_count, chunk_count, selected, created_at
       FROM sources
       WHERE notebook_id = ?
       ORDER BY created_at DESC`
    )
    .all(notebookId) as unknown as Array<
    Omit<SourceSummary, "selected"> & { selected: number }
  >;

  return rows.map((r) => ({
    ...r,
    selected: Boolean(r.selected),
  }));
}

export function getSource(sourceId: string): Source | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM sources WHERE id = ?`)
    .get(sourceId) as unknown as
    | (Omit<Source, "selected"> & { selected: number })
    | undefined;
  if (!row) return null;
  return { ...row, selected: Boolean(row.selected) };
}

export function createSourceWithChunks(params: {
  notebookId: string;
  title: string;
  type: SourceType;
  originUrl?: string | null;
  content: string;
  summary: string;
  chunks: { heading: string | null; content: string; tokenEstimate: number }[];
}): SourceSummary {
  const db = getDb();
  const sourceId = newId("src");
  const now = new Date().toISOString();
  const wordCount = params.content.trim().split(/\s+/).filter(Boolean).length;

  db.prepare(
    `INSERT INTO sources
      (id, notebook_id, title, type, origin_url, content, summary, word_count, chunk_count, selected, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(
    sourceId,
    params.notebookId,
    params.title,
    params.type,
    params.originUrl ?? null,
    params.content,
    params.summary,
    wordCount,
    params.chunks.length,
    now
  );

  const insertChunk = db.prepare(
    `INSERT INTO chunks (id, source_id, notebook_id, chunk_index, heading, content, token_estimate)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  params.chunks.forEach((chunk, index) => {
    insertChunk.run(
      newId("chk"),
      sourceId,
      params.notebookId,
      index,
      chunk.heading,
      chunk.content,
      chunk.tokenEstimate
    );
  });

  touchNotebook(params.notebookId);

  return {
    id: sourceId,
    notebook_id: params.notebookId,
    title: params.title,
    type: params.type,
    origin_url: params.originUrl ?? null,
    summary: params.summary,
    word_count: wordCount,
    chunk_count: params.chunks.length,
    selected: true,
    created_at: now,
  };
}

export function toggleSourceSelected(
  sourceId: string,
  selected: boolean
): SourceSummary | null {
  const db = getDb();
  db.prepare(`UPDATE sources SET selected = ? WHERE id = ?`).run(
    selected ? 1 : 0,
    sourceId
  );
  const src = getSource(sourceId);
  if (!src) return null;
  const { content: _omit, ...summary } = src;
  void _omit;
  return summary;
}

export function deleteSource(sourceId: string): boolean {
  const db = getDb();
  const result = db.prepare(`DELETE FROM sources WHERE id = ?`).run(sourceId);
  return Number(result.changes) > 0;
}

export function getChunksForSource(sourceId: string): Chunk[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT * FROM chunks WHERE source_id = ? ORDER BY chunk_index ASC`
    )
    .all(sourceId) as unknown as Chunk[];
}

export function getSelectedChunksForNotebook(
  notebookId: string
): Array<Chunk & { source_title: string }> {
  const db = getDb();
  return db
    .prepare(
      `SELECT c.*, s.title AS source_title
       FROM chunks c
       INNER JOIN sources s ON s.id = c.source_id
       WHERE c.notebook_id = ? AND s.selected = 1
       ORDER BY s.created_at ASC, c.chunk_index ASC`
    )
    .all(notebookId) as unknown as Array<Chunk & { source_title: string }>;
}

export function getSelectedSourcesFull(notebookId: string): Source[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM sources
       WHERE notebook_id = ? AND selected = 1
       ORDER BY created_at ASC`
    )
    .all(notebookId) as unknown as Array<
    Omit<Source, "selected"> & { selected: number }
  >;
  return rows.map((r) => ({ ...r, selected: Boolean(r.selected) }));
}

// ─── Messages ─────────────────────────────────────────────────────────────────

export function listMessages(notebookId: string): ChatMessage[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM messages WHERE notebook_id = ? ORDER BY created_at ASC`
    )
    .all(notebookId) as unknown as Array<{
    id: string;
    notebook_id: string;
    role: "user" | "assistant";
    content: string;
    citations_json: string;
    web_results_json: string;
    used_web_search: number;
    model: string | null;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    notebook_id: r.notebook_id,
    role: r.role,
    content: r.content,
    citations: safeJsonParse<RetrievedChunk[]>(r.citations_json, []),
    web_results: safeJsonParse<WebResult[]>(r.web_results_json, []),
    used_web_search: Boolean(r.used_web_search),
    model: r.model,
    created_at: r.created_at,
  }));
}

export function addMessage(params: {
  notebookId: string;
  role: "user" | "assistant";
  content: string;
  citations?: RetrievedChunk[];
  webResults?: WebResult[];
  usedWebSearch?: boolean;
  model?: string | null;
}): ChatMessage {
  const db = getDb();
  const id = newId("msg");
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO messages
      (id, notebook_id, role, content, citations_json, web_results_json, used_web_search, model, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.notebookId,
    params.role,
    params.content,
    JSON.stringify(params.citations ?? []),
    JSON.stringify(params.webResults ?? []),
    params.usedWebSearch ? 1 : 0,
    params.model ?? null,
    now
  );
  touchNotebook(params.notebookId);
  return {
    id,
    notebook_id: params.notebookId,
    role: params.role,
    content: params.content,
    citations: params.citations ?? [],
    web_results: params.webResults ?? [],
    used_web_search: Boolean(params.usedWebSearch),
    model: params.model ?? null,
    created_at: now,
  };
}

export function clearMessages(notebookId: string): void {
  const db = getDb();
  db.prepare(`DELETE FROM messages WHERE notebook_id = ?`).run(notebookId);
}

// ─── Studio Artifacts ─────────────────────────────────────────────────────────

export function listArtifacts(notebookId: string): StudioArtifact[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM artifacts WHERE notebook_id = ? ORDER BY created_at DESC`
    )
    .all(notebookId) as unknown as Array<{
    id: string;
    notebook_id: string;
    type: ArtifactType;
    title: string;
    data_json: string;
    source_ids_json: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    notebook_id: r.notebook_id,
    type: r.type,
    title: r.title,
    data: safeJsonParse(r.data_json, {} as StudioArtifact["data"]),
    source_ids: safeJsonParse<string[]>(r.source_ids_json, []),
    created_at: r.created_at,
  }));
}

export function createArtifact(params: {
  notebookId: string;
  type: ArtifactType;
  title: string;
  data: StudioArtifact["data"];
  sourceIds: string[];
}): StudioArtifact {
  const db = getDb();
  const id = newId("art");
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO artifacts (id, notebook_id, type, title, data_json, source_ids_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.notebookId,
    params.type,
    params.title,
    JSON.stringify(params.data),
    JSON.stringify(params.sourceIds),
    now
  );
  touchNotebook(params.notebookId);
  return {
    id,
    notebook_id: params.notebookId,
    type: params.type,
    title: params.title,
    data: params.data,
    source_ids: params.sourceIds,
    created_at: now,
  };
}

export function deleteArtifact(artifactId: string): boolean {
  const db = getDb();
  const result = db.prepare(`DELETE FROM artifacts WHERE id = ?`).run(artifactId);
  return Number(result.changes) > 0;
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
