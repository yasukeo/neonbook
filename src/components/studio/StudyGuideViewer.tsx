"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, CheckSquare, Copy, Download, Square } from "lucide-react";
import type { StudyGuideData } from "@/lib/types";

interface StudyGuideViewerProps {
  data: StudyGuideData;
}

export function StudyGuideViewer({ data }: StudyGuideViewerProps) {
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);

  const markdown = data?.markdown || "";
  const keyTerms = Array.isArray(data?.keyTerms) ? data.keyTerms : [];
  const checklist = Array.isArray(data?.studyChecklist)
    ? data.studyChecklist
    : [];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = () => {
    const fullMd = [
      `# ${data.title}`,
      "",
      markdown,
      keyTerms.length
        ? "\n## Key Terms Glossary\n" +
          keyTerms.map((k) => `- **${k.term}**: ${k.definition}`).join("\n")
        : "",
      checklist.length
        ? "\n## Exam Checklist\n" + checklist.map((c) => `- [ ] ${c}`).join("\n")
        : "",
    ].join("\n");

    const blob = new Blob([fullMd], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(data.title || "study_guide").replace(/[^a-z0-9-_]+/gi, "_")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-8">
      <div className="flex items-center justify-end gap-2">
        <button
          onClick={handleCopy}
          className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          {copied ? "Copied" : "Copy markdown"}
        </button>
        <button
          onClick={handleDownload}
          className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition shadow-sm"
        >
          <Download className="h-3.5 w-3.5" /> Download .md
        </button>
      </div>

      <div className="sheet-card rounded-2xl p-7 md:p-9 neon-prose text-[15px]">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
      </div>

      {keyTerms.length > 0 && (
        <div className="sheet-card rounded-2xl p-6">
          <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
            Key terms ({keyTerms.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {keyTerms.map((item, i) => (
              <div
                key={i}
                className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
              >
                <div className="text-xs font-semibold text-blue-700">
                  {item.term}
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {item.definition}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {checklist.length > 0 && (
        <div className="sheet-card rounded-2xl p-6">
          <h3 className="font-display text-base font-semibold text-slate-900 mb-3">
            Mastery checklist
          </h3>
          <div className="space-y-1.5">
            {checklist.map((item, i) => {
              const done = Boolean(checked[i]);
              return (
                <button
                  key={i}
                  onClick={() =>
                    setChecked((prev) => ({ ...prev, [i]: !prev[i] }))
                  }
                  className="cursor-pointer w-full flex items-start gap-2.5 text-left rounded-xl px-3 py-2 hover:bg-slate-50 transition"
                >
                  {done ? (
                    <CheckSquare className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <span
                    className={`text-sm leading-relaxed ${
                      done ? "line-through text-slate-400" : "text-slate-700"
                    }`}
                  >
                    {item}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
