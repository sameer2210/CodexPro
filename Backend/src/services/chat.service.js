import mongoose from "mongoose";
import { AppError } from "../common/errors/AppError.js";
import ChatConversation from "../models/chatConversation.model.js";
import ChatMessage from "../models/chatMessage.model.js";
import Team from "../models/team.model.js";
import User from "../models/user.js";
import { createNotificationSafe } from "./notification.service.js";
import Friendship from "../models/friendship.model.js";
import { areAcceptedFriends } from "./friend.service.js";
import { isActorOnline } from "../socket/socketAuth.middleware.js";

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

const buildDmPairKey = (a, b) => [String(a), String(b)].sort().join("__");

const formatUserParticipant = (user, role = "member", initialSeq = 0) => ({
  actorKey: `user:${user._id}`,
  actorType: "individual",
  userId: user._id,
  memberId: null,
  teamName: null,
  displayName:
    [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
    user.emailId ||
    "User",
  role,
  status: "active",
  joinedAt: new Date(),
  lastDeliveredSeq: initialSeq,
  lastReadSeq: initialSeq,
});

const serializeConversation = (conv, actor) => {
  const self = (conv.participants || []).find(
    (p) => p.actorKey === actor.actorKey,
  );
  const activeParticipants = (conv.participants || []).filter(
    (p) => p.status === "active",
  );
  const peer =
    conv.type === "direct"
      ? activeParticipants.find((p) => p.actorKey !== actor.actorKey) || null
      : null;

  const unreadCount =
    self?.status === "active" && conv.status === "active"
      ? Math.max(0, (conv.lastSeq || 0) - (self.lastReadSeq || 0))
      : 0;

  return {
    _id: conv._id,
    conversationId: String(conv._id),
    hasConversation: true,
    type: conv.type,
    scope: conv.scope,
    name:
      conv.type === "direct"
        ? peer?.displayName || "Direct Message"
        : conv.name,
    description: conv.description || "",
    teamName: conv.teamName || null,
    status: conv.status,
    lastSeq: conv.lastSeq || 0,
    lastMessage: conv.lastMessage || null,
    unreadCount,
    myRole: self?.role || "member",
    myStatus: self?.status || "removed",
    myLastReadSeq: self?.lastReadSeq || 0,
    peer: peer
      ? {
          userId: peer.userId ? String(peer.userId) : null,
          actorKey: peer.actorKey,
          displayName: peer.displayName,
          online: isActorOnline(peer.actorKey),
          lastDeliveredSeq: peer.lastDeliveredSeq || 0,
          lastReadSeq: peer.lastReadSeq || 0,
        }
      : null,
    participants: activeParticipants.map((p) => ({
      actorKey: p.actorKey,
      displayName: p.displayName,
      role: p.role,
      online: isActorOnline(p.actorKey),
    })),
    updatedAt: conv.updatedAt,
  };
};

export const assertDirectFriendshipActive = async (conv, actor) => {
  if (conv?.type !== "direct") return;
  const peer = (conv.participants || []).find(
    (p) => p.actorKey !== actor.actorKey,
  );
  if (!peer?.userId) return;
  const pairKey = [String(actor.userId), String(peer.userId)].sort().join("_");
  const friendship = await Friendship.findOne({ pairKey })
    .select("status")
    .lean();
  if (friendship?.status === "blocked") {
    throw new AppError(
      "Cannot interact with a blocked user",
      403,
      "USER_BLOCKED",
    );
  }
  if (!friendship || friendship.status !== "accepted") {
    throw new AppError(
      "Accepted friendship is required for Direct Messages",
      403,
      "FRIENDSHIP_REQUIRED",
    );
  }
};

export const assertConversationAccess = async (
  conversationId,
  actor,
  {
    requireAdmin = false,
    allowArchived = false,
    allowRemovedRead = false,
    requireActiveFriendship = false,
  } = {},
) => {
  if (!mongoose.Types.ObjectId.isValid(conversationId)) {
    throw new AppError("Invalid conversation ID", 400, "VALIDATION_ERROR");
  }

  const conv = await ChatConversation.findById(conversationId).lean();
  if (!conv) {
    throw new AppError("Conversation not found", 404, "NOT_FOUND");
  }

  if (conv.scope === "team") {
    if (
      actor.actorType !== "team" ||
      String(actor.teamId) !== String(conv.teamId)
    ) {
      throw new AppError("Forbidden: cross-team access denied", 403, "FORBIDDEN");
    }
  } else if (actor.actorType !== "individual") {
    throw new AppError(
      "Forbidden: individual account required",
      403,
      "FORBIDDEN",
    );
  }

  const participant = (conv.participants || []).find(
    (p) => p.actorKey === actor.actorKey,
  );
  if (!participant) {
    throw new AppError("Access denied to conversation", 403, "FORBIDDEN");
  }
  if (participant.status !== "active" && !allowRemovedRead) {
    throw new AppError(
      "You are no longer an active member of this conversation",
      403,
      "REMOVED_FROM_CONVERSATION",
    );
  }
  if (!allowArchived && conv.status !== "active") {
    throw new AppError("Conversation is archived", 410, "CONVERSATION_ARCHIVED");
  }

  if (requireAdmin) {
    const isAllowedAdmin =
      conv.scope === "team"
        ? Boolean(actor.isAdmin)
        : participant.role === "admin";
    if (!isAllowedAdmin) {
      throw new AppError(
        "Admin permissions required for this action",
        403,
        "FORBIDDEN",
      );
    }
  }

  if (requireActiveFriendship) {
    await assertDirectFriendshipActive(conv, actor);
  }

  return { conv, participant };
};

export const listConversations = async (actor) => {
  const query = {
    participants: {
      $elemMatch: { actorKey: actor.actorKey, status: "active" },
    },
  };
  if (actor.actorType === "team") {
    query.scope = "team";
    query.teamId = actor.teamId;
    const list = await ChatConversation.find(query)
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean();
    return list.map((c) => serializeConversation(c, actor));
  }

  query.scope = "individual";
  const [list, friendships] = await Promise.all([
    ChatConversation.find(query).sort({ updatedAt: -1 }).limit(100).lean(),
    Friendship.find({
      $or: [{ requesterId: actor.userId }, { recipientId: actor.userId }],
      status: "accepted",
    })
      .populate(
        "requesterId",
        "_id firstName lastName emailId profileImage status",
      )
      .populate(
        "recipientId",
        "_id firstName lastName emailId profileImage status",
      )
      .sort({ updatedAt: -1 })
      .lean(),
  ]);

  const serializedConversations = list.map((c) =>
    serializeConversation(c, actor),
  );

  const existingDmPeerKeys = new Set(
    serializedConversations
      .filter((c) => c.type === "direct" && c.peer?.actorKey)
      .map((c) => c.peer.actorKey),
  );

  const friendOnlyEntries = [];
  for (const f of friendships) {
    const isRequester =
      String(f.requesterId?._id) === String(actor.userId);
    const peerUser = isRequester ? f.recipientId : f.requesterId;
    if (!peerUser || (peerUser.status && peerUser.status !== "active")) {
      continue;
    }

    const peerActorKey = `user:${peerUser._id}`;
    if (existingDmPeerKeys.has(peerActorKey)) {
      continue;
    }
    existingDmPeerKeys.add(peerActorKey);

    const displayName =
      [peerUser.firstName, peerUser.lastName]
        .filter(Boolean)
        .join(" ")
        .trim() ||
      peerUser.emailId ||
      "User";

    friendOnlyEntries.push({
      _id: `friend:${peerUser._id}`,
      conversationId: null,
      hasConversation: false,
      type: "direct",
      scope: "individual",
      name: displayName,
      description: "",
      teamName: null,
      status: "active",
      lastSeq: 0,
      lastMessage: null,
      unreadCount: 0,
      myRole: "member",
      myStatus: "active",
      myLastReadSeq: 0,
      peer: {
        userId: String(peerUser._id),
        actorKey: peerActorKey,
        displayName,
        profileImage: peerUser.profileImage || null,
        online: isActorOnline(peerActorKey),
        lastDeliveredSeq: 0,
        lastReadSeq: 0,
      },
      participants: [],
      friendshipId: String(f._id),
      updatedAt: f.updatedAt,
    });
  }

  friendOnlyEntries.sort((a, b) => a.name.localeCompare(b.name));
  return [...serializedConversations, ...friendOnlyEntries];
};

export const createDirectConversation = async (actor, targetUserId) => {
  if (actor.actorType !== "individual") {
    throw new AppError(
      "Individual account required for Direct Messages",
      403,
      "FORBIDDEN",
    );
  }
  if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
    throw new AppError("Valid targetUserId is required", 400, "VALIDATION_ERROR");
  }
  if (String(actor.userId) === String(targetUserId)) {
    throw new AppError("Cannot start a direct chat with yourself", 400, "SELF_DM");
  }

  const friends = await areAcceptedFriends(actor.userId, targetUserId);
  if (!friends) {
    throw new AppError(
      "Accepted friendship is required to start a Direct Message",
      403,
      "FRIENDSHIP_REQUIRED",
    );
  }

  const [selfUser, targetUser] = await Promise.all([
    User.findById(actor.userId).select("_id firstName lastName emailId").lean(),
    User.findById(targetUserId).select("_id firstName lastName emailId status").lean(),
  ]);
  if (!selfUser || !targetUser || (targetUser.status && targetUser.status !== "active")) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  const dmPairKey = buildDmPairKey(actor.actorKey, `user:${targetUserId}`);
  const existing = await ChatConversation.findOne({
    type: "direct",
    dmPairKey,
  }).lean();
  if (existing) {
    return serializeConversation(existing, actor);
  }

  try {
    const created = await ChatConversation.create({
      type: "direct",
      scope: "individual",
      dmPairKey,
      createdByActorKey: actor.actorKey,
      status: "active",
      participants: [
        formatUserParticipant(selfUser, "member", 0),
        formatUserParticipant(targetUser, "member", 0),
      ],
    });
    return serializeConversation(created.toObject(), actor);
  } catch (err) {
    if (err?.code === 11000) {
      const winner = await ChatConversation.findOne({
        type: "direct",
        dmPairKey,
      }).lean();
      if (winner) return serializeConversation(winner, actor);
    }
    throw err;
  }
};

