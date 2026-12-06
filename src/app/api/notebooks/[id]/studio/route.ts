import { NextResponse } from "next/server";
import {
  createArtifact,
  getNotebook,
  getSelectedChunksForNotebook,
  listSources,
} from "@/lib/db";
import { generateStudioArtifact, resolveApiKey, resolveModel } from "@/lib/claude";
import { buildStudioContext } from "@/lib/rag";
import type { ArtifactType } from "@/lib/types";

type Context = { params: Promise<{ id: string }> };

export const maxDuration = 60;

const VALID_TYPES = new Set<ArtifactType>([
  "quiz",
  "flashcards",
  "mindmap",
  "presentation",
  "study_guide",
  "audio_script",
]);

export async function POST(request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const notebook = await getNotebook(id);
    if (!notebook) {
      return NextResponse.json({ error: "Notebook not found." }, { status: 404 });
    }

    const body = (await request.json()) as {
      type?: ArtifactType;
      customInstructions?: string;
      difficulty?: "easy" | "medium" | "hard";
      itemCount?: number;
      model?: string;
    };

    if (!body.type || !VALID_TYPES.has(body.type)) {
      return NextResponse.json(
        { error: "Invalid Studio artifact type." },
        { status: 400 }
      );
    }

    const [allSources, chunks] = await Promise.all([
      listSources(id),
      getSelectedChunksForNotebook(id),
    ]);
    const activeSources = allSources.filter((s) => s.selected);

    if (activeSources.length === 0 || chunks.length === 0) {
      return NextResponse.json(
        {
          error:
            "Please upload and select at least one source document before generating Studio study materials.",
        },
        { status: 400 }
      );
    }

    const apiKey = resolveApiKey(request.headers.get("x-anthropic-api-key"));
    const model = resolveModel(body.model);

    const { contextText } = buildStudioContext(chunks, body.customInstructions);

    const generated = await generateStudioArtifact({
      apiKey,
      model,
      type: body.type,
      notebookTitle: notebook.title,
      contextText,
      customInstructions: body.customInstructions,
      difficulty: body.difficulty,
      itemCount: body.itemCount,
    });

    const artifact = await createArtifact({
      notebookId: id,
      type: body.type,
      title: generated.title,
      data: generated.data,
      sourceIds: activeSources.map((s) => s.id),
    });

    return NextResponse.json({ artifact }, { status: 201 });
  } catch (err) {
    console.error("POST /api/notebooks/[id]/studio error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to generate Studio artifact.";
    const status = message.includes("Missing Claude API key") ? 401 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
