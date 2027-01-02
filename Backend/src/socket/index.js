import { Server as SocketServer } from "socket.io";
import { getIO as getConfigIO } from "../config/socket.js";
import { createSocketAuthMiddleware, registerAuthenticatedSocket } from "./socketAuth.middleware.js";
import { registerProjectHandlers } from "./handlers/project.handler.js";
import { registerCallHandlers } from "./handlers/call.handler.js";
import { registerChatHandlers } from "./handlers/chat.handler.js";
import { registerCollabSocketHandlers } from "../services/collabSocket.service.js";
import roomManager from "./socketRooms.js";
import logger from "../utils/logger.js";

let ioInstance = null;

export const getIO = () => ioInstance || (() => { try { return getConfigIO(); } catch { return null; } })();
export const getIOSafe = () => getIO();

export const attachSocketHandlers = (io) => {
  io.use(createSocketAuthMiddleware());

  io.on("connection", (socket) => {
    registerAuthenticatedSocket(socket);
    registerChatHandlers(io, socket);
    registerCollabSocketHandlers(io, socket);

    if (socket.user) {
      registerProjectHandlers(io, socket);
      registerCallHandlers(io, socket);
    }

    socket.on("error", (err) => {
      logger.error(
        {
          event: "socket_error",
          socketId: socket.id,
          actorKey: socket.actor?.actorKey,
          err,
        },
        "Socket error",
      );
    });
  });

  return io;
};

const normalizeOrigin = (origin) =>
  origin ? String(origin).replace(/\/+$/, "") : origin;

export const initSocketServer = (httpServer, { allowedOrigins = [] } = {}) => {
  const normalizedAllowed = allowedOrigins.map(normalizeOrigin).filter(Boolean);
  const io = new SocketServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (normalizedAllowed.includes(normalizeOrigin(origin))) {
          return callback(null, true);
        }
        return callback(new Error("Not allowed by Socket.IO CORS"));
      },
      methods: ["GET", "POST"],
      credentials: true,
    },
    transports: ["websocket", "polling"],
    pingTimeout: 60000,
    pingInterval: 25000,
    maxHttpBufferSize: 1e6,
  });

  ioInstance = io;
  attachSocketHandlers(io);
  return io;
};

export { roomManager };
