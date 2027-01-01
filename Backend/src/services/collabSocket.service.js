import * as collabService from "./collab.service.js";
import collabDocumentManager from "./collabOt.service.js";
import { checkSocketRate, clearSocketRateBuckets } from "../socket/socketRateLimit.js";
import logger from "../utils/logger.js";

// roomId -> Map<socketId, { socketId, actorKey, displayName, isAdmin, role, inCall, cursor, joinedAt }>
const collabPresence = new Map();
const MAX_COLLAB_OP_BYTES = 64 * 1024;
const MAX_COLLAB_CURSOR_BYTES = 4 * 1024;

const getRoomPresenceList = (roomId) => {
  const roomMap = collabPresence.get(String(roomId));
  if (!roomMap) return [];
  const byActor = new Map();
  for (const entry of roomMap.values()) {
    const existing = byActor.get(entry.actorKey);
    if (!existing) {
      byActor.set(entry.actorKey, {
        actorKey: entry.actorKey,
        displayName: entry.displayName,
        role: entry.role,
        isAdmin: entry.isAdmin,
        inCall: entry.inCall,
        socketIds: [entry.socketId],
      });
    } else {
      existing.socketIds.push(entry.socketId);
      existing.inCall = existing.inCall || entry.inCall;
    }
  }
  return Array.from(byActor.values());
};

const getSocketRoomEntry = (roomId, socketId) =>
  collabPresence.get(String(roomId))?.get(socketId) || null;

export const evictActorFromRoom = (io, roomId, targetActorKey) => {
  const key = String(roomId);
  const roomMap = collabPresence.get(key);
  if (!roomMap || !io) return 0;

  const evictedSockets = [];
  for (const [socketId, entry] of roomMap.entries()) {
    if (entry.actorKey === targetActorKey) {
      evictedSockets.push({ socketId, inCall: entry.inCall });
      roomMap.delete(socketId);
    }
  }

  for (const { socketId, inCall } of evictedSockets) {
    io.to(socketId).emit("collab:kicked", {
      roomId: key,
      targetActorKey,
    });
    const sock = io.sockets?.sockets?.get(socketId);
    sock?.leave(`collab:${key}`);
    if (inCall) {
      io.to(`collab:${key}`).emit("collab:rtc-peer-left", {
        roomId: key,
        socketId,
        actorKey: targetActorKey,
      });
    }
  }

  if (roomMap.size === 0) {
    collabPresence.delete(key);
  }

  io.to(`collab:${key}`).emit("collab:presence", {
    roomId: key,
    participants: getRoomPresenceList(key),
  });
  return evictedSockets.length;
};

export const closeRoomSockets = (io, roomId) => {
  const key = String(roomId);
  if (!io) return;
  io.to(`collab:${key}`).emit("collab:closed", { roomId: key });
  const roomMap = collabPresence.get(key);
  if (roomMap) {
    for (const socketId of roomMap.keys()) {
      io.sockets?.sockets?.get(socketId)?.leave(`collab:${key}`);
    }
    collabPresence.delete(key);
  }
};

