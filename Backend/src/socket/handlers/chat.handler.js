import {
  assertConversationAccess,
  sendMessage as persistChatMessage,
  updateReceipt,
} from "../../services/chat.service.js";
import ChatConversation from "../../models/chatConversation.model.js";
import { getActorSocketIds, isActorOnline } from "../socketAuth.middleware.js";
import { checkSocketRate, clearSocketRateBuckets } from "../socketRateLimit.js";
import logger from "../../utils/logger.js";

export const getChatRoomId = (conversationId) => `chat:${conversationId}`;
export const getActorRoomId = (actorKey) => `actor:${actorKey}`;

export const evictChatMemberSockets = (io, conversationId, targetActorKey) => {
  if (!io || !conversationId || !targetActorKey) return;
  const room = getChatRoomId(conversationId);
  const socketIds = getActorSocketIds(targetActorKey);
  for (const sid of socketIds) {
    const targetSocket = io.sockets?.sockets?.get(sid);
    if (targetSocket) {
      targetSocket.leave(room);
      targetSocket.emit("chat:evicted", {
        conversationId: String(conversationId),
        reason: "removed_from_conversation",
      });
    }
  }
};

export const archiveChatRoomSockets = (io, conversationId) => {
  if (!io || !conversationId) return;
  const room = getChatRoomId(conversationId);
  io.to(room).emit("chat:archived", {
    conversationId: String(conversationId),
  });
};

export const broadcastChatMessage = async (
  io,
  conversationId,
  message,
  senderActorKey,
) => {
  if (!io || !conversationId || !message) return;
  const room = getChatRoomId(conversationId);
  io.to(room).emit("chat:message", {
    conversationId: String(conversationId),
    message,
  });

  const conv = await ChatConversation.findById(conversationId)
    .select("participants lastSeq lastMessage")
    .lean();
  if (conv?.participants) {
    for (const p of conv.participants) {
      if (p.status !== "active") continue;
      io.to(getActorRoomId(p.actorKey)).emit("chat:conversation:updated", {
        conversationId: String(conversationId),
        lastSeq: conv.lastSeq,
        lastMessage: conv.lastMessage,
        senderActorKey,
      });
    }
  }
};

const respondAck = (ack, payload) => {
  if (typeof ack === "function") {
    ack(payload);
  }
};

export const registerChatHandlers = (io, socket) => {
  const actor = socket.actor;
  if (!actor?.actorKey) return;

  socket.join(getActorRoomId(actor.actorKey));

  // Scope presence to joined conversation rooms rather than global io.emit (prevents cross-tenant presence leak)
  socket.on("chat:join", async ({ conversationId } = {}, ack) => {
    try {
      const { conv } = await assertConversationAccess(conversationId, actor, {
        allowArchived: true,
      });
      const room = getChatRoomId(conv._id);
      await socket.join(room);
      socket.to(room).emit("chat:presence", {
        actorKey: actor.actorKey,
        online: true,
        timestamp: Date.now(),
      });
      respondAck(ack, {
        ok: true,
        conversationId: String(conv._id),
        lastSeq: conv.lastSeq || 0,
      });
    } catch (err) {
      respondAck(ack, {
        ok: false,
        code: err.code || "CHAT_JOIN_ERROR",
        message: err.message || "Unable to join conversation",
      });
    }
  });

  socket.on("chat:leave", async ({ conversationId } = {}, ack) => {
    if (conversationId) {
      await socket.leave(getChatRoomId(conversationId));
    }
    respondAck(ack, { ok: true });
  });

  socket.on("chat:send", async (payload = {}, ack) => {
    if (!(await checkSocketRate(`chat-send:${socket.id}`, 30, 10_000))) {
      respondAck(ack, {
        ok: false,
        code: "RATE_LIMIT",
        message: "Too many messages sent; please slow down",
      });
      return;
    }

    const { conversationId, body, clientMessageId } = payload;
    try {
      const result = await persistChatMessage(conversationId, actor, {
        body,
        clientMessageId,
      });

      const msg = result.message;

      if (!result.duplicate) {
        await broadcastChatMessage(io, conversationId, msg, actor.actorKey);
      }

      respondAck(ack, {
        ok: true,
        duplicate: Boolean(result.duplicate),
        message: msg,
      });
    } catch (err) {
      logger.warn(
        {
          event: "chat_send_failed",
          conversationId,
          actorKey: actor.actorKey,
          errMessage: err.message,
        },
        "chat:send failed",
      );
      respondAck(ack, {
        ok: false,
        code: err.code || "CHAT_SEND_ERROR",
        message: err.message || "Failed to send message",
      });
    }
  });

  socket.on("chat:typing", async ({ conversationId, isTyping } = {}) => {
    try {
      await assertConversationAccess(conversationId, actor, {
        requireActiveFriendship: true,
      });
      socket.to(getChatRoomId(conversationId)).emit("chat:typing", {
        conversationId: String(conversationId),
        actorKey: actor.actorKey,
        displayName: actor.displayName,
        isTyping: Boolean(isTyping),
      });
    } catch {
      // Silently ignore unauthorized typing notifications
    }
  });

  const handleReceipt = (kind) => async ({ conversationId, seq } = {}, ack) => {
    try {
      const receipt = await updateReceipt(conversationId, actor, kind, seq);
      if (receipt.seq > 0) {
        io.to(getChatRoomId(conversationId)).emit("chat:receipt", receipt);
      }
      respondAck(ack, { ok: true, ...receipt });
    } catch (err) {
      respondAck(ack, {
        ok: false,
        code: err.code || "RECEIPT_ERROR",
        message: err.message || "Failed to update receipt",
      });
    }
  };

  socket.on("chat:delivered", handleReceipt("delivered"));
  socket.on("chat:read", handleReceipt("read"));

  socket.on("disconnecting", () => {
    clearSocketRateBuckets(`chat-send:${socket.id}`);
    if (!isActorOnline(actor.actorKey)) {
      for (const room of socket.rooms) {
        if (room.startsWith("chat:")) {
          socket.to(room).emit("chat:presence", {
            actorKey: actor.actorKey,
            online: false,
            timestamp: Date.now(),
          });
        }
      }
    }
  });
};
