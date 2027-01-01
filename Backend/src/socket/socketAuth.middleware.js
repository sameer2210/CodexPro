import crypto from "crypto";
import { resolveActorFromToken } from "../services/collabAuth.service.js";
import logger, { securityLogger } from "../utils/logger.js";
import { checkSocketRate } from "./socketRateLimit.js";

// tokenHash -> Set<socketId>
const tokenSockets = new Map();
// actorKey -> Set<socketId>
const actorSockets = new Map();
// socketId -> { tokenHash, actorKey }
const socketIndex = new Map();

export const hashSocketToken = (token) =>
  crypto.createHash("sha256").update(String(token)).digest("hex");

export const registerAuthenticatedSocket = (socket) => {
  const { tokenHash, actor } = socket;
  if (!actor?.actorKey) return;

  if (!actorSockets.has(actor.actorKey)) {
    actorSockets.set(actor.actorKey, new Set());
  }
  actorSockets.get(actor.actorKey).add(socket.id);
  if (typeof socket.join === "function") {
    socket.join(`actor:${actor.actorKey}`);
  }

  if (tokenHash) {
    if (!tokenSockets.has(tokenHash)) {
      tokenSockets.set(tokenHash, new Set());
    }
    tokenSockets.get(tokenHash).add(socket.id);
  }

  socketIndex.set(socket.id, { tokenHash, actorKey: actor.actorKey });

  socket.on("disconnect", () => {
    const entry = socketIndex.get(socket.id);
    if (!entry) return;
    socketIndex.delete(socket.id);

    const aSet = actorSockets.get(entry.actorKey);
    if (aSet) {
      aSet.delete(socket.id);
      if (aSet.size === 0) actorSockets.delete(entry.actorKey);
    }

    if (entry.tokenHash) {
      const tSet = tokenSockets.get(entry.tokenHash);
      if (tSet) {
        tSet.delete(socket.id);
        if (tSet.size === 0) tokenSockets.delete(entry.tokenHash);
      }
    }
  });
};

export const isActorOnline = (actorKey) => {
  const set = actorSockets.get(actorKey);
  return Boolean(set && set.size > 0);
};

export const getActorSocketIds = (actorKey) =>
  Array.from(actorSockets.get(actorKey) || []);

export const disconnectSocketsByToken = (io, rawToken) => {
  if (!io || !rawToken) return 0;
  const tokenHash = hashSocketToken(rawToken);
  const ids = Array.from(tokenSockets.get(tokenHash) || []);
  for (const id of ids) {
    const sock = io.sockets?.sockets?.get(id);
    if (sock) {
      sock.emit("session:revoked", { reason: "logout" });
      sock.disconnect(true);
    }
  }
  return ids.length;
};

export const disconnectSocketsByActor = (io, actorKey) => {
  if (!io || !actorKey) return 0;
  const ids = Array.from(actorSockets.get(actorKey) || []);
  for (const id of ids) {
    const sock = io.sockets?.sockets?.get(id);
    if (sock) {
      sock.emit("session:revoked", { reason: "revoked" });
      sock.disconnect(true);
    }
  }
  return ids.length;
};

export const createSocketAuthMiddleware = () => async (socket, next) => {
  try {
    const clientIp =
      socket.handshake.headers?.["x-forwarded-for"]?.split(",")[0]?.trim() ||
      socket.handshake.address ||
      "unknown";

    if (process.env.NODE_ENV !== "test") {
      const allowed = await checkSocketRate(`conn:${clientIp}`, 30, 60_000);
      if (!allowed) {
        securityLogger.warn(
          { event: "socket_conn_rate_limited", ip: clientIp },
          "Socket connection rate limit exceeded",
        );
        return next(new Error("Too many connection attempts"));
      }
    }

    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== "string" || token.length > 4096) {
      return next(new Error("Authentication required"));
    }

    const actor = await resolveActorFromToken(token);
    socket.actor = actor;
    socket.tokenHash = hashSocketToken(token);

    if (actor.actorType === "team") {
      socket.user = {
        username: actor.username,
        teamName: actor.teamName,
        userId: actor.memberId,
        isAdmin: actor.isAdmin,
      };
    } else {
      socket.user = null;
    }

    return next();
  } catch (err) {
    logger.warn({ reason: err.message }, "Socket auth failed");
    return next(new Error(err.message || "Invalid token"));
  }
};
