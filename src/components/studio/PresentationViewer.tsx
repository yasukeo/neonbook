"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Lightbulb,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
} from "lucide-react";
import type { PresentationData } from "@/lib/types";
import { SPRING_SNAPPY } from "../ui/MotionPrimitives";

interface PresentationViewerProps {
  data: PresentationData;
}

export function PresentationViewer({ data }: PresentationViewerProps) {
  const slides = Array.isArray(data?.slides) ? data.slides : [];
  const [idx, setIdx] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === "ArrowRight") {
        setIdx((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "Escape" && fullscreen) {
        setFullscreen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [slides.length, fullscreen]);

  if (slides.length === 0) {
    return (
      <div className="p-10 text-center text-sm text-slate-500">
        No slides found in this presentation.
      </div>
    );
  }

  const slide = slides[idx];

  const handleExportPptx = async () => {
    setExporting(true);
    try {
      const PptxGenJS = (await import("pptxgenjs")).default;
      const pptx = new PptxGenJS();
      pptx.layout = "LAYOUT_WIDE";
      pptx.title = data.title || "NeonBook Presentation";
      pptx.subject = data.subtitle || "Generated in NeonBook";

      for (const s of slides) {
        const pSlide = pptx.addSlide();
        pSlide.background = { color: "FFFFFF" };

        pSlide.addShape(pptx.ShapeType.rect, {
          x: 0,
          y: 0,
          w: "100%",
          h: 0.1,
          fill: { color: "2563EB" },
        });

        if (s.layout === "title") {
          pSlide.addText(s.title, {
            x: 0.8,
            y: 1.9,
            w: 11.7,
            h: 1.4,
            fontSize: 38,
            bold: true,
            color: "0F172A",
            align: "center",
          });
          if (s.subtitle) {
            pSlide.addText(s.subtitle, {
              x: 1.2,
              y: 3.4,
              w: 10.9,
              h: 0.8,
              fontSize: 18,
              color: "2563EB",
              align: "center",
            });
          }
          if (s.bullets?.length) {
            pSlide.addText(s.bullets.join("  ·  "), {
              x: 1.2,
              y: 4.9,
              w: 10.9,
              h: 0.6,
              fontSize: 13,
              color: "64748B",
              align: "center",
            });
          }
        } else if (s.layout === "two_column" && s.rightBullets?.length) {
          pSlide.addText(s.title, {
            x: 0.7,
            y: 0.5,
            w: 11.9,
            h: 0.7,
            fontSize: 26,
            bold: true,
            color: "0F172A",
          });
          if (s.subtitle) {
            pSlide.addText(s.subtitle, {
              x: 0.7,
              y: 1.18,
              w: 11.9,
              h: 0.4,
              fontSize: 14,
              color: "2563EB",
            });
          }
          pSlide.addText(
            s.bullets.map((b) => ({
              text: b,
              options: { bullet: true, breakLine: true, paraSpaceAfter: 10 },
            })),
            {
              x: 0.7,
              y: 1.85,
              w: 5.7,
              h: 4.5,
              fontSize: 16,
              color: "334155",
              valign: "top",
            }
          );
          pSlide.addText(
            s.rightBullets.map((b) => ({
              text: b,
              options: { bullet: true, breakLine: true, paraSpaceAfter: 10 },
            })),
            {
              x: 6.9,
              y: 1.85,
              w: 5.7,
              h: 4.5,
              fontSize: 16,
              color: "334155",
              valign: "top",
            }
          );
        } else {
          pSlide.addText(s.title, {
            x: 0.7,
            y: 0.5,
            w: 11.9,
            h: 0.7,
            fontSize: 26,
            bold: true,
            color: "0F172A",
          });
          if (s.subtitle) {
            pSlide.addText(s.subtitle, {
              x: 0.7,
              y: 1.18,
              w: 11.9,
              h: 0.4,
              fontSize: 14,
              color: "2563EB",
            });
          }
          if (s.bullets?.length) {
            pSlide.addText(
              s.bullets.map((b) => ({
                text: b,
                options: { bullet: true, breakLine: true, paraSpaceAfter: 12 },
              })),
              {
                x: 0.7,
                y: 1.85,
                w: 11.9,
                h: s.callout ? 3.3 : 4.6,
                fontSize: 17,
                color: "334155",
                valign: "top",
              }
            );
          }
          if (s.callout) {
            pSlide.addShape(pptx.ShapeType.roundRect, {
              x: 0.7,
              y: 5.35,
              w: 11.9,
              h: 1.1,
              fill: { color: "EFF6FF" },
              line: { color: "93C5FD", pt: 1.1 },
            });
            pSlide.addText(s.callout, {
              x: 0.95,
              y: 5.5,
              w: 11.4,
              h: 0.8,
              fontSize: 15,
              italic: true,
              color: "1E3A8A",
              valign: "middle",
            });
          }
        }

        if (s.speakerNotes) {
          pSlide.addNotes(s.speakerNotes);
        }

        pSlide.addText(`${s.slideNumber} / ${slides.length}`, {
          x: 11.4,
          y: 6.95,
          w: 1.3,
          h: 0.35,
          fontSize: 10,
          color: "94A3B8",
          align: "right",
        });
      }

      const safeName = (data.title || "NeonBook_Deck").replace(
        /[^a-z0-9-_]+/gi,
        "_"
      );
      await pptx.writeFile({ fileName: `${safeName}.pptx` });
    } catch (err) {
      console.error("PPTX export error:", err);
      alert("Failed to export PPTX file.");
    } finally {
      setExporting(false);
    }
  };

  const slideStage = (
    <div
      className={`relative w-full aspect-video rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-lg flex flex-col justify-between p-7 md:p-12 ${
        fullscreen ? "max-w-6xl mx-auto" : ""
      }`}
    >
      <div className="absolute top-0 inset-x-0 h-1.5 bg-blue-600" />

      <AnimatePresence mode="wait">
        <motion.div
          key={idx}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={SPRING_SNAPPY}
          className="flex-1 flex flex-col"
        >
          {slide.layout === "title" ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
              <span className="text-xs font-semibold text-blue-600 bg-blue-50 border border-blue-100 px-3 py-1 rounded-full mb-4">
                Presentation deck
              </span>
              <h2 className="font-display text-3xl md:text-5xl font-bold tracking-tight text-slate-900 leading-tight max-w-3xl">
                {slide.title}
              </h2>
              {slide.subtitle && (
                <p className="text-sm md:text-lg text-slate-500 mt-4 max-w-xl leading-relaxed">
                  {slide.subtitle}
                </p>
              )}
              {slide.bullets?.length > 0 && (
                <div className="mt-7 flex flex-wrap justify-center gap-2">
                  {slide.bullets.map((b, i) => (
                    <span
                      key={i}
                      className="text-xs px-3 py-1 rounded-full border border-slate-200 bg-slate-50 text-slate-600 font-medium"
                    >
                      {b}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col">
              <div className="mb-6">
                <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 leading-tight">
                  {slide.title}
                </h2>
                {slide.subtitle && (
                  <p className="text-xs md:text-sm text-blue-600 font-medium mt-1.5">
                    {slide.subtitle}
                  </p>
                )}
              </div>

              {slide.layout === "two_column" && slide.rightBullets?.length ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
                  <ul className="space-y-3 rounded-xl bg-slate-50 border border-slate-200/80 p-5">
                    {slide.bullets.map((b, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2.5 text-xs md:text-sm text-slate-700 leading-relaxed"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-400 mt-2 shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                  <ul className="space-y-3 rounded-xl bg-blue-50/50 border border-blue-200/70 p-5">
                    {slide.rightBullets.map((b, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2.5 text-xs md:text-sm text-slate-800 leading-relaxed"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-600 mt-2 shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <ul className="space-y-3.5 flex-1">
                  {slide.bullets.map((b, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-3 text-sm md:text-base text-slate-700 leading-relaxed"
                    >
                      <span className="h-2 w-2 rounded-full bg-blue-600 mt-2 shrink-0" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}

              {slide.callout && (
                <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs md:text-sm text-blue-950 font-medium">
                  {slide.callout}
                </div>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs text-slate-400">
        <span className="truncate font-medium">{data.title}</span>
        <span className="font-mono">
          {idx + 1} / {slides.length}
        </span>
      </div>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-900 flex flex-col justify-center p-6 gap-4">
        <div className="flex items-center justify-between max-w-6xl w-full mx-auto">
          <span className="text-xs text-slate-300">
            Presenter mode · Use ← / → keys · Press Esc to exit
          </span>
          <button
            onClick={() => setFullscreen(false)}
            className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-xs text-white hover:bg-white/20 transition"
          >
            <Minimize2 className="h-3.5 w-3.5" /> Exit
          </button>
        </div>
        {slideStage}
        <div className="flex items-center justify-center gap-4">
          <button
            disabled={idx === 0}
            onClick={() => setIdx((i) => Math.max(0, i - 1))}
            className="cursor-pointer p-2 rounded-xl bg-white/10 text-white disabled:opacity-35"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="text-xs font-mono text-slate-300">
            {idx + 1} / {slides.length}
          </span>
          <button
            disabled={idx === slides.length - 1}
            onClick={() => setIdx((i) => Math.min(slides.length - 1, i + 1))}
            className="cursor-pointer p-2 rounded-xl bg-white/10 text-white disabled:opacity-35"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="font-semibold text-slate-900">
            Slide {idx + 1} of {slides.length}
          </span>
          <span>·</span>
          <span className="capitalize">
            {slide.layout.replace("_", " ")} layout
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFullscreen(true)}
            className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <Maximize2 className="h-3.5 w-3.5" /> Present
          </button>
          <button
            disabled={exporting}
            onClick={handleExportPptx}
            className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60 transition shadow-sm"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Export PowerPoint
          </button>
        </div>
      </div>

      {slideStage}

      {/* Filmstrip */}
      <div className="flex items-center gap-2">
        <button
          disabled={idx === 0}
          onClick={() => setIdx((i) => Math.max(0, i - 1))}
          className="cursor-pointer p-2 rounded-xl border border-slate-200 bg-white text-slate-600 disabled:opacity-35 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        <div className="flex-1 flex gap-2 overflow-x-auto py-1">
          {slides.map((s, i) => (
            <button
              key={i}
              onClick={() => setIdx(i)}
              className={`cursor-pointer shrink-0 w-36 rounded-xl border p-2.5 text-left transition ${
                i === idx
                  ? "border-blue-500 bg-blue-50/70 shadow-sm"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="text-[11px] font-mono text-slate-400">
                Slide {i + 1}
              </div>
              <div className="text-xs font-medium text-slate-800 truncate mt-0.5">
                {s.title}
              </div>
            </button>
          ))}
        </div>

        <button
          disabled={idx === slides.length - 1}
          onClick={() => setIdx((i) => Math.min(slides.length - 1, i + 1))}
          className="cursor-pointer p-2 rounded-xl border border-slate-200 bg-white text-slate-600 disabled:opacity-35 hover:bg-slate-50"
        >
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Speaker Notes */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-2 sheet-card rounded-xl p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1.5">
            <Mic className="h-3.5 w-3.5 text-blue-600" /> Speaker notes
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {slide.speakerNotes || "No speaker notes for this slide."}
          </p>
        </div>
        <div className="sheet-card rounded-xl p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1.5">
            <Lightbulb className="h-3.5 w-3.5 text-amber-600" /> Visual idea
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            {slide.visualHint ||
              "Pair with a clean diagram or equation highlight."}
          </p>
        </div>
      </div>
    </div>
  );
}
