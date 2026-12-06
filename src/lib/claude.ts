import Anthropic from "@anthropic-ai/sdk";
import {
  DEFAULT_CLAUDE_MODEL,
  type ArtifactType,
  type AudioScriptData,
  type FlashcardsData,
  type MindMapData,
  type PresentationData,
  type QuizData,
  type RetrievedChunk,
  type StudyGuideData,
  type WebResult,
} from "./types";

export function resolveApiKey(headerKey?: string | null): string {
  const key = (headerKey || "").trim() || (process.env.ANTHROPIC_API_KEY || "").trim();
  if (!key) {
    throw new Error(
      "Missing Claude API key. Click 'API Key' in the top bar or set ANTHROPIC_API_KEY in .env.local."
    );
  }
  return key;
}

export function resolveModel(requestedModel?: string | null): string {
  return (
    (requestedModel || "").trim() ||
    (process.env.CLAUDE_MODEL || "").trim() ||
    DEFAULT_CLAUDE_MODEL
  );
}

function createClient(apiKey: string): Anthropic {
  return new Anthropic({ apiKey });
}

// ─── Extract Text + Web Search Results from Anthropic Message Response ────────

function extractResponseTextAndWeb(response: Anthropic.Messages.Message): {
  text: string;
  webResults: WebResult[];
  usedWebSearch: boolean;
} {
  const textParts: string[] = [];
  const webMap = new Map<string, WebResult>();
  let usedWebSearch = false;

  for (const block of response.content) {
    if (block.type === "text") {
      textParts.push(block.text);
      if (Array.isArray(block.citations)) {
        for (const cit of block.citations) {
          if (cit.type === "web_search_result_location" && cit.url) {
            usedWebSearch = true;
            if (!webMap.has(cit.url)) {
              webMap.set(cit.url, {
                title: cit.title && cit.title.trim() ? cit.title : cit.url,
                url: cit.url,
                snippet: cit.cited_text ? cit.cited_text.slice(0, 220) : undefined,
              });
            }
          }
        }
      }
    } else if (block.type === "server_tool_use" && block.name === "web_search") {
      usedWebSearch = true;
    } else if (block.type === "web_search_tool_result") {
      usedWebSearch = true;
      const content = (block as { content?: unknown }).content;
      if (Array.isArray(content)) {
        for (const item of content) {
          if (
            item &&
            typeof item === "object" &&
            (item as { type?: string }).type === "web_search_result"
          ) {
            const r = item as {
              url?: string;
              title?: string;
              page_age?: string;
            };
            if (r.url && !webMap.has(r.url)) {
              webMap.set(r.url, {
                title: r.title || r.url,
                url: r.url,
              });
            }
          }
        }
      }
    }
  }

  return {
    text: textParts.join("\n").trim(),
    webResults: Array.from(webMap.values()),
    usedWebSearch,
  };
}

// ─── Grounded RAG Tutor Chat (+ Optional Claude Native Web Search) ────────────

export async function runGroundedChat(params: {
  apiKey: string;
  model: string;
  notebookTitle: string;
  question: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  retrievedChunks: RetrievedChunk[];
  enableWebSearch: boolean;
  totalSelectedSources: number;
}): Promise<{
  answer: string;
  webResults: WebResult[];
  usedWebSearch: boolean;
}> {
  const client = createClient(params.apiKey);

  const chunkContext =
    params.retrievedChunks.length > 0
      ? params.retrievedChunks
          .map(
            (c) =>
              `[${c.citationId}] Source: "${c.sourceTitle}"${c.heading ? ` > ${c.heading}` : ""} (Chunk #${c.chunkIndex + 1})\n${c.content}`
          )
          .join("\n\n---\n\n")
      : "No uploaded source documents are currently selected in this notebook.";

  const systemPrompt = `You are NeonBook, an academic AI study partner inspired by NotebookLM. You are helping a student master the notebook "${params.notebookTitle}".

CORE GROUNDING RULES:
1. Prioritize the student's uploaded source excerpts below (${params.totalSelectedSources} active source(s)).
2. Whenever you state a fact, definition, formula, or claim taken from a source excerpt, cite it inline using its exact bracket tag like [C1], [C2], etc. You may combine multiple tags like [C1][C3].
3. Be crystal-clear, structured, encouraging, and pedagogical. Use bullet points, bold key terms, and concrete examples when helpful.
4. ${
    params.enableWebSearch
      ? `WEB SEARCH IS ENABLED: You have access to the live web_search tool. First ground your answer in the uploaded sources ([C1], [C2]...), and whenever the student asks for additional resources, newer information, or details missing from their notes, use web_search to find high-quality educational resources (university lecture notes, docs, papers, tutorials). Clearly label which points come from the student's notes vs. external web resources.`
      : `STRICT SOURCE-GROUNDED MODE: Web search is OFF. Answer ONLY from the uploaded source excerpts below. If the sources do not contain enough information to answer, clearly state what is missing and suggest enabling the "Web Search" toggle to look up additional resources online.`
  }

