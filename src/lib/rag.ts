import type { Chunk, RetrievedChunk } from "./types";

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by",
  "can", "could", "did", "do", "does", "doing", "for", "from", "had", "has",
  "have", "having", "he", "her", "here", "hers", "him", "his", "how", "i",
  "if", "in", "into", "is", "it", "its", "just", "me", "more", "most", "my",
  "no", "nor", "not", "now", "of", "on", "or", "other", "our", "out", "over",
  "she", "should", "so", "some", "such", "than", "that", "the", "their",
  "them", "then", "there", "these", "they", "this", "those", "through", "to",
  "too", "under", "up", "very", "was", "we", "were", "what", "when", "where",
  "which", "while", "who", "whom", "why", "will", "with", "would", "you",
  "your", "about", "after", "all", "also", "any", "because", "between",
  "both", "each", "few", "many", "much", "need", "only", "same", "explain",
  "tell", "please", "give", "make", "create",
]);

export interface ChunkInput {
  heading: string | null;
  content: string;
  tokenEstimate: number;
}

/**
 * Heading-aware recursive text chunker with overlap.
 * Preserves paragraph & sentence boundaries so retrieved citations read naturally.
 */
export function chunkDocument(
  rawText: string,
  options: { targetChars?: number; overlapChars?: number } = {}
): ChunkInput[] {
  const targetChars = options.targetChars ?? 900;
  const overlapChars = options.overlapChars ?? 160;

  const lines = rawText.split("\n");
  const sections: Array<{ heading: string | null; body: string }> = [];
  let currentHeading: string | null = null;
  let buffer: string[] = [];

  const flush = () => {
    const joined = buffer.join("\n").trim();
    if (joined) {
      sections.push({ heading: currentHeading, body: joined });
    }
    buffer = [];
  };

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flush();
      currentHeading = headingMatch[2].trim().slice(0, 120);
    } else {
      buffer.push(line);
    }
  }
  flush();

  if (sections.length === 0 && rawText.trim()) {
    sections.push({ heading: null, body: rawText.trim() });
  }

  const chunks: ChunkInput[] = [];

  for (const section of sections) {
    const paragraphs = section.body
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    let current = "";

    const pushChunk = (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      chunks.push({
        heading: section.heading,
        content: cleaned,
        tokenEstimate: Math.ceil(cleaned.length / 4),
      });
    };

    for (const para of paragraphs) {
      if (para.length > targetChars * 1.35) {
        // Split very long paragraph along sentence boundaries
        const sentences = para.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [para];
        for (const sent of sentences) {
          if ((current + " " + sent).length > targetChars && current.length > 0) {
            pushChunk(current);
            const tail = current.slice(-overlapChars).trim();
            current = tail ? `${tail} ${sent.trim()}` : sent.trim();
          } else {
            current = current ? `${current} ${sent.trim()}` : sent.trim();
          }
        }
      } else if ((current + "\n\n" + para).length > targetChars && current.length > 0) {
        pushChunk(current);
        const tail = current.slice(-overlapChars).trim();
        current = tail ? `${tail}\n\n${para}` : para;
      } else {
        current = current ? `${current}\n\n${para}` : para;
      }
    }

    if (current.trim()) {
      pushChunk(current);
    }
  }

  return chunks;
}

// ─── Tokenization & Stemming ──────────────────────────────────────────────────

function stemToken(word: string): string {
  if (word.length <= 4) return word;
  return word
    .replace(/(ations|ation|ments|ment|ities|ity|ingly|edly|ness|less|able|ible)$/i, "")
    .replace(/(ies)$/i, "y")
    .replace(/(ing|ers|est|ed|es|s)$/i, "");
}

function tokenize(text: string): string[] {
  const raw = text
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));

  return raw.map(stemToken).filter((t) => t.length >= 2);
}

function extractCharTrigrams(text: string): Map<string, number> {
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const map = new Map<string, number>();
  for (let i = 0; i <= normalized.length - 3; i++) {
    const tri = normalized.slice(i, i + 3);
    if (tri.trim().length < 2) continue;
    map.set(tri, (map.get(tri) || 0) + 1);
  }
  return map;
}

