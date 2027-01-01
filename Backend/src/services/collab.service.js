import crypto from "crypto";
import mongoose from "mongoose";
import { AppError } from "../common/errors/AppError.js";
import CollabInvitation from "../models/collabInvitation.model.js";
import CollabMessage from "../models/collabMessage.model.js";
import CollabRoom from "../models/collabRoom.model.js";
import Project from "../models/project.model.js";
import User from "../models/user.js";
import { areAcceptedFriends } from "./friend.service.js";
import { getProjectById } from "./project.service.js";
import executionService from "./execution/execution.service.js";
import collabDocumentManager from "./collabOt.service.js";
import {
  createNotificationSafe,
  updateNotificationActionStatus,
} from "./notification.service.js";

const ALLOWED_LANGUAGES = ["javascript", "typescript", "python", "cpp", "java"];

const isReplicaSetConnected = () => {
  const topologyType =
    mongoose.connection?.client?.topology?.description?.type || "";
  return topologyType.includes("ReplicaSet") || topologyType === "Sharded";
};

const runWithOptionalTransaction = async (fn) => {
  if (!isReplicaSetConnected()) {
    return fn(null);
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};

const syncProjectCollaborator = async (projectId, actor, session = null) => {
  if (!projectId || !actor || actor.actorType !== "individual" || !actor.userId) {
    return;
  }
  await Project.updateOne(
    {
      _id: projectId,
      ownerType: "individual",
      ownerId: { $ne: actor.userId },
      "collaborators.userId": { $ne: actor.userId },
    },
    {
      $push: {
        collaborators: {
          userId: actor.userId,
          role: "editor",
          addedAt: new Date(),
        },
      },
    },
    session ? { session } : undefined,
  );
};

const hashToken = (rawToken) =>
  crypto.createHash("sha256").update(String(rawToken)).digest("hex");

export const isOwnerOrTeamAdmin = (room, actor) => {
  if (!room || !actor) return false;
  if (room.roomType === "team") {
    return (
      actor.actorType === "team" &&
      Boolean(actor.isAdmin) &&
      String(room.teamId) === String(actor.teamId)
    );
  }
  return room.ownerActorKey === actor.actorKey;
};

export const hasRoomAccess = (room, actor) => {
  if (!room || !actor) return false;

  const participant = (room.participants || []).find(
    (p) => p.actorKey === actor.actorKey,
  );
  if (participant?.status === "removed") {
    return false;
  }

  if (room.roomType === "team") {
    return (
      actor.actorType === "team" &&
      String(room.teamId) === String(actor.teamId)
    );
  }

  if (room.ownerActorKey === actor.actorKey) return true;
  return participant?.status === "active";
};

export const ensureProjectCollabRoom = async (projectId, actor) => {
  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    throw new AppError("Invalid project ID", 400, "VALIDATION_ERROR");
  }

  const project =
    actor.actorType === "team"
      ? await getProjectById(projectId, actor.teamName)
      : await Project.findOne({
          _id: projectId,
          ownerId: actor.userId,
          ownerType: "individual",
        }).lean();

  if (!project) {
    if (actor.actorType === "individual" && actor.userId) {
      const existingRoom = await CollabRoom.findOne({
        linkedProjectId: projectId,
        status: "active",
      }).lean();
      if (existingRoom && hasRoomAccess(existingRoom, actor)) {
        const isCollaborator = await Project.exists({
          _id: projectId,
          ownerType: "individual",
          "collaborators.userId": actor.userId,
        });
        if (isCollaborator) {
          return existingRoom;
        }
      }
    }
    const exists = await Project.exists({ _id: projectId });
    if (exists) {
      throw new AppError("Access denied to this project", 403, "FORBIDDEN");
    }
    throw new AppError("Project not found", 404, "PROJECT_NOT_FOUND");
  }

  let room = await CollabRoom.findOne({
    linkedProjectId: project._id,
    status: "active",
  }).lean();

  if (room) {
    if (!hasRoomAccess(room, actor)) {
      throw new AppError(
        "Access denied to project collaboration room",
        403,
        "FORBIDDEN",
      );
    }
    return room;
  }

  const initialParticipant = {
    actorKey: actor.actorKey,
    actorType: actor.actorType,
    userId: actor.userId || null,
    memberId: actor.memberId || null,
    teamName: actor.teamName || null,
    displayName: actor.displayName,
    role: "owner",
    status: "active",
    joinedAt: new Date(),
  };

  const created = await CollabRoom.create({
    name: `${project.name} · Live Collab`.slice(0, 120),
    description: `Live collaboration room for ${project.name}`,
    roomType: actor.actorType,
    status: "active",
    ownerActorKey: actor.actorKey,
    ownerUserId: actor.actorType === "individual" ? actor.userId : null,
    teamId: actor.actorType === "team" ? actor.teamId : null,
    teamName: actor.actorType === "team" ? actor.teamName : null,
    createdByMemberId: actor.memberId || null,
    linkedProjectId: project._id,
    language: "javascript",
    code: project.code || "// Welcome to CodeX Live Collaboration\n",
    docVersion: 0,
    participants: [initialParticipant],
  });

  return created.toObject();
};

