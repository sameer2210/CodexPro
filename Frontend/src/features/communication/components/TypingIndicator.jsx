import { motion, useReducedMotion } from "framer-motion";
import React from "react";

export default function TypingIndicator({ names = [], className = "" }) {
  const prefersReducedMotion = useReducedMotion();
  if (!names || names.length === 0) return null;

  const text =
    names.length === 1
      ? `${names[0]} is typing…`
      : `${names.slice(0, 2).join(", ")}${names.length > 2 ? ` +${names.length - 2}` : ""} typing…`;

  return (
    <div
      className={`inline-flex items-center gap-2 text-xs text-[var(--cx-text-muted)] ${className}`}
      aria-live="polite"
    >
      {!prefersReducedMotion && (
        <span className="inline-flex items-center gap-1" aria-hidden="true">
          {[0, 0.15, 0.3].map((delay) => (
            <motion.span
              key={delay}
              animate={{ y: [0, -3, 0] }}
              transition={{ repeat: Infinity, duration: 0.75, delay }}
              className="w-1.5 h-1.5 rounded-full bg-[var(--cx-text-muted)]"
            />
          ))}
        </span>
      )}
      <span>{text}</span>
    </div>
  );
}
