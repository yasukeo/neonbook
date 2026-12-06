"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  RotateCcw,
  X,
} from "lucide-react";
import type { QuizData } from "@/lib/types";
import { SPRING_SNAPPY } from "../ui/MotionPrimitives";

interface QuizViewerProps {
  data: QuizData;
}

export function QuizViewer({ data }: QuizViewerProps) {
  const questions = Array.isArray(data?.questions) ? data.questions : [];
  const [currentIdx, setCurrentIdx] = useState(0);
  const [direction, setDirection] = useState(1);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [showSummary, setShowSummary] = useState(false);

  const q = questions[currentIdx];
  const options =
    q?.options && q.options.length > 0
      ? q.options
      : q?.type === "true_false"
        ? ["True", "False"]
        : q
          ? [q.correctAnswer]
          : [];

  const selected = q ? answers[q.id] : undefined;
  const isAnswered = selected !== undefined;

  const handleSelect = useCallback(
    (option: string) => {
      if (!q || isAnswered) return;
      setAnswers((prev) => ({ ...prev, [q.id]: option }));
    },
    [q, isAnswered]
  );

  const goNext = useCallback(() => {
    if (currentIdx < questions.length - 1) {
      setDirection(1);
      setCurrentIdx((i) => i + 1);
    } else {
      setShowSummary(true);
    }
  }, [currentIdx, questions.length]);

  const goPrev = useCallback(() => {
    if (currentIdx > 0) {
      setDirection(-1);
      setCurrentIdx((i) => i - 1);
    }
  }, [currentIdx]);

  useEffect(() => {
    if (showSummary || !q) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= options.length && !isAnswered) {
        handleSelect(options[num - 1]);
      } else if (e.key === "ArrowRight" || (e.key === "Enter" && isAnswered)) {
        goNext();
      } else if (e.key === "ArrowLeft") {
        goPrev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showSummary, q, options, isAnswered, handleSelect, goNext, goPrev]);

  if (questions.length === 0) {
    return (
      <div className="p-10 text-center text-sm text-slate-500">
        No quiz questions available.
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;
  const correctCount = questions.filter(
    (item) =>
      answers[item.id] &&
      answers[item.id].trim().toLowerCase() ===
        item.correctAnswer.trim().toLowerCase()
  ).length;

  const handleReset = () => {
    setAnswers({});
    setCurrentIdx(0);
    setDirection(1);
    setShowSummary(false);
  };

  if (showSummary) {
    const pct = Math.round((correctCount / questions.length) * 100);
    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (pct / 100) * circumference;

    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-2xl mx-auto py-4 px-2"
      >
        <div className="sheet-card rounded-2xl p-8 text-center">
          <div className="relative mx-auto w-32 h-32 mb-5">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="8"
              />
              <motion.circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke={pct >= 70 ? "#059669" : "#2563eb"}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset: dashOffset }}
                transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-3xl font-bold text-slate-900 tabular-nums">
                {pct}%
              </span>
              <span className="text-xs font-mono text-slate-500">
                {correctCount}/{questions.length}
              </span>
            </div>
          </div>

          <h3 className="font-display text-2xl font-bold text-slate-900">
            Quiz complete
          </h3>
          <p className="text-sm text-slate-500 mt-1">{data.title}</p>

          <div className="space-y-2 text-left mt-7 mb-7">
            {questions.map((item, idx) => {
              const userAns = answers[item.id];
              const ok =
                userAns?.trim().toLowerCase() ===
                item.correctAnswer.trim().toLowerCase();
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setCurrentIdx(idx);
                    setShowSummary(false);
                  }}
                  className="cursor-pointer w-full flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 hover:border-blue-300 hover:bg-blue-50/40 transition text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 ${
                        ok
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                    </span>
                    <span className="text-xs font-medium text-slate-800 truncate">
                      {idx + 1}. {item.question}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-blue-600 shrink-0">
                    Review
                  </span>
                </button>
              );
            })}
          </div>

          <button
            onClick={handleReset}
            className="cursor-pointer inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 transition shadow-sm"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Retake quiz
          </button>
        </div>
      </motion.div>
    );
  }

  const isCorrect =
    isAnswered &&
    selected.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();

  return (
    <div className="max-w-2xl mx-auto py-2 px-1 space-y-5">
      {/* Top Bar */}
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2.5">
          <span className="font-semibold text-slate-900">
            Question {currentIdx + 1} of {questions.length}
          </span>
          <span
            className={`capitalize text-[11px] font-medium px-2.5 py-0.5 rounded-full ${
              q.difficulty === "hard"
                ? "bg-rose-50 text-rose-700 border border-rose-200"
                : q.difficulty === "easy"
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-blue-50 text-blue-700 border border-blue-200"
            }`}
          >
            {q.difficulty || "medium"}
          </span>
        </div>
        <div className="flex items-center gap-3 text-slate-500">
          <span className="font-medium text-slate-700">
            Score: {correctCount}/{answeredCount}
          </span>
          <button
            onClick={handleReset}
            className="cursor-pointer text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 transition"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* Segmented Progress */}
      <div className="flex gap-1.5">
        {questions.map((item, idx) => {
          const ans = answers[item.id];
          const ok =
            ans?.trim().toLowerCase() === item.correctAnswer.trim().toLowerCase();
          return (
            <button
              key={item.id}
              onClick={() => setCurrentIdx(idx)}
              className={`cursor-pointer h-1.5 flex-1 rounded-full transition-all duration-300 ${
                ans
                  ? ok
                    ? "bg-emerald-500"
                    : "bg-rose-500"
                  : idx === currentIdx
                    ? "bg-blue-600"
                    : "bg-slate-200"
              }`}
              title={`Question ${idx + 1}`}
            />
          );
        })}
      </div>

      {/* Question Card */}
      <AnimatePresence mode="wait" custom={direction}>
        <motion.div
          key={q.id}
          initial={{ opacity: 0, x: direction * 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: direction * -18 }}
          transition={SPRING_SNAPPY}
          className="sheet-card rounded-2xl p-6 md:p-7 space-y-5"
        >
          <h3 className="font-display text-lg md:text-xl font-semibold text-slate-900 leading-snug">
            {q.question}
          </h3>

          <div className="space-y-2.5">
            {options.map((opt, i) => {
              const isThisSelected = selected === opt;
              const isThisCorrect =
                opt.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();

              let style =
                "border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/50 text-slate-800";
              if (isAnswered) {
                if (isThisCorrect) {
                  style =
                    "border-emerald-400 bg-emerald-50 text-emerald-950 font-medium";
                } else if (isThisSelected && !isThisCorrect) {
                  style = "border-rose-400 bg-rose-50 text-rose-950";
                } else {
                  style = "border-slate-200/70 bg-slate-50/60 text-slate-400";
                }
              }

              return (
                <motion.button
                  key={i}
                  whileTap={!isAnswered ? { scale: 0.99 } : undefined}
                  disabled={isAnswered}
                  onClick={() => handleSelect(opt)}
                  className={`cursor-pointer disabled:cursor-default w-full flex items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left text-sm transition ${style}`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`h-6 w-6 rounded-lg border flex items-center justify-center text-xs font-mono shrink-0 ${
                        isAnswered && isThisCorrect
                          ? "bg-emerald-600 border-emerald-600 text-white"
                          : isAnswered && isThisSelected && !isThisCorrect
                            ? "bg-rose-600 border-rose-600 text-white"
                            : "bg-slate-50 border-slate-200 text-slate-500"
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className="leading-snug">{opt}</span>
                  </div>
                  {isAnswered && isThisCorrect && (
                    <Check className="h-4.5 w-4.5 text-emerald-600 shrink-0" />
                  )}
                  {isAnswered && isThisSelected && !isThisCorrect && (
                    <X className="h-4.5 w-4.5 text-rose-600 shrink-0" />
                  )}
                </motion.button>
              );
            })}
          </div>

          <AnimatePresence>
            {isAnswered && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div
                  className={`rounded-xl border p-4 text-xs space-y-2 ${
                    isCorrect
                      ? "border-emerald-200 bg-emerald-50/80"
                      : "border-rose-200 bg-rose-50/80"
                  }`}
                >
                  <div
                    className={`font-semibold text-sm ${
                      isCorrect ? "text-emerald-800" : "text-rose-800"
                    }`}
                  >
                    {isCorrect
                      ? "Correct!"
                      : `Correct answer: ${q.correctAnswer}`}
                  </div>
                  <p className="text-slate-700 leading-relaxed text-[13px]">
                    {q.explanation}
                  </p>
                  {q.sourceTitle && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 pt-0.5">
                      <BookOpen className="h-3.5 w-3.5" />
                      {q.sourceTitle}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </AnimatePresence>

      {/* Footer Nav */}
      <div className="flex items-center justify-between pt-1">
        <button
          disabled={currentIdx === 0}
          onClick={goPrev}
          className="cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Previous
        </button>

        <span className="hidden sm:inline text-xs text-slate-400">
          Press 1–{options.length} to answer · Enter for next
        </span>

        <button
          onClick={goNext}
          className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition shadow-sm"
        >
          {currentIdx < questions.length - 1 ? (
            <>
              Next question <ArrowRight className="h-3.5 w-3.5" />
            </>
          ) : (
            "Finish quiz"
          )}
        </button>
      </div>
    </div>
  );
}
