"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Lightbulb,
  RotateCw,
  Shuffle,
} from "lucide-react";
import type { FlashcardItem, FlashcardsData } from "@/lib/types";
import { SPRING_SNAPPY } from "../ui/MotionPrimitives";

interface FlashcardsViewerProps {
  data: FlashcardsData;
}

type MasteryLevel = "again" | "good" | "mastered";

export function FlashcardsViewer({ data }: FlashcardsViewerProps) {
  const initialCards = Array.isArray(data?.cards) ? data.cards : [];
  const [cards, setCards] = useState<FlashcardItem[]>(initialCards);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [mastery, setMastery] = useState<Record<string, MasteryLevel>>({});

  const goNext = useCallback(() => {
    setFlipped(false);
    setShowHint(false);
    setDirection(1);
    setIndex((i) => (i + 1) % Math.max(cards.length, 1));
  }, [cards.length]);

  const goPrev = useCallback(() => {
    setFlipped(false);
    setShowHint(false);
    setDirection(-1);
    setIndex(
      (i) => (i - 1 + Math.max(cards.length, 1)) % Math.max(cards.length, 1)
    );
  }, [cards.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.code === "ArrowRight") {
        goNext();
      } else if (e.code === "ArrowLeft") {
        goPrev();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev]);

  if (cards.length === 0) {
    return (
      <div className="p-10 text-center text-sm text-slate-500">
        No flashcards available in this deck.
      </div>
    );
  }

  const card = cards[index];
  const masteredCount = Object.values(mastery).filter(
    (m) => m === "mastered"
  ).length;

  const handleShuffle = () => {
    const shuffled = [...cards].sort(() => Math.random() - 0.5);
    setCards(shuffled);
    setIndex(0);
    setFlipped(false);
    setShowHint(false);
  };

  const handleRate = (level: MasteryLevel) => {
    setMastery((prev) => ({ ...prev, [card.id]: level }));
    setTimeout(() => goNext(), 170);
  };

  return (
    <div className="max-w-2xl mx-auto py-2 px-1 space-y-5">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2.5">
          <span className="font-semibold text-slate-900">
            Card {index + 1} of {cards.length}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-violet-50 border border-violet-200 text-violet-700 font-medium text-[11px]">
            {card.topic || "Concept"}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-emerald-700 font-semibold text-xs">
            {masteredCount}/{cards.length} mastered
          </span>
          <button
            onClick={handleShuffle}
            className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium transition"
          >
            <Shuffle className="h-3.5 w-3.5" /> Shuffle
          </button>
        </div>
      </div>

      {/* Mastery Bar */}
      <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
        <motion.div
          className="h-full bg-emerald-500 rounded-full"
          animate={{ width: `${(masteredCount / cards.length) * 100}%` }}
          transition={SPRING_SNAPPY}
        />
      </div>

      {/* Tactile Index Card with Spring 3D Flip */}
      <AnimatePresence mode="wait" custom={direction}>
        <motion.div
          key={card.id}
          initial={{ opacity: 0, x: direction * 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: direction * -24 }}
          transition={SPRING_SNAPPY}
          onClick={() => setFlipped((f) => !f)}
          className="perspective-1200 cursor-pointer select-none h-[320px]"
        >
          <motion.div
            animate={{ rotateY: flipped ? 180 : 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            className="relative w-full h-full preserve-3d"
          >
            {/* Front */}
            <div className="absolute inset-0 backface-hidden sheet-elevated rounded-2xl p-8 flex flex-col justify-between bg-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-blue-600">
                  Question
                </span>
                {mastery[card.id] && (
                  <span
                    className={`text-[11px] font-medium capitalize px-2.5 py-0.5 rounded-full ${
                      mastery[card.id] === "mastered"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : mastery[card.id] === "good"
                          ? "bg-blue-50 text-blue-700 border border-blue-200"
                          : "bg-amber-50 text-amber-800 border border-amber-200"
                    }`}
                  >
                    {mastery[card.id]}
                  </span>
                )}
              </div>

              <div className="text-center px-3">
                <p className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-slate-900 leading-snug">
                  {card.front}
                </p>
                <AnimatePresence>
                  {showHint && card.hint && (
                    <motion.p
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="mt-4 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2 inline-block"
                    >
                      Hint: {card.hint}
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400">
                {card.hint ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowHint((h) => !h);
                    }}
                    className="cursor-pointer inline-flex items-center gap-1 text-amber-700 hover:text-amber-800 font-medium transition"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    {showHint ? "Hide hint" : "Show hint"}
                  </button>
                ) : (
                  <span />
                )}
                <span className="inline-flex items-center gap-1.5">
                  <RotateCw className="h-3.5 w-3.5" /> Click or Space to flip
                </span>
              </div>
            </div>

            {/* Back */}
            <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl border-2 border-blue-200 bg-gradient-to-b from-blue-50/60 to-white shadow-xl p-8 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-700">
                  Answer
                </span>
                {card.sourceTitle && (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500 truncate max-w-[260px]">
                    <BookOpen className="h-3.5 w-3.5 shrink-0 text-blue-600" />{" "}
                    {card.sourceTitle}
                  </span>
                )}
              </div>

              <div className="text-center px-3 overflow-y-auto">
                <p className="text-base md:text-lg text-slate-800 leading-relaxed font-medium">
                  {card.back}
                </p>
              </div>

              <div className="text-center text-xs text-slate-400">
                Rate how well you remembered below
              </div>
            </div>
          </motion.div>
        </motion.div>
      </AnimatePresence>

      {/* Recall Rating */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          onClick={() => handleRate("again")}
          className="cursor-pointer py-2.5 rounded-xl border border-slate-200 bg-white hover:border-amber-300 hover:bg-amber-50 text-slate-700 hover:text-amber-900 text-xs font-semibold transition"
        >
          Review again
        </button>
        <button
          onClick={() => handleRate("good")}
          className="cursor-pointer py-2.5 rounded-xl border border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50 text-slate-700 hover:text-blue-800 text-xs font-semibold transition"
        >
          Good
        </button>
        <button
          onClick={() => handleRate("mastered")}
          className="cursor-pointer py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition inline-flex items-center justify-center gap-1"
        >
          <Check className="h-3.5 w-3.5" /> Mastered
        </button>
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between pt-1">
        <button
          onClick={goPrev}
          className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Previous
        </button>
        <span className="text-xs text-slate-400">Use ← / → keys to navigate</span>
        <button
          onClick={goNext}
          className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
        >
          Next <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