RETRIEVED SOURCE EXCERPTS (HYBRID BM25 + VECTOR RAG):
${chunkContext}`;

  const recentHistory = params.history.slice(-10).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const tools: Anthropic.Messages.ToolUnion[] | undefined = params.enableWebSearch
    ? [
        {
          type: "web_search_20250305",
          name: "web_search",
          max_uses: 5,
        },
      ]
    : undefined;

  const response = await client.messages.create({
    model: params.model,
    max_tokens: 4096,
    system: systemPrompt,
    ...(tools ? { tools } : {}),
    messages: [...recentHistory, { role: "user", content: params.question }],
  });

  const { text, webResults, usedWebSearch } = extractResponseTextAndWeb(response);
  return {
    answer: text || "I could not generate a response. Please try rephrasing your question.",
    webResults,
    usedWebSearch,
  };
}

// ─── Discover Additional Web Resources (Claude Native Web Search) ─────────────

export async function discoverWebResources(params: {
  apiKey: string;
  model: string;
  topic: string;
  existingTitles: string[];
}): Promise<{
  summary: string;
  resources: Array<{
    title: string;
    url: string;
    reason: string;
    resourceType: string;
  }>;
}> {
  const client = createClient(params.apiKey);

  const response = await client.messages.create({
    model: params.model,
    max_tokens: 2500,
    system: `You are an academic research librarian helping a student find high-quality, free, publicly readable web resources (university notes, Wikipedia, Khan Academy, MDN, arXiv abstracts, open textbooks, authoritative tutorials) to supplement their study notebook.
Use web_search to find 4 to 6 authoritative, directly accessible web pages.
After searching, return ONLY a valid JSON object (no markdown fences) with this exact schema:
{
  "summary": "1-2 sentence overview of what you found to complement their notes",
  "resources": [
    {
      "title": "Page title",
      "url": "https://...",
      "reason": "1 sentence explaining what gap this fills for the student",
      "resourceType": "Article | Textbook | Paper | Tutorial | Documentation"
    }
  ]
}`,
    tools: [
      {
        type: "web_search_20250305",
        name: "web_search",
        max_uses: 5,
      },
    ],
    messages: [
      {
        role: "user",
        content: `Find supplementary study resources about: "${params.topic}".
