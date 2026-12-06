"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";

export const SPRING_SNAPPY = {
  type: "spring" as const,
  stiffness: 440,
  damping: 34,
  mass: 0.7,
};

export const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function ModalShell({
  open,
  onClose,
  maxWidthClass = "max-w-lg",
  children,
}: ModalShellProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-sm p-3 sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={SPRING_SNAPPY}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${maxWidthClass} sheet-elevated rounded-2xl overflow-hidden text-slate-900`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function EqualizerBars({ active }: { active: boolean }) {
  const bars = [0.4, 0.85, 0.55, 1, 0.65];
  return (
    <div className="flex items-end gap-[3px] h-4">
      {bars.map((peak, i) => (
        <motion.span
          key={i}
          className="w-[3px] rounded-full bg-blue-600"
          animate={
            active
              ? { height: ["24%", `${Math.round(peak * 100)}%`, "32%"] }
              : { height: "24%" }
          }
          transition={
            active
              ? {
                  duration: 0.62 + i * 0.1,
                  repeat: Infinity,
                  repeatType: "reverse",
                  ease: "easeInOut",
                }
              : { duration: 0.2 }
          }
        />
      ))}
    </div>
  );
}

export function TypingPulse() {
  return (
    <div className="flex items-center gap-1.5">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-2 w-2 rounded-full bg-blue-600"
          animate={{ opacity: [0.25, 1, 0.25], y: [0, -3, 0] }}
          transition={{
            duration: 0.85,
            repeat: Infinity,
            delay: i * 0.15,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}
