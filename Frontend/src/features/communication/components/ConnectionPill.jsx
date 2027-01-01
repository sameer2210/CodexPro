import React from "react";

const STATUS_MAP = {
  connected: {
    dot: "bg-[var(--cx-status-success)]",
    label: "Connected",
  },
  synced: {
    dot: "bg-[var(--cx-status-success)]",
    label: "Synced",
  },
  connecting: {
    dot: "bg-[var(--cx-status-warning)]",
    label: "Connecting…",
  },
  reconnecting: {
    dot: "bg-[var(--cx-status-warning)]",
    label: "Reconnecting…",
  },
  error: {
    dot: "bg-[var(--cx-status-error)]",
    label: "Connection error",
  },
  disconnected: {
    dot: "bg-[var(--cx-text-muted)]",
    label: "Offline",
  },
};

export default function ConnectionPill({ status = "disconnected", label, className = "" }) {
  const meta = STATUS_MAP[status] || STATUS_MAP.disconnected;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)] text-[11px] font-medium text-[var(--cx-text-secondary)] ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />
      <span>{label || meta.label}</span>
    </span>
  );
}