export const assertRoomAccess = async (
  roomId,
  actor,
  { requireOwnerOrAdmin = false, allowClosed = false } = {},
) => {
  if (!mongoose.Types.ObjectId.isValid(roomId)) {
    throw new AppError("Invalid room ID", 400, "VALIDATION_ERROR");
  }
  const room = await CollabRoom.findById(roomId);
  if (!room) {
    throw new AppError("Collab room not found", 404, "ROOM_NOT_FOUND");
  }
  if (!allowClosed && room.status !== "active") {
    throw new AppError("Collab room is closed", 410, "ROOM_CLOSED");
  }
  if (!hasRoomAccess(room, actor)) {
    throw new AppError("Access denied to this Collab room", 403, "FORBIDDEN");
  }
  if (requireOwnerOrAdmin && !isOwnerOrTeamAdmin(room, actor)) {
    throw new AppError(
      "Only room owner or Team Admin can perform this action",
      403,
      "FORBIDDEN",
    );
  }
  return room;
};

export const listRoomsForActor = async (actor) => {
  if (actor.actorType === "team") {
    return CollabRoom.find({
      roomType: "team",
      teamId: actor.teamId,
      participants: {
        $not: {
          $elemMatch: { actorKey: actor.actorKey, status: "removed" },
        },
      },
    })
      .select("-code")
      .sort({ status: 1, updatedAt: -1 })
      .limit(30)
      .lean();
  }

  return CollabRoom.find({
    roomType: "individual",
    $or: [
      { ownerActorKey: actor.actorKey },
      {
        participants: {
          $elemMatch: { actorKey: actor.actorKey, status: "active" },
        },
      },
    ],
  })
    .select("-code")
    .sort({ status: 1, updatedAt: -1 })
    .limit(30)
    .lean();
};

