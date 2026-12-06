import { NextResponse } from "next/server";
import {
  addMessage,
  clearMessages,
  getNotebook,
  getSelectedChunksForNotebook,
  listMessages,
  listSources,
} from "@/lib/db";
import { resolveApiKey, resolveModel, runGroundedChat } from "@/lib/claude";
import { retrieveHybridChunks } from "@/lib/rag";

type Context = { params: Promise<{ id: string }> };

export const maxDuration = 60;

export async function POST(request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const notebook = await getNotebook(id);
    if (!notebook) {
      return NextResponse.json({ error: "Notebook not found." }, { status: 404 });
    }

    const body = (await request.json()) as {
      message?: string;
      enableWebSearch?: boolean;
      model?: string;
    };

    const question = (body.message || "").trim();
    if (!question) {
      return NextResponse.json(
        { error: "Message cannot be empty." },
        { status: 400 }
      );
    }

    const apiKey = resolveApiKey(request.headers.get("x-anthropic-api-key"));
    const model = resolveModel(body.model);

    const [existingMessages, allSources, allChunks] = await Promise.all([
      listMessages(id),
      listSources(id),
      getSelectedChunksForNotebook(id),
    ]);
    const activeSources = allSources.filter((s) => s.selected);

    // Hybrid BM25 + TF-IDF/Trigram Cosine + MMR RAG Retrieval
    const retrievedChunks = retrieveHybridChunks(question, allChunks, {
      topK: 8,
    });

    // Persist user message
    const userMessage = await addMessage({
      notebookId: id,
      role: "user",
      content: question,
      usedWebSearch: Boolean(body.enableWebSearch),
    });

    const result = await runGroundedChat({
      apiKey,
      model,
      notebookTitle: notebook.title,
      question,
      history: existingMessages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      retrievedChunks,
      enableWebSearch: Boolean(body.enableWebSearch),
      totalSelectedSources: activeSources.length,
    });

    const assistantMessage = await addMessage({
      notebookId: id,
      role: "assistant",
      content: result.answer,
      citations: retrievedChunks,
      webResults: result.webResults,
      usedWebSearch: result.usedWebSearch,
      model,
    });

    return NextResponse.json({
      userMessage,
      assistantMessage,
    });
  } catch (err) {
    console.error("POST /api/notebooks/[id]/chat error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to generate chat response.";
    const status = message.includes("Missing Claude API key") ? 401 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(_request: Request, context: Context) {
  const { id } = await context.params;
  const notebook = await getNotebook(id);
  if (!notebook) {
    return NextResponse.json({ error: "Notebook not found." }, { status: 404 });
  }
  await clearMessages(id);
  return NextResponse.json({ ok: true });
}
