import { NextResponse } from "next/server";
import { createSourceWithChunks, getNotebook, listSources } from "@/lib/db";
import {
  buildQuickSummary,
  normalizeDocumentText,
  parseUploadedFile,
  parseWebUrl,
} from "@/lib/parser";
import { chunkDocument } from "@/lib/rag";
import type { SourceType } from "@/lib/types";

type Context = { params: Promise<{ id: string }> };

export const maxDuration = 60;

export async function GET(_request: Request, context: Context) {
  const { id } = await context.params;
  const notebook = await getNotebook(id);
  if (!notebook) {
    return NextResponse.json({ error: "Notebook not found." }, { status: 404 });
  }
  return NextResponse.json({ sources: await listSources(id) });
}

export async function POST(request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const notebook = await getNotebook(id);
    if (!notebook) {
      return NextResponse.json({ error: "Notebook not found." }, { status: 404 });
    }

    const contentType = request.headers.get("content-type") || "";

    // 1) Multipart file upload (PDF, DOCX, TXT, MD, CSV, HTML)
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const files = formData.getAll("files").filter((f): f is File => f instanceof File);
      const single = formData.get("file");
      if (single instanceof File && files.length === 0) {
        files.push(single);
      }

      if (files.length === 0) {
        return NextResponse.json(
          { error: "No files uploaded." },
          { status: 400 }
        );
      }

      const created = [];
      const errors: string[] = [];

      for (const file of files) {
        try {
          const parsed = await parseUploadedFile(file);
          const chunks = chunkDocument(parsed.content);
          const source = await createSourceWithChunks({
            notebookId: id,
            title: parsed.title,
            type: parsed.type,
            content: parsed.content,
            summary: parsed.summary,
            chunks,
          });
          created.push(source);
        } catch (err) {
          errors.push(
            `${file.name}: ${err instanceof Error ? err.message : "Parse error"}`
          );
        }
      }

      if (created.length === 0) {
        return NextResponse.json(
          { error: errors.join(" | ") || "Could not parse uploaded files." },
          { status: 400 }
        );
      }

      return NextResponse.json(
        { sources: created, warnings: errors },
        { status: 201 }
      );
    }

    // 2) JSON body: pasted text/note OR web URL
    const body = (await request.json()) as {
      kind?: "text" | "url" | "note";
      title?: string;
      content?: string;
      url?: string;
    };

    if (body.kind === "url" && body.url) {
      const parsed = await parseWebUrl(body.url.trim());
      const chunks = chunkDocument(parsed.content);
      const source = await createSourceWithChunks({
        notebookId: id,
        title: body.title?.trim() || parsed.title,
        type: "url",
        originUrl: parsed.originUrl,
        content: parsed.content,
        summary: parsed.summary,
        chunks,
      });
      return NextResponse.json({ source, sources: [source] }, { status: 201 });
    }

    const rawText = normalizeDocumentText(body.content || "");
    if (rawText.length < 10) {
      return NextResponse.json(
        { error: "Please provide at least 10 characters of text content." },
        { status: 400 }
      );
    }

    const type: SourceType = body.kind === "note" ? "note" : "text";
    const title = body.title?.trim() || (type === "note" ? "Saved AI Note" : "Pasted Notes");
    const chunks = chunkDocument(rawText);

    const source = await createSourceWithChunks({
      notebookId: id,
      title,
      type,
      content: rawText,
      summary: buildQuickSummary(rawText),
      chunks,
    });

    return NextResponse.json({ source, sources: [source] }, { status: 201 });
  } catch (err) {
    console.error("POST /api/notebooks/[id]/sources error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to ingest source.",
      },
      { status: 500 }
    );
  }
}