export const createCollabRoom = async (actor, payload = {}) => {
  const name = String(payload.name || "").trim();
  if (!name) {
    throw new AppError("Room name is required", 400, "VALIDATION_ERROR");
  }

  if (actor.actorType === "team" && !actor.isAdmin) {
    throw new AppError(
      "Only a Team Admin can create a Team Collab Room",
      403,
      "TEAM_ADMIN_REQUIRED",
    );
  }

  const language = ALLOWED_LANGUAGES.includes(payload.language)
    ? payload.language
    : "javascript";

  let initialCode =
    typeof payload.initialCode === "string"
      ? payload.initialCode.slice(0, 200_000)
      : "// Welcome to CodeX Collab Room\n";
  let linkedProjectId = null;

  if (payload.linkedProjectId) {
    if (!mongoose.Types.ObjectId.isValid(payload.linkedProjectId)) {
      throw new AppError("Invalid linked project ID", 400, "VALIDATION_ERROR");
    }
    if (actor.actorType === "team") {
      const proj = await getProjectById(payload.linkedProjectId, actor.teamName);
      if (!proj) {
        throw new AppError("Linked project not found", 404, "PROJECT_NOT_FOUND");
      }
      linkedProjectId = proj._id;
      if (proj.code) initialCode = proj.code;
    } else {
      const proj = await Project.findOne({
        _id: payload.linkedProjectId,
        ownerType: "individual",
        ownerId: actor.userId,
      }).lean();
      if (!proj) {
        throw new AppError("Linked project not found", 404, "PROJECT_NOT_FOUND");
      }
      linkedProjectId = proj._id;
      if (proj.code) initialCode = proj.code;
    }
  }

  const room = await CollabRoom.create({
    name: name.slice(0, 120),
    description: String(payload.description || "").trim().slice(0, 500),
    roomType: actor.actorType,
    status: "active",
    ownerActorKey: actor.actorKey,
    ownerUserId: actor.actorType === "individual" ? actor.userId : null,
    teamId: actor.actorType === "team" ? actor.teamId : null,
    teamName: actor.actorType === "team" ? actor.teamName : null,
    createdByMemberId: actor.actorType === "team" ? actor.memberId : null,
    linkedProjectId,
    language,
    code: initialCode,
    docVersion: 0,
    participants: [
      {
        actorKey: actor.actorKey,
        actorType: actor.actorType,
        userId: actor.userId || null,
        memberId: actor.memberId || null,
        teamName: actor.teamName || null,
        displayName: actor.displayName,
        role: "owner",
        status: "active",
        joinedAt: new Date(),
      },
    ],
  });

  return room.toObject();
};

export const getRoomDetails = async (roomId, actor) => {
  const room = await assertRoomAccess(roomId, actor, { allowClosed: true });
  const liveState = await collabDocumentManager.getOrLoad(room._id);
  const obj = room.toObject();
  if (liveState) {
    obj.code = liveState.code;
    obj.docVersion = liveState.docVersion;
    obj.language = liveState.language;
  }
  return {
    room: obj,
    myActorKey: actor.actorKey,
    permissions: {
      isOwnerOrAdmin: isOwnerOrTeamAdmin(room, actor),
      canEdit: room.status === "active",
      canInvite: isOwnerOrTeamAdmin(room, actor) && room.status === "active",
      canClose: isOwnerOrTeamAdmin(room, actor) && room.status === "active",
    },
  };
};

export const joinRoom = async (roomId, actor) => {
  const room = await assertRoomAccess(roomId, actor);
  const existing = (room.participants || []).find(
    (p) => p.actorKey === actor.actorKey,
  );

  if (!existing) {
    const activeCount = (room.participants || []).filter(
      (p) => p.status === "active",
    ).length;
    if (activeCount >= room.maxParticipants) {
      throw new AppError("Room is at maximum capacity", 409, "ROOM_FULL");
    }

    await CollabRoom.updateOne(
      {
        _id: room._id,
        status: "active",
        "participants.actorKey": { $ne: actor.actorKey },
      },
      {
        $push: {
          participants: {
            actorKey: actor.actorKey,
            actorType: actor.actorType,
            userId: actor.userId || null,
            memberId: actor.memberId || null,
            teamName: actor.teamName || null,
            displayName: actor.displayName,
            role: isOwnerOrTeamAdmin(room, actor) ? "owner" : "editor",
            status: "active",
            joinedAt: new Date(),
          },
        },
      },
    );
  } else if (existing.status === "left") {
    await CollabRoom.updateOne(
      {
        _id: room._id,
        "participants.actorKey": actor.actorKey,
        "participants.status": "left",
      },
      {
        $set: {
          "participants.$.status": "active",
          "participants.$.leftAt": null,
          "participants.$.joinedAt": new Date(),
        },
      },
    );
  }

  return getRoomDetails(room._id, actor);
};

