import api from "../api/config";

const notificationApi = {
  listNotifications: async ({
    page = 1,
    limit = 20,
    unreadOnly = false,
    type = null,
  } = {}) => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(limit));
    if (unreadOnly) params.set("unreadOnly", "true");
    if (type && type !== "all") params.set("type", type);
    const res = await api.get(`/notifications?${params.toString()}`);
    return res.data;
  },

  getUnreadCount: async () => {
    const res = await api.get("/notifications/unread-count");
    return res.data;
  },

  markAsRead: async (id) => {
    const res = await api.patch(`/notifications/${encodeURIComponent(id)}/read`);
    return res.data;
  },

  markAllAsRead: async () => {
    const res = await api.patch("/notifications/read-all");
    return res.data;
  },

  deleteNotification: async (id) => {
    const res = await api.delete(`/notifications/${encodeURIComponent(id)}`);
    return res.data;
  },
};

export default notificationApi;
