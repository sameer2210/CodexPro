import { io } from "socket.io-client";
import { getAcademyToken, getTeamToken } from "../api/config";
import { resolveActiveAuthContext } from "../api/authTokens";

const resolveSocketUrl = () => {
  const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:8000/api";
  return apiUrl.replace(/\/api\/?$/, "");
};

const resolveCollabToken = () => {
  const ctx = resolveActiveAuthContext();
  if (ctx === "team") return getTeamToken() || getAcademyToken();
  if (ctx === "academy") return getAcademyToken() || getTeamToken();
  return getTeamToken() || getAcademyToken() || null;
};

export const createCollabSocket = () => {
  const token = resolveCollabToken();
  if (!token) return null;

  return io(resolveSocketUrl(), {
    auth: { token },
    withCredentials: true,
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: 8,
    reconnectionDelay: 1000,
  });
};

export default createCollabSocket;
