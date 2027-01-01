import {
  BellIcon,
  CheckIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { motion } from "framer-motion";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useNotifications } from "../../context/NotificationContext";
import { fadeUpVariant } from "../../lib/motion";
import AppShell from "../layout/AppShell";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";

const Notification = () => {
  const navigate = useNavigate();
  const {
    notifications,
    unreadCount,
    loading,
    error,
    hasMore,
    refresh,
    loadMore,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    respondToNotification,
  } = useNotifications();

  const [filter, setFilter] = useState("all"); // "all" | "unread"
  const [busyId, setBusyId] = useState(null);

  const visibleNotifications = useMemo(() => {
    if (filter === "unread") {
      return notifications.filter((n) => !n.read);
    }
    return notifications;
  }, [notifications, filter]);

  return (
    <AppShell
      eyebrow="Notifications"
      title="Updates Center"
      subtitle="Stay on top of invitations, friend requests, chat messages, and workspace activity."
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={markAllAsRead}
            disabled={unreadCount === 0}
          >
            Mark all as read
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/dashboard")}
          >
            Back to Dashboard
          </Button>
        </div>
      }
    >
      <motion.div
        variants={fadeUpVariant}
        initial="hidden"
        animate="visible"
        className="space-y-4"
      >
        {/* Filter Tabs */}
        <div className="flex items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Notification filter"
            className="inline-flex items-center p-1 rounded-full bg-[var(--cx-bg-muted)] border border-[var(--cx-border-subtle)]"
          >
            {[
              { key: "all", label: `All (${notifications.length})` },
              { key: "unread", label: `Unread (${unreadCount})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={filter === tab.key}
                onClick={() => setFilter(tab.key)}
                className={`px-3.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  filter === tab.key
                    ? "bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)] shadow-[var(--cx-shadow-xs)]"
                    : "text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[15px] border border-[#EF4444]/30 bg-[#EF4444]/10 p-4 flex items-center justify-between gap-4"
          >
            <p className="text-xs text-[var(--cx-status-error)]">{error}</p>
            <button
              type="button"
              onClick={refresh}
              className="px-3 py-1.5 rounded-full bg-[#EF4444]/15 text-[var(--cx-status-error)] text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {loading && notifications.length === 0 ? (
          <Card className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-16 rounded-[12px] bg-[var(--cx-bg-muted)] animate-pulse"
              />
            ))}
          </Card>
        ) : visibleNotifications.length === 0 ? (
          <Card className="p-10 min-h-[320px] flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-full bg-[var(--cx-accent-sky)] text-black flex items-center justify-center mb-5">
              <BellIcon className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-medium tracking-tight mb-1.5">
              No notifications yet
            </h2>
            <p className="text-xs sm:text-sm text-[var(--cx-text-secondary)] max-w-md">
              When there is new project, invitation, or workspace activity, it will appear here.
            </p>
          </Card>
        ) : (
          <Card className="p-3 sm:p-4 divide-y divide-[var(--cx-border-subtle)]">
            {visibleNotifications.map((item) => {
              const itemId = item._id || item.id;
              const isActionable =
                item.actionStatus === "pending" &&
                (item.entityType === "friendship" ||
                  item.entityType === "collab_invitation");

              return (
                <div
                  key={itemId}
                  className={`py-3.5 px-3 rounded-[12px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    item.read
                      ? "bg-transparent"
                      : "bg-[var(--cx-bg-elevated)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!item.read) markAsRead(itemId);
                      if (item.route && item.route !== "/notifications") {
                        navigate(item.route);
                      }
                    }}
                    className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${
                        item.read
                          ? "bg-transparent border border-[var(--cx-border-default)]"
                          : "bg-[var(--cx-accent-coral)]"
                      }`}
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-[var(--cx-text-primary)]">
                          {item.title}
                        </span>
                        <Badge tone="subtle">{item.type?.replace(/_/g, " ")}</Badge>
                        {item.actionStatus && item.actionStatus !== "none" && (
                          <Badge
                            tone={
                              item.actionStatus === "accepted"
                                ? "lime"
                                : item.actionStatus === "rejected"
                                  ? "coral"
                                  : "sky"
                            }
                          >
                            {item.actionStatus}
                          </Badge>
                        )}
                      </div>
                      {item.message && (
                        <p className="text-xs text-[var(--cx-text-secondary)]">
                          {item.message}
                        </p>
                      )}
                      <span className="text-[11px] font-mono text-[var(--cx-text-muted)] block">
                        {item.actorName} ·{" "}
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleString()
                          : ""}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {isActionable && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === itemId}
                          onClick={async () => {
                            setBusyId(itemId);
                            await respondToNotification(item, true);
                            setBusyId(null);
                          }}
                          className="px-3 py-1.5 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] text-xs font-medium disabled:opacity-50 cursor-pointer"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={busyId === itemId}
                          onClick={async () => {
                            setBusyId(itemId);
                            await respondToNotification(item, false);
                            setBusyId(null);
                          }}
                          className="px-3 py-1.5 rounded-full border border-[var(--cx-border-default)] text-[var(--cx-text-secondary)] text-xs font-medium disabled:opacity-50 cursor-pointer"
                        >
                          Decline
                        </button>
                      </>
                    )}

                    {!item.read && (
                      <button
                        type="button"
                        aria-label="Mark as read"
                        onClick={() => markAsRead(itemId)}
                        className="p-2 rounded-[8px] border border-[var(--cx-border-subtle)] text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-nav-hover)] cursor-pointer"
                      >
                        <CheckIcon className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      aria-label="Delete notification"
                      onClick={() => deleteNotification(itemId)}
                      className="p-2 rounded-[8px] border border-[var(--cx-border-subtle)] text-[var(--cx-text-muted)] hover:text-[var(--cx-status-error)] hover:bg-red-500/10 cursor-pointer"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}

            {hasMore && (
              <div className="pt-4 flex justify-center">
                <Button variant="outline" size="sm" onClick={loadMore}>
                  Load more
                </Button>
              </div>
            )}
          </Card>
        )}
      </motion.div>
    </AppShell>
  );
};

export default Notification;
