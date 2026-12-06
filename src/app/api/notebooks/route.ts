import { NextResponse } from "next/server";
import { createNotebook, listNotebooks } from "@/lib/db";
import { seedDemoNotebook } from "@/lib/demo-data";

export const maxDuration = 60;

export async function GET() {
  try {
    const notebooks = await listNotebooks();
    return NextResponse.json({ notebooks });
  } catch (err) {
    console.error("GET /api/notebooks error:", err);
    return NextResponse.json(
      { error: "Failed to load notebooks." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      title?: string;
      description?: string;
      emoji?: string;
      demo?: boolean;
    };

    if (body.demo) {
      const notebook = await seedDemoNotebook();
      return NextResponse.json({ notebook }, { status: 201 });
    }

    const notebook = await createNotebook({
      title: body.title || "Untitled Notebook",
      description: body.description || "",
      emoji: body.emoji || "📘",
    });

    return NextResponse.json({ notebook }, { status: 201 });
  } catch (err) {
    console.error("POST /api/notebooks error:", err);
    return NextResponse.json(
      { error: "Failed to create notebook." },
      { status: 500 }
    );
  }
}
