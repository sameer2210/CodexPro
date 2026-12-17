import { AlertCircle, Inbox, RefreshCw } from "lucide-react";

const DIFFICULTY_META = {
  easy: {
    label: "Basic",
    cls: "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30",
  },
  medium: {
    label: "Core",
    cls: "bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30",
  },
  hard: {
    label: "Pro",
    cls: "bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30",
  },
};

export const DifficultyBadge = ({ difficulty, className = "" }) => {
  const key = String(difficulty || "easy").toLowerCase();
  const meta = DIFFICULTY_META[key] || {
    label: difficulty || "Basic",
    cls: "bg-white/10 text-[#A1A1AA] border-[#232326]",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${meta.cls} ${className}`}
    >
      {meta.label}
    </span>
  );
};

export const StudyCard = ({ children, className = "", ...props }) => (
  <div
    className={`rounded-xl bg-[#141416] border border-[#232326] ${className}`}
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
  <div className="rounded-xl bg-[#141416] border border-[#232326] p-8 text-center space-y-2">
    <div className="w-10 h-10 rounded-lg bg-[#1C1C1F] border border-[#232326] flex items-center justify-center mx-auto text-[#71717A]">
      <Inbox className="w-5 h-5" />
    </div>
    <p className="text-sm font-medium text-[#F4F4F5]">{title}</p>
    {description && <p className="text-xs text-[#71717A]">{description}</p>}
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export const StudyErrorState = ({
  message = "Failed to load data",
  onRetry = null,
}) => (
  <div
    role="alert"
    className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-4 flex items-center justify-between gap-3 text-xs text-[#EF4444]"
  >
    <div className="flex items-center gap-2 min-w-0">
      <AlertCircle className="w-4 h-4 flex-shrink-0" />
      <span className="truncate">{message}</span>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="px-3 py-1 rounded-lg bg-[#EF4444]/20 hover:bg-[#EF4444]/30 font-semibold inline-flex items-center gap-1.5 flex-shrink-0 cursor-pointer"
      >
        <RefreshCw className="w-3 h-3" />
        Retry
      </button>
    )}
  </div>
);
