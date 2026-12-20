import { connectSharedSocket, getSharedSocket } from "../socket/socketClient";

const emitWithAck = (socket, event, payload, timeoutMs = 8000) =>
  new Promise((resolve, reject) => {
    if (!socket || !socket.connected) {
      reject(new Error("Socket not connected"));
      return;
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(`${event} timed out`));
      }
    }, timeoutMs);

    socket.emit(event, payload, (ack) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (ack?.ok) {
        resolve(ack);
      } else {
        reject(new Error(ack?.message || `${event} failed`));
      }
    });
  });

export const chatSocket = {
  ensureConnected: () => connectSharedSocket(),

  joinConversation: (conversationId) =>
    emitWithAck(getSharedSocket(), "chat:join", { conversationId }),

  leaveConversation: (conversationId) => {
    const socket = getSharedSocket();
    if (socket?.connected && conversationId) {
      socket.emit("chat:leave", { conversationId });
    }
  },

  sendMessage: (conversationId, { body, clientMessageId }) =>
    emitWithAck(getSharedSocket(), "chat:send", {
      conversationId,
      body,
      clientMessageId,
    }),

  sendTyping: (conversationId, isTyping) => {
    const socket = getSharedSocket();
    if (socket?.connected && conversationId) {
      socket.emit("chat:typing", { conversationId, isTyping: Boolean(isTyping) });
    }
  },

  sendDelivered: (conversationId, seq) => {
    const socket = getSharedSocket();
    if (socket?.connected && conversationId && seq > 0) {
      socket.emit("chat:delivered", { conversationId, seq });
    }
  },

  sendRead: (conversationId, seq) => {
    const socket = getSharedSocket();
    if (socket?.connected && conversationId && seq > 0) {
      socket.emit("chat:read", { conversationId, seq });
    }
  },
};

export default chatSocket;
