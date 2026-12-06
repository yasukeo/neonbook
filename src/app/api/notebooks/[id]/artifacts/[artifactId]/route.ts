import { NextResponse } from "next/server";
import { deleteArtifact } from "@/lib/db";

type Context = { params: Promise<{ id: string; artifactId: string }> };

export async function DELETE(_request: Request, context: Context) {
  const { artifactId } = await context.params;
  const ok = await deleteArtifact(artifactId);
  if (!ok) {
    return NextResponse.json({ error: "Artifact not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
