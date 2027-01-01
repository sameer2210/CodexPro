import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AUTH_SESSION_EVENT, getValidAuthToken } from "../api/authTokens";
import { notify } from "../lib/notify";
import collabApi from "../services/collabApi";
import notificationApi from "../services/notificationApi";
import {
  connectSharedSocket,
  getSharedSocket,
} from "../services/socket/socketClient";

const NotificationContext = createContext(null);

const FALLBACK_CONTEXT = {
  notifications: [],
  unreadCount: 0,
  loading: false,
  error: null,
  hasMore: false,
  total: 0,
  refresh: async () => {},
  loadMore: async () => {},
  markAsRead: async () => {},
  markAllAsRead: async () => {},
  deleteNotification: async () => {},
  respondToNotification: async () => {},
};

export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  return ctx || FALLBACK_CONTEXT;
};

export const NotificationProvider = ({ children }) => {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [sessionTick, setSessionTick] = useState(0);

  const fetchNotifications = useCallback(async ({ nextPage = 1, append = false } = {}) => {
    const token = getValidAuthToken();
    if (!token) {
      setNotifications([]);
      setUnreadCount(0);
      setHasMore(false);
      setTotal(0);
      setError(null);
      return;
    }

    if (!append) setLoading(true);
    setError(null);
    try {
      const data = await notificationApi.listNotifications({
        page: nextPage,
        limit: 20,
      });
      const list = Array.isArray(data?.notifications) ? data.notifications : [];
      setNotifications((prev) => {
        if (!append) return list;
        const seen = new Set(prev.map((n) => n._id || n.id));
        return [...prev, ...list.filter((n) => !seen.has(n._id || n.id))];
      });
      setUnreadCount(Number(data?.unreadCount || 0));
      setHasMore(Boolean(data?.hasMore));
      setTotal(Number(data?.total || list.length));
      setPage(nextPage);
    } catch (err) {
      setError(
        err?.response?.data?.message || "Failed to load notifications",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchNotifications({ nextPage: 1, append: false });
  }, [fetchNotifications, sessionTick]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onSessionChange = () => setSessionTick((t) => t + 1);
    window.addEventListener(AUTH_SESSION_EVENT, onSessionChange);
    return () => window.removeEventListener(AUTH_SESSION_EVENT, onSessionChange);
  }, []);

  // Real-time Socket.IO subscription
  useEffect(() => {
    const token = getValidAuthToken();
    if (!token) return undefined;

    const socket = connectSharedSocket({ token }) || getSharedSocket();
    if (!socket) return undefined;

    const handleNew = (payload) => {
      const incoming = payload?.notification;
      if (!incoming?._id) return;
      setNotifications((prev) => {
        if (prev.some((n) => (n._id || n.id) === incoming._id)) return prev;
        return [incoming, ...prev];
      });
      if (!incoming.read) {
        setUnreadCount((c) => c + 1);
      }
      setTotal((t) => t + 1);
    };

    const handleUpdated = (payload) => {
      const updated = payload?.notification;
      if (!updated?._id) return;
      setNotifications((prev) => {
        let delta = 0;
        const next = prev.map((n) => {
          if ((n._id || n.id) !== updated._id) return n;
          if (!n.read && updated.read) delta = -1;
          return updated;
        });
        if (delta !== 0) {
          setUnreadCount((c) => Math.max(0, c + delta));
        }
        return next;
      });
    };

    const handleReadAll = () => {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    };

    socket.on("notification:new", handleNew);
    socket.on("notification:updated", handleUpdated);
    socket.on("notification:read_all", handleReadAll);

    return () => {
      socket.off("notification:new", handleNew);
      socket.off("notification:updated", handleUpdated);
      socket.off("notification:read_all", handleReadAll);
    };
  }, [sessionTick]);

  const markAsRead = useCallback(async (id) => {
    if (!id) return;
    try {
      const res = await notificationApi.markAsRead(id);
      const updated = res?.notification;
      setNotifications((prev) => {
        let wasUnread = false;
        const next = prev.map((n) => {
          if ((n._id || n.id) !== id) return n;
          if (!n.read) wasUnread = true;
          return updated || { ...n, read: true };
        });
        if (wasUnread) {
          setUnreadCount((c) => Math.max(0, c - 1));
        }
        return next;
      });
    } catch (err) {
      notify(err?.response?.data?.message || "Unable to mark as read", "error");
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    try {
      await notificationApi.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (err) {
      notify(
        err?.response?.data?.message || "Unable to mark all as read",
        "error",
      );
    }
  }, []);

  const deleteNotification = useCallback(async (id) => {
    if (!id) return;
    try {
      await notificationApi.deleteNotification(id);
      setNotifications((prev) => {
        const target = prev.find((n) => (n._id || n.id) === id);
        if (target && !target.read) {
          setUnreadCount((c) => Math.max(0, c - 1));
        }
        return prev.filter((n) => (n._id || n.id) !== id);
      });
      setTotal((t) => Math.max(0, t - 1));
    } catch (err) {
      notify(
        err?.response?.data?.message || "Unable to remove notification",
        "error",
      );
    }
  }, []);

  const respondToNotification = useCallback(async (notif, accept) => {
    if (!notif?.entityId) return false;
    try {
      if (notif.entityType === "friendship") {
        if (accept) await collabApi.acceptFriendRequest(notif.entityId);
        else await collabApi.rejectFriendRequest(notif.entityId);
      } else if (notif.entityType === "collab_invitation") {
        if (accept) await collabApi.acceptInvitationById(notif.entityId);
        else await collabApi.rejectInvitationById(notif.entityId);
      } else {
        return false;
      }

      const nextStatus = accept ? "accepted" : "rejected";
      setNotifications((prev) =>
        prev.map((n) =>
          (n._id || n.id) === (notif._id || notif.id)
            ? { ...n, actionStatus: nextStatus, read: true }
            : n,
        ),
      );
      if (!notif.read) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      notify(
        accept ? "Request accepted" : "Request declined",
        accept ? "success" : "info",
      );
      return true;
    } catch (err) {
      const msg =
        err?.response?.data?.message || "Unable to process this request";
      notify(msg, "error");
      if (err?.response?.status === 404 || err?.response?.status === 409) {
        setNotifications((prev) =>
          prev.map((n) =>
            (n._id || n.id) === (notif._id || notif.id)
              ? { ...n, actionStatus: "expired", read: true }
              : n,
          ),
        );
      }
      return false;
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (!hasMore || loading) return;
    await fetchNotifications({ nextPage: page + 1, append: true });
  }, [hasMore, loading, fetchNotifications, page]);

  const refresh = useCallback(async () => {
    await fetchNotifications({ nextPage: 1, append: false });
  }, [fetchNotifications]);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      loading,
      error,
      hasMore,
      total,
      refresh,
      loadMore,
      markAsRead,
      markAllAsRead,
      deleteNotification,
      respondToNotification,
    }),
    [
      notifications,
      unreadCount,
      loading,
      error,
      hasMore,
      total,
      refresh,
      loadMore,
      markAsRead,
      markAllAsRead,
      deleteNotification,
      respondToNotification,
    ],
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
};