export const leaveRoom = async (roomId, actor) => {
  const room = await assertRoomAccess(roomId, actor, { allowClosed: true });
  const participant = room.participants.find(
    (p) => p.actorKey === actor.actorKey,
  );
  if (participant && participant.role !== "owner") {
    participant.status = "left";
    participant.leftAt = new Date();
    await room.save();
    if (room.linkedProjectId && actor.actorType === "individual" && actor.userId) {
      await Project.updateOne(
        { _id: room.linkedProjectId },
        { $pull: { collaborators: { userId: actor.userId } } },
      );
    }
  }
  return { left: true };
};

export const removeParticipant = async (roomId, targetActorKey, actor) => {
  const room = await assertRoomAccess(roomId, actor, {
    requireOwnerOrAdmin: true,
    allowClosed: true,
  });
  if (targetActorKey === room.ownerActorKey) {
    throw new AppError("Cannot remove room owner", 400, "INVALID_OPERATION");
  }
  const participant = room.participants.find(
    (p) => p.actorKey === targetActorKey,
  );
  if (participant) {
    participant.status = "removed";
    participant.leftAt = new Date();
  } else {
    room.participants.push({
      actorKey: targetActorKey,
      actorType: room.roomType,
      displayName: "Removed User",
      role: "viewer",
      status: "removed",
      leftAt: new Date(),
    });
  }
  await room.save();
  if (room.linkedProjectId && targetActorKey.startsWith("user:")) {
    const targetUserId = targetActorKey.slice(5);
    if (mongoose.Types.ObjectId.isValid(targetUserId)) {
      await Project.updateOne(
        { _id: room.linkedProjectId },
        { $pull: { collaborators: { userId: targetUserId } } },
      );
    }
  }
  return { removed: true, targetActorKey };
};

export const closeCollabRoom = async (roomId, actor) => {
  const room = await assertRoomAccess(roomId, actor, {
    requireOwnerOrAdmin: true,
    allowClosed: true,
  });
  await collabDocumentManager.closeRoom(room._id);
  room.status = "closed";
  room.closedAt = new Date();
  await room.save();
  await CollabInvitation.updateMany(
    { roomId: room._id, status: "pending" },
    { $set: { status: "revoked" } },
  );
  if (room.linkedProjectId) {
    await Project.updateOne(
      { _id: room.linkedProjectId },
      { $set: { collaborators: [] } },
    );
  }
  return { closed: true, roomId: String(room._id) };
};

