import { NextResponse } from "next/server";
import {
  deleteSource,
  getChunksForSource,
  getSource,
  toggleSourceSelected,
} from "@/lib/db";

type Context = { params: Promise<{ id: string; sourceId: string }> };

export async function GET(_request: Request, context: Context) {
  const { id, sourceId } = await context.params;
  const source = await getSource(sourceId);
  if (!source || source.notebook_id !== id) {
    return NextResponse.json({ error: "Source not found." }, { status: 404 });
  }
  const chunks = await getChunksForSource(sourceId);
  return NextResponse.json({ source, chunks });
}

export async function PATCH(request: Request, context: Context) {
  try {
    const { id, sourceId } = await context.params;
    const existing = await getSource(sourceId);
    if (!existing || existing.notebook_id !== id) {
      return NextResponse.json({ error: "Source not found." }, { status: 404 });
    }
    const body = (await request.json()) as { selected: boolean };
    const updated = await toggleSourceSelected(sourceId, Boolean(body.selected));
    return NextResponse.json({ source: updated });
  } catch (err) {
    console.error("PATCH source error:", err);
    return NextResponse.json(
      { error: "Failed to update source." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: Context) {
  const { id, sourceId } = await context.params;
  const existing = await getSource(sourceId);
  if (!existing || existing.notebook_id !== id) {
    return NextResponse.json({ error: "Source not found." }, { status: 404 });
  }
  await deleteSource(sourceId);
  return NextResponse.json({ ok: true });
}