export const createGroupConversation = async (actor, payload = {}) => {
  const name = String(payload.name || "").trim();
  if (!name || name.length > 120) {
    throw new AppError(
      "Group name is required (1-120 chars)",
      400,
      "VALIDATION_ERROR",
    );
  }

  if (actor.actorType === "team") {
    if (!actor.isAdmin) {
      throw new AppError(
        "Only Team Admin can create a Team Group",
        403,
        "TEAM_ADMIN_REQUIRED",
      );
    }
    const team = await Team.findById(actor.teamId).lean();
    if (!team) {
      throw new AppError("Team not found", 404, "NOT_FOUND");
    }

    const requestedUsernames = Array.isArray(payload.memberUsernames)
      ? payload.memberUsernames.map((u) => String(u).toLowerCase())
      : [];
    const participants = [
      {
        actorKey: actor.actorKey,
        actorType: "team",
        memberId: actor.memberId,
        teamName: actor.teamName,
        displayName: actor.displayName,
        role: "admin",
        status: "active",
        joinedAt: new Date(),
        lastDeliveredSeq: 0,
        lastReadSeq: 0,
      },
    ];

    for (const m of team.members || []) {
      const key = `team:${team._id}:${m._id}`;
      if (key === actor.actorKey) continue;
      if (
        requestedUsernames.length === 0 ||
        requestedUsernames.includes(String(m.username).toLowerCase())
      ) {
        participants.push({
          actorKey: key,
          actorType: "team",
          memberId: m._id,
          teamName: team.teamName,
          displayName: m.username,
          role: m.isAdmin || m.role === "admin" ? "admin" : "member",
          status: "active",
          joinedAt: new Date(),
          lastDeliveredSeq: 0,
          lastReadSeq: 0,
        });
      }
    }

    const created = await ChatConversation.create({
      type: "group",
      scope: "team",
      name: name.slice(0, 120),
      description: String(payload.description || "").trim().slice(0, 400),
      teamId: team._id,
      teamName: team.teamName,
      createdByActorKey: actor.actorKey,
      status: "active",
      participants,
    });
    return serializeConversation(created.toObject(), actor);
  }

  // Individual group: requires accepted friendships for all invited members
  const rawInputIds = Array.isArray(payload.participantIds)
    ? payload.participantIds
    : Array.isArray(payload.memberUserIds)
      ? payload.memberUserIds
      : [];
  const rawIds = Array.from(new Set(rawInputIds.map(String)));
  const selfUser = await User.findById(actor.userId)
    .select("_id firstName lastName emailId")
    .lean();
  if (!selfUser) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  const participants = [formatUserParticipant(selfUser, "admin", 0)];

  for (const pid of rawIds) {
    if (!mongoose.Types.ObjectId.isValid(pid) || pid === String(actor.userId)) {
      continue;
    }
    const isFriend = await areAcceptedFriends(actor.userId, pid);
    if (!isFriend) {
      throw new AppError(
        "All invited group members must be accepted friends",
        403,
        "FRIENDSHIP_REQUIRED",
      );
    }
    const peer = await User.findById(pid)
      .select("_id firstName lastName emailId status")
      .lean();
    if (peer && (!peer.status || peer.status === "active")) {
      participants.push(formatUserParticipant(peer, "member", 0));
    }
  }

  const created = await ChatConversation.create({
    type: "group",
    scope: "individual",
    name: name.slice(0, 120),
    description: String(payload.description || "").trim().slice(0, 400),
    createdByActorKey: actor.actorKey,
    status: "active",
    participants,
  });
  return serializeConversation(created.toObject(), actor);
};