export const createRoomInvitation = async (roomId, actor, payload = {}) => {
  const room = await assertRoomAccess(roomId, actor, {
    requireOwnerOrAdmin: true,
  });

  let inviteeUserId = null;
  let inviteeEmail = payload.inviteeEmail
    ? String(payload.inviteeEmail).trim().toLowerCase()
    : null;

  if (inviteeEmail) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(inviteeEmail)) {
      throw new AppError(
        "Please provide a valid email address",
        400,
        "INVALID_EMAIL",
      );
    }

    const matchedByEmail = await User.findOne({ emailId: inviteeEmail })
      .select("_id")
      .lean();
    if (matchedByEmail?._id) {
      const isAlreadyMember = (room.participants || []).some(
        (p) =>
          p.status === "active" &&
          p.userId &&
          String(p.userId) === String(matchedByEmail._id),
      );
      if (isAlreadyMember) {
        throw new AppError(
          "User is already a member of this collaboration space",
          409,
          "ALREADY_MEMBER",
        );
      }
    }

    const dupEmail = await CollabInvitation.findOne({
      roomId: room._id,
      inviteeEmail,
      status: "pending",
      expiresAt: { $gt: new Date() },
    }).lean();
    if (dupEmail) {
      throw new AppError(
        "Active invitation already exists for this email",
        409,
        "DUPLICATE_INVITATION",
      );
    }
  }

  if (room.roomType === "individual" && payload.inviteeUserId) {
    if (!mongoose.Types.ObjectId.isValid(payload.inviteeUserId)) {
      throw new AppError("Invalid friend user ID", 400, "VALIDATION_ERROR");
    }
    const isAlreadyMember = (room.participants || []).some(
      (p) =>
        p.status === "active" &&
        p.userId &&
        String(p.userId) === String(payload.inviteeUserId),
    );
    if (isAlreadyMember) {
      throw new AppError(
        "User is already a member of this collaboration space",
        409,
        "ALREADY_MEMBER",
      );
    }
    const isFriend = await areAcceptedFriends(
      actor.userId,
      payload.inviteeUserId,
    );
    if (!isFriend) {
      throw new AppError(
        "Only accepted friends can be directly invited",
        403,
        "FRIENDSHIP_REQUIRED",
      );
    }
    inviteeUserId = payload.inviteeUserId;

    const dup = await CollabInvitation.findOne({
      roomId: room._id,
      inviteeUserId,
      status: "pending",
      expiresAt: { $gt: new Date() },
    }).lean();
    if (dup) {
      throw new AppError(
        "Active invitation already exists for this friend",
        409,
        "DUPLICATE_INVITATION",
      );
    }
  }

  const singleUse = payload.singleUse !== false;
  const maxUses = singleUse
    ? 1
    : Math.min(50, Math.max(1, Number(payload.maxUses) || 10));
  const ttlHours = Math.min(168, Math.max(1, Number(payload.ttlHours) || 24));

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

  const invitation = await CollabInvitation.create({
    roomId: room._id,
    roomType: room.roomType,
    teamId: room.teamId || null,
    teamName: room.teamName || null,
    invitedByActorKey: actor.actorKey,
    invitedByName: actor.displayName,
    inviteeUserId,
    inviteeEmail,
    singleUse,
    maxUses,
    status: "pending",
    tokenHash,
    expiresAt,
  });

  let targetUserId = inviteeUserId;
  if (!targetUserId && inviteeEmail) {
    const matchedUser = await User.findOne({ emailId: inviteeEmail })
      .select("_id")
      .lean();
    if (matchedUser?._id) {
      targetUserId = matchedUser._id;
    }
  }

  if (targetUserId) {
    await createNotificationSafe({
      recipientActorKey: `user:${targetUserId}`,
      actorKey: actor.actorKey,
      actorName: actor.displayName,
      type: "collab_invitation",
      title: `Collab Invite: ${room.name}`,
      message: `${actor.displayName} invited you to collaborate in ${room.name}.`,
      entityType: "collab_invitation",
      entityId: String(invitation._id),
      route: `/collab/invite/${rawToken}`,
      actionStatus: "pending",
      metadata: { roomId: String(room._id), roomName: room.name },
      idempotencyKey: `collab_inv:${invitation._id}`,
    });
  }

  return {
    invitation: {
      _id: invitation._id,
      roomId: invitation.roomId,
      roomType: invitation.roomType,
      singleUse: invitation.singleUse,
      maxUses: invitation.maxUses,
      expiresAt: invitation.expiresAt,
      status: invitation.status,
      inviteeUserId: invitation.inviteeUserId,
      inviteeEmail: invitation.inviteeEmail,
    },
    token: rawToken,
    invitePath: `/collab/invite/${rawToken}`,
  };
};

export const listRoomInvitations = async (roomId, actor) => {
  await assertRoomAccess(roomId, actor, {
    requireOwnerOrAdmin: true,
    allowClosed: true,
  });
  return CollabInvitation.find({ roomId })
    .select("-tokenHash")
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
};

export const revokeRoomInvitation = async (roomId, invitationId, actor) => {
  await assertRoomAccess(roomId, actor, {
    requireOwnerOrAdmin: true,
    allowClosed: true,
  });
  if (!mongoose.Types.ObjectId.isValid(invitationId)) {
    throw new AppError("Invalid invitation ID", 400, "VALIDATION_ERROR");
  }
  const updated = await CollabInvitation.findOneAndUpdate(
    { _id: invitationId, roomId, status: "pending" },
    { $set: { status: "revoked" } },
    { new: true },
  )
    .select("-tokenHash")
    .lean();
  if (!updated) {
    throw new AppError("Pending invitation not found", 404, "NOT_FOUND");
  }
  return updated;
};