Existing notebook sources (avoid exact duplicates): ${
          params.existingTitles.length > 0
            ? params.existingTitles.join(", ")
            : "None yet"
        }`,
      },
    ],
  });

  const { text, webResults } = extractResponseTextAndWeb(response);
  const parsed = tryParseJson<{
    summary?: string;
    resources?: Array<{
      title: string;
      url: string;
      reason: string;
      resourceType?: string;
    }>;
  }>(text);

  if (parsed && Array.isArray(parsed.resources) && parsed.resources.length > 0) {
    return {
      summary: parsed.summary || `Found ${parsed.resources.length} web resources for "${params.topic}".`,
      resources: parsed.resources
        .filter((r) => r.url && r.url.startsWith("http"))
        .map((r) => ({
          title: r.title || r.url,
          url: r.url,
          reason: r.reason || "Recommended supplementary reading.",
          resourceType: r.resourceType || "Article",
        })),
    };
  }

  // Fallback to raw web search results returned by Anthropic tool
  return {
    summary: text.slice(0, 300) || `Web resources discovered for "${params.topic}".`,
    resources: webResults.map((w) => ({
      title: w.title,
      url: w.url,
      reason: w.snippet || "Discovered via Claude live web search.",
      resourceType: "Web Resource",
    })),
  };
}

// ─── Studio Artifact Generators ───────────────────────────────────────────────

export async function generateStudioArtifact(params: {
  apiKey: string;
  model: string;
  type: ArtifactType;
  notebookTitle: string;
  contextText: string;
  customInstructions?: string;
  difficulty?: "easy" | "medium" | "hard";
  itemCount?: number;
}): Promise<{
  title: string;
  data:
    | QuizData
    | FlashcardsData
    | MindMapData
    | PresentationData
    | StudyGuideData
    | AudioScriptData;
}> {
  const client = createClient(params.apiKey);

  const count = params.itemCount ?? (params.type === "flashcards" ? 12 : params.type === "presentation" ? 8 : 8);
  const difficulty = params.difficulty ?? "medium";
  const focusNote = params.customInstructions?.trim()
    ? `\nSTUDENT FOCUS INSTRUCTIONS: ${params.customInstructions.trim()}`
    : "";

  const prompts: Record<ArtifactType, string> = {
    quiz: `Generate an interactive study quiz strictly grounded in the provided student sources.
Target: ${count} questions, overall difficulty: ${difficulty}. Include a mix of mostly "mcq" (4 options each), plus 1-2 "true_false" questions.
Return ONLY valid JSON (no markdown code fences) matching:
{
  "title": "Concise quiz title",
  "description": "1 sentence describing what this quiz tests",
  "questions": [
    {
      "id": "q1",
      "type": "mcq",
      "question": "Clear question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "Exact string matching one of the options (or 'True'/'False' for true_false)",
      "explanation": "Detailed pedagogical explanation citing the concept from the sources",
      "sourceTitle": "Exact source title this question came from",
      "difficulty": "easy | medium | hard"
    }
  ]
}`,

    flashcards: `Generate ${count} high-yield active-recall flashcards strictly grounded in the provided student sources.
Return ONLY valid JSON (no markdown code fences) matching:
{
  "title": "Concise flashcard deck title",
  "description": "1 sentence overview of this deck",
  "cards": [
    {
      "id": "fc1",
      "front": "Clear concept, question, or term to recall",
      "back": "Concise, accurate, memorable explanation or answer",
      "hint": "Optional subtle nudge without giving away the answer",
      "topic": "Short 1-3 word subtopic tag",
      "sourceTitle": "Exact source title"
    }
  ]
}`,

    mindmap: `Generate a rich hierarchical interactive mind map synthesizing ALL key themes, sub-concepts, and relationships across the student sources.
Aim for 1 central root node, 4-6 primary branches, and 2-4 leaf/sub-branch nodes under each primary branch (3 levels deep).
Return ONLY valid JSON (no markdown code fences) matching:
{
  "title": "Mind Map title",
  "root": {
    "id": "root",
    "label": "Central Topic (short)",
    "summary": "2-sentence synthesis of the entire notebook",
    "children": [
      {
        "id": "b1",
        "label": "Primary Branch (2-4 words)",
        "summary": "Clear 1-2 sentence explanation of this branch",
        "sourceTitle": "Primary source title",
        "children": [
          {
            "id": "b1_1",
            "label": "Sub-concept (2-5 words)",
            "summary": "Concrete detail, formula, or example from the sources",
            "sourceTitle": "Exact source title"
          }
        ]
      }
    ]
  }
}`,

    presentation: `Generate a polished academic presentation slide deck of ${count} slides grounded in the student sources.
