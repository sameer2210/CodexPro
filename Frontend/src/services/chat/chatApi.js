import api from "../../api/config";

export const chatApi = {
  listConversations: async () => {
    const { data } = await api.get("/chat/conversations");
    return data;
  },

  createDirectConversation: async (targetUserId) => {
    const { data } = await api.post("/chat/conversations/direct", {
      targetUserId,
    });
    return data;
  },

  createGroupConversation: async (payload) => {
    const { data } = await api.post("/chat/conversations/group", payload);
    return data;
  },

  addMember: async (conversationId, payload) => {
    const { data } = await api.post(
      `/chat/conversations/${conversationId}/members`,
      payload,
    );
    return data;
  },

  removeMember: async (conversationId, actorKey) => {
    const encoded = encodeURIComponent(actorKey);
    const { data } = await api.delete(
      `/chat/conversations/${conversationId}/members/${encoded}`,
    );
    return data;
  },

  archiveConversation: async (conversationId) => {
    const { data } = await api.post(
      `/chat/conversations/${conversationId}/archive`,
    );
    return data;
  },

  getMessages: async (conversationId, { limit = 50, beforeSeq, afterSeq } = {}) => {
    const params = new URLSearchParams();
    if (limit) params.set("limit", String(limit));
    if (beforeSeq !== undefined && beforeSeq !== null) {
      params.set("beforeSeq", String(beforeSeq));
    }
    if (afterSeq !== undefined && afterSeq !== null) {
      params.set("afterSeq", String(afterSeq));
    }
    const qs = params.toString();
    const { data } = await api.get(
      `/chat/conversations/${conversationId}/messages${qs ? `?${qs}` : ""}`,
    );
    return data;
  },

  sendMessageRest: async (conversationId, { body, clientMessageId }) => {
    const { data } = await api.post(
      `/chat/conversations/${conversationId}/messages`,
      { body, clientMessageId },
    );
    return data;
  },

  markRead: async (conversationId, seq) => {
    const { data } = await api.post(`/chat/conversations/${conversationId}/read`, {
      seq,
    });
    return data;
  },

  markDelivered: async (conversationId, seq) => {
    const { data } = await api.post(
      `/chat/conversations/${conversationId}/delivered`,
      { seq },
    );
    return data;
  },

  listFriends: async () => {
    const { data } = await api.get("/friends");
    return data;
  },

  searchUsers: async (query) => {
    const { data } = await api.get(
      `/friends/search?q=${encodeURIComponent(query || "")}`,
    );
    return data;
  },
};

export default chatApi;
