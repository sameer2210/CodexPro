import { Send, Square } from "lucide-react";
import React from "react";

export default function MessageComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  isStreaming = false,
  disabled = false,
  placeholder = "Write a message…",
  leftSlot = null,
  textareaRef = null,
  inputAriaLabel = "Message input",
  className = "",
}) {
  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming && !disabled && value?.trim()) {
        onSubmit?.(e);
      }
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!isStreaming && !disabled && value?.trim()) {
          onSubmit?.(e);
        }
      }}
      className={`flex items-end gap-2 rounded-[14px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-canvas)] px-3 py-2 focus-within:border-[var(--cx-border-strong)] transition-colors ${className}`}
    >
      {leftSlot}
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        aria-label={inputAriaLabel}
        rows={1}
        disabled={disabled || isStreaming}
        className="flex-1 bg-transparent border-none outline-none resize-none text-[16px] leading-6 text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] max-h-28 disabled:opacity-60"
      />
      {isStreaming ? (
        <button
          type="button"
          onClick={onStop}
          aria-label="Stop generating"
          className="h-9 w-9 rounded-[10px] bg-[var(--cx-status-error)] text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Square className="w-4 h-4" />
        </button>
      ) : (
        <button
          type="submit"
          disabled={disabled || !value?.trim()}
          aria-label="Send message"
          className="h-9 w-9 rounded-[10px] bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer transition-opacity"
        >
          <Send className="w-4 h-4" />
        </button>
      )}
    </form>
  );
}
