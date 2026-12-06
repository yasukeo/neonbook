import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClient, type Client, type InStatement, type Row } from "@libsql/client";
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

let clientInstance: Client | null = null;
let initPromise: Promise<Client> | null = null;

function createDbClient(): Client {
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  const tursoToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (tursoUrl) {
    return createClient({
      url: tursoUrl,
      authToken: tursoToken || undefined,
    });
  }

  // Local fallback (or /tmp on Vercel if Turso env vars are omitted)
  const baseDir =
    process.env.VERCEL === "1"
      ? path.join("/tmp", "neonbook-data")
      : path.join(process.cwd(), "data");

  if (!fs.existsSync(baseDir)) {
    fs.mkdirSync(baseDir, { recursive: true });
  }

  const dbFilePath = path.join(baseDir, "neonbook.sqlite").replace(/\\/g, "/");
  return createClient({
    url: `file:${dbFilePath}`,
  });
}

async function ensureSchema(client: Client): Promise<void> {
  const statements: InStatement[] = [
    `PRAGMA foreign_keys = ON`,
    `CREATE TABLE IF NOT EXISTS notebooks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      emoji TEXT NOT NULL DEFAULT '📘',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS sources (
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
    )`,
    `CREATE TABLE IF NOT EXISTS chunks (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL,
      notebook_id TEXT NOT NULL,
      chunk_index INTEGER NOT NULL,
      heading TEXT,
      content TEXT NOT NULL,
      token_estimate INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE,
      FOREIGN KEY (notebook_id) REFERENCES notebooks(id) ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_chunks_notebook ON chunks(notebook_id)`,
    `CREATE INDEX IF NOT EXISTS idx_chunks_source ON chunks(source_id)`,
    `CREATE TABLE IF NOT EXISTS messages (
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
    )`,
    `CREATE INDEX IF NOT EXISTS idx_messages_notebook ON messages(notebook_id)`,
    `CREATE TABLE IF NOT EXISTS artifacts (
      id TEXT PRIMARY KEY,
      notebook_id TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      data_json TEXT NOT NULL,
      source_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      FOREIGN KEY (notebook_id) REFERENCES notebooks(id) ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_artifacts_notebook ON artifacts(notebook_id)`,
  ];

  await client.batch(statements, "write");
}

export async function getDb(): Promise<Client> {
  if (clientInstance && initPromise) {
    return initPromise;
  }

  clientInstance = createDbClient();
  initPromise = ensureSchema(clientInstance)
    .then(() => clientInstance!)
    .catch((err) => {
      clientInstance = null;
      initPromise = null;
      throw err;
    });

  return initPromise;
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

// ─── Row Mappers ──────────────────────────────────────────────────────────────

function mapNotebook(row: Row): Notebook {
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description ?? ""),
    emoji: String(row.emoji ?? "📘"),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    source_count: Number(row.source_count ?? 0),
    artifact_count: Number(row.artifact_count ?? 0),
  };
}

function mapSourceSummary(row: Row): SourceSummary {
  return {
    id: String(row.id),
    notebook_id: String(row.notebook_id),
    title: String(row.title),
    type: String(row.type) as SourceType,
    origin_url: row.origin_url == null ? null : String(row.origin_url),
    summary: String(row.summary ?? ""),
    word_count: Number(row.word_count ?? 0),
    chunk_count: Number(row.chunk_count ?? 0),
    selected: Boolean(Number(row.selected ?? 0)),
    created_at: String(row.created_at),
  };
}

function mapSourceFull(row: Row): Source {
  return {
    ...mapSourceSummary(row),
    content: String(row.content ?? ""),
  };
}

function mapChunk(row: Row): Chunk {
  return {
    id: String(row.id),
    source_id: String(row.source_id),
    notebook_id: String(row.notebook_id),
    chunk_index: Number(row.chunk_index ?? 0),
    heading: row.heading == null ? null : String(row.heading),
    content: String(row.content ?? ""),
    token_estimate: Number(row.token_estimate ?? 0),
  };
}

// ─── Notebooks ────────────────────────────────────────────────────────────────

export async function listNotebooks(): Promise<Notebook[]> {
  const db = await getDb();
  const res = await db.execute(`
    SELECT
      n.*,
      (SELECT COUNT(*) FROM sources s WHERE s.notebook_id = n.id) AS source_count,
      (SELECT COUNT(*) FROM artifacts a WHERE a.notebook_id = n.id) AS artifact_count
    FROM notebooks n
    ORDER BY n.updated_at DESC
  `);
  return res.rows.map(mapNotebook);
}

export async function getNotebook(id: string): Promise<Notebook | null> {
  const db = await getDb();
  const res = await db.execute({
    sql: `
      SELECT
        n.*,
        (SELECT COUNT(*) FROM sources s WHERE s.notebook_id = n.id) AS source_count,
        (SELECT COUNT(*) FROM artifacts a WHERE a.notebook_id = n.id) AS artifact_count
      FROM notebooks n
      WHERE n.id = ?
    `,
    args: [id],
  });
  const row = res.rows[0];
  return row ? mapNotebook(row) : null;
}

