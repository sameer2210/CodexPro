import mongoose from "mongoose";
import authService from "../../services/auth.service.js";
import messageService from "../../services/message.service.js";
import { getProjectById } from "../../services/project.service.js";
import roomManager from "../socketRooms.js";
import { checkSocketRate, clearSocketRateBuckets } from "../socketRateLimit.js";

const MAX_CODE_BYTES = 200 * 1024;
const MAX_DELTA_BYTES = 32 * 1024;

export const registerProjectHandlers = (io, socket) => {
  if (!socket.user) return;
  const { username, teamName } = socket.user;

  void authService
    .updateMemberActivity(teamName, username, true)
    .catch(() => {});

  roomManager.addConnection(socket.id, {
    username,
    teamName,
    currentProjectId: null,
  });

  const teamRoom = roomManager.getTeamRoomId(teamName);
  socket.join(teamRoom);

  const authorizeProject = async (projectId) => {
    if (!projectId || !mongoose.Types.ObjectId.isValid(projectId)) return null;
    return getProjectById(projectId, teamName);
  };

  io.to(teamRoom).emit("user-online", {
    username,
    timestamp: Date.now(),
  });

  const onlineUsers = Array.from(roomManager.connections.values())
    .filter((connection) => connection.teamName === teamName)
    .map((connection) => connection.username);
  socket.emit("team-presence", {
    teamName,
    users: Array.from(new Set(onlineUsers)),
    timestamp: Date.now(),
  });

  socket.on("join-project", async ({ projectId } = {}) => {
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
      const currentConnection = roomManager.getConnection(socket.id);
      if (currentConnection?.currentProjectId) {
        const oldRoom = roomManager.getProjectRoomId(
          teamName,
          currentConnection.currentProjectId,
        );
        socket.leave(oldRoom);
        socket.to(oldRoom).emit("user-left-project", {
          username,
          projectId: currentConnection.currentProjectId,
        });
      }

      socket.join(projectRoom);
      roomManager.updateCurrentProject(socket.id, projectId);

      const messages = await messageService.getProjectMessages(
        teamName,
        projectId,
        { limit: 100 },
      );

      socket.emit("chat-history", {
        projectId,
        messages: messages.reverse(),
      });

      socket.to(projectRoom).emit("user-joined-project", {
        username,
        projectId,
        timestamp: Date.now(),
      });

      const activeUsers = roomManager.getProjectUsers(teamName, projectId);
      io.to(projectRoom).emit("active-users", {
        projectId,
        users: activeUsers,
      });

      socket.emit("project-joined", {
        projectId,
        success: true,
      });
    } catch {
      socket.emit("error", {
        message: "Failed to join project",
      });
    }
  });

  socket.on("leave-project", ({ projectId } = {}) => {
    if (!projectId) return;
    const projectRoom = roomManager.getProjectRoomId(teamName, projectId);
    socket.leave(projectRoom);
    roomManager.updateCurrentProject(socket.id, null);

    socket.to(projectRoom).emit("user-left-project", {
      username,
      projectId,
    });

    const activeUsers = roomManager.getProjectUsers(teamName, projectId);
    io.to(projectRoom).emit("active-users", {
      projectId,
      users: activeUsers,
    });
  });

  socket.on("chat-message", async ({ projectId, text, clientMessageId } = {}) => {
    if (!projectId || typeof text !== "string" || !text.trim() || text.trim().length > 5000) {
      socket.emit("error", { message: "Invalid message data" });
      return;
    }
    if (!(await checkSocketRate(`proj-chat:${socket.id}`, 20, 10_000))) {
      socket.emit("error", { message: "Message rate limit exceeded" });
      return;
    }

    try {
      const project = await authorizeProject(projectId);
      if (!project) {
        socket.emit("error", { message: "Project not found or access denied" });
        return;
      }

      const message = await messageService.createMessage({
        projectId,
        teamName,
        username,
        message: text.trim(),
        type: "user",
        clientMessageId: clientMessageId || null,
      });

      const projectRoom = roomManager.getProjectRoomId(teamName, projectId);
      io.to(projectRoom).emit("chat-message", {
        projectId,
        message: {
          _id: message._id,
          username: message.username,
          message: message.message,
          type: message.type,
          clientMessageId: message.clientMessageId || null,
          createdAt: message.createdAt,
        },
      });
    } catch {
      socket.emit("error", {
        message: "Failed to send message",
      });
    }
  });

  socket.on("typing-start", ({ projectId } = {}) => {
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

  socket.on("typing-stop", ({ projectId } = {}) => {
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

  socket.on("code-change", async ({ projectId, delta, code, cursorPos } = {}) => {
    if (!projectId || typeof projectId !== "string") return;
    const connection = roomManager.getConnection(socket.id);
    if (connection?.currentProjectId !== projectId) return;
    if (typeof code === "string" && Buffer.byteLength(code, "utf8") > MAX_CODE_BYTES) {
      socket.emit("error", { message: "Code payload exceeds maximum size" });
      return;
    }
    if (delta && Buffer.byteLength(JSON.stringify(delta), "utf8") > MAX_DELTA_BYTES) {
      socket.emit("error", { message: "Delta payload exceeds maximum size" });
      return;
    }
    if (!(await checkSocketRate(`proj-code:${socket.id}`, 80, 5_000))) {
      return;
    }
    const projectRoom = roomManager.getProjectRoomId(teamName, projectId);

    socket.to(projectRoom).emit("code-change", {
      projectId,
      delta,
      code,
      cursorPos,
      username,
    });
  });

  socket.on("get-review", async ({ projectId, code, language } = {}) => {
    if (!projectId || typeof code !== "string" || !code.trim()) {
      socket.emit("error", { message: "Invalid review request" });
      return;
    }
    if (Buffer.byteLength(code, "utf8") > MAX_CODE_BYTES) {
      socket.emit("error", { message: "Code payload too large for review" });
      return;
    }
    if (!(await checkSocketRate(`proj-review:${teamName}:${username}`, 5, 300_000))) {
      socket.emit("error", { message: "AI review rate limit exceeded. Please wait." });
      return;
    }

    try {
      const project = await authorizeProject(projectId);
      if (!project) {
        socket.emit("error", { message: "Project not found or access denied" });
        return;
      }

      const { default: AIService } = await import("../../services/ai.service.js");
      const result = await AIService.reviewCode(code, language);
      const projectRoom = roomManager.getProjectRoomId(teamName, projectId);

      io.to(projectRoom).emit("code-review", {
        projectId,
        success: result.success,
        review: result.review,
        reason: result.reason,
      });
    } catch {
      const projectRoom = roomManager.getProjectRoomId(teamName, projectId);
      io.to(projectRoom).emit("code-review", {
        projectId,
        success: false,
        review: "⚠️ AI review unavailable. Using offline analysis.",
        reason: "AI_FAILED",
      });
    }
  });

  socket.on("disconnect", () => {
    clearSocketRateBuckets(`proj-chat:${socket.id}`);
    clearSocketRateBuckets(`proj-code:${socket.id}`);
    const connection = roomManager.getConnection(socket.id);
    roomManager.removeConnection(socket.id);
    const isStillOnline = roomManager.hasUserConnection(teamName, username);

    if (!isStillOnline) {
      void authService
        .updateMemberActivity(teamName, username, false)
        .catch(() => {});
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
      if (!activeUsers.includes(username)) {
        socket.to(projectRoom).emit("user-left-project", {
          username,
          projectId: connection.currentProjectId,
        });
      }
      io.to(projectRoom).emit("active-users", {
        projectId: connection.currentProjectId,
        users: activeUsers,
      });
    }

    if (!isStillOnline) {
      io.to(teamRoom).emit("user-offline", {
        username,
        timestamp: Date.now(),
      });
    }
  });
};
