import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Info, MessageSquare, Users } from "lucide-react";
import MessageBubble from "../../features/communication/components/MessageBubble";
import MessageComposer from "../../features/communication/components/MessageComposer";

const formatTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const formatDateLabel = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (d.toDateString() === now.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

export default function ActiveConversationPanel({
  conversation,
  actor,
  messagesState,
  typingUsers,
  onSendMessage,
  onRetryMessage,
  onLoadOlder,
  onTyping,
  onBackMobile,
  onToggleInfo,
  connectionStatus,
}) {
  const [draft, setDraft] = useState("");
  const endRef = useRef(null);
  const typingTimerRef = useRef(null);
  const isTypingRef = useRef(false);

  const items = messagesState?.items || [];

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [conversation?._id, items.length]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, []);

  if (!conversation) {
    return (
      <section className="flex-1 flex flex-col items-center justify-center bg-[var(--cx-bg-canvas)] p-8 text-center">
        <div className="w-14 h-14 rounded-[16px] bg-[var(--cx-accent-sky-soft)] border border-[var(--cx-border-subtle)] flex items-center justify-center mb-4">
          <MessageSquare className="w-6 h-6 text-[var(--cx-text-primary)]" />
        </div>
        <h2 className="text-lg font-semibold text-[var(--cx-text-primary)]">
          CodeX Messaging
        </h2>
        <p className="text-sm text-[var(--cx-text-secondary)] max-w-sm mt-1">
          Select a conversation from the left or start a new direct or group
          chat.
        </p>
      </section>
    );
  }

  const handleDraftChange = (val) => {
    setDraft(val);
    if (val.trim()) {
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        onTyping(conversation._id, true);
      }
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        isTypingRef.current = false;
        onTyping(conversation._id, false);
      }, 2000);
    } else if (isTypingRef.current) {
      isTypingRef.current = false;
      onTyping(conversation._id, false);
    }
  };

  const handleSubmit = (e) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || conversation.status === "archived") return;
    setDraft("");
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTyping(conversation._id, false);
    }
    onSendMessage(conversation._id, trimmed);
  };

  const subtitle =
    conversation.type === "direct"
      ? conversation.peer?.online
        ? "Online"
        : "Offline"
      : `${conversation.participants?.length || 0} members`;

  return (
    <section
      aria-label="Active conversation"
      className="flex-1 min-w-0 flex flex-col h-full bg-[var(--cx-bg-canvas)]"
    >
      {/* Header */}
      <header className="px-4 py-3 border-b border-[var(--cx-border-subtle)] bg-[var(--cx-bg-canvas)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBackMobile && (
            <button
              type="button"
              onClick={onBackMobile}
              aria-label="Back to conversations"
              className="md:hidden p-1.5 rounded-[8px] text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-hover-bg)] cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="w-9 h-9 rounded-full bg-[var(--cx-accent-sky-soft)] border border-[var(--cx-border-subtle)] flex items-center justify-center text-xs font-semibold text-[var(--cx-text-primary)] shrink-0">
            {conversation.type === "group" ? (
              <Users className="w-4 h-4" />
            ) : (
              (conversation.name || "?").slice(0, 2).toUpperCase()
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--cx-text-primary)] truncate">
              {conversation.name}
            </h2>
            <p className="text-xs text-[var(--cx-text-muted)] truncate">
              {typingUsers.length > 0
                ? `${typingUsers.map((t) => t.displayName).join(", ")} typing...`
                : subtitle}
            </p>
          </div>
        </div>

        {conversation.type === "group" && (
          <button
            type="button"
            onClick={onToggleInfo}
            aria-label="Group info"
            className="p-2 rounded-[8px] text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-hover-bg)] transition-colors cursor-pointer"
          >
            <Info className="w-4 h-4" />
          </button>
        )}
      </header>

      {connectionStatus &&
        connectionStatus !== "connected" && (
          <div
            role="status"
            className="px-4 py-1.5 bg-amber-500/10 border-b border-amber-500/30 text-xs text-[var(--cx-status-warning)] flex items-center justify-between"
          >
            <span>
              {connectionStatus === "reconnecting" ||
              connectionStatus === "connecting"
                ? "Reconnecting to real-time chat..."
                : "Offline — messages will retry via API."}
            </span>
          </div>
        )}

      {/* Messages */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-2.5">
        {messagesState?.hasMore && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              disabled={messagesState.loading}
              onClick={() => onLoadOlder(conversation._id)}
              className="px-3 py-1 rounded-full bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] text-xs text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] cursor-pointer"
            >
              {messagesState.loading ? "Loading..." : "Load older messages"}
            </button>
          </div>
        )}

        {items.length === 0 && !messagesState?.loading && (
          <div className="text-center text-xs text-[var(--cx-text-muted)] py-8">
            No messages yet. Say hello!
          </div>
        )}

        {items.map((msg, idx) => {
          const prev = idx > 0 ? items[idx - 1] : null;
          const dateLabel = formatDateLabel(msg.createdAt);
          const prevDateLabel = prev ? formatDateLabel(prev.createdAt) : null;
          const showDate = dateLabel && dateLabel !== prevDateLabel;

          if (msg.type === "system") {
            return (
              <React.Fragment key={msg._id || msg.clientMessageId || idx}>
                {showDate && (
                  <div className="flex justify-center my-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] text-[11px] text-[var(--cx-text-muted)]">
                      {dateLabel}
                    </span>
                  </div>
                )}
                <div className="flex justify-center my-1">
                  <span className="px-3 py-1 rounded-[8px] bg-[var(--cx-bg-elevated)] text-[11px] text-[var(--cx-text-secondary)]">
                    {msg.body}
                  </span>
                </div>
              </React.Fragment>
            );
          }

          const isSelf = msg.senderActorKey === actor?.actorKey;
          const isReadByPeer =
            conversation.type === "direct" &&
            isSelf &&
            msg.seq &&
            (conversation.peer?.lastReadSeq || 0) >= msg.seq;
          const isDeliveredToPeer =
            conversation.type === "direct" &&
            isSelf &&
            msg.seq &&
            (conversation.peer?.lastDeliveredSeq || 0) >= msg.seq;

          const bubbleStatus = msg._optimisticStatus
            ? msg._optimisticStatus
            : isReadByPeer
              ? "read"
              : isDeliveredToPeer
                ? "delivered"
                : "sent";

          return (
            <React.Fragment key={msg._id || msg.clientMessageId || idx}>
              {showDate && (
                <div className="flex justify-center my-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] text-[11px] text-[var(--cx-text-muted)]">
                    {dateLabel}
                  </span>
                </div>
              )}
              <MessageBubble
                isOwn={isSelf}
                senderName={!isSelf && conversation.type === "group" ? msg.senderName : undefined}
                timestamp={formatTime(msg.createdAt)}
                status={bubbleStatus}
                onRetry={
                  msg._optimisticStatus === "failed"
                    ? () => onRetryMessage(conversation._id, msg)
                    : undefined
                }
              >
                <p className="whitespace-pre-wrap break-words">{msg.body}</p>
              </MessageBubble>
            </React.Fragment>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      {conversation.status === "archived" ? (
        <div className="px-4 py-3 border-t border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)] text-center text-xs text-[var(--cx-text-muted)]">
          This conversation has been archived and is read-only.
        </div>
      ) : (
        <div className="px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)]">
          <MessageComposer
            value={draft}
            onChange={handleDraftChange}
            onSubmit={handleSubmit}
            placeholder="Type a message..."
            inputAriaLabel="Type a message"
          />
        </div>
      )}
    </section>
  );
}
