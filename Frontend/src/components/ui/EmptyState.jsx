import React from "react";
import { Inbox } from "lucide-react";

const EmptyState = ({
  icon: Icon = Inbox,
  title = "Nothing here yet",
  description = "",
  action = null,
  className = "",
}) => (
  <div
    className={`rounded-[16px] border border-dashed border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] p-8 text-center flex flex-col items-center justify-center gap-2 ${className}`}
  >
    <div className="w-11 h-11 rounded-full bg-[var(--cx-accent-sky-soft)] text-black flex items-center justify-center mb-1">
      <Icon className="w-5 h-5" />
    </div>
    <p className="text-sm font-medium text-[var(--cx-text-primary)]">{title}</p>
    {description && (
      <p className="text-xs text-[var(--cx-text-secondary)] max-w-sm">
        {description}
      </p>
    )}
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export { EmptyState };
export default EmptyState;
