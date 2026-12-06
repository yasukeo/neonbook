import mammoth from "mammoth";
import * as cheerio from "cheerio";
import type { SourceType } from "./types";

export interface ParsedDocument {
  title: string;
  type: SourceType;
  content: string;
  summary: string;
  originUrl?: string;
}

export async function parseUploadedFile(file: File): Promise<ParsedDocument> {
  const filename = file.name || "Untitled Document";
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  let text = "";
  let type: SourceType = "text";

  if (ext === "pdf" || file.type === "application/pdf") {
    type = "pdf";
    const { extractText } = await import("unpdf");
    const result = await extractText(new Uint8Array(arrayBuffer), {
      mergePages: true,
    });
    text = Array.isArray(result.text) ? result.text.join("\n\n") : String(result.text || "");
  } else if (
    ext === "docx" ||
    file.type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    type = "docx";
    const result = await mammoth.extractRawText({ buffer });
    text = result.value || "";
  } else if (ext === "md" || ext === "markdown") {
    type = "markdown";
    text = buffer.toString("utf8");
  } else if (ext === "csv") {
    type = "csv";
    text = buffer.toString("utf8");
  } else if (ext === "html" || ext === "htm") {
    type = "text";
    text = extractTextFromHtml(buffer.toString("utf8"));
  } else {
    type = "text";
    text = buffer.toString("utf8");
  }

  const cleaned = normalizeDocumentText(text);
  if (!cleaned || cleaned.length < 10) {
    throw new Error(
      `Could not extract readable text from "${filename}". Make sure the file contains selectable text (scanned image-only PDFs are not supported without OCR).`
    );
  }

  return {
    title: filename.replace(/\.[^.]+$/, ""),
    type,
    content: cleaned,
    summary: buildQuickSummary(cleaned),
  };
}

export async function parseWebUrl(url: string): Promise<ParsedDocument> {
  const parsedUrl = new URL(url);
  if (!["http:", "https:"].includes(parsedUrl.protocol)) {
    throw new Error("Only http:// and https:// URLs are supported.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(parsedUrl.toString(), {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; NeonBookStudyBot/1.0; +https://localhost)",
        Accept: "text/html,text/plain,application/xhtml+xml;q=0.9,*/*;q=0.8",
      },
    });

    if (!res.ok) {
      throw new Error(`Failed to fetch URL (HTTP ${res.status})`);
    }

    const contentType = res.headers.get("content-type") || "";
    const raw = await res.text();

    let title = parsedUrl.hostname + parsedUrl.pathname;
    let text = raw;

    if (contentType.includes("text/html") || raw.trimStart().startsWith("<")) {
      const $ = cheerio.load(raw);
      const pageTitle =
        $("meta[property='og:title']").attr("content") ||
        $("title").first().text() ||
        $("h1").first().text();
      if (pageTitle && pageTitle.trim().length > 2) {
        title = pageTitle.trim().slice(0, 120);
      }
      text = extractTextFromHtml(raw);
    }

    const cleaned = normalizeDocumentText(text);
    if (cleaned.length < 40) {
      throw new Error(
        "The webpage returned very little readable text (it may require JavaScript login or block scrapers)."
      );
    }

    return {
      title,
      type: "url",
      originUrl: parsedUrl.toString(),
      content: cleaned.slice(0, 200_000),
      summary: buildQuickSummary(cleaned),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function extractTextFromHtml(html: string): string {
  const $ = cheerio.load(html);
  $(
    "script, style, noscript, svg, nav, footer, header, aside, iframe, form, button"
  ).remove();

  const root = $("article").first().length
    ? $("article").first()
    : $("main").first().length
      ? $("main").first()
      : $("body");

  const blocks: string[] = [];
  root.find("h1, h2, h3, h4, p, li, pre, blockquote, td, th").each((_, el) => {
    const tag = el.tagName?.toLowerCase();
    const txt = $(el).text().replace(/\s+/g, " ").trim();
    if (!txt) return;
    if (tag === "h1" || tag === "h2") {
      blocks.push(`\n## ${txt}`);
    } else if (tag === "h3" || tag === "h4") {
      blocks.push(`\n### ${txt}`);
    } else if (tag === "li") {
      blocks.push(`- ${txt}`);
    } else {
      blocks.push(txt);
    }
  });

  if (blocks.length > 0) {
    return blocks.join("\n");
  }
  return root.text();
}

export function normalizeDocumentText(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function buildQuickSummary(text: string): string {
  const plain = text
    .replace(/^#+\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= 220) return plain;
  const cut = plain.slice(0, 220);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 120 ? cut.slice(0, lastSpace) : cut) + "...";
}
