import { AlertCircle, Inbox, RefreshCw } from "lucide-react";

const DIFFICULTY_META = {
  easy: {
    label: "Basic",
    cls: "bg-[#22C55E]/15 text-[#16A34A] dark:text-[#22C55E] border-[#22C55E]/30",
  },
  medium: {
    label: "Core",
    cls: "bg-[#F59E0B]/15 text-[#D97706] dark:text-[#F59E0B] border-[#F59E0B]/30",
  },
  hard: {
    label: "Pro",
    cls: "bg-[#EF4444]/15 text-[#DC2626] dark:text-[#EF4444] border-[#EF4444]/30",
  },
};

export const DifficultyBadge = ({ difficulty, className = "" }) => {
  const key = String(difficulty || "easy").toLowerCase();
  const meta = DIFFICULTY_META[key] || {
    label: difficulty || "Basic",
    cls: "bg-[var(--cx-bg-muted)] text-[var(--cx-text-secondary)] border-[var(--cx-border-subtle)]",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${meta.cls} ${className}`}
    >
      {meta.label}
    </span>
  );
};

export const StudyCard = ({ children, className = "", ...props }) => (
  <div
    className={`rounded-[15px] bg-[var(--study-bg-card)] border border-[var(--study-border-subtle)] shadow-[var(--cx-shadow-card)] ${className}`}
    {...props}
  >
    {children}
  </div>
);

export const StudyEmptyState = ({
  title = "Nothing here yet",
  description = "",
  action = null,
}) => (
  <div className="rounded-[15px] bg-[var(--study-bg-card)] border border-[var(--study-border-subtle)] p-8 text-center space-y-2">
    <div className="w-10 h-10 rounded-full bg-[var(--study-bg-elevated)] border border-[var(--study-border-subtle)] flex items-center justify-center mx-auto text-[var(--study-text-muted)]">
      <Inbox className="w-5 h-5" />
    </div>
    <p className="text-sm font-medium text-[var(--study-text-primary)]">{title}</p>
    {description && (
      <p className="text-xs text-[var(--study-text-muted)]">{description}</p>
    )}
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export const StudyErrorState = ({
  message = "Failed to load data",
  onRetry = null,
}) => (
  <div
    role="alert"
    className="rounded-[15px] border border-[#EF4444]/30 bg-[#EF4444]/10 p-4 flex items-center justify-between gap-3 text-xs text-[var(--cx-status-error)]"
  >
    <div className="flex items-center gap-2 min-w-0">
      <AlertCircle className="w-4 h-4 flex-shrink-0" />
      <span className="truncate">{message}</span>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="px-3 py-1 rounded-full bg-[#EF4444]/15 hover:bg-[#EF4444]/25 font-semibold inline-flex items-center gap-1.5 flex-shrink-0 cursor-pointer"
      >
        <RefreshCw className="w-3 h-3" />
        Retry
      </button>
    )}
  </div>
);