export async function createNotebook(params: {
  title: string;
  description?: string;
  emoji?: string;
}): Promise<Notebook> {
  const db = await getDb();
  const id = newId("nb");
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO notebooks (id, title, description, emoji, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      params.title.trim() || "Untitled Notebook",
      params.description?.trim() || "",
      params.emoji || "📘",
      now,
      now,
    ],
  });
  return (await getNotebook(id))!;
}

export async function updateNotebook(
  id: string,
  updates: { title?: string; description?: string; emoji?: string }
): Promise<Notebook | null> {
  const existing = await getNotebook(id);
  if (!existing) return null;
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute({
    sql: `UPDATE notebooks
          SET title = ?, description = ?, emoji = ?, updated_at = ?
          WHERE id = ?`,
    args: [
      updates.title !== undefined
        ? updates.title.trim() || existing.title
        : existing.title,
      updates.description !== undefined
        ? updates.description
        : existing.description,
      updates.emoji !== undefined ? updates.emoji : existing.emoji,
      now,
      id,
    ],
  });
  return getNotebook(id);
}

export async function touchNotebook(id: string): Promise<void> {
  const db = await getDb();
  await db.execute({
    sql: `UPDATE notebooks SET updated_at = ? WHERE id = ?`,
    args: [new Date().toISOString(), id],
  });
}

export async function deleteNotebook(id: string): Promise<boolean> {
  const db = await getDb();
  // Clean up child records explicitly as well in case remote PRAGMA foreign_keys is per-connection
  const res = await db.batch(
    [
      { sql: `DELETE FROM chunks WHERE notebook_id = ?`, args: [id] },
      { sql: `DELETE FROM sources WHERE notebook_id = ?`, args: [id] },
      { sql: `DELETE FROM messages WHERE notebook_id = ?`, args: [id] },
      { sql: `DELETE FROM artifacts WHERE notebook_id = ?`, args: [id] },
      { sql: `DELETE FROM notebooks WHERE id = ?`, args: [id] },
    ],
    "write"
  );
  return Number(res[4]?.rowsAffected ?? 0) > 0;
}

// ─── Sources & Chunks ─────────────────────────────────────────────────────────

export async function listSources(notebookId: string): Promise<SourceSummary[]> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT id, notebook_id, title, type, origin_url, summary, word_count, chunk_count, selected, created_at
          FROM sources
          WHERE notebook_id = ?
          ORDER BY created_at DESC`,
    args: [notebookId],
  });
  return res.rows.map(mapSourceSummary);
}

export async function getSource(sourceId: string): Promise<Source | null> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT * FROM sources WHERE id = ?`,
    args: [sourceId],
  });
  const row = res.rows[0];
  return row ? mapSourceFull(row) : null;
}

export async function createSourceWithChunks(params: {
  notebookId: string;
  title: string;
  type: SourceType;
  originUrl?: string | null;
  content: string;
  summary: string;
  chunks: { heading: string | null; content: string; tokenEstimate: number }[];
}): Promise<SourceSummary> {
  const db = await getDb();
  const sourceId = newId("src");
  const now = new Date().toISOString();
  const wordCount = params.content.trim().split(/\s+/).filter(Boolean).length;

  const statements: InStatement[] = [
    {
      sql: `INSERT INTO sources
            (id, notebook_id, title, type, origin_url, content, summary, word_count, chunk_count, selected, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      args: [
        sourceId,
        params.notebookId,
        params.title,
        params.type,
        params.originUrl ?? null,
        params.content,
        params.summary,
        wordCount,
        params.chunks.length,
        now,
      ],
    },
    ...params.chunks.map((chunk, index) => ({
      sql: `INSERT INTO chunks (id, source_id, notebook_id, chunk_index, heading, content, token_estimate)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        newId("chk"),
        sourceId,
        params.notebookId,
        index,
        chunk.heading,
        chunk.content,
        chunk.tokenEstimate,
      ],
    })),
    {
      sql: `UPDATE notebooks SET updated_at = ? WHERE id = ?`,
      args: [now, params.notebookId],
    },
  ];

  await db.batch(statements, "write");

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

export async function toggleSourceSelected(
  sourceId: string,
  selected: boolean
): Promise<SourceSummary | null> {
  const db = await getDb();
  await db.execute({
    sql: `UPDATE sources SET selected = ? WHERE id = ?`,
    args: [selected ? 1 : 0, sourceId],
  });
  const src = await getSource(sourceId);
  if (!src) return null;
  const { content: _omit, ...summary } = src;
  void _omit;
  return summary;
}

export async function deleteSource(sourceId: string): Promise<boolean> {
  const db = await getDb();
  const res = await db.batch(
    [
      { sql: `DELETE FROM chunks WHERE source_id = ?`, args: [sourceId] },
      { sql: `DELETE FROM sources WHERE id = ?`, args: [sourceId] },
    ],
    "write"
  );
  return Number(res[1]?.rowsAffected ?? 0) > 0;
}