export const listPendingInvitationsForActor = async (actor) => {
  const now = new Date();
  if (actor.actorType === "team") {
    return CollabInvitation.find({
      roomType: "team",
      teamId: actor.teamId,
      status: "pending",
      expiresAt: { $gt: now },
    })
      .populate("roomId", "name status language roomType teamName")
      .select("-tokenHash")
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
  }

  const orConds = [{ inviteeUserId: actor.userId }];
  if (actor.emailId) orConds.push({ inviteeEmail: actor.emailId.toLowerCase() });

  return CollabInvitation.find({
    roomType: "individual",
    $or: orConds,
    status: "pending",
    expiresAt: { $gt: now },
  })
    .populate("roomId", "name status language roomType")
    .select("-tokenHash")
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
};

export const getInvitationPreview = async (rawToken, actor) => {
  const tokenHash = hashToken(rawToken);
  const inv = await CollabInvitation.findOne({ tokenHash })
    .populate("roomId", "name description roomType status teamName")
    .select("-tokenHash")
    .lean();

  if (!inv || !inv.roomId) {
    throw new AppError("Invitation not found", 404, "INVITATION_NOT_FOUND");
  }
  if (inv.status === "revoked") {
    throw new AppError("Invitation has been revoked", 410, "INVITATION_REVOKED");
  }
  if (inv.expiresAt <= new Date() || inv.status === "expired") {
    throw new AppError("Invitation has expired", 410, "INVITATION_EXPIRED");
  }
  if (inv.roomId.status !== "active") {
    throw new AppError("Collab room is closed", 410, "ROOM_CLOSED");
  }

  if (
    inv.roomType === "team" &&
    (actor.actorType !== "team" || String(actor.teamId) !== String(inv.teamId))
  ) {
    throw new AppError(
      "This Team Collab invitation is restricted to members of that team",
      403,
      "TEAM_MISMATCH",
    );
  }

  return inv;
};

