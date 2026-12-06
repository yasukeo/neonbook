import { NextResponse } from "next/server";
import { getNotebook, listSources } from "@/lib/db";
import { discoverWebResources, resolveApiKey, resolveModel } from "@/lib/claude";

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
      topic?: string;
      model?: string;
    };

    const topic = (body.topic || notebook.title).trim();
    if (!topic) {
      return NextResponse.json(
        { error: "Please provide a topic to search for." },
        { status: 400 }
      );
    }

    const apiKey = resolveApiKey(request.headers.get("x-anthropic-api-key"));
    const model = resolveModel(body.model);
    const existingTitles = (await listSources(id)).map((s) => s.title);

    const discovery = await discoverWebResources({
      apiKey,
      model,
      topic,
      existingTitles,
    });

    return NextResponse.json(discovery);
  } catch (err) {
    console.error("POST /api/notebooks/[id]/discover error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to discover web resources.";
    const status = message.includes("Missing Claude API key") ? 401 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