export const addGroupMember = async (conversationId, actor, targetPayload = {}) => {
  const { conv } = await assertConversationAccess(conversationId, actor, {
    requireAdmin: true,
  });
  if (conv.type !== "group") {
    throw new AppError("Cannot add members to a Direct Message", 400, "INVALID_OPERATION");
  }

  let newParticipant = null;
  if (conv.scope === "team") {
    const username = String(targetPayload.username || "").trim().toLowerCase();
    const team = await Team.findById(conv.teamId).lean();
    const member = (team?.members || []).find(
      (m) => m.username?.toLowerCase() === username,
    );
    if (!member) {
      throw new AppError("Team member not found in this team", 404, "NOT_FOUND");
    }
    newParticipant = {
      actorKey: `team:${team._id}:${member._id}`,
      actorType: "team",
      memberId: member._id,
      teamName: team.teamName,
      displayName: member.username,
      role: member.isAdmin || member.role === "admin" ? "admin" : "member",
      status: "active",
      joinedAt: new Date(),
      lastDeliveredSeq: conv.lastSeq || 0,
      lastReadSeq: conv.lastSeq || 0,
    };
  } else {
    const targetUserId = targetPayload.userId;
    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      throw new AppError("Valid userId is required", 400, "VALIDATION_ERROR");
    }
    const isFriend = await areAcceptedFriends(actor.userId, targetUserId);
    if (!isFriend) {
      throw new AppError(
        "Only accepted friends can be added to this group",
        403,
        "FRIENDSHIP_REQUIRED",
      );
    }
    const user = await User.findById(targetUserId)
      .select("_id firstName lastName emailId status")
      .lean();
    if (!user || (user.status && user.status !== "active")) {
      throw new AppError("User not found", 404, "USER_NOT_FOUND");
    }
    newParticipant = formatUserParticipant(user, "member", conv.lastSeq || 0);
  }

  const existing = (conv.participants || []).find(
    (p) => p.actorKey === newParticipant.actorKey,
  );
  if (existing && existing.status === "active") {
    return serializeConversation(conv, actor);
  }

  if (existing) {
    await ChatConversation.updateOne(
      { _id: conv._id, "participants.actorKey": newParticipant.actorKey },
      {
        $set: {
          "participants.$.status": "active",
          "participants.$.leftAt": null,
          "participants.$.joinedAt": new Date(),
          "participants.$.lastDeliveredSeq": conv.lastSeq || 0,
          "participants.$.lastReadSeq": conv.lastSeq || 0,
        },
      },
    );
  } else {
    await ChatConversation.updateOne(
      { _id: conv._id, "participants.actorKey": { $ne: newParticipant.actorKey } },
      { $push: { participants: newParticipant } },
    );
  }

  const updated = await ChatConversation.findById(conv._id).lean();
  return serializeConversation(updated, actor);
};