Slide 1 must use layout "title". The final slide should use layout "summary". Middle slides should vary across "bullets", "two_column", and "quote".
Return ONLY valid JSON (no markdown code fences) matching:
{
  "title": "Deck Title",
  "subtitle": "Deck Subtitle",
  "themeColor": "#06b6d4",
  "slides": [
    {
      "slideNumber": 1,
      "layout": "title | bullets | two_column | quote | summary",
      "title": "Punchy slide headline",
      "subtitle": "Optional subtitle or framing line",
      "bullets": ["Concise bullet 1 (<= 16 words)", "Concise bullet 2", "Concise bullet 3"],
      "rightBullets": ["Optional right column bullets ONLY when layout is two_column"],
      "callout": "Optional key stat, theorem, or takeaway box",
      "speakerNotes": "Natural 2-3 sentence talking script the student can read while presenting",
      "visualHint": "Brief idea for a chart/diagram to pair with this slide"
    }
  ]
}`,

    study_guide: `Generate an exam-ready comprehensive study guide grounded in the student sources.
Return ONLY valid JSON (no markdown code fences) matching:
{
  "title": "Study Guide title",
  "markdown": "Rich well-structured Markdown guide with ## sections, key takeaways, comparisons, formulas/steps, and 3 practice exam questions",
  "keyTerms": [
    { "term": "Key Term", "definition": "Clear 1-2 sentence definition from the sources" }
  ],
  "studyChecklist": [
    "Actionable mastery objective 1 (e.g. 'Explain how ...')",
    "Actionable mastery objective 2"
  ]
}`,

    audio_script: `Generate an engaging, NotebookLM-style "Deep Dive" two-host audio overview podcast script between Alex (curious, energetic co-host) and Sam (insightful subject-matter explainer) discussing the student's uploaded sources naturally, with analogies and zero robotic jargon.
Generate 12-16 conversational turns.
Return ONLY valid JSON (no markdown code fences) matching:
{
  "title": "Audio Overview: Concise Episode Title",
  "durationEstimate": "3-4 min",
  "segments": [
    { "speaker": "Alex", "text": "Conversational spoken line..." },
    { "speaker": "Sam", "text": "Insightful spoken response..." }
  ]
}`,
  };

  const response = await client.messages.create({
    model: params.model,
    max_tokens: 6000,
    system: `You are NeonBook Studio, an expert educational content architect powered by Claude.
You transform a student's uploaded study documents into structured, accurate, engaging interactive study materials.
STRICT REQUIREMENT: Return ONLY raw valid JSON with no markdown backticks, no preamble, and no trailing commentary. Every string must be properly JSON-escaped.`,
    messages: [
      {
        role: "user",
        content: `NOTEBOOK: "${params.notebookTitle}"${focusNote}

TASK:
${prompts[params.type]}

STUDENT SOURCES:
${params.contextText}`,
      },
    ],
  });

  const { text } = extractResponseTextAndWeb(response);
  const parsed = tryParseJson<Record<string, unknown>>(text);

  if (!parsed) {
    throw new Error(
      "Claude returned an unexpected format while generating this Studio artifact. Please try again."
    );
  }

  const title =
    typeof parsed.title === "string" && parsed.title.trim()
      ? parsed.title.trim()
      : `${params.notebookTitle} — ${params.type}`;

  return {
    title,
    data: parsed as unknown as
      | QuizData
      | FlashcardsData
      | MindMapData
      | PresentationData
      | StudyGuideData
      | AudioScriptData,
  };
}

// ─── Resilient JSON Extractor ─────────────────────────────────────────────────

function tryParseJson<T>(raw: string): T | null {
  const trimmed = raw.trim();
  // 1) Direct parse
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // continue
  }

  // 2) Strip markdown code fence if model included one
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    try {
      return JSON.parse(fenceMatch[1].trim()) as T;
    } catch {
      // continue
    }
  }

  // 3) Slice outermost { ... }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as T;
    } catch {
      return null;
    }
  }
  return null;
}
