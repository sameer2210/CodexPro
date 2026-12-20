import React from "react";
import { Plus, Search, Users } from "lucide-react";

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
      className="flex flex-col h-full w-full md:w-[340px] lg:w-[360px] shrink-0 bg-[#0E0E10] border-r border-[#232326]"
    >
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-[#232326] flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-[#F4F4F5] tracking-tight">
            Chats
          </h1>
          <div className="flex items-center gap-1.5 text-[11px] text-[#A1A1AA]">
            <span
              className={`inline-block w-2 h-2 rounded-full ${
                connectionStatus === "connected"
                  ? "bg-emerald-500"
                  : connectionStatus === "reconnecting" ||
                      connectionStatus === "connecting"
                    ? "bg-amber-400"
                    : "bg-zinc-500"
              }`}
            />
            <span className="capitalize">{connectionStatus || "offline"}</span>
          </div>
        </div>

        {canCreateChat && (
          <button
            type="button"
            onClick={onOpenNewChat}
            aria-label="New chat or group"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New</span>
          </button>
        )}
      </div>

      {/* Search & Filter Chips */}
      <div className="p-3 space-y-2.5 border-b border-[#232326]">
        <div className="relative">
          <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search conversations..."
            aria-label="Search conversations"
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#141416] border border-[#232326] text-sm text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#2563EB]"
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
                    ? "bg-[#2563EB]/20 text-[#60A5FA] border border-[#2563EB]/40"
                    : "bg-[#141416] text-[#A1A1AA] border border-[#232326] hover:text-[#F4F4F5]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* List */}
      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#232326]/60">
        {error && (
          <div
            role="alert"
            className="m-3 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-2"
          >
            <span>{error}</span>
            {onRetryLoad && (
              <button
                type="button"
                onClick={onRetryLoad}
                className="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-medium cursor-pointer shrink-0"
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
                className="h-14 rounded-lg bg-[#141416] animate-pulse"
              />
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <div className="p-6 text-center text-sm text-[#71717A]">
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
                    ? "bg-[#1C1C1F]"
                    : "hover:bg-[#141416]"
                }`}
              >
                <div className="relative shrink-0">
                  <div className="w-10 h-10 rounded-full bg-[#2563EB]/20 border border-[#2563EB]/30 flex items-center justify-center text-xs font-semibold text-[#93C5FD] overflow-hidden">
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
                      className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-[#0E0E10]"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#F4F4F5] truncate">
                      {conv.name}
                    </span>
                    <span className="text-[11px] text-[#71717A] shrink-0">
                      {formatShortTime(
                        conv.lastMessage?.createdAt || conv.updatedAt,
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-xs text-[#A1A1AA] truncate">
                      {conv.hasConversation === false
                        ? "Start conversation"
                        : conv.lastMessage?.preview || "No messages yet"}
                    </p>
                    {conv.unreadCount > 0 && (
                      <span className="shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-[#2563EB] text-white text-[11px] font-semibold flex items-center justify-center">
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