const acceptInvitationDocument = async (inv, actor) => {
  const now = new Date();
  if (!inv) {
    throw new AppError("Invitation not found", 404, "INVITATION_NOT_FOUND");
  }
  if (inv.status === "revoked") {
    throw new AppError("Invitation has been revoked", 410, "INVITATION_REVOKED");
  }
  if (inv.status === "rejected") {
    throw new AppError("Invitation was declined", 410, "INVITATION_REJECTED");
  }
  if (inv.expiresAt <= now || inv.status === "expired") {
    throw new AppError("Invitation has expired", 410, "INVITATION_EXPIRED");
  }

  if (inv.roomType === "team") {
    if (
      actor.actorType !== "team" ||
      String(actor.teamId) !== String(inv.teamId)
    ) {
      throw new AppError(
        "Forbidden: cannot join another team's Collab Room",
        403,
        "CROSS_TEAM_FORBIDDEN",
      );
    }
  } else {
    if (actor.actorType !== "individual") {
      throw new AppError(
        "Individual account required for this invitation",
        403,
        "ACCOUNT_TYPE_MISMATCH",
      );
    }
    const matchesUserId =
      inv.inviteeUserId && String(inv.inviteeUserId) === String(actor.userId);
    const matchesEmail =
      !inv.inviteeUserId &&
      inv.inviteeEmail &&
      actor.emailId &&
      inv.inviteeEmail.toLowerCase() === actor.emailId.toLowerCase();
    if ((inv.inviteeUserId || inv.inviteeEmail) && !matchesUserId && !matchesEmail) {
      throw new AppError(
        "This invitation was issued to a different user",
        403,
        "INVITEE_MISMATCH",
      );
    }
  }

  const room = await CollabRoom.findById(inv.roomId);
  if (!room || room.status !== "active") {
    throw new AppError("Collab room is no longer active", 410, "ROOM_CLOSED");
  }

  const existingParticipant = room.participants.find(
    (p) => p.actorKey === actor.actorKey,
  );
  if (existingParticipant?.status === "removed") {
    throw new AppError(
      "You were removed from this room by the owner/admin",
      403,
      "REMOVED_FROM_ROOM",
    );
  }

  // Idempotent accept if already accepted by same actor
  if (inv.acceptedByActorKeys.includes(actor.actorKey)) {
    await runWithOptionalTransaction(async (session) => {
      if (!existingParticipant) {
        await CollabRoom.updateOne(
          { _id: room._id, "participants.actorKey": { $ne: actor.actorKey } },
          {
            $push: {
              participants: {
                actorKey: actor.actorKey,
                actorType: actor.actorType,
                userId: actor.userId || null,
                memberId: actor.memberId || null,
                teamName: actor.teamName || null,
                displayName: actor.displayName,
                role: "editor",
                status: "active",
                joinedAt: new Date(),
              },
            },
          },
          session ? { session } : undefined,
        );
      }
      await syncProjectCollaborator(room.linkedProjectId, actor, session);
    });
    return joinRoom(room._id, actor);
  }

  // Atomic consumption + room/project membership update
  await runWithOptionalTransaction(async (session) => {
    const sessionOpts = session ? { session } : {};
    const consumed = await CollabInvitation.findOneAndUpdate(
      {
        _id: inv._id,
        status: "pending",
        expiresAt: { $gt: now },
        $expr: { $lt: ["$useCount", "$maxUses"] },
      },
      {
        $inc: { useCount: 1 },
        $addToSet: { acceptedByActorKeys: actor.actorKey },
        $set: { acceptedAt: now },
      },
      { new: true, ...sessionOpts },
    );

    if (!consumed) {
      throw new AppError(
        "Invitation has already been used or expired",
        410,
        "INVITATION_EXHAUSTED",
      );
    }

    if (consumed.useCount >= consumed.maxUses) {
      await CollabInvitation.updateOne(
        { _id: consumed._id },
        { $set: { status: "accepted" } },
        sessionOpts,
      );
    }

    if (!existingParticipant) {
      const activeCount = room.participants.filter(
        (p) => p.status === "active",
      ).length;
      if (activeCount >= room.maxParticipants) {
        throw new AppError("Room is at maximum capacity", 409, "ROOM_FULL");
      }
      await CollabRoom.updateOne(
        { _id: room._id, "participants.actorKey": { $ne: actor.actorKey } },
        {
          $push: {
            participants: {
              actorKey: actor.actorKey,
              actorType: actor.actorType,
              userId: actor.userId || null,
              memberId: actor.memberId || null,
              teamName: actor.teamName || null,
              displayName: actor.displayName,
              role: "editor",
              status: "active",
              joinedAt: new Date(),
            },
          },
        },
        sessionOpts,
      );
    }

    await syncProjectCollaborator(room.linkedProjectId, actor, session);
  });

  await updateNotificationActionStatus({
    recipientActorKey: actor.actorKey,
    entityType: "collab_invitation",
    entityId: String(inv._id),
    actionStatus: "accepted",
  });

  if (inv.invitedByActorKey && inv.invitedByActorKey !== actor.actorKey) {
    await createNotificationSafe({
      recipientActorKey: inv.invitedByActorKey,
      actorKey: actor.actorKey,
      actorName: actor.displayName,
      type: "collab_invitation",
      title: "Collab Invite Accepted",
      message: `${actor.displayName} joined your collab room.`,
      entityType: "collab_invitation",
      entityId: String(inv._id),
      route: `/collab/${room._id}`,
      actionStatus: "accepted",
      idempotencyKey: `collab_acc:${inv._id}:${actor.actorKey}`,
    });
  }

  return joinRoom(room._id, actor);
};

export const acceptRoomInvitation = async (rawToken, actor) => {
  const tokenHash = hashToken(rawToken);
  const inv = await CollabInvitation.findOne({ tokenHash });
  return acceptInvitationDocument(inv, actor);
};

export const acceptRoomInvitationById = async (invitationId, actor) => {
  if (!mongoose.Types.ObjectId.isValid(invitationId)) {
    throw new AppError("Invalid invitation ID", 400, "VALIDATION_ERROR");
  }
  const inv = await CollabInvitation.findById(invitationId);
  return acceptInvitationDocument(inv, actor);
};