function cosineSimilarityMaps(
  a: Map<string, number>,
  b: Map<string, number>
): number {
  if (a.size === 0 || b.size === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const val of a.values()) normA += val * val;
  for (const val of b.values()) normB += val * val;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  for (const [key, val] of smaller.entries()) {
    const other = larger.get(key);
    if (other !== undefined) {
      dot += val * other;
    }
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

// ─── Hybrid BM25 + TF-IDF/Trigram Cosine + MMR Retrieval ──────────────────────

export function retrieveHybridChunks(
  query: string,
  chunks: Array<Chunk & { source_title: string }>,
  options: { topK?: number; mmrLambda?: number } = {}
): RetrievedChunk[] {
  const topK = options.topK ?? 8;
  const mmrLambda = options.mmrLambda ?? 0.78;

  if (chunks.length === 0) return [];

  // If the entire notebook has <= topK chunks, still compute real scores for the RAG Inspector
  const queryTokens = tokenize(query);
  const queryTrigrams = extractCharTrigrams(query);

  const N = chunks.length;
  const docTokensList = chunks.map((c) =>
    tokenize(`${c.source_title} ${c.heading || ""} ${c.content}`)
  );
  const avgDocLen =
    docTokensList.reduce((sum, toks) => sum + toks.length, 0) / Math.max(N, 1);

  // Document frequency for BM25 & TF-IDF
  const df = new Map<string, number>();
  for (const toks of docTokensList) {
    const unique = new Set(toks);
    for (const t of unique) {
      df.set(t, (df.get(t) || 0) + 1);
    }
  }

  // Build TF-IDF vectors for query & documents
  const idf = (term: string) =>
    Math.log((N + 1) / ((df.get(term) || 0) + 1)) + 1;

  const queryTf = new Map<string, number>();
  for (const t of queryTokens) {
    queryTf.set(t, (queryTf.get(t) || 0) + 1);
  }
  const queryTfIdf = new Map<string, number>();
  for (const [t, count] of queryTf.entries()) {
    queryTfIdf.set(t, (1 + Math.log(count)) * idf(t));
  }

  const k1 = 1.5;
  const b = 0.75;

  const scored = chunks.map((chunk, idx) => {
    const toks = docTokensList[idx];
    const docLen = Math.max(toks.length, 1);

    const tf = new Map<string, number>();
    for (const t of toks) {
      tf.set(t, (tf.get(t) || 0) + 1);
    }

    // 1) BM25 lexical score
    let bm25 = 0;
    for (const qt of new Set(queryTokens)) {
      const freq = tf.get(qt) || 0;
      if (freq === 0) continue;
      const docFreq = df.get(qt) || 0;
      const bm25Idf = Math.log((N - docFreq + 0.5) / (docFreq + 0.5) + 1);
      const numerator = freq * (k1 + 1);
      const denominator = freq + k1 * (1 - b + (b * docLen) / Math.max(avgDocLen, 1));
      bm25 += bm25Idf * (numerator / denominator);
    }

    // 2) TF-IDF Cosine + Character Trigram Semantic Overlap
    const docTfIdf = new Map<string, number>();
    for (const [t, count] of tf.entries()) {
      docTfIdf.set(t, (1 + Math.log(count)) * idf(t));
    }
    const tfidfCos = cosineSimilarityMaps(queryTfIdf, docTfIdf);
    const trigramCos = cosineSimilarityMaps(
      queryTrigrams,
      extractCharTrigrams(`${chunk.heading || ""} ${chunk.content}`)
    );
    const vectorScore = 0.65 * tfidfCos + 0.35 * trigramCos;

    return {
      chunk,
      docTfIdf,
      bm25,
      vectorScore,
      hybridScore: 0,
    };
  });

  // Normalize BM25 & Vector scores to [0, 1] and fuse
  const maxBm25 = Math.max(...scored.map((s) => s.bm25), 0.0001);
  const maxVec = Math.max(...scored.map((s) => s.vectorScore), 0.0001);

  for (const item of scored) {
    const normBm25 = item.bm25 > 0 ? item.bm25 / maxBm25 : 0;
    const normVec = item.vectorScore > 0 ? item.vectorScore / maxVec : 0;
    // Slight boost if query is broad (no keyword overlap) so early introductory chunks still rank
    const positionTiebreaker = 0.02 / (item.chunk.chunk_index + 1);
    item.hybridScore = 0.55 * normBm25 + 0.45 * normVec + positionTiebreaker;
  }

  // Sort candidate pool
  const candidates = [...scored]
    .sort((a, b) => b.hybridScore - a.hybridScore)
    .slice(0, Math.min(chunks.length, Math.max(topK * 3, 24)));

  // MMR (Maximal Marginal Relevance) diversity reranking
  const selected: typeof candidates = [];
  const remaining = [...candidates];

  while (selected.length < topK && remaining.length > 0) {
    let bestIdx = 0;
    let bestMmr = -Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      let maxSimToSelected = 0;
      for (const chosen of selected) {
        const sim = cosineSimilarityMaps(cand.docTfIdf, chosen.docTfIdf);
        if (sim > maxSimToSelected) maxSimToSelected = sim;
      }
      const mmr =
        mmrLambda * cand.hybridScore - (1 - mmrLambda) * maxSimToSelected;
      if (mmr > bestMmr) {
        bestMmr = mmr;
        bestIdx = i;
      }
    }

    selected.push(remaining.splice(bestIdx, 1)[0]);
  }

  return selected.map((item, idx) => ({
    citationId: `C${idx + 1}`,
    chunkId: item.chunk.id,
    sourceId: item.chunk.source_id,
    sourceTitle: item.chunk.source_title,
    chunkIndex: item.chunk.chunk_index,
    heading: item.chunk.heading,
    content: item.chunk.content,
    bm25Score: Number(item.bm25.toFixed(3)),
    vectorScore: Number(item.vectorScore.toFixed(3)),
    hybridScore: Number(Math.min(item.hybridScore, 1).toFixed(3)),
  }));
}

/**
 * Packs context from active sources for Studio artifact generation (Quiz, Flashcards, Mind Map, Slides).
 * If a focus topic is provided, uses hybrid RAG; otherwise samples evenly across every selected source
 * so the generated study material covers the full syllabus up to ~36,000 characters.
 */
export function buildStudioContext(
  chunks: Array<Chunk & { source_title: string }>,
  focusPrompt?: string,
  maxChars = 36000
): { contextText: string; usedSourceTitles: string[]; chunkCount: number } {
  if (chunks.length === 0) {
    return { contextText: "", usedSourceTitles: [], chunkCount: 0 };
  }

  let ordered: Array<Chunk & { source_title: string }>;

  if (focusPrompt && focusPrompt.trim().length > 2) {
    const retrieved = retrieveHybridChunks(focusPrompt, chunks, { topK: 24 });
    const idSet = new Set(retrieved.map((r) => r.chunkId));
    const topChunks = retrieved
      .map((r) => chunks.find((c) => c.id === r.chunkId)!)
      .filter(Boolean);
    const rest = chunks.filter((c) => !idSet.has(c.id));
    ordered = [...topChunks, ...rest];
  } else {
    // Round-robin interleave across sources so every selected document is represented fairly
    const bySource = new Map<string, Array<Chunk & { source_title: string }>>();
    for (const c of chunks) {
      const arr = bySource.get(c.source_id) || [];
      arr.push(c);
      bySource.set(c.source_id, arr);
    }
    ordered = [];
    const queues = Array.from(bySource.values());
    let added = true;
    let round = 0;
    while (added) {
      added = false;
      for (const q of queues) {
        if (round < q.length) {
          ordered.push(q[round]);
          added = true;
        }
      }
      round++;
    }
  }

  const parts: string[] = [];
  const usedTitles = new Set<string>();
  let totalChars = 0;
  let count = 0;

  for (const chunk of ordered) {
    const block = `[Source: "${chunk.source_title}"${chunk.heading ? ` | Section: ${chunk.heading}` : ""} | Chunk #${chunk.chunk_index + 1}]\n${chunk.content}`;
    if (totalChars + block.length > maxChars && count > 0) break;
    parts.push(block);
    usedTitles.add(chunk.source_title);
    totalChars += block.length;
    count++;
  }

  return {
    contextText: parts.join("\n\n---\n\n"),
    usedSourceTitles: Array.from(usedTitles),
    chunkCount: count,
  };
}
