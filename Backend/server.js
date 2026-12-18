import http from "http";
import mongoose from "mongoose";
import { Server as SocketServer } from "socket.io";
import cron from "node-cron";
import app from "./src/app.js";
import config from "./src/config/config.js";
import connectToDb from "./src/db/db.js";
import logger, { fatalLogger, flushLogs } from "./src/utils/logger.js";
import callService from "./src/services/call.service.js";
import authService from "./src/services/auth.service.js";
import messageService from "./src/services/message.service.js";
import { getProjectById } from "./src/services/project.service.js";
import { setIO } from "./src/config/socket.js";
import redisWrapper from "./src/config/redis.js";
import { assertSmsOtpProductionConfig } from "./src/config/smsOtpConfig.js";
import { autoFinalizeContestRankings } from "./src/controllers/leaderboardController.js";
import { resolveActorFromToken } from "./src/services/collabAuth.service.js";
import { registerCollabSocketHandlers } from "./src/services/collabSocket.service.js";

assertSmsOtpProductionConfig();

connectToDb();

/* -------------------- SERVER SETUP -------------------- */

const server = http.createServer(app);
const io = new SocketServer(server, {
  cors: {
    // origin: ['http://localhost:5173', 'https://codex-psi-murex.vercel.app/'],
    origin: config.FRONTEND_URLS,
    credentials: true,
    methods: ["GET", "POST"],
  },
  pingInterval: 25000,
  pingTimeout: 60000,
});

setIO(io);

// Connect Redis in background
redisWrapper.connect().catch(() => {});

// Schedule contest auto-finalization every 5 minutes
cron.schedule("*/5 * * * *", () => {
  autoFinalizeContestRankings().catch((err) =>
    logger.error({ err }, "Contest auto-finalization cron failed"),
  );
});

/* -------------------- SOCKET ROOM MANAGER -------------------- */

class SocketRoomManager {
  constructor() {
    // Map: socketId -> { username, teamName, currentProjectId }
    this.connections = new Map();
    // Map: teamName-username -> Set<socketId>
    this.userSockets = new Map();
    // Map: projectRoomId -> Set of socketIds
    this.projectRooms = new Map();
  }

  addConnection(socketId, userData) {
    this.connections.set(socketId, userData);
    const key = `${userData.teamName}-${userData.username}`;
    const existing = this.userSockets.get(key);
    if (existing) {
      existing.add(socketId);
    } else {
      this.userSockets.set(key, new Set([socketId]));
    }
  }

  removeConnection(socketId) {
    const userData = this.connections.get(socketId);
    if (userData) {
      const key = `${userData.teamName}-${userData.username}`;
      const sockets = this.userSockets.get(key);
      if (sockets) {
        sockets.delete(socketId);
        if (sockets.size === 0) {
          this.userSockets.delete(key);
        }
      }
      this.connections.delete(socketId);
    }
  }

  updateCurrentProject(socketId, projectId) {
    const userData = this.connections.get(socketId);
    if (userData) {
      userData.currentProjectId = projectId;
    }
  }

  getProjectRoomId(teamName, projectId) {
    return `project:${teamName}:${projectId}`;
  }

  getTeamRoomId(teamName) {
    return `team:${teamName}`;
  }

  getUserSocketId(teamName, username) {
    const sockets = this.userSockets.get(`${teamName}-${username}`);
    if (!sockets || sockets.size === 0) return undefined;
    return sockets.values().next().value;
  }

  hasUserConnection(teamName, username) {
    const sockets = this.userSockets.get(`${teamName}-${username}`);
    return !!sockets && sockets.size > 0;
  }

  getConnection(socketId) {
    return this.connections.get(socketId);
  }

  getProjectUsers(teamName, projectId) {
    const roomId = this.getProjectRoomId(teamName, projectId);
    const users = new Set();

    for (const [socketId, userData] of this.connections.entries()) {
      if (
        userData.teamName === teamName &&
        userData.currentProjectId === projectId
      ) {
        users.add(userData.username);
      }
    }

    return Array.from(users);
  }
}

