import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  Info,
  MessageSquare,
  RotateCcw,
  Send,
  Users,
} from "lucide-react";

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
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversation?._id, items.length]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, []);

  if (!conversation) {
    return (
      <section className="flex-1 flex flex-col items-center justify-center bg-[#0A0A0B] p-8 text-center">
        <div className="w-16 h-16 rounded-2xl bg-[#141416] border border-[#232326] flex items-center justify-center mb-4">
          <MessageSquare className="w-7 h-7 text-[#2563EB]" />
        </div>
        <h2 className="text-lg font-semibold text-[#F4F4F5]">
          CodeX Messaging
        </h2>
        <p className="text-sm text-[#A1A1AA] max-w-sm mt-1">
          Select a conversation from the left or start a new direct or group
          chat.
        </p>
      </section>
    );
  }

  const handleInputChange = (e) => {
    const val = e.target.value;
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

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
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
      className="flex-1 min-w-0 flex flex-col h-full bg-[#0A0A0B]"
    >
      {/* Header */}
      <header className="px-4 py-3 border-b border-[#232326] bg-[#0E0E10] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBackMobile && (
            <button
              type="button"
              onClick={onBackMobile}
              aria-label="Back to conversations"
              className="md:hidden p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1C1C1F] cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="w-9 h-9 rounded-full bg-[#2563EB]/20 border border-[#2563EB]/30 flex items-center justify-center text-xs font-semibold text-[#93C5FD] shrink-0">
            {conversation.type === "group" ? (
              <Users className="w-4 h-4" />
            ) : (
              (conversation.name || "?").slice(0, 2).toUpperCase()
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#F4F4F5] truncate">
              {conversation.name}
            </h2>
            <p className="text-xs text-[#A1A1AA] truncate">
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
            className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1C1C1F] transition-colors cursor-pointer"
          >
            <Info className="w-4 h-4" />
          </button>
        )}
      </header>

      {connectionStatus &&
        connectionStatus !== "connected" && (
          <div
            role="status"
            className="px-4 py-1.5 bg-amber-500/10 border-b border-amber-500/30 text-xs text-amber-300 flex items-center justify-between"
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
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-2">
        {messagesState?.hasMore && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              disabled={messagesState.loading}
              onClick={() => onLoadOlder(conversation._id)}
              className="px-3 py-1 rounded-full bg-[#141416] border border-[#232326] text-xs text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
            >
              {messagesState.loading ? "Loading..." : "Load older messages"}
            </button>
          </div>
        )}

        {items.length === 0 && !messagesState?.loading && (
          <div className="text-center text-xs text-[#71717A] py-8">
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
                    <span className="px-2.5 py-0.5 rounded-full bg-[#141416] border border-[#232326] text-[11px] text-[#A1A1AA]">
                      {dateLabel}
                    </span>
                  </div>
                )}
                <div className="flex justify-center my-1">
                  <span className="px-3 py-1 rounded-lg bg-[#141416] text-[11px] text-[#A1A1AA]">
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

          return (
            <React.Fragment key={msg._id || msg.clientMessageId || idx}>
              {showDate && (
                <div className="flex justify-center my-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#141416] border border-[#232326] text-[11px] text-[#A1A1AA]">
                    {dateLabel}
                  </span>
                </div>
              )}
              <div
                className={`flex ${isSelf ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[78%] sm:max-w-[65%] rounded-2xl px-3.5 py-2 border ${
                    isSelf
                      ? "bg-[#2563EB]/20 border-[#2563EB]/40 text-[#F4F4F5]"
                      : "bg-[#141416] border-[#232326] text-[#F4F4F5]"
                  }`}
                >
                  {!isSelf && conversation.type === "group" && (
                    <div className="text-[11px] font-semibold text-[#60A5FA] mb-0.5">
                      {msg.senderName}
                    </div>
                  )}
                  <p className="text-sm whitespace-pre-wrap break-words">
                    {msg.body}
                  </p>
                  <div className="flex items-center justify-end gap-1.5 mt-1 text-[10px] text-[#A1A1AA]">
                    <span>{formatTime(msg.createdAt)}</span>
                    {isSelf && msg._optimisticStatus === "sending" && (
                      <Clock className="w-3 h-3 text-[#A1A1AA]" />
                    )}
                    {isSelf && msg._optimisticStatus === "failed" && (
                      <button
                        type="button"
                        onClick={() => onRetryMessage(conversation._id, msg)}
                        className="inline-flex items-center gap-0.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                    )}
                    {isSelf && !msg._optimisticStatus && (
                      isReadByPeer ? (
                        <CheckCheck
                          aria-label="Read"
                          className="w-3.5 h-3.5 text-[#60A5FA]"
                        />
                      ) : isDeliveredToPeer ? (
                        <CheckCheck
                          aria-label="Delivered"
                          className="w-3.5 h-3.5 text-[#A1A1AA]"
                        />
                      ) : (
                        <Check
                          aria-label="Sent"
                          className="w-3.5 h-3.5 text-[#A1A1AA]"
                        />
                      )
                    )}
                  </div>
                </div>
              </div>
            </React.Fragment>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      {conversation.status === "archived" ? (
        <div className="px-4 py-3 border-t border-[#232326] bg-[#0E0E10] text-center text-xs text-[#A1A1AA]">
          This conversation has been archived and is read-only.
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="px-4 py-3 border-t border-[#232326] bg-[#0E0E10] flex items-end gap-2.5"
        >
          <textarea
            rows={1}
            value={draft}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            aria-label="Type a message"
            className="flex-1 resize-none rounded-xl bg-[#141416] border border-[#232326] px-3.5 py-2.5 text-sm text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#2563EB] max-h-32"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send message"
            className="p-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      )}
    </section>
  );
}
