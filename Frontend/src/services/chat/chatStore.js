import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import chatApi from "./chatApi";
import chatSocket from "./chatSocket";
import {
  connectSharedSocket,
  subscribeSocketStatus,
} from "../socket/socketClient";
import { notify } from "../../lib/notify";

const generateClientId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `cm-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const mergeMessages = (existing = [], incoming = []) => {
  const byKey = new Map();
  for (const m of existing) {
    const key = m._id ? `id:${m._id}` : `cid:${m.clientMessageId}`;
    byKey.set(key, m);
  }
  for (const m of incoming) {
    if (m.clientMessageId) {
      byKey.delete(`cid:${m.clientMessageId}`);
    }
    const key = m._id ? `id:${m._id}` : `cid:${m.clientMessageId}`;
    byKey.set(key, { ...m, _optimisticStatus: undefined });
  }
  return Array.from(byKey.values()).sort((a, b) => {
    const seqDiff = (a.seq ?? Number.MAX_SAFE_INTEGER) - (b.seq ?? Number.MAX_SAFE_INTEGER);
    if (seqDiff !== 0) return seqDiff;
    return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
  });
};

export const useChatController = () => {
  const [conversations, setConversations] = useState([]);
  const [actor, setActor] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [messagesByConv, setMessagesByConv] = useState({});
  const [typingByConv, setTypingByConv] = useState({});
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [connectionStatus, setConnectionStatus] = useState("disconnected");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [error, setError] = useState(null);

  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const actorRef = useRef(actor);
  actorRef.current = actor;
  const messagesByConvRef = useRef(messagesByConv);
  messagesByConvRef.current = messagesByConv;
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;
  const typingTimersRef = useRef(new Map());
  const olderInFlightRef = useRef(new Set());
  const openingDmRef = useRef(new Map());

  const loadConversations = useCallback(async () => {
    setLoadingConversations(true);
    setError(null);
    try {
      const data = await chatApi.listConversations();
      setConversations(data.conversations || []);
      if (data.actor) setActor(data.actor);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load conversations");
    } finally {
      setLoadingConversations(false);
    }
  }, []);

  const loadMessages = useCallback(async (conversationId, options = {}) => {
    if (!conversationId) return;
    setMessagesByConv((prev) => ({
      ...prev,
      [conversationId]: {
        ...(prev[conversationId] || { items: [], hasMore: true }),
        loading: true,
      },
    }));
    try {
      const data = await chatApi.getMessages(conversationId, options);
      const fetched = data.messages || [];
      setMessagesByConv((prev) => {
        const current = prev[conversationId] || { items: [], hasMore: true };
        const items = mergeMessages(current.items, fetched);
        const hasMore = options.afterSeq
          ? current.hasMore
          : fetched.length >= (options.limit || 50);
        return {
          ...prev,
          [conversationId]: { items, hasMore, loading: false },
        };
      });

      const lastSeq = fetched.length ? fetched[fetched.length - 1].seq : 0;
      if (lastSeq > 0 && selectedIdRef.current === conversationId) {
        chatSocket.sendRead(conversationId, lastSeq);
        setConversations((prev) =>
          prev.map((c) =>
            c._id === conversationId
              ? { ...c, unreadCount: 0, myLastReadSeq: Math.max(c.myLastReadSeq || 0, lastSeq) }
              : c,
          ),
        );
      }
    } catch (err) {
      setMessagesByConv((prev) => ({
        ...prev,
        [conversationId]: {
          ...(prev[conversationId] || { items: [], hasMore: false }),
          loading: false,
        },
      }));
      notify(err?.response?.data?.message || "Failed to load messages", "error");
    }
  }, []);

  useEffect(() => {
    loadConversations();
    const unsubStatus = subscribeSocketStatus(setConnectionStatus);
    const socket = connectSharedSocket();
    if (!socket) return () => unsubStatus();

    const handleNewMessage = ({ conversationId, message }) => {
      if (!conversationId || !message) return;
      setMessagesByConv((prev) => {
        const current = prev[conversationId] || { items: [], hasMore: true, loading: false };
        return {
          ...prev,
          [conversationId]: {
            ...current,
            items: mergeMessages(current.items, [message]),
          },
        };
      });

      const isSelf = message.senderActorKey === actorRef.current?.actorKey;
      const isViewing = selectedIdRef.current === conversationId;
      if (!isSelf && message.seq) {
        if (isViewing) {
          chatSocket.sendRead(conversationId, message.seq);
        } else {
          chatSocket.sendDelivered(conversationId, message.seq);
        }
      }
    };

    const handleConversationUpdated = ({
      conversationId,
      lastSeq,
      lastMessage,
      senderActorKey,
    }) => {
      setConversations((prev) => {
        const exists = prev.some((c) => c._id === conversationId);
        if (!exists) {
          loadConversations();
          return prev;
        }
        const isViewing = selectedIdRef.current === conversationId;
        const isSelf = senderActorKey === actorRef.current?.actorKey;
        return prev
          .map((c) => {
            if (c._id !== conversationId) return c;
            const nextUnread =
              isViewing || isSelf ? 0 : (c.unreadCount || 0) + 1;
            return {
              ...c,
              lastSeq: Math.max(c.lastSeq || 0, lastSeq || 0),
              lastMessage: lastMessage || c.lastMessage,
              unreadCount: nextUnread,
              updatedAt: lastMessage?.createdAt || new Date().toISOString(),
            };
          })
          .sort(
            (a, b) =>
              new Date(b.updatedAt || 0).getTime() -
              new Date(a.updatedAt || 0).getTime(),
          );
      });
    };

    const handleTyping = ({ conversationId, actorKey, displayName, isTyping }) => {
      if (!conversationId || actorKey === actorRef.current?.actorKey) return;
      const key = `${conversationId}:${actorKey}`;
      if (typingTimersRef.current.has(key)) {
        clearTimeout(typingTimersRef.current.get(key));
        typingTimersRef.current.delete(key);
      }

      setTypingByConv((prev) => {
        const list = prev[conversationId] || [];
        const filtered = list.filter((t) => t.actorKey !== actorKey);
        return {
          ...prev,
          [conversationId]: isTyping
            ? [...filtered, { actorKey, displayName }]
            : filtered,
        };
      });

      if (isTyping) {
        const timer = setTimeout(() => {
          setTypingByConv((prev) => ({
            ...prev,
            [conversationId]: (prev[conversationId] || []).filter(
              (t) => t.actorKey !== actorKey,
            ),
          }));
        }, 3500);
        typingTimersRef.current.set(key, timer);
      }
    };

    const handleReceipt = ({ conversationId, actorKey, kind, seq }) => {
      if (!conversationId || !actorKey || !seq) return;
      setConversations((prev) =>
        prev.map((c) => {
          if (c._id !== conversationId) return c;
          const nextPeer =
            c.peer && c.peer.actorKey === actorKey
              ? {
                  ...c.peer,
                  lastDeliveredSeq: Math.max(c.peer.lastDeliveredSeq || 0, seq),
                  lastReadSeq:
                    kind === "read"
                      ? Math.max(c.peer.lastReadSeq || 0, seq)
                      : c.peer.lastReadSeq || 0,
                }
              : c.peer;
          return { ...c, peer: nextPeer };
        }),
      );
    };

    const handlePresence = ({ actorKey, online }) => {
      setConversations((prev) =>
        prev.map((c) => ({
          ...c,
          peer:
            c.peer && c.peer.actorKey === actorKey
              ? { ...c.peer, online }
              : c.peer,
          participants: (c.participants || []).map((p) =>
            p.actorKey === actorKey ? { ...p, online } : p,
          ),
        })),
      );
    };

    const handleEvicted = ({ conversationId }) => {
      setConversations((prev) => prev.filter((c) => c._id !== conversationId));
      if (selectedIdRef.current === conversationId) {
        setSelectedId(null);
      }
      notify("You were removed from the conversation", "info");
    };

    const handleArchived = ({ conversationId }) => {
      setConversations((prev) =>
        prev.map((c) =>
          c._id === conversationId ? { ...c, status: "archived" } : c,
        ),
      );
    };

    const handleReconnect = async () => {
      const currentId = selectedIdRef.current;
      if (currentId) {
        try {
          await chatSocket.joinConversation(currentId);
          const items = messagesByConvRef.current[currentId]?.items || [];
          const lastSeq = items.reduce(
            (max, m) => (m._id && m.seq ? Math.max(max, m.seq) : max),
            0,
          );
          if (lastSeq > 0) {
            await loadMessages(currentId, { afterSeq: lastSeq });
          }
        } catch {
          /* ignore */
        }
      }
      loadConversations();
    };

    const handleFriendshipUpdated = () => {
      loadConversations();
    };

    socket.on("chat:message", handleNewMessage);
    socket.on("chat:conversation:updated", handleConversationUpdated);
    socket.on("chat:typing", handleTyping);
    socket.on("chat:receipt", handleReceipt);
    socket.on("chat:presence", handlePresence);
    socket.on("chat:evicted", handleEvicted);
    socket.on("chat:archived", handleArchived);
    socket.on("chat:friendship:updated", handleFriendshipUpdated);
    socket.on("connect", handleReconnect);

    return () => {
      unsubStatus();
      socket.off("chat:message", handleNewMessage);
      socket.off("chat:conversation:updated", handleConversationUpdated);
      socket.off("chat:typing", handleTyping);
      socket.off("chat:receipt", handleReceipt);
      socket.off("chat:presence", handlePresence);
      socket.off("chat:evicted", handleEvicted);
      socket.off("chat:archived", handleArchived);
      socket.off("chat:friendship:updated", handleFriendshipUpdated);
      socket.off("connect", handleReconnect);
    };
  }, [loadConversations, loadMessages]);

  const selectConversation = useCallback(
    async (conversationId) => {
      if (!conversationId) {
        if (selectedIdRef.current) {
          chatSocket.leaveConversation(selectedIdRef.current);
        }
        setSelectedId(null);
        return;
      }

      const item = conversationsRef.current.find(
        (c) => c._id === conversationId,
      );
      const isVirtualFriend =
        item?.hasConversation === false ||
        String(conversationId).startsWith("friend:");

      let resolvedId = conversationId;
      if (isVirtualFriend) {
        const targetUserId =
          item?.peer?.userId || String(conversationId).replace(/^friend:/, "");
        if (!targetUserId) return;

        try {
          let pending = openingDmRef.current.get(targetUserId);
          if (!pending) {
            pending = chatApi
              .createDirectConversation(targetUserId)
              .finally(() => {
                openingDmRef.current.delete(targetUserId);
              });
            openingDmRef.current.set(targetUserId, pending);
          }
          const res = await pending;
          const createdConv = res?.conversation;
          if (!createdConv?._id) return;

          resolvedId = createdConv._id;
          setConversations((prev) => {
            const withoutVirtual = prev.filter(
              (c) =>
                c._id !== `friend:${targetUserId}` &&
                c._id !== createdConv._id,
            );
            return [createdConv, ...withoutVirtual];
          });
        } catch (err) {
          notify(
            err?.response?.data?.message || "Failed to open conversation",
            "error",
          );
          return;
        }
      }

      if (selectedIdRef.current && selectedIdRef.current !== resolvedId) {
        chatSocket.leaveConversation(selectedIdRef.current);
      }
      setSelectedId(resolvedId);

      chatSocket.joinConversation(resolvedId).catch(() => {});
      await loadMessages(resolvedId);
    },
    [loadMessages],
  );

  const sendMessage = useCallback(
    async (conversationId, text, retryClientId = null) => {
      const trimmed = String(text || "").trim();
      if (!conversationId || !trimmed) return;
      const clientMessageId = retryClientId || generateClientId();

      const optimistic = {
        _id: null,
        conversationId,
        seq: Number.MAX_SAFE_INTEGER,
        senderActorKey: actorRef.current?.actorKey,
        senderName: actorRef.current?.displayName || "You",
        body: trimmed,
        type: "user",
        clientMessageId,
        createdAt: new Date().toISOString(),
        _optimisticStatus: "sending",
      };

      setMessagesByConv((prev) => {
        const current = prev[conversationId] || { items: [], hasMore: true, loading: false };
        const filtered = current.items.filter(
          (m) => m.clientMessageId !== clientMessageId,
        );
        return {
          ...prev,
          [conversationId]: {
            ...current,
            items: [...filtered, optimistic],
          },
        };
      });

      try {
        let ackMsg = null;
        try {
          const ack = await chatSocket.sendMessage(conversationId, {
            body: trimmed,
            clientMessageId,
          });
          ackMsg = ack.message;
        } catch {
          const rest = await chatApi.sendMessageRest(conversationId, {
            body: trimmed,
            clientMessageId,
          });
          ackMsg = rest.message;
        }

        if (ackMsg) {
          setMessagesByConv((prev) => {
            const current = prev[conversationId] || { items: [], hasMore: true };
            return {
              ...prev,
              [conversationId]: {
                ...current,
                items: mergeMessages(current.items, [ackMsg]),
              },
            };
          });
        }
      } catch (err) {
        setMessagesByConv((prev) => {
          const current = prev[conversationId] || { items: [], hasMore: true };
          return {
            ...prev,
            [conversationId]: {
              ...current,
              items: current.items.map((m) =>
                m.clientMessageId === clientMessageId
                  ? { ...m, _optimisticStatus: "failed" }
                  : m,
              ),
            },
          };
        });
        notify(err?.message || "Failed to send message", "error");
      }
    },
    [],
  );

  const loadOlderMessages = useCallback(
    async (conversationId) => {
      const state = messagesByConvRef.current[conversationId];
      if (
        !state ||
        state.loading ||
        !state.hasMore ||
        !state.items.length ||
        olderInFlightRef.current.has(conversationId)
      ) {
        return;
      }
      const firstPersisted = state.items.find(
        (m) => m._id && m.seq && m.seq < Number.MAX_SAFE_INTEGER,
      );
      if (!firstPersisted?.seq) return;
      olderInFlightRef.current.add(conversationId);
      try {
        await loadMessages(conversationId, {
          beforeSeq: firstPersisted.seq,
          limit: 50,
        });
      } finally {
        olderInFlightRef.current.delete(conversationId);
      }
    },
    [loadMessages],
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((c) => {
      if (activeFilter === "unread" && !(c.unreadCount > 0)) return false;
      if (activeFilter === "groups" && c.type !== "group") return false;
      if (!q) return true;
      return (
        c.name?.toLowerCase().includes(q) ||
        c.lastMessage?.preview?.toLowerCase().includes(q)
      );
    });
  }, [conversations, searchQuery, activeFilter]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c._id === selectedId) || null,
    [conversations, selectedId],
  );

  return {
    actor,
    conversations: filteredConversations,
    allConversations: conversations,
    activeConversation,
    selectedId,
    selectConversation,
    messagesState: selectedId
      ? messagesByConv[selectedId] || { items: [], hasMore: false, loading: false }
      : { items: [], hasMore: false, loading: false },
    typingUsers: selectedId ? typingByConv[selectedId] || [] : [],
    connectionStatus,
    loadingConversations,
    error,
    searchQuery,
    setSearchQuery,
    activeFilter,
    setActiveFilter,
    sendMessage,
    loadOlderMessages,
    refreshConversations: loadConversations,
    sendTyping: chatSocket.sendTyping,
  };
};