const roomManager = new SocketRoomManager();

/* -------------------- SOCKET AUTH MIDDLEWARE -------------------- */

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error("Authentication required"));
    }

    const actor = await resolveActorFromToken(token);
    socket.actor = actor;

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

    next();
  } catch (err) {
    logger.warn({ reason: err.message }, "Socket auth failed");
    next(new Error(err.message || "Invalid token"));
  }
});

/* -------------------- SOCKET EVENT HANDLERS -------------------- */

io.on("connection", (socket) => {
  registerCollabSocketHandlers(io, socket);

  if (!socket.user) {
    return;
  }

  const { username, teamName } = socket.user;

  console.log(`🔌 Client connected: ${username} from ${teamName}`);

  void authService
    .updateMemberActivity(teamName, username, true)
    .catch((error) => {
      console.error("Failed to mark member active:", error.message);
    });

  // Add connection to manager
  roomManager.addConnection(socket.id, {
    username,
    teamName,
    currentProjectId: null,
  });

  // Join team room (for team-wide notifications)
  const teamRoom = roomManager.getTeamRoomId(teamName);
  socket.join(teamRoom);

  const authorizeProject = async (projectId) => {
    if (!projectId) return null;
    return getProjectById(projectId, teamName);
  };

  // Notify team about user joining
  io.to(teamRoom).emit("user-online", {
    username,
    timestamp: Date.now(),
  });

  // Send current online team presence to the connecting user
  const onlineUsers = Array.from(roomManager.connections.values())
    .filter((connection) => connection.teamName === teamName)
    .map((connection) => connection.username);
  const uniqueOnlineUsers = Array.from(new Set(onlineUsers));
  socket.emit("team-presence", {
    teamName,
    users: uniqueOnlineUsers,
    timestamp: Date.now(),
  });

  /* ========== PROJECT ROOM MANAGEMENT ========== */

  socket.on("join-project", async ({ projectId }) => {
    if (!projectId) {
      socket.emit("error", { message: "Project ID required" });
      return;
    }

    try {
      const project = await authorizeProject(projectId);
      if (!project) {
        socket.emit("error", { message: "Project not found or access denied" });
        return;
      }

      const projectRoom = roomManager.getProjectRoomId(teamName, projectId);

      // Leave previous project room if any
      const currentConnection = roomManager.getConnection(socket.id);
      if (currentConnection?.currentProjectId) {
        const oldRoom = roomManager.getProjectRoomId(
          teamName,
          currentConnection.currentProjectId,
        );
        socket.leave(oldRoom);

        // Notify old room about user leaving
        socket.to(oldRoom).emit("user-left-project", {
          username,
          projectId: currentConnection.currentProjectId,
        });
      }

      // Join new project room
      socket.join(projectRoom);
      roomManager.updateCurrentProject(socket.id, projectId);

      console.log(`${username} joined project: ${projectId}`);

      // Send chat history
      const messages = await messageService.getProjectMessages(
        teamName,
        projectId,
        {
          limit: 100,
        },
      );

      socket.emit("chat-history", {
        projectId,
        messages: messages.reverse(),
      });

      // Notify others in the project room
      socket.to(projectRoom).emit("user-joined-project", {
        username,
        projectId,
        timestamp: Date.now(),
      });

      // Send active users list
      const activeUsers = roomManager.getProjectUsers(teamName, projectId);
      io.to(projectRoom).emit("active-users", {
        projectId,
        users: activeUsers,
      });

      // Acknowledge join
      socket.emit("project-joined", {
        projectId,
        success: true,
      });
    } catch (error) {
      console.error("Join project error:", error);
      socket.emit("error", {
        message: "Failed to join project",
        error: error.message,
      });
    }
  });

  socket.on("leave-project", ({ projectId }) => {
    if (!projectId) return;

    const projectRoom = roomManager.getProjectRoomId(teamName, projectId);
    socket.leave(projectRoom);
    roomManager.updateCurrentProject(socket.id, null);

    // Notify project room
    socket.to(projectRoom).emit("user-left-project", {
      username,
      projectId,
    });

    // Update active users
    const activeUsers = roomManager.getProjectUsers(teamName, projectId);
    io.to(projectRoom).emit("active-users", {
      projectId,
      users: activeUsers,
    });

    console.log(`${username} left project: ${projectId}`);
  });

  /* ========== CHAT MESSAGING ========== */

  socket.on("chat-message", async ({ projectId, text }) => {
    if (!projectId || !text?.trim()) {
      socket.emit("error", { message: "Invalid message data" });
      return;
    }

    try {
      const project = await authorizeProject(projectId);
      if (!project) {
        socket.emit("error", { message: "Project not found or access denied" });
        return;
      }

      // Save message to database
      const message = await messageService.createMessage({
        projectId,
        teamName,
        username,
        message: text.trim(),
        type: "user",
      });

      const projectRoom = roomManager.getProjectRoomId(teamName, projectId);

      // Broadcast to all users in the project room (including sender)
      io.to(projectRoom).emit("chat-message", {
        projectId,
        message: {
          _id: message._id,
          username: message.username,
          message: message.message,
          type: message.type,
          createdAt: message.createdAt,
        },
      });

      console.log(
        `Message in project ${projectId}: ${username}: ${text.substring(0, 50)}`,
      );
    } catch (error) {
      console.error("Chat message error:", error);
      socket.emit("error", {
        message: "Failed to send message",
        error: error.message,
      });
    }
  });

  socket.on("typing-start", ({ projectId }) => {
    if (!projectId) return;

    const connection = roomManager.getConnection(socket.id);
    if (connection?.currentProjectId !== projectId) return;
    const projectRoom = roomManager.getProjectRoomId(teamName, projectId);
    socket.to(projectRoom).emit("user-typing", {
      projectId,
      username,
      isTyping: true,
    });
  });

  socket.on("typing-stop", ({ projectId }) => {
    if (!projectId) return;

    const connection = roomManager.getConnection(socket.id);
    if (connection?.currentProjectId !== projectId) return;
    const projectRoom = roomManager.getProjectRoomId(teamName, projectId);
    socket.to(projectRoom).emit("user-typing", {
      projectId,
      username,
      isTyping: false,
    });
  });

  /* ========== CODE COLLABORATION ========== */

  socket.on("code-change", ({ projectId, delta, code, cursorPos }) => {
    if (!projectId) return;

    const connection = roomManager.getConnection(socket.id);
    if (connection?.currentProjectId !== projectId) return;
    const projectRoom = roomManager.getProjectRoomId(teamName, projectId);

    socket.to(projectRoom).emit("code-change", {
      projectId,
      delta,
      code,
      cursorPos,
      username,
    });
  });

  /* ========== VIDEO CALL SIGNALING ========== */

  const emitToUser = (targetUsername, event, payload) => {
    const targetSocketId = roomManager.getUserSocketId(
      teamName,
      targetUsername,
    );
    if (!targetSocketId) return false;
    io.to(targetSocketId).emit(event, payload);
    return true;
  };

  const scheduleCallCleanup = (callId) => {
    setTimeout(() => callService.cleanup(callId), 2000);
  };

  const handleCallTimeout = (callId) => {
    const call = callService.getCall(callId);
    if (!call || !["CALLING", "RINGING"].includes(call.status)) return;

    console.log(
      `📞 Call timeout: ${callId} (${call.caller} -> ${call.receivers?.join(", ") || call.receiver})`,
    );
    callService.setStatus(callId, "CANCELLED", { reason: "timeout" });
    const receivers = call.receivers?.length
      ? call.receivers
      : call.receiver
        ? [call.receiver]
        : [];
    receivers.forEach((receiverName) => {
      callService.releaseReceiver(callId, receiverName, "CANCELLED");
      emitToUser(receiverName, "call:cancel", {
        callId,
        from: call.caller,
        reason: "timeout",
      });
      emitToUser(receiverName, "end-call", { from: call.caller });
    });
    emitToUser(call.caller, "call:cancel", {
      callId,
      from: receivers[0] || "system",
      reason: "timeout",
    });
    emitToUser(call.caller, "end-call", { from: receivers[0] || "system" });
    scheduleCallCleanup(callId);
  };

  const findLegacyCall = (targetUsername) => {
    return callService.findActiveCallBetween(
      teamName,
      username,
      targetUsername,
    );
  };

  const handleCallInitiate = ({
    to,
    targets,
    offer,
    type = "video",
    callId,
  }) => {
    const requestedTargets = Array.isArray(targets) ? targets : to ? [to] : [];
    const uniqueTargets = Array.from(
      new Set(requestedTargets.filter(Boolean)),
    ).filter((username) => username !== socket.user.username);

    if (uniqueTargets.length === 0) {
      socket.emit("call:failed", {
        reason: "no-targets",
        message: "No call targets",
      });
      socket.emit("call-failed", { message: "No call targets" });
      return;
    }

    const onlineTargets = uniqueTargets.filter((user) =>
      roomManager.getUserSocketId(teamName, user),
    );

    if (onlineTargets.length === 0) {
      socket.emit("call:failed", {
        reason: "offline",
        message: "User not available",
      });
      socket.emit("call-failed", { message: "User not available" });
      return;
    }

    const { call, error, skipped } = callService.createCall({
      callId,
      caller: username,
      receivers: onlineTargets,
      type,
      teamName,
      callerSocketId: socket.id,
      receiverSocketId: null,
      offer,
    });

    if (error) {
      const message =
        error === "busy"
          ? "User is busy"
          : error === "no-targets"
            ? "No available targets"
            : "Call already exists";
      socket.emit("call:failed", { reason: error, message });
      socket.emit("call-failed", { message });
      return;
    }

    if (skipped?.length) {
      console.log(`📞 Call skipped busy users: ${skipped.join(", ")}`);
    }

    console.log(
      `📞 Call initiated: ${call.callId} (${username} -> ${call.receivers.join(", ")}, ${type})`,
    );
    callService.setStatus(call.callId, "RINGING");
    callService.startTimeout(call.callId, handleCallTimeout);

    socket.emit("call:initiated", {
      callId: call.callId,
      to: call.receivers.length === 1 ? call.receivers[0] : undefined,
      targets: call.receivers,
      type,
      skipped,
    });

    call.receivers.forEach((targetUser) => {
      const targetSocketId = roomManager.getUserSocketId(teamName, targetUser);
      if (!targetSocketId) return;

      io.to(targetSocketId).emit("call:incoming", {
        callId: call.callId,
        from: username,
        type,
        offer,
        startedAt: call.startedAt,
      });

      io.to(targetSocketId).emit("call:offer", {
        callId: call.callId,
        from: username,
        type,
        offer,
      });

      io.to(targetSocketId).emit("incoming-call", {
        from: username,
        offer,
        type,
        callerSocket: socket.id,
      });
    });
  };

  socket.on("call:initiate", handleCallInitiate);

  const handleCallAccept = ({ callId, answer }) => {
    const call = callService.getCall(callId);
    if (!call) {
      socket.emit("call:failed", {
        reason: "not-found",
        message: "Call not found",
      });
      socket.emit("call-failed", { message: "Call not found" });
      return;
    }
    if (call.receiver !== username && !call.receivers?.includes(username)) {
      socket.emit("call:failed", {
        reason: "forbidden",
        message: "Not authorized",
      });
      socket.emit("call-failed", { message: "Not authorized" });
      return;
    }
    if (!["CALLING", "RINGING"].includes(call.status)) {
      socket.emit("call:failed", {
        reason: "invalid-state",
        message: "Call not ringable",
      });
      return;
    }

    console.log(`📞 Call accepted: ${callId} by ${username}`);
    callService.clearTimeout(call);
    callService.setStatus(callId, "ACCEPTED", {
      answer,
      acceptedBy: username,
      receiver: username,
    });
    call.acceptedBy = username;
    call.receiver = username;

    emitToUser(call.caller, "call:accepted", {
      callId,
      from: username,
      type: call.type,
    });
    emitToUser(username, "call:accepted", {
      callId,
      from: username,
      type: call.type,
    });
    emitToUser(call.caller, "call:answer", { callId, from: username, answer });
    emitToUser(call.caller, "call-accepted", { answer, from: username });

    if (Array.isArray(call.receivers)) {
      call.receivers.forEach((receiverName) => {
        if (receiverName === username) return;
        callService.releaseReceiver(callId, receiverName, "CANCELLED");
        emitToUser(receiverName, "call:cancel", {
          callId,
          from: username,
          reason: "answered-elsewhere",
        });
        emitToUser(receiverName, "end-call", { from: username });
      });
      call.receivers = [username];
    }
  };

  socket.on("call:accept", handleCallAccept);

  const handleCallReject = ({ callId, reason }) => {
    const call = callService.getCall(callId);
    if (!call) return;
    if (call.receiver !== username && !call.receivers?.includes(username))
      return;
    if (call.status !== "RINGING") return;

    console.log(`📞 Call rejected: ${callId} by ${username}`);
    callService.releaseReceiver(callId, username, "REJECTED");

    const remainingReceivers = (call.receivers || []).filter(
      (receiverName) => receiverName !== username,
    );

    call.receivers = remainingReceivers;

    if (!call.acceptedBy && remainingReceivers.length === 0) {
      callService.clearTimeout(call);
      callService.setStatus(callId, "REJECTED", {
        reason: reason || "rejected",
      });
      emitToUser(call.caller, "call:reject", {
        callId,
        from: username,
        reason: reason || "rejected",
      });
      emitToUser(call.caller, "call-rejected", { from: username });
      scheduleCallCleanup(callId);
    }
  };

  socket.on("call:reject", handleCallReject);

  const handleCallCancel = ({ callId, reason }) => {
    const call = callService.getCall(callId);
    if (!call) return;
    if (call.caller !== username) return;
    if (!["CALLING", "RINGING"].includes(call.status)) return;

    console.log(`📞 Call cancelled: ${callId} by ${username}`);
    callService.clearTimeout(call);
    callService.setStatus(callId, "CANCELLED", {
      reason: reason || "cancelled",
    });

    const receivers = call.receivers?.length
      ? call.receivers
      : call.receiver
        ? [call.receiver]
        : [];
    receivers.forEach((receiverName) => {
      callService.releaseReceiver(callId, receiverName, "CANCELLED");
      emitToUser(receiverName, "call:cancel", {
        callId,
        from: username,
        reason: reason || "cancelled",
      });
      emitToUser(receiverName, "end-call", { from: username });
    });

    emitToUser(call.caller, "call:cancelled", {
      callId,
      from: username,
      reason: reason || "cancelled",
    });
    scheduleCallCleanup(callId);
  };

  socket.on("call:cancel", handleCallCancel);

  const handleCallEnd = ({ callId, reason }) => {
    const call = callService.getCall(callId);
    if (!call) return;
    if (call.caller !== username && call.receiver !== username) return;

    console.log(`📞 Call ended: ${callId} by ${username}`);
    callService.clearTimeout(call);
    callService.setStatus(callId, "ENDED", { reason: reason || "ended" });

    const otherUser = call.caller === username ? call.receiver : call.caller;
    emitToUser(otherUser, "call:end", {
      callId,
      from: username,
      reason: reason || "ended",
    });
    emitToUser(otherUser, "end-call", { from: username });
    scheduleCallCleanup(callId);
  };

  socket.on("call:end", handleCallEnd);

  const handleCallIceCandidate = ({ callId, candidate }) => {
    const call = callService.getCall(callId);
    if (!call) return;
    if (call.caller !== username && call.receiver !== username) return;
    if (!call.acceptedBy && username === call.caller) {
      // Broadcast caller ICE candidates to all ringing receivers
      (call.receivers || []).forEach((receiverName) => {
        emitToUser(receiverName, "call:ice-candidate", {
          callId,
          candidate,
          from: username,
        });
      });
      return;
    }

    const otherUser = call.caller === username ? call.receiver : call.caller;
    if (!otherUser) return;
    emitToUser(otherUser, "call:ice-candidate", {
      callId,
      candidate,
      from: username,
    });
  };

  socket.on("call:ice-candidate", handleCallIceCandidate);

  socket.on("call:offer", ({ callId, offer }) => {
    const call = callService.getCall(callId);
    if (!call) return;
    if (call.caller !== username && call.receiver !== username) return;
    if (call.status !== "ACCEPTED") return;
    const otherUser = call.caller === username ? call.receiver : call.caller;
    emitToUser(otherUser, "call:offer", {
      callId,
      offer,
      from: username,
      type: call.type,
    });
  });

  socket.on("call:answer", ({ callId, answer }) => {
    const call = callService.getCall(callId);
    if (!call) return;
    if (call.caller !== username && call.receiver !== username) return;
    if (call.status !== "ACCEPTED") return;
    const otherUser = call.caller === username ? call.receiver : call.caller;
    emitToUser(otherUser, "call:answer", { callId, answer, from: username });
  });

  /* ===== Legacy WebRTC events (backward compatibility) ===== */
  socket.on(
    "call-user",
    ({ username: targetUsername, offer, type = "video" }) => {
      handleCallInitiate({ to: targetUsername, offer, type });
    },
  );

  socket.on("call-accepted", ({ to, answer }) => {
    const legacyCall = findLegacyCall(to);
    if (!legacyCall) {
      socket.emit("call-failed", { message: "Call not found" });
      return;
    }
    handleCallAccept({ callId: legacyCall.callId, answer });
  });

  socket.on("call-rejected", ({ to }) => {
    const legacyCall = findLegacyCall(to);
    if (!legacyCall) return;
    handleCallReject({ callId: legacyCall.callId, reason: "rejected" });
  });

  socket.on("ice-candidate", ({ to, candidate }) => {
    const legacyCall = findLegacyCall(to);
    if (!legacyCall) return;
    handleCallIceCandidate({ callId: legacyCall.callId, candidate });
  });

  socket.on("end-call", ({ to }) => {
    const legacyCall = findLegacyCall(to);
    if (!legacyCall) return;
    handleCallEnd({ callId: legacyCall.callId, reason: "ended" });
  });

  /* ========== AI CODE REVIEW ========== */
  socket.on("get-review", async ({ projectId, code, language }) => {
    if (!projectId || !code) {
      socket.emit("error", { message: "Invalid review request" });
      return;
    }

    try {
      const project = await authorizeProject(projectId);
      if (!project) {
        socket.emit("error", { message: "Project not found or access denied" });
        return;
      }

      console.log(`Generating AI review for project ${projectId}`);

      // Import AI service
      const { default: AIService } = await import(
        "./src/services/ai.service.js"
      );
      const result = await AIService.reviewCode(code, language);
      const projectRoom = roomManager.getProjectRoomId(teamName, projectId);

      io.to(projectRoom).emit("code-review", {
        projectId,
        success: result.success,
        review: result.review,
        reason: result.reason,
      });

      console.log(
        `Review sent to project ${projectId} | success=${result.success}`,
      );
    } catch (error) {
      console.error("AI review error:", error);

      const projectRoom = roomManager.getProjectRoomId(teamName, projectId);
      io.to(projectRoom).emit("code-review", {
        projectId,
        success: false,
        review: "⚠️ AI review unavailable. Using offline analysis.",
        reason: "AI_FAILED",
      });
    }
  });

  /* ========== DISCONNECT ========== */

  socket.on("disconnect", (reason) => {
    console.log(`🔌 Client disconnected: ${username} (${reason})`);

    const connection = roomManager.getConnection(socket.id);
    roomManager.removeConnection(socket.id);
    const isStillOnline = roomManager.hasUserConnection(teamName, username);

    if (!isStillOnline) {
      void authService
        .updateMemberActivity(teamName, username, false)
        .catch((error) => {
          console.error("Failed to mark member inactive:", error.message);
        });
    }

    const activeCall = callService.findActiveCallByUser(teamName, username);
    if (
      activeCall &&
      !["REJECTED", "CANCELLED", "ENDED", "FAILED"].includes(activeCall.status)
    ) {
      callService.clearTimeout(activeCall);
      callService.setStatus(activeCall.callId, "ENDED", {
        reason: "user-disconnected",
      });
      const otherUser =
        activeCall.caller === username
          ? activeCall.receiver
          : activeCall.caller;
      emitToUser(otherUser, "call:user-disconnected", {
        callId: activeCall.callId,
        from: username,
        reason: "user-disconnected",
      });
      emitToUser(otherUser, "call:end", {
        callId: activeCall.callId,
        from: username,
        reason: "user-disconnected",
      });
      emitToUser(otherUser, "end-call", { from: username });
      scheduleCallCleanup(activeCall.callId);
    }

    if (connection?.currentProjectId) {
      const projectRoom = roomManager.getProjectRoomId(
        teamName,
        connection.currentProjectId,
      );
      const activeUsers = roomManager.getProjectUsers(
        teamName,
        connection.currentProjectId,
      );
      const stillInProject = activeUsers.includes(username);

      // Notify project room
      if (!stillInProject) {
        socket.to(projectRoom).emit("user-left-project", {
          username,
          projectId: connection.currentProjectId,
        });
      }

      // Update active users
      io.to(projectRoom).emit("active-users", {
        projectId: connection.currentProjectId,
        users: activeUsers,
      });
    }

    // Notify team
    if (!isStillOnline) {
      const teamRoom = roomManager.getTeamRoomId(teamName);
      io.to(teamRoom).emit("user-offline", {
        username,
        timestamp: Date.now(),
      });
    }
  });

  /* ========== ERROR HANDLING ========== */

  socket.on("error", (error) => {
    logger.error({ err: error, username, socketId: socket.id }, "Socket error");
  });
});

