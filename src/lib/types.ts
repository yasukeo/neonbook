export type SourceType = "pdf" | "docx" | "text" | "markdown" | "url" | "note" | "csv";

export interface Notebook {
  id: string;
  title: string;
  description: string;
  emoji: string;
  created_at: string;
  updated_at: string;
  source_count?: number;
  artifact_count?: number;
}

export interface Source {
  id: string;
  notebook_id: string;
  title: string;
  type: SourceType;
  origin_url?: string | null;
  content: string;
  summary: string;
  word_count: number;
  chunk_count: number;
  selected: boolean;
  created_at: string;
}

export interface SourceSummary {
  id: string;
  notebook_id: string;
  title: string;
  type: SourceType;
  origin_url?: string | null;
  summary: string;
  word_count: number;
  chunk_count: number;
  selected: boolean;
  created_at: string;
}

export interface Chunk {
  id: string;
  source_id: string;
  notebook_id: string;
  chunk_index: number;
  heading: string | null;
  content: string;
  token_estimate: number;
}

export interface RetrievedChunk {
  citationId: string; // e.g. "C1", "C2"
  chunkId: string;
  sourceId: string;
  sourceTitle: string;
  chunkIndex: number;
  heading: string | null;
  content: string;
  bm25Score: number;
  vectorScore: number;
  hybridScore: number;
}

export interface WebResult {
  title: string;
  url: string;
  snippet?: string;
}

export interface ChatMessage {
  id: string;
  notebook_id: string;
  role: "user" | "assistant";
  content: string;
  citations: RetrievedChunk[];
  web_results: WebResult[];
  used_web_search: boolean;
  model?: string | null;
  created_at: string;
}

export type ArtifactType =
  | "quiz"
  | "flashcards"
  | "mindmap"
  | "presentation"
  | "study_guide"
  | "audio_script";

export interface QuizQuestion {
  id: string;
  type: "mcq" | "true_false" | "short_answer";
  question: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  sourceTitle: string;
  difficulty: "easy" | "medium" | "hard";
}

export interface QuizData {
  title: string;
  description: string;
  questions: QuizQuestion[];
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  hint?: string;
  topic: string;
  sourceTitle: string;
}

export interface FlashcardsData {
  title: string;
  description: string;
  cards: FlashcardItem[];
}

export interface MindMapNode {
  id: string;
  label: string;
  summary?: string;
  sourceTitle?: string;
  children?: MindMapNode[];
}

export interface MindMapData {
  title: string;
  root: MindMapNode;
}

export interface PresentationSlide {
  slideNumber: number;
  layout: "title" | "bullets" | "two_column" | "quote" | "summary";
  title: string;
  subtitle?: string;
  bullets: string[];
  rightBullets?: string[];
  callout?: string;
  speakerNotes: string;
  visualHint?: string;
}

export interface PresentationData {
  title: string;
  subtitle: string;
  themeColor?: string;
  slides: PresentationSlide[];
}

export interface StudyGuideData {
  title: string;
  markdown: string;
  keyTerms: { term: string; definition: string }[];
  studyChecklist: string[];
}

export interface AudioSegment {
  speaker: "Alex" | "Sam";
  text: string;
}

export interface AudioScriptData {
  title: string;
  durationEstimate: string;
  segments: AudioSegment[];
}

export interface StudioArtifact {
  id: string;
  notebook_id: string;
  type: ArtifactType;
  title: string;
  data:
    | QuizData
    | FlashcardsData
    | MindMapData
    | PresentationData
    | StudyGuideData
    | AudioScriptData;
  source_ids: string[];
  created_at: string;
}

export const CLAUDE_MODELS = [
  {
    id: "claude-sonnet-5-5",
    label: "Claude Sonnet 5.5",
    tag: "Recommended",
    description: "Best balance of reasoning, speed & web search",
  },
  {
    id: "claude-haiku-5-5",
    label: "Claude Haiku 5.5",
    tag: "Fast & Low Cost",
    description: "Ultra-fast responses for quick study sessions",
  },
  {
    id: "claude-opus-5-5",
    label: "Claude Opus 5.5",
    tag: "Deep Reasoning",
    description: "Complex synthesis, proofs & graduate-level work",
  },
  {
    id: "claude-sonnet-4-6",
    label: "Claude Sonnet 4.6",
    tag: "Classic",
    description: "Reliable Sonnet 4.6 model",
  },
  {
    id: "claude-haiku-4-5",
    label: "Claude Haiku 4.5",
    tag: "Classic Fast",
    description: "Lightweight classic Haiku 4.5",
  },
] as const;

export const DEFAULT_CLAUDE_MODEL = "claude-sonnet-5-5";
