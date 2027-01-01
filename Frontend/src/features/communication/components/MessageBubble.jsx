import { Check, CheckCheck, Clock, RotateCcw } from "lucide-react";
import React from "react";

export default function MessageBubble({
  isOwn = false,
  senderName,
  timestamp,
  status, // "sending" | "sent" | "delivered" | "read" | "failed"
  onRetry,
  children,
  className = "",
}) {
  const isFailed = status === "failed";

  return (
    <div className={`flex flex-col ${isOwn ? "items-end" : "items-start"} ${className}`}>
      {!isOwn && senderName && (
        <span className="text-[11px] font-medium text-[var(--cx-text-muted)] mb-1 px-1">
          {senderName}
        </span>
      )}

      <div
        className={`max-w-[82%] sm:max-w-[72%] px-3.5 py-2.5 rounded-[14px] text-sm leading-relaxed break-words ${
          isOwn
            ? isFailed
              ? "bg-red-500/15 border border-red-500/35 text-[var(--cx-text-primary)] rounded-br-[4px]"
              : "bg-[var(--cx-accent-lime)] text-[#0E0E10] font-medium rounded-br-[4px] border border-black/10"
            : "bg-[var(--cx-bg-elevated)] text-[var(--cx-text-primary)] border border-[var(--cx-border-subtle)] rounded-bl-[4px]"
        }`}
      >
        {children}
      </div>

      <div className="flex items-center gap-1.5 mt-1 px-1 text-[11px] text-[var(--cx-text-muted)]">
        {timestamp && <span>{timestamp}</span>}
        {isOwn && status === "sending" && <Clock className="w-3 h-3" aria-label="Sending" />}
        {isOwn && status === "sent" && <Check className="w-3 h-3" aria-label="Sent" />}
        {isOwn && status === "delivered" && (
          <CheckCheck className="w-3 h-3" aria-label="Delivered" />
        )}
        {isOwn && status === "read" && (
          <CheckCheck className="w-3 h-3 text-[var(--cx-status-success)]" aria-label="Read" />
        )}
        {isOwn && isFailed && (
          <span className="inline-flex items-center gap-1 text-[var(--cx-status-error)]">
            Failed
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-0.5 underline font-medium cursor-pointer ml-1"
              >
                <RotateCcw className="w-3 h-3" />
                Retry
              </button>
            )}
          </span>
        )}
      </div>
    </div>
  );
}
