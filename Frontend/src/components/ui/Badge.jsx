import React from "react";

const TONE_MAP = {
  outline:
    "border border-[var(--cx-border-strong)] text-[var(--cx-text-primary)] bg-transparent",
  subtle:
    "border border-[var(--cx-border-subtle)] text-[var(--cx-text-secondary)] bg-[var(--cx-bg-surface)]",
  sky: "bg-[var(--cx-accent-sky)] text-black border border-black/10",
  lime: "bg-[var(--cx-accent-lime)] text-black border border-black/10",
  coral: "bg-[var(--cx-accent-coral)] text-black border border-black/10",
  amber: "bg-[var(--cx-accent-amber)] text-black border border-black/10",
  sage: "bg-[var(--cx-accent-sage)] text-black border border-black/10",
};

const Badge = ({ children, tone = "outline", className = "" }) => (
  <span
    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-medium tracking-tight ${TONE_MAP[tone] || TONE_MAP.outline} ${className}`}
  >
    {children}
  </span>
);

export { Badge };
export default Badge;
