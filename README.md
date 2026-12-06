# NeonBook — AI Study Notebook (NotebookLM Clone powered by Claude API + Hybrid RAG)

An AI-powered academic study platform inspired by Google NotebookLM (reverse-engineered using **REA** — see [`docs/REA_NOTEBOOKLM_ANALYSIS.md`](docs/REA_NOTEBOOKLM_ANALYSIS.md)), built with **Next.js 16 (TypeScript)**, **Node.js built-in SQLite (`node:sqlite`)**, **Hybrid RAG (BM25 + TF-IDF/Trigram Cosine + MMR)**, and the **Anthropic Claude API** (`@anthropic-ai/sdk`).

## Features

- **Multi-Format Document Ingestion (RAG)**: Upload `.pdf`, `.docx`, `.md`, `.txt`, `.csv`, `.html`, paste notes, or import public web URLs. Toggle individual sources on/off per query.
- **Hybrid RAG Pipeline + Live Score Inspector**: Heading-aware overlapping chunker, BM25 lexical scoring, TF-IDF + character trigram cosine similarity, and Maximal Marginal Relevance (MMR) diversity reranking. Click any `[C1]` citation pill to jump to the highlighted chunk, or expand the RAG Inspector to see exact retrieval scores.
- **Source-Grounded Claude Tutor + Live Web Search**: Chat strictly grounded in your uploaded documents, or flip **Web Search ON** to let Claude invoke Anthropic's native `web_search_20250305` tool and find supplementary papers/articles — with 1-click **"+ Add"** straight into your RAG library.
- **Discover Web Resources**: Dedicated web research assistant inside the Sources panel that recommends supplementary academic articles, textbooks, and docs.
- **Interactive Studio Artifacts**:
  - **Graded Quizzes**: Multiple-choice & True/False with difficulty control, instant explanations, source tags, and score breakdown.
  - **3D Flip Flashcards**: Active recall cards with hints, keyboard shortcuts (`Space`, `←`, `→`), shuffle, and mastery tracking.
  - **Interactive Mind Maps**: Pan/zoom/collapsible SVG concept graph with detail inspector, "Ask Tutor" bridge, and SVG export.
  - **Presentations (Slide Decks)**: Widescreen 16:9 interactive deck, fullscreen presenter mode, speaker notes, and **1-click `.pptx` PowerPoint download**.
  - **Study Guides**: Structured Markdown summary, key terms glossary, interactive exam checklist, and `.md` export.
  - **Audio Deep Dive**: Two-host conversational podcast script playable right in the browser via dual-voice Web Speech API.

## Quick Start

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure your Claude API key** (choose either option):
   - Copy `.env.example` to `.env.local` and set `ANTHROPIC_API_KEY=sk-ant-...`, **OR**
   - Launch the app and click **Configure Claude API Key** in the top navigation bar.
3. **Run the development server**:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) and click **Load Demo Notebook (CS 301)** to explore pre-loaded lectures, Quiz, Flashcards, Mind Map, Slide Deck, and Audio Overview immediately!

## Requirements

- Node.js `>=22.23.4` (uses built-in `node:sqlite`)
- An Anthropic Claude API key (`ANTHROPIC_API_KEY`)
