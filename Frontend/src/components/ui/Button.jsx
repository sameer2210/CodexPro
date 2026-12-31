import React from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { pillButtonMotion } from "../../lib/motion";

/**
 * Shared Button primitive supporting Loopsii's dual-pill CTA ("dual"),
 * primary solid pill ("primary"), and architectural outline ("outline").
 */
const Button = ({
  isLoading = false,
  children,
  onClick,
  type = "button",
  variant = "primary",
  size = "md",
  className = "",
  ...props
}) => {
  const sizeClasses =
    size === "sm"
      ? "h-9 px-4 text-xs"
      : size === "lg"
        ? "h-12 px-7 text-sm"
        : "h-10 px-5 text-sm";

  if (variant === "dual") {
    return (
      <motion.button
        type={type}
        disabled={isLoading}
        onClick={onClick}
        {...pillButtonMotion}
        className={`group inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${className}`}
        {...props}
      >
        <span className="w-9 h-9 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] flex items-center justify-center transition-transform duration-300 group-hover:rotate-12">
          <ArrowUpRight className="w-4 h-4" />
        </span>
        <span
          className={`${sizeClasses} inline-flex items-center justify-center rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] font-medium tracking-tight transition-colors group-hover:bg-[var(--cx-cta-hover-bg)]`}
        >
          {isLoading ? "Processing..." : children || "Get started"}
        </span>
      </motion.button>
    );
  }

  const variantClasses =
    variant === "outline"
      ? "border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)] hover:border-[var(--cx-border-strong)]"
      : variant === "ghost"
        ? "bg-transparent text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-muted)]"
        : "bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] hover:bg-[var(--cx-cta-hover-bg)]";

  return (
    <motion.button
      type={type}
      disabled={isLoading}
      onClick={onClick}
      {...pillButtonMotion}
      className={`group relative inline-flex items-center justify-center rounded-full font-medium tracking-tight transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cx-border-strong)] ${sizeClasses} ${variantClasses} ${className}`}
      {...props}
    >
      <span className="inline-flex items-center">
        {isLoading ? "Processing..." : children || "Confirm Access"}
      </span>
      {!isLoading && (
        <ChevronRight
          size={16}
          className="ml-1.5 transition-transform duration-200 group-hover:translate-x-0.5"
        />
      )}
    </motion.button>
  );
};

export { Button };
export default Button;
