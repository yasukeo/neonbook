import { NextResponse } from "next/server";
import {
  deleteNotebook,
  getNotebook,
  listArtifacts,
  listMessages,
  listSources,
  updateNotebook,
} from "@/lib/db";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const notebook = await getNotebook(id);
    if (!notebook) {
      return NextResponse.json({ error: "Notebook not found." }, { status: 404 });
    }

    const [sources, messages, artifacts] = await Promise.all([
      listSources(id),
      listMessages(id),
      listArtifacts(id),
    ]);

    return NextResponse.json({ notebook, sources, messages, artifacts });
  } catch (err) {
    console.error("GET /api/notebooks/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load notebook." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      title?: string;
      description?: string;
      emoji?: string;
    };
    const updated = await updateNotebook(id, body);
    if (!updated) {
      return NextResponse.json({ error: "Notebook not found." }, { status: 404 });
    }
    return NextResponse.json({ notebook: updated });
  } catch (err) {
    console.error("PATCH /api/notebooks/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update notebook." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const ok = await deleteNotebook(id);
    if (!ok) {
      return NextResponse.json({ error: "Notebook not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/notebooks/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete notebook." },
      { status: 500 }
    );
  }
}
