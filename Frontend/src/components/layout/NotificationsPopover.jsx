import {
  BellIcon,
  CheckIcon,
  EllipsisHorizontalIcon,
} from "@heroicons/react/24/outline";
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { MOTION_DURATION, MOTION_EASE } from "../../lib/motion";

const formatRelativeTime = (value) => {
  if (!value) return "";
  const ts = new Date(value).getTime();
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
};

const NotificationsPopover = ({
  popoverRef,
  coords,
  notifications = [],
  loading = false,
  error = null,
  onRetry,
  onMarkAllRead,
  onMarkOneRead,
  onRespond,
  onOpenFullScreen,
}) => {
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const headingActionRef = useRef(null);

  useEffect(() => {
    headingActionRef.current?.focus();
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <motion.div
      ref={popoverRef}
      role="dialog"
      aria-label="Notifications"
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.98 }}
      transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE.snappy }}
      style={{
        position: "fixed",
        left: coords.left,
        bottom: coords.bottom,
        width: coords.maxWidth,
        zIndex: 70,
      }}
      className="rounded-[16px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)] shadow-[var(--cx-shadow-float)] overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--cx-border-subtle)] flex items-center justify-between gap-2 relative">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-sm font-semibold tracking-tight text-[var(--cx-text-primary)]">
            Notifications
          </h3>
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-[var(--cx-accent-coral)] text-black font-medium">
              {unreadCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            ref={headingActionRef}
            type="button"
            disabled={unreadCount === 0}
            onClick={onMarkAllRead}
            aria-label="Mark all as read"
            className="px-2 py-1 rounded-[8px] text-[11px] font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-nav-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer inline-flex items-center gap-1"
          >
            <CheckIcon className="w-3.5 h-3.5" />
            <span>Mark all as read</span>
          </button>

          <button
            type="button"
            aria-label="Notification options"
            aria-expanded={overflowOpen}
            onClick={() => setOverflowOpen((prev) => !prev)}
            className="w-7 h-7 rounded-[8px] flex items-center justify-center text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-nav-hover)] transition-colors cursor-pointer"
          >
            <EllipsisHorizontalIcon className="w-4 h-4" />
          </button>
        </div>

        {overflowOpen && (
          <div
            role="menu"
            aria-label="Notification menu"
            className="absolute right-3 top-11 z-20 w-44 rounded-[12px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] shadow-[var(--cx-shadow-md)] p-1"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOverflowOpen(false);
                onOpenFullScreen("/settings");
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-[8px] text-xs font-medium text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-nav-hover)] cursor-pointer"
            >
              Notification preferences
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOverflowOpen(false);
                onOpenFullScreen("/notifications");
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-[8px] text-xs font-medium text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-nav-hover)] cursor-pointer"
            >
              View all notifications
            </button>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="max-h-80 overflow-y-auto p-2">
        {loading ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-12 rounded-[10px] bg-[var(--cx-bg-muted)] animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="py-8 px-4 text-center space-y-2">
            <p className="text-xs text-[var(--cx-status-error)]">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="px-3 py-1 rounded-full border border-[var(--cx-border-default)] text-xs font-medium text-[var(--cx-text-primary)] cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        ) : notifications.length === 0 ? (
          <div className="py-10 px-4 text-center flex flex-col items-center justify-center gap-2">
            <div className="w-10 h-10 rounded-full bg-[var(--cx-bg-muted)] text-[var(--cx-text-secondary)] flex items-center justify-center">
              <BellIcon className="w-5 h-5" />
            </div>
            <p className="text-xs font-medium text-[var(--cx-text-primary)]">
              No notifications yet
            </p>
            <p className="text-[11px] text-[var(--cx-text-muted)] max-w-[220px]">
              Project updates, invitations, and workspace alerts will appear here.
            </p>
          </div>
        ) : (
          <ul className="space-y-1">
            {notifications.slice(0, 10).map((item) => {
              const itemId = item._id || item.id;
              const isActionable =
                item.actionStatus === "pending" &&
                (item.entityType === "friendship" ||
                  item.entityType === "collab_invitation");
              const relativeTime =
                item.time || formatRelativeTime(item.createdAt);
              const desc = item.message || item.description;

              return (
                <li
                  key={itemId}
                  className={`rounded-[10px] transition-colors ${
                    item.read
                      ? "hover:bg-[var(--cx-bg-nav-hover)] text-[var(--cx-text-secondary)]"
                      : "bg-[var(--cx-bg-elevated)] hover:bg-[var(--cx-bg-nav-hover)] text-[var(--cx-text-primary)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!item.read) onMarkOneRead?.(itemId);
                      if (item.route) {
                        onOpenFullScreen(item.route);
                      }
                    }}
                    className="w-full text-left px-3 py-2.5 flex items-start gap-2.5 cursor-pointer"
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                        item.read
                          ? "bg-transparent border border-[var(--cx-border-default)]"
                          : "bg-[var(--cx-accent-coral)]"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium truncate">
                          {item.title}
                        </p>
                        {relativeTime && (
                          <span className="text-[10px] font-mono text-[var(--cx-text-muted)] shrink-0">
                            {relativeTime}
                          </span>
                        )}
                      </div>
                      {desc && (
                        <p className="text-[11px] text-[var(--cx-text-muted)] line-clamp-2 mt-0.5">
                          {desc}
                        </p>
                      )}
                    </div>
                  </button>

                  {isActionable && onRespond && (
                    <div className="px-3 pb-2.5 pl-7 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === itemId}
                        onClick={async () => {
                          setBusyId(itemId);
                          await onRespond(item, true);
                          setBusyId(null);
                        }}
                        className="px-2.5 py-1 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] text-[11px] font-medium disabled:opacity-50 cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={busyId === itemId}
                        onClick={async () => {
                          setBusyId(itemId);
                          await onRespond(item, false);
                          setBusyId(null);
                        }}
                        className="px-2.5 py-1 rounded-full border border-[var(--cx-border-default)] text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] text-[11px] disabled:opacity-50 cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Footer */}
      <div className="px-3 py-2 border-t border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)] flex items-center justify-end">
        <button
          type="button"
          onClick={() => onOpenFullScreen("/notifications")}
          className="text-xs font-medium text-[var(--cx-text-primary)] hover:underline underline-offset-4 cursor-pointer px-2 py-1 rounded-[6px]"
        >
          View all
        </button>
      </div>
    </motion.div>
  );
};

export default NotificationsPopover;
