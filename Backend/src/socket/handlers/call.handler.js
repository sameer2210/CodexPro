import callService from "../../services/call.service.js";
import roomManager from "../socketRooms.js";
import { checkSocketRate } from "../socketRateLimit.js";

const MAX_SIGNAL_BYTES = 64 * 1024;
const isSignalWithinBounds = (val) =>
  !val || Buffer.byteLength(JSON.stringify(val), "utf8") <= MAX_SIGNAL_BYTES;

export const registerCallHandlers = (io, socket) => {
  if (!socket.user) return;
  const { username, teamName } = socket.user;

  const isCallParticipant = (call) =>
    Boolean(
      call &&
        call.teamName === teamName &&
        (call.caller === username ||
          call.receiver === username ||
          call.receivers?.includes(username)),
    );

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

  const findLegacyCall = (targetUsername) =>
    callService.findActiveCallBetween(teamName, username, targetUsername);

  const handleCallInitiate = async ({
    to,
    targets,
    offer,
    type = "video",
    callId,
  } = {}) => {
    if (!(await checkSocketRate(`call-init:${teamName}:${username}`, 10, 60_000))) {
      socket.emit("call:failed", {
        reason: "rate-limit",
        message: "Too many call attempts. Please wait.",
      });
      return;
    }
    if (!["audio", "video"].includes(type) || !isSignalWithinBounds(offer)) {
      socket.emit("call:failed", {
        reason: "invalid-payload",
        message: "Invalid call parameters",
      });
      return;
    }
    const requestedTargets = Array.isArray(targets) ? targets.slice(0, 10) : to ? [to] : [];
    const uniqueTargets = Array.from(
      new Set(requestedTargets.filter((t) => typeof t === "string" && t.trim())),
    ).filter((target) => target !== username);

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

    const { call, error } = callService.createCall({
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

    callService.setStatus(call.callId, "RINGING");
    callService.startTimeout(call.callId, handleCallTimeout);

    socket.emit("call:initiated", {
      callId: call.callId,
      to: call.receivers.length === 1 ? call.receivers[0] : undefined,
      targets: call.receivers,
      type,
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

  const handleCallAccept = ({ callId, answer } = {}) => {
    if (!isSignalWithinBounds(answer)) return;
    const call = callService.getCall(callId);
    if (!call || call.teamName !== teamName) {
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

  const handleCallReject = ({ callId, reason } = {}) => {
    const call = callService.getCall(callId);
    if (!call) return;
    if (call.receiver !== username && !call.receivers?.includes(username))
      return;
    if (call.status !== "RINGING") return;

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

  const handleCallCancel = ({ callId, reason } = {}) => {
    const call = callService.getCall(callId);
    if (!call || call.caller !== username) return;
    if (!["CALLING", "RINGING"].includes(call.status)) return;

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

  const handleCallEnd = ({ callId, reason } = {}) => {
    const call = callService.getCall(callId);
    if (!call) return;
    if (call.caller !== username && call.receiver !== username) return;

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

  const handleCallIceCandidate = async ({ callId, candidate } = {}) => {
    if (!isSignalWithinBounds(candidate)) return;
    if (!(await checkSocketRate(`call-ice:${socket.id}`, 150, 10_000))) return;
    const call = callService.getCall(callId);
    if (!isCallParticipant(call)) return;
    if (call.caller !== username && call.receiver !== username) return;
    if (!call.acceptedBy && username === call.caller) {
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

  socket.on("call:offer", ({ callId, offer } = {}) => {
    const call = callService.getCall(callId);
    if (!call || call.status !== "ACCEPTED") return;
    if (call.caller !== username && call.receiver !== username) return;
    const otherUser = call.caller === username ? call.receiver : call.caller;
    emitToUser(otherUser, "call:offer", {
      callId,
      offer,
      from: username,
      type: call.type,
    });
  });

  socket.on("call:answer", ({ callId, answer } = {}) => {
    const call = callService.getCall(callId);
    if (!call || call.status !== "ACCEPTED") return;
    if (call.caller !== username && call.receiver !== username) return;
    const otherUser = call.caller === username ? call.receiver : call.caller;
    emitToUser(otherUser, "call:answer", { callId, answer, from: username });
  });

  socket.on("call-user", ({ username: targetUsername, offer, type = "video" } = {}) => {
    handleCallInitiate({ to: targetUsername, offer, type });
  });

  socket.on("call-accepted", ({ to, answer } = {}) => {
    const legacyCall = findLegacyCall(to);
    if (!legacyCall) {
      socket.emit("call-failed", { message: "Call not found" });
      return;
    }
    handleCallAccept({ callId: legacyCall.callId, answer });
  });

  socket.on("call-rejected", ({ to } = {}) => {
    const legacyCall = findLegacyCall(to);
    if (legacyCall) handleCallReject({ callId: legacyCall.callId, reason: "rejected" });
  });

  socket.on("ice-candidate", ({ to, candidate } = {}) => {
    const legacyCall = findLegacyCall(to);
    if (legacyCall) handleCallIceCandidate({ callId: legacyCall.callId, candidate });
  });

  socket.on("end-call", ({ to } = {}) => {
    const legacyCall = findLegacyCall(to);
    if (legacyCall) handleCallEnd({ callId: legacyCall.callId, reason: "ended" });
  });

  socket.on("disconnect", () => {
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
  });
};
