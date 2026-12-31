import React from "react";
import { motion } from "framer-motion";
import { cardHoverProps } from "../../lib/motion";

const TONE_MAP = {
  surface: "bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)] border border-[var(--cx-border-subtle)]",
  sky: "bg-[var(--cx-accent-sky)] text-black",
  skyMuted: "bg-[var(--cx-accent-sky-muted)] text-black",
  coral: "bg-[var(--cx-accent-coral)] text-black",
  lime: "bg-[var(--cx-accent-lime)] text-black",
  limeSoft: "bg-[var(--cx-accent-lime-soft)] text-black",
  amber: "bg-[var(--cx-accent-amber)] text-black",
  sage: "bg-[var(--cx-accent-sage)] text-black",
};

const Card = ({
  children,
  tone = "surface",
  interactive = false,
  className = "",
  ...props
}) => {
  const toneClass = TONE_MAP[tone] || TONE_MAP.surface;
  const Comp = interactive ? motion.div : "div";
  const motionProps = interactive ? cardHoverProps : {};

  return (
    <Comp
      {...motionProps}
      className={`rounded-[15px] p-5 shadow-[var(--cx-shadow-card)] transition-colors ${toneClass} ${className}`}
      {...props}
    >
      {children}
    </Comp>
  );
};

export { Card };
export default Card;
