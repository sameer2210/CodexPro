import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect } from "react";
import { MOTION_EASE } from "../../lib/motion";

/**
 * Reusable Loopsii-inspired Modal with full-viewport frosted backdrop blur,
 * Escape-key & outside-click dismissal, body scroll locking, and smooth
 * scale/opacity transitions.
 */
const Modal = ({
  isOpen,
  onClose,
  title,
  subtitle,
  ariaLabel,
  maxWidthClass = "max-w-lg",
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return undefined;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel || title || "Dialog"}
        >
          {/* Frosted-blur & dimmed backdrop matching Loopsii's modal overlay */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: MOTION_EASE.primary }}
            onClick={() => onClose?.()}
            className="fixed inset-0 bg-black/25 backdrop-blur-[12px]"
            aria-hidden="true"
          />

          {/* Centered Surface Dialog */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: MOTION_EASE.snappy }}
            className={`relative z-10 w-full ${maxWidthClass} rounded-[16px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)] shadow-[0_12px_40px_rgba(0,0,0,0.14)] p-6 max-h-[90vh] overflow-y-auto`}
          >
            {(title || onClose) && (
              <div className="flex items-start justify-between gap-4 mb-5">
                <div>
                  {title && (
                    <h3 className="text-lg font-semibold tracking-[-0.02em]">
                      {title}
                    </h3>
                  )}
                  {subtitle && (
                    <p className="text-xs text-[var(--cx-text-secondary)] mt-0.5">
                      {subtitle}
                    </p>
                  )}
                </div>
                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close dialog"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--cx-text-muted)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-hover-bg)] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export { Modal };
export default Modal;