export const rejectRoomInvitationById = async (invitationId, actor) => {
  if (!mongoose.Types.ObjectId.isValid(invitationId)) {
    throw new AppError("Invalid invitation ID", 400, "VALIDATION_ERROR");
  }
  const inv = await CollabInvitation.findById(invitationId);
  if (!inv) {
    throw new AppError("Invitation not found", 404, "INVITATION_NOT_FOUND");
  }
  if (inv.roomType === "team") {
    if (actor.actorType !== "team" || String(actor.teamId) !== String(inv.teamId)) {
      throw new AppError("Forbidden", 403, "CROSS_TEAM_FORBIDDEN");
    }
  } else {
    if (actor.actorType !== "individual") {
      throw new AppError("Individual account required", 403, "ACCOUNT_TYPE_MISMATCH");
    }
    const matchesUserId =
      inv.inviteeUserId && String(inv.inviteeUserId) === String(actor.userId);
    const matchesEmail =
      !inv.inviteeUserId &&
      inv.inviteeEmail &&
      actor.emailId &&
      inv.inviteeEmail.toLowerCase() === actor.emailId.toLowerCase();
    if (!matchesUserId && !matchesEmail) {
      throw new AppError("This invitation was issued to a different user", 403, "INVITEE_MISMATCH");
    }
  }

  const updated = await CollabInvitation.findOneAndUpdate(
    { _id: inv._id, status: "pending" },
    { $set: { status: "rejected" } },
    { new: true },
  )
    .select("-tokenHash")
    .lean();
  if (!updated) {
    throw new AppError("Pending invitation not found", 409, "INVALID_STATE");
  }

  await updateNotificationActionStatus({
    recipientActorKey: actor.actorKey,
    entityType: "collab_invitation",
    entityId: String(inv._id),
    actionStatus: "rejected",
  });

  return updated;
};

export const getRoomMessages = async (roomId, actor, { limit = 50, before } = {}) => {
  await assertRoomAccess(roomId, actor, { allowClosed: true });
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const query = { roomId };
  if (before && !Number.isNaN(Date.parse(before))) {
    query.createdAt = { $lt: new Date(before) };
  }
  const messages = await CollabMessage.find(query)
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .lean();
  return messages.reverse();
};

export const createRoomMessage = async (
  roomId,
  actor,
  { text, clientMessageId = null, type = "user" } = {},
) => {
  await assertRoomAccess(roomId, actor);
  const trimmed = String(text || "").trim();
  if (!trimmed || trimmed.length > 5000) {
    throw new AppError(
      "Message must be between 1 and 5000 characters",
      400,
      "VALIDATION_ERROR",
    );
  }

  if (clientMessageId) {
    const existing = await CollabMessage.findOne({
      roomId,
      senderActorKey: actor.actorKey,
      clientMessageId: String(clientMessageId),
    }).lean();
    if (existing) return existing;
  }

  try {
    const msg = await CollabMessage.create({
      roomId,
      senderActorKey: actor.actorKey,
      senderName: actor.displayName,
      message: trimmed,
      type: type === "system" ? "system" : "user",
      clientMessageId: clientMessageId ? String(clientMessageId) : null,
    });
    return msg.toObject();
  } catch (err) {
    if (err?.code === 11000 && clientMessageId) {
      return CollabMessage.findOne({
        roomId,
        senderActorKey: actor.actorKey,
        clientMessageId: String(clientMessageId),
      }).lean();
    }
    throw err;
  }
};

export const executeRoomCode = async (
  roomId,
  actor,
  { code, language, stdin } = {},
) => {
  await assertRoomAccess(roomId, actor);
  const result = await executionService.executeSingle({
    code,
    language: language || "javascript",
    stdin: typeof stdin === "string" ? stdin : "",
  });

  return {
    stdout: result.stdout || "",
    stderr: result.stderr || "",
    compileOutput: result.compileOutput || "",
    statusId: result.statusId,
    status: result.status,
    exitCode: result.exitCode,
    time: result.time,
    memory: result.memory,
  };
};