export const removeGroupMember = async (conversationId, actor, targetActorKey) => {
  const { conv } = await assertConversationAccess(conversationId, actor, {
    requireAdmin: true,
    allowArchived: true,
  });
  if (conv.type !== "group") {
    throw new AppError("Cannot remove members from a Direct Message", 400, "INVALID_OPERATION");
  }
  if (targetActorKey === conv.createdByActorKey) {
    throw new AppError("Cannot remove the group creator", 400, "INVALID_OPERATION");
  }

  await ChatConversation.updateOne(
    { _id: conv._id, "participants.actorKey": targetActorKey },
    {
      $set: {
        "participants.$.status": "removed",
        "participants.$.leftAt": new Date(),
      },
    },
  );
  return { removed: true, targetActorKey };
};

export const archiveConversation = async (conversationId, actor) => {
  await assertConversationAccess(conversationId, actor, {
    requireAdmin: true,
    allowArchived: true,
  });
  await ChatConversation.updateOne(
    { _id: conversationId },
    { $set: { status: "archived", archivedAt: new Date() } },
  );
  return { archived: true, conversationId: String(conversationId) };
};

export const getMessages = async (
  conversationId,
  actor,
  { limit = 50, beforeSeq, afterSeq } = {},
) => {
  await assertConversationAccess(conversationId, actor, {
    allowArchived: true,
  });
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const query = { conversationId };

  if (afterSeq !== undefined && afterSeq !== null && afterSeq !== "") {
    const after = Math.max(0, Number(afterSeq) || 0);
    query.seq = { $gt: after };
    return ChatMessage.find(query).sort({ seq: 1 }).limit(safeLimit).lean();
  }

  if (beforeSeq !== undefined && beforeSeq !== null && beforeSeq !== "") {
    const before = Math.max(1, Number(beforeSeq) || 1);
    query.seq = { $lt: before };
  }

  const msgs = await ChatMessage.find(query)
    .sort({ seq: -1 })
    .limit(safeLimit)
    .lean();
  return msgs.reverse();
};