export const registerCollabSocketHandlers = (io, socket) => {
  const actor = socket.actor;
  if (!actor) return;

  const leaveCollabRoomInternal = async (roomId) => {
    const key = String(roomId);
    const roomMap = collabPresence.get(key);
    if (!roomMap) return;
    const entry = roomMap.get(socket.id);
    if (!entry) return;

    roomMap.delete(socket.id);
    socket.leave(`collab:${key}`);

    if (entry.inCall) {
      socket.to(`collab:${key}`).emit("collab:rtc-peer-left", {
        roomId: key,
        socketId: socket.id,
        actorKey: actor.actorKey,
      });
    }

    if (roomMap.size === 0) {
      collabPresence.delete(key);
      await collabDocumentManager.flush(key);
    }

    io.to(`collab:${key}`).emit("collab:presence", {
      roomId: key,
      participants: getRoomPresenceList(key),
    });
  };

  socket.on("collab:join", async ({ roomId } = {}, ack) => {
    try {
      if (!roomId) {
        ack?.({ ok: false, error: "Room ID required" });
        return;
      }
      const room = await collabService.assertRoomAccess(roomId, actor);
      const key = String(room._id);

      socket.join(`collab:${key}`);
      if (!collabPresence.has(key)) {
        collabPresence.set(key, new Map());
      }
      const isOwnerOrAdmin = collabService.isOwnerOrTeamAdmin(room, actor);
      collabPresence.get(key).set(socket.id, {
        socketId: socket.id,
        actorKey: actor.actorKey,
        displayName: actor.displayName,
        role: isOwnerOrAdmin ? "owner" : "editor",
        isAdmin: Boolean(actor.isAdmin),
        inCall: false,
        joinedAt: Date.now(),
      });

      const docState = await collabDocumentManager.getOrLoad(key);
      const presence = getRoomPresenceList(key);

      io.to(`collab:${key}`).emit("collab:presence", {
        roomId: key,
        participants: presence,
      });

      ack?.({
        ok: true,
        roomId: key,
        code: docState?.code ?? room.code ?? "",
        docVersion: docState?.docVersion ?? room.docVersion ?? 0,
        language: docState?.language ?? room.language ?? "javascript",
        presence,
      });
    } catch (err) {
      ack?.({ ok: false, error: err.message || "Failed to join room" });
    }
  });

  socket.on("collab:leave", async ({ roomId } = {}) => {
    if (!roomId) return;
    await leaveCollabRoomInternal(roomId);
  });

  socket.on("collab:op", async (payload = {}, ack) => {
    try {
      const { roomId } = payload;
      if (!roomId || !getSocketRoomEntry(roomId, socket.id)) {
        ack?.({ ok: false, error: "Not joined to room" });
        return;
      }
      if (Buffer.byteLength(JSON.stringify(payload), "utf8") > MAX_COLLAB_OP_BYTES) {
        ack?.({ ok: false, error: "Edit payload exceeds maximum size" });
        return;
      }
      if (!(await checkSocketRate(`collab-op:${socket.id}`, 150, 5000))) {
        ack?.({ ok: false, error: "Edit rate limit exceeded" });
        return;
      }

      await collabService.assertRoomAccess(roomId, actor);
      const result = await collabDocumentManager.applyClientOp(roomId, payload);

      if (result.error) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      if (result.resync) {
        socket.emit("collab:sync", {
          roomId: String(roomId),
          code: result.code,
          docVersion: result.docVersion,
          language: result.language,
        });
        ack?.({ ok: true, resynced: true, docVersion: result.docVersion });
        return;
      }
      if (result.duplicate) {
        ack?.({ ok: true, duplicate: true, docVersion: result.docVersion });
        return;
      }

      socket.to(`collab:${roomId}`).emit("collab:op", {
        roomId: String(roomId),
        op: result.committed,
        actorKey: actor.actorKey,
        displayName: actor.displayName,
      });
      ack?.({ ok: true, docVersion: result.docVersion });
    } catch (err) {
      logger.warn({ err, actorKey: actor.actorKey }, "collab:op rejected");
      ack?.({ ok: false, error: err.message || "Failed to apply edit" });
    }
  });

  socket.on("collab:language", async ({ roomId, language } = {}) => {
    try {
      if (!roomId || !getSocketRoomEntry(roomId, socket.id)) return;
      await collabService.assertRoomAccess(roomId, actor);
      const state = await collabDocumentManager.setLanguage(roomId, language);
      if (state) {
        io.to(`collab:${roomId}`).emit("collab:language", {
          roomId: String(roomId),
          language: state.language,
          actorKey: actor.actorKey,
        });
      }
    } catch {
      // ignore unauthorized language change
    }
  });

  socket.on("collab:cursor", async ({ roomId, position, selection } = {}) => {
    if (!roomId || !getSocketRoomEntry(roomId, socket.id)) return;
    if (
      Buffer.byteLength(JSON.stringify({ position, selection }), "utf8") >
      MAX_COLLAB_CURSOR_BYTES
    ) {
      return;
    }
    if (!(await checkSocketRate(`collab-cursor:${socket.id}`, 80, 5000))) return;
    socket.to(`collab:${roomId}`).emit("collab:cursor", {
      roomId: String(roomId),
      actorKey: actor.actorKey,
      displayName: actor.displayName,
      position: position || null,
      selection: selection || null,
    });
  });

  socket.on("collab:chat", async ({ roomId, text, clientMessageId } = {}, ack) => {
    try {
      if (!roomId || !getSocketRoomEntry(roomId, socket.id)) {
        ack?.({ ok: false, error: "Not joined to room" });
        return;
      }
      if (!(await checkSocketRate(`collab-chat:${socket.id}`, 15, 10000))) {
        ack?.({ ok: false, error: "Chat rate limit exceeded" });
        return;
      }
      const message = await collabService.createRoomMessage(roomId, actor, {
        text,
        clientMessageId,
      });
      io.to(`collab:${roomId}`).emit("collab:chat", {
        roomId: String(roomId),
        message,
      });
      ack?.({ ok: true, message });
    } catch (err) {
      ack?.({ ok: false, error: err.message || "Failed to send message" });
    }
  });

  /* ========== MULTI-PEER WEBRTC SIGNALING (ROOM-SCOPED) ========== */

  socket.on("collab:rtc-join", async ({ roomId } = {}, ack) => {
    try {
      if (!roomId) {
        ack?.({ ok: false, error: "Room ID required" });
        return;
      }
      await collabService.assertRoomAccess(roomId, actor);
      const entry = getSocketRoomEntry(roomId, socket.id);
      if (!entry) {
        ack?.({ ok: false, error: "Join the Collab room first" });
        return;
      }
      entry.inCall = true;

      const roomMap = collabPresence.get(String(roomId));
      const existingPeers = [];
      for (const peer of roomMap.values()) {
        if (peer.socketId !== socket.id && peer.inCall) {
          existingPeers.push({
            socketId: peer.socketId,
            actorKey: peer.actorKey,
            displayName: peer.displayName,
          });
        }
      }

      socket.to(`collab:${roomId}`).emit("collab:rtc-peer-joined", {
        roomId: String(roomId),
        socketId: socket.id,
        actorKey: actor.actorKey,
        displayName: actor.displayName,
      });
      io.to(`collab:${roomId}`).emit("collab:presence", {
        roomId: String(roomId),
        participants: getRoomPresenceList(roomId),
      });

      ack?.({ ok: true, peers: existingPeers });
    } catch (err) {
      ack?.({ ok: false, error: err.message || "Failed to join call" });
    }
  });

  socket.on("collab:rtc-leave", ({ roomId } = {}) => {
    const entry = getSocketRoomEntry(roomId, socket.id);
    if (!entry) return;
    entry.inCall = false;
    socket.to(`collab:${roomId}`).emit("collab:rtc-peer-left", {
      roomId: String(roomId),
      socketId: socket.id,
      actorKey: actor.actorKey,
    });
    io.to(`collab:${roomId}`).emit("collab:presence", {
      roomId: String(roomId),
      participants: getRoomPresenceList(roomId),
    });
  });

  const forwardRtcSignal = (event, { roomId, targetSocketId, ...rest }) => {
    if (!roomId || !targetSocketId) return;
    const sender = getSocketRoomEntry(roomId, socket.id);
    const target = getSocketRoomEntry(roomId, targetSocketId);
    if (!sender || !target || !sender.inCall || !target.inCall) return;

    io.to(targetSocketId).emit(event, {
      roomId: String(roomId),
      fromSocketId: socket.id,
      fromActorKey: actor.actorKey,
      fromDisplayName: actor.displayName,
      ...rest,
    });
  };

  socket.on("collab:rtc-offer", (payload = {}) => {
    forwardRtcSignal("collab:rtc-offer", {
      roomId: payload.roomId,
      targetSocketId: payload.targetSocketId,
      offer: payload.offer,
    });
  });

  socket.on("collab:rtc-answer", (payload = {}) => {
    forwardRtcSignal("collab:rtc-answer", {
      roomId: payload.roomId,
      targetSocketId: payload.targetSocketId,
      answer: payload.answer,
    });
  });

  socket.on("collab:rtc-ice", (payload = {}) => {
    forwardRtcSignal("collab:rtc-ice", {
      roomId: payload.roomId,
      targetSocketId: payload.targetSocketId,
      candidate: payload.candidate,
    });
  });

  socket.on("disconnect", () => {
    clearSocketRateBuckets(`collab-op:${socket.id}`);
    clearSocketRateBuckets(`collab-cursor:${socket.id}`);
    clearSocketRateBuckets(`collab-chat:${socket.id}`);
    const roomsToLeave = [];
    for (const [roomId, roomMap] of collabPresence.entries()) {
      if (roomMap.has(socket.id)) {
        roomsToLeave.push(roomId);
      }
    }
    roomsToLeave.forEach((roomId) => {
      void leaveCollabRoomInternal(roomId);
    });
  });
};

export default registerCollabSocketHandlers;
