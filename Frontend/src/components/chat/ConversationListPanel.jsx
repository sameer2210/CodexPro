import React from "react";
import { Plus, Search, Users } from "lucide-react";
import ConnectionPill from "../../features/communication/components/ConnectionPill";

const formatShortTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
};

const getInitials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "?";

export default function ConversationListPanel({
  conversations,
  selectedId,
  onSelect,
  searchQuery,
  onSearchChange,
  activeFilter,
  onFilterChange,
  onOpenNewChat,
  loading,
  error,
  onRetryLoad,
  connectionStatus,
  actor,
}) {
  const filters = [
    { id: "all", label: "All" },
    { id: "unread", label: "Unread" },
    { id: "groups", label: "Groups" },
  ];

  const canCreateChat =
    actor?.actorType !== "team" || Boolean(actor?.isAdmin);

  return (
    <aside
      aria-label="Conversation list"
      className="flex flex-col h-full w-full md:w-[320px] lg:w-[340px] shrink-0 bg-[var(--cx-bg-elevated)] border-r border-[var(--cx-border-subtle)]"
    >
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-[var(--cx-border-subtle)] flex items-center justify-between gap-2">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[var(--cx-text-primary)] tracking-tight leading-none">
            Chats
          </h1>
          <ConnectionPill status={connectionStatus || "disconnected"} />
        </div>

        {canCreateChat && (
          <button
            type="button"
            onClick={onOpenNewChat}
            aria-label="New chat or group"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--cx-accent-lime)] hover:brightness-95 text-[#0E0E10] text-xs font-semibold transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New</span>
          </button>
        )}
      </div>

      {/* Search & Filter Chips */}
      <div className="p-3 space-y-2.5 border-b border-[var(--cx-border-subtle)]">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--cx-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search conversations..."
            aria-label="Search conversations"
            className="w-full h-9 pl-9 pr-3 rounded-[8px] bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-default)] text-sm text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:border-[var(--cx-border-strong)]"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {filters.map((f) => {
            const active = activeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onFilterChange(f.id)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]"
                    : "bg-transparent text-[var(--cx-text-secondary)] border border-[var(--cx-border-subtle)] hover:bg-[var(--cx-hover-bg)] hover:text-[var(--cx-text-primary)]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* List */}
      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[var(--cx-border-subtle)]">
        {error && (
          <div
            role="alert"
            className="m-3 p-3 rounded-[10px] bg-red-500/10 border border-red-500/30 text-xs text-[var(--cx-status-error)] flex items-center justify-between gap-2"
          >
            <span>{error}</span>
            {onRetryLoad && (
              <button
                type="button"
                onClick={onRetryLoad}
                className="px-2 py-1 rounded bg-red-500/15 hover:bg-red-500/25 font-medium cursor-pointer shrink-0"
              >
                Retry
              </button>
            )}
          </div>
        )}
        {loading ? (
          <div className="p-4 space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-14 rounded-[10px] bg-[var(--cx-bg-muted)] animate-pulse"
              />
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <div className="p-6 text-center text-sm text-[var(--cx-text-muted)]">
            No conversations found.
          </div>
        ) : (
          conversations.map((conv) => {
            const selected = conv._id === selectedId;
            const isOnline = conv.type === "direct" && conv.peer?.online;
            return (
              <button
                key={conv._id}
                type="button"
                onClick={() => onSelect(conv._id)}
                className={`w-full px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                  selected
                    ? "bg-[var(--cx-bg-nav-active)]"
                    : "hover:bg-[var(--cx-hover-bg)]"
                }`}
              >
                <div className="relative shrink-0">
                  <div className="w-10 h-10 rounded-full bg-[var(--cx-accent-sky-soft)] border border-[var(--cx-border-subtle)] flex items-center justify-center text-xs font-semibold text-[var(--cx-text-primary)] overflow-hidden">
                    {conv.type === "group" ? (
                      <Users className="w-4 h-4" />
                    ) : conv.peer?.profileImage ? (
                      <img
                        src={conv.peer.profileImage}
                        alt={conv.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      getInitials(conv.name)
                    )}
                  </div>
                  {isOnline && (
                    <span
                      title="Online"
                      className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[var(--cx-status-success)] ring-2 ring-[var(--cx-bg-canvas)]"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[var(--cx-text-primary)] truncate">
                      {conv.name}
                    </span>
                    <span className="text-[11px] text-[var(--cx-text-muted)] shrink-0">
                      {formatShortTime(
                        conv.lastMessage?.createdAt || conv.updatedAt,
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-xs text-[var(--cx-text-secondary)] truncate">
                      {conv.hasConversation === false
                        ? "Start conversation"
                        : conv.lastMessage?.preview || "No messages yet"}
                    </p>
                    {conv.unreadCount > 0 && (
                      <span className="shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--cx-accent-lime)] text-[#0E0E10] text-[11px] font-semibold flex items-center justify-center">
                        {conv.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