export const sendMessage = async (
  conversationId,
  actor,
  { body, clientMessageId } = {},
) => {
  const trimmed = String(body || "").trim();
  if (!trimmed || trimmed.length > 5000) {
    throw new AppError(
      "Message body must be between 1 and 5000 characters",
      400,
      "VALIDATION_ERROR",
    );
  }
  const safeClientId =
    typeof clientMessageId === "string" && clientMessageId.trim()
      ? clientMessageId.trim().slice(0, 64)
      : undefined;

  await assertConversationAccess(conversationId, actor, {
    requireActiveFriendship: true,
  });

  if (safeClientId) {
    const existing = await ChatMessage.findOne({
      conversationId,
      senderActorKey: actor.actorKey,
      clientMessageId: safeClientId,
    }).lean();
    if (existing) {
      return { message: existing, duplicate: true };
    }
  }

  let result;
  try {
    result = await runWithOptionalTransaction(async (session) => {
      const conv = await ChatConversation.findOneAndUpdate(
        {
          _id: conversationId,
          status: "active",
          participants: {
            $elemMatch: { actorKey: actor.actorKey, status: "active" },
          },
        },
        { $inc: { lastSeq: 1 } },
        { new: true, session: session || undefined },
      ).lean();

      if (!conv) {
        // Fail closed if archived or concurrently removed
        await assertConversationAccess(conversationId, actor, {
          requireActiveFriendship: true,
        });
        throw new AppError("Unable to send message", 403, "FORBIDDEN");
      }

      const seq = conv.lastSeq;
      const created = await ChatMessage.create(
        [
          {
            conversationId,
            seq,
            senderActorKey: actor.actorKey,
            senderName: actor.displayName,
            body: trimmed,
            type: "user",
            clientMessageId: safeClientId,
          },
        ],
        session ? { session } : undefined,
      );
      const createdDoc = created[0].toObject();

      if (!session) {
        const stillActive = await ChatConversation.exists({
          _id: conversationId,
          status: "active",
          participants: {
            $elemMatch: { actorKey: actor.actorKey, status: "active" },
          },
        });
        if (!stillActive) {
          await ChatMessage.deleteOne({ _id: createdDoc._id }).catch(() => {});
          throw new AppError(
            "You are no longer an active member of this conversation",
            403,
            "REMOVED_FROM_CONVERSATION",
          );
        }
      }

      await ChatConversation.updateOne(
        {
          _id: conversationId,
          $or: [
            { "lastMessage.seq": { $lt: seq } },
            { lastMessage: null },
          ],
        },
        {
          $set: {
            lastMessage: {
              messageId: createdDoc._id,
              seq,
              senderActorKey: actor.actorKey,
              senderName: actor.displayName,
              preview: trimmed.slice(0, 120),
              type: "user",
              createdAt: createdDoc.createdAt,
            },
          },
        },
        session ? { session } : undefined,
      );

      return { message: createdDoc, duplicate: false, conv };
    });
  } catch (err) {
    if (err?.code === 11000 && safeClientId) {
      const dup = await ChatMessage.findOne({
        conversationId,
        senderActorKey: actor.actorKey,
        clientMessageId: safeClientId,
      }).lean();
      if (dup) return { message: dup, duplicate: true };
    }
    throw err;
  }

  if (result && !result.duplicate && result.conv) {
    const recipients = (result.conv.participants || []).filter(
      (p) => p.status === "active" && p.actorKey !== actor.actorKey,
    );
    const title =
      result.conv.type === "group" && result.conv.name
        ? `${actor.displayName} in ${result.conv.name}`
        : `New message from ${actor.displayName}`;

    await Promise.all(
      recipients.map((p) =>
        createNotificationSafe({
          recipientActorKey: p.actorKey,
          actorKey: actor.actorKey,
          actorName: actor.displayName,
          type: "chat_message",
          title,
          message: trimmed.slice(0, 140),
          entityType: "conversation",
          entityId: String(conversationId),
          route: "/chat",
          idempotencyKey: `chat_msg:${result.message._id}:${p.actorKey}`,
        }),
      ),
    );
  }

  return { message: result.message, duplicate: result.duplicate };
};

export const updateReceipt = async (conversationId, actor, kind, requestedSeq) => {
  const { conv } = await assertConversationAccess(conversationId, actor, {
    allowArchived: true,
    requireActiveFriendship: true,
  });
  const safeSeq = Math.min(
    conv.lastSeq || 0,
    Math.max(0, Number(requestedSeq) || 0),
  );
  if (safeSeq <= 0) return { seq: 0 };

  const field = kind === "read" ? "lastReadSeq" : "lastDeliveredSeq";
  const setObj = { [`participants.$.${field}`]: safeSeq };
  if (kind === "read") {
    setObj["participants.$.lastReadAt"] = new Date();
    setObj["participants.$.lastDeliveredSeq"] = safeSeq;
  }

  await ChatConversation.updateOne(
    {
      _id: conversationId,
      participants: {
        $elemMatch: {
          actorKey: actor.actorKey,
          status: "active",
          [field]: { $lt: safeSeq },
        },
      },
    },
    { $set: setObj },
  );

  return {
    conversationId: String(conversationId),
    actorKey: actor.actorKey,
    kind,
    seq: safeSeq,
  };
};