/* -------------------- START SERVER & GRACEFUL SHUTDOWN -------------------- */

let isShuttingDown = false;

export const gracefulShutdown = async ({
  signal = "SIGTERM",
  exitCode = 0,
  fatalError = null,
} = {}) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  if (fatalError) {
    fatalLogger.fatal({ err: fatalError, signal }, "Fatal process error");
  } else {
    logger.info({ signal }, "Graceful shutdown initiated");
  }

  const forceTimer = setTimeout(async () => {
    await flushLogs();
    process.exit(exitCode || 1);
  }, 10000);
  if (typeof forceTimer.unref === "function") {
    forceTimer.unref();
  }

  try {
    await new Promise((resolve) => {
      if (io && typeof io.close === "function") {
        io.close(() => resolve());
      } else {
        resolve();
      }
    });

    await new Promise((resolve) => {
      if (server.listening) {
        server.close(() => resolve());
      } else {
        resolve();
      }
    });

    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }

    if (typeof redisWrapper?.disconnect === "function") {
      await redisWrapper.disconnect().catch(() => {});
    }
  } catch (shutdownErr) {
    fatalLogger.fatal({ err: shutdownErr }, "Error during graceful shutdown");
    exitCode = 1;
  } finally {
    clearTimeout(forceTimer);
    await flushLogs();
    process.exit(exitCode);
  }
};

process.on("unhandledRejection", (reason) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  gracefulShutdown({ signal: "unhandledRejection", exitCode: 1, fatalError: err });
});

process.on("uncaughtException", (err) => {
  gracefulShutdown({ signal: "uncaughtException", exitCode: 1, fatalError: err });
});

process.on("SIGINT", () => {
  gracefulShutdown({ signal: "SIGINT", exitCode: 0 });
});

process.on("SIGTERM", () => {
  gracefulShutdown({ signal: "SIGTERM", exitCode: 0 });
});

server.listen(config.PORT, () => {
  logger.info({ port: config.PORT }, "Server running");
});

export { io, roomManager, server };
