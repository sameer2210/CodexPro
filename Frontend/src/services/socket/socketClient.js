import { io } from "socket.io-client";
import { AUTH_SESSION_EVENT, getValidAuthToken } from "../../api/authTokens";
import logger from "../../utils/logger";

const MAX_RECONNECT_ATTEMPTS = 5;

let sharedSocket = null;
let activeToken = null;
let currentStatus = "disconnected";
let authListenerBound = false;
const statusListeners = new Set();

const notifyStatus = (status) => {
  currentStatus = status;
  statusListeners.forEach((listener) => {
    try {
      listener(status);
    } catch {
      /* ignore listener errors */
    }
  });
};

export const getSocketServerUrl = () => {
  if (import.meta.env.VITE_SOCKET_URL) {
    return import.meta.env.VITE_SOCKET_URL.replace(/\/+$/, "");
  }
  if (import.meta.env.VITE_BACKEND_URL) {
    return import.meta.env.VITE_BACKEND_URL.replace(/\/+$/, "");
  }
  if (import.meta.env.VITE_API_URL) {
    try {
      return new URL(import.meta.env.VITE_API_URL).origin;
    } catch {
      return "http://localhost:8000";
    }
  }
  return "http://localhost:8000";
};

export const subscribeSocketStatus = (listener) => {
  statusListeners.add(listener);
  listener(currentStatus);
  return () => statusListeners.delete(listener);
};

export const getSharedSocketStatus = () => currentStatus;

export const getSharedSocket = () => sharedSocket;

export const disconnectSharedSocket = () => {
  if (sharedSocket) {
    sharedSocket.removeAllListeners();
    if (sharedSocket.io?.off) {
      sharedSocket.io.off("reconnect_attempt");
    }
    sharedSocket.disconnect();
    sharedSocket = null;
  }
  activeToken = null;
  notifyStatus("disconnected");
};

const bindAuthSessionListener = () => {
  if (authListenerBound || typeof window === "undefined") return;
  authListenerBound = true;
  window.addEventListener(AUTH_SESSION_EVENT, () => {
    const latestToken = getValidAuthToken();
    if (!latestToken) {
      disconnectSharedSocket();
      return;
    }
    if (sharedSocket && activeToken !== latestToken) {
      connectSharedSocket({ token: latestToken });
    }
  });
};

export const connectSharedSocket = ({ token } = {}) => {
  bindAuthSessionListener();
  const resolvedToken = token || getValidAuthToken();
  if (!resolvedToken) {
    disconnectSharedSocket();
    return null;
  }

  if (sharedSocket && activeToken === resolvedToken) {
    if (!sharedSocket.connected) {
      notifyStatus("connecting");
      sharedSocket.connect();
    }
    return sharedSocket;
  }

  if (sharedSocket && activeToken !== resolvedToken) {
    disconnectSharedSocket();
  }

  activeToken = resolvedToken;
  notifyStatus("connecting");

  sharedSocket = io(getSocketServerUrl(), {
    auth: { token: resolvedToken },
    withCredentials: true,
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    reconnectionAttempts: MAX_RECONNECT_ATTEMPTS,
    timeout: 20000,
    upgrade: true,
  });

  if (sharedSocket.io?.on) {
    sharedSocket.io.on("reconnect_attempt", () => {
      const latestToken = getValidAuthToken();
      if (!latestToken) {
        disconnectSharedSocket();
        return;
      }
      activeToken = latestToken;
      if (sharedSocket) {
        sharedSocket.auth = { token: latestToken };
      }
      notifyStatus("reconnecting");
    });
  }

  sharedSocket.on("connect", () => {
    notifyStatus("connected");
    logger.debug("SocketClient", "Connected", { socketId: sharedSocket?.id });
  });

  sharedSocket.on("disconnect", (reason) => {
    notifyStatus("disconnected");
    logger.debug("SocketClient", "Disconnected", { reason });
  });

  sharedSocket.on("connect_error", (err) => {
    const message = err?.message || "";
    notifyStatus("error");
    logger.warn("SocketClient", "Connection error", { message });
    if (/invalid or expired token|authentication required|session expired/i.test(message)) {
      const fresh = getValidAuthToken();
      if (!fresh || fresh === activeToken) {
        // Stop endless invalid-token reconnect spam until session is refreshed
        sharedSocket?.disconnect();
      } else {
        connectSharedSocket({ token: fresh });
      }
    }
  });

  sharedSocket.on("session:revoked", () => {
    disconnectSharedSocket();
  });

  return sharedSocket;
};

export const resetSharedSocketForTests = () => {
  disconnectSharedSocket();
  statusListeners.clear();
};