export async function getChunksForSource(sourceId: string): Promise<Chunk[]> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT * FROM chunks WHERE source_id = ? ORDER BY chunk_index ASC`,
    args: [sourceId],
  });
  return res.rows.map(mapChunk);
}

export async function getSelectedChunksForNotebook(
  notebookId: string
): Promise<Array<Chunk & { source_title: string }>> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT c.*, s.title AS source_title
          FROM chunks c
          INNER JOIN sources s ON s.id = c.source_id
          WHERE c.notebook_id = ? AND s.selected = 1
          ORDER BY s.created_at ASC, c.chunk_index ASC`,
    args: [notebookId],
  });
  return res.rows.map((row) => ({
    ...mapChunk(row),
    source_title: String(row.source_title ?? ""),
  }));
}

export async function getSelectedSourcesFull(
  notebookId: string
): Promise<Source[]> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT * FROM sources
          WHERE notebook_id = ? AND selected = 1
          ORDER BY created_at ASC`,
    args: [notebookId],
  });
  return res.rows.map(mapSourceFull);
}

// ─── Messages ─────────────────────────────────────────────────────────────────

export async function listMessages(notebookId: string): Promise<ChatMessage[]> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT * FROM messages WHERE notebook_id = ? ORDER BY created_at ASC`,
    args: [notebookId],
  });

  return res.rows.map((r) => ({
    id: String(r.id),
    notebook_id: String(r.notebook_id),
    role: String(r.role) as "user" | "assistant",
    content: String(r.content ?? ""),
    citations: safeJsonParse<RetrievedChunk[]>(String(r.citations_json ?? "[]"), []),
    web_results: safeJsonParse<WebResult[]>(String(r.web_results_json ?? "[]"), []),
    used_web_search: Boolean(Number(r.used_web_search ?? 0)),
    model: r.model == null ? null : String(r.model),
    created_at: String(r.created_at),
  }));
}

export async function addMessage(params: {
  notebookId: string;
  role: "user" | "assistant";
  content: string;
  citations?: RetrievedChunk[];
  webResults?: WebResult[];
  usedWebSearch?: boolean;
  model?: string | null;
}): Promise<ChatMessage> {
  const db = await getDb();
  const id = newId("msg");
  const now = new Date().toISOString();
  await db.batch(
    [
      {
        sql: `INSERT INTO messages
              (id, notebook_id, role, content, citations_json, web_results_json, used_web_search, model, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          params.notebookId,
          params.role,
          params.content,
          JSON.stringify(params.citations ?? []),
          JSON.stringify(params.webResults ?? []),
          params.usedWebSearch ? 1 : 0,
          params.model ?? null,
          now,
        ],
      },
      {
        sql: `UPDATE notebooks SET updated_at = ? WHERE id = ?`,
        args: [now, params.notebookId],
      },
    ],
    "write"
  );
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

export async function clearMessages(notebookId: string): Promise<void> {
  const db = await getDb();
  await db.execute({
    sql: `DELETE FROM messages WHERE notebook_id = ?`,
    args: [notebookId],
  });
}

// ─── Studio Artifacts ─────────────────────────────────────────────────────────

export async function listArtifacts(notebookId: string): Promise<StudioArtifact[]> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT * FROM artifacts WHERE notebook_id = ? ORDER BY created_at DESC`,
    args: [notebookId],
  });

  return res.rows.map((r) => ({
    id: String(r.id),
    notebook_id: String(r.notebook_id),
    type: String(r.type) as ArtifactType,
    title: String(r.title),
    data: safeJsonParse(String(r.data_json ?? "{}"), {} as StudioArtifact["data"]),
    source_ids: safeJsonParse<string[]>(String(r.source_ids_json ?? "[]"), []),
    created_at: String(r.created_at),
  }));
}

export async function createArtifact(params: {
  notebookId: string;
  type: ArtifactType;
  title: string;
  data: StudioArtifact["data"];
  sourceIds: string[];
}): Promise<StudioArtifact> {
  const db = await getDb();
  const id = newId("art");
  const now = new Date().toISOString();
  await db.batch(
    [
      {
        sql: `INSERT INTO artifacts (id, notebook_id, type, title, data_json, source_ids_json, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          params.notebookId,
          params.type,
          params.title,
          JSON.stringify(params.data),
          JSON.stringify(params.sourceIds),
          now,
        ],
      },
      {
        sql: `UPDATE notebooks SET updated_at = ? WHERE id = ?`,
        args: [now, params.notebookId],
      },
    ],
    "write"
  );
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

export async function deleteArtifact(artifactId: string): Promise<boolean> {
  const db = await getDb();
  const res = await db.execute({
    sql: `DELETE FROM artifacts WHERE id = ?`,
    args: [artifactId],
  });
  return Number(res.rowsAffected ?? 0) > 0;
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
