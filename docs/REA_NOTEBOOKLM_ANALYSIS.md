# REA Reverse-Engineering Report: NotebookLM (`notebook.google.com`) -> NeonBook

This document records the reverse-engineering evidence collected using **REA (`rea-agents@6.10.1`, `morluto/rea`)** via Chrome DevTools Protocol (CDP) passive observation, and maps each observed NotebookLM subsystem to its open-source Claude-powered reconstruction in **NeonBook**.

---

## 1. REA Tooling Setup

- **Runtime Upgrade**: Upgraded Node.js from `v22.21.0` to `v22.23.5` to satisfy REA's `>=22.23.4` requirement.
- **Agent Registration**: Executed `npx rea-agents@latest setup --client antigravity --yes`, configuring:
  - Antigravity MCP server entry (`~/.gemini/config/mcp_config.json`)
  - Bundled `reverse-engineer-anything` investigation skill (`~/.gemini/config/skills/reverse-engineer-anything`)
  - Doctor check status: `healthy: true`

---

## 2. Passive CDP Evidence Collected from `https://notebook.google/`

REA inspected the public NotebookLM / Gemini Notebook application surface via loopback CDP (`http://127.0.0.1:9222`) using passive observation only (no authentication bypass):

| REA Operation | Evidence ID | Key Observations |
| :--- | :--- | :--- |
| `list_browser_targets` | `ev_3d968e435b4ed4686c23cee809a5a90231784637e56675e61371da4d28396800` | Target title: `"Gemini Notebook \| AI Research Tool & Thinking Partner"`, canonical origin `https://notebook.google` |
| `inspect_web_page` | `ev_978c4c17da90a469e84043c5cf6ab6a37a236a1afdf3e2ee8b9ba6d37e521667` | 566 DOM nodes, 346 accessibility nodes; dark-mode v6 branding assets (`/_/static/branding/v6/dark_mode/...`); full Studio output taxonomy extracted |
| `analyze_web_bundle` | `ev_279577ec47269c080a46d0f2af2d6e57d4da2ee9e9bffbb2f2ab3e39af79db6d` | 6 inline/entry scripts parsed (1,591 AST nodes); authenticated workspace SPA bundle lives behind Google OAuth (explicitly out-of-scope / not accessed) |

### Observed Product Surfaces from REA Accessibility & Asset Evidence
1. **Source-Grounded Core**: *"The responses you get will always be grounded in the information you provide."* Featured public notebooks expose per-notebook source counts (`17 sources`, `46 sources`, `267 sources`).
2. **Dark-Mode First Design**: Static assets explicitly ship dark-mode studio previews (`flashcards-mobile.png`, `slides-mobile.png`, `data-table-mobile.png`, `privacy-module.png`).
3. **Complete Studio Feature Matrix Observed**:
   - **Quizzes**
   - **Flashcards**
   - **Mind Maps**
   - **Slide Decks (Presentations)**
   - **Reports (Study Guides / Briefings)**
   - **Audio Overviews**
   - **Data Tables / Infographics / Video Overviews**

---

## 3. Architectural Reconstruction in NeonBook (Claude API + Hybrid RAG)

| NotebookLM Subsystem | NeonBook Implementation | Key Files |
| :--- | :--- | :--- |
| **3-Pane Workspace** (Sources / Chat / Studio) | Dark-mode responsive 3-column Next.js 16 workspace | [`NotebookWorkspace.tsx`](../src/components/NotebookWorkspace.tsx) |
| **Multi-Format Source Ingestion** | PDF (`unpdf`), DOCX (`mammoth`), MD/TXT/CSV, Web URLs (`cheerio`), plus Save-AI-Note-to-Source loop | [`parser.ts`](../src/lib/parser.ts), [`sources/route.ts`](../src/app/api/notebooks/[id]/sources/route.ts) |
| **Hybrid RAG Engine** (Zero extra API keys) | Heading-aware recursive chunking + BM25 lexical scoring + TF-IDF & char-trigram cosine similarity + MMR diversity reranking + Live RAG Score Inspector | [`rag.ts`](../src/lib/rag.ts), [`db.ts`](../src/lib/db.ts) |
| **Source-Grounded Tutor + Live Web Search** | Anthropic Claude API (`@anthropic-ai/sdk` v1.12) with clickable `[C1]` chunk citations AND optional native `web_search_20250305` server tool | [`claude.ts`](../src/lib/claude.ts), [`ChatPanel.tsx`](../src/components/ChatPanel.tsx) |
| **Discover Additional Web Resources** | Claude native web search returning curated study links with 1-click RAG import | [`discover/route.ts`](../src/app/api/notebooks/[id]/discover/route.ts), [`SourcesPanel.tsx`](../src/components/SourcesPanel.tsx) |
| **Studio Interactive Artifacts** | Graded Quiz, 3D Flip Flashcards, Pan/Zoom Collapsible SVG Mind Map, Widescreen Slide Deck with `.pptx` PowerPoint Export (`pptxgenjs`), Markdown Study Guide, and Two-Host Web Speech Audio Deep Dive | [`StudioPanel.tsx`](../src/components/StudioPanel.tsx), [`src/components/studio/`](../src/components/studio/) |
| **Local Persistence** | Native Node.js 22 built-in `node:sqlite` (`DatabaseSync`) with WAL mode & cascading foreign keys (`data/neonbook.sqlite`) | [`db.ts`](../src/lib/db.ts) |
