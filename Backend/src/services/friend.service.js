import mongoose from "mongoose";
import { AppError } from "../common/errors/AppError.js";
import Friendship from "../models/friendship.model.js";
import User from "../models/user.js";
import {
  createNotificationSafe,
  updateNotificationActionStatus,
} from "./notification.service.js";

const buildPairKey = (a, b) => [String(a), String(b)].sort().join("_");

const formatUserBrief = (user) =>
  user
    ? {
        _id: user._id,
        firstName: user.firstName || "",
        lastName: user.lastName || "",
        emailId: user.emailId || null,
        profileImage: user.profileImage || null,
      }
    : null;

export const getFriendships = async (userId) => {
  const docs = await Friendship.find({
    $or: [{ requesterId: userId }, { recipientId: userId }],
  })
    .populate("requesterId", "_id firstName lastName emailId profileImage")
    .populate("recipientId", "_id firstName lastName emailId profileImage")
    .sort({ updatedAt: -1 })
    .lean();

  const accepted = [];
  const incomingPending = [];
  const outgoingPending = [];
  const blocked = [];

  for (const doc of docs) {
    const isRequester = String(doc.requesterId?._id) === String(userId);
    const peer = formatUserBrief(isRequester ? doc.recipientId : doc.requesterId);
    if (!peer) continue;

    const entry = {
      friendshipId: doc._id,
      status: doc.status,
      peer,
      updatedAt: doc.updatedAt,
    };

    if (doc.status === "accepted") {
      accepted.push(entry);
    } else if (doc.status === "pending") {
      if (isRequester) outgoingPending.push(entry);
      else incomingPending.push(entry);
    } else if (doc.status === "blocked") {
      if (String(doc.blockedBy) === String(userId)) {
        blocked.push(entry);
      }
    }
  }

  return { accepted, incomingPending, outgoingPending, blocked };
};

export const searchUsersForFriend = async (userId, query) => {
  const q = String(query || "").trim();
  if (q.length < 2) return [];

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(escaped, "i");

  const existing = await Friendship.find({
    $or: [{ requesterId: userId }, { recipientId: userId }],
  })
    .select("requesterId recipientId status")
    .lean();

  const relationMap = new Map();
  const blockedIds = new Set();
  for (const f of existing) {
    const otherId =
      String(f.requesterId) === String(userId)
        ? String(f.recipientId)
        : String(f.requesterId);
    relationMap.set(otherId, { friendshipId: f._id, status: f.status });
    if (f.status === "blocked") blockedIds.add(otherId);
  }

  const users = await User.find({
    _id: { $ne: userId },
    $and: [
      { $or: [{ status: "active" }, { status: { $exists: false } }] },
      { $or: [{ firstName: regex }, { lastName: regex }, { emailId: regex }] },
    ],
  })
    .select("_id firstName lastName emailId profileImage")
    .limit(15)
    .lean();

  return users
    .filter((u) => !blockedIds.has(String(u._id)))
    .map((u) => ({
      ...formatUserBrief(u),
      relation: relationMap.get(String(u._id)) || null,
    }));
};

export const discoverCommunityUsers = async (
  userId,
  { q = "", page = 1, limit = 12 } = {},
) => {
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(24, Math.max(1, parseInt(limit, 10) || 12));
  const skip = (safePage - 1) * safeLimit;
  const trimmedQ = String(q || "").trim();

  const existing = await Friendship.find({
    $or: [{ requesterId: userId }, { recipientId: userId }],
  })
    .select("requesterId recipientId status")
    .lean();

  const relationMap = new Map();
  const blockedIds = [];
  for (const f of existing) {
    const isRequester = String(f.requesterId) === String(userId);
    const otherId = isRequester ? String(f.recipientId) : String(f.requesterId);
    relationMap.set(otherId, {
      friendshipId: f._id,
      status: f.status,
      direction: isRequester ? "outgoing" : "incoming",
    });
    if (f.status === "blocked") blockedIds.push(otherId);
  }

  const andClauses = [
    { $or: [{ status: "active" }, { status: { $exists: false } }] },
  ];

  if (trimmedQ.length > 0) {
    const escaped = trimmedQ.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    andClauses.push({
      $or: [{ firstName: regex }, { lastName: regex }, { username: regex }],
    });
  }

  const filter = {
    _id: { $ne: userId, $nin: blockedIds },
    $and: andClauses,
  };

  const [users, total] = await Promise.all([
    User.find(filter)
      .select("_id firstName lastName username bio skills profileImage")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const sanitizedUsers = users.map((u) => ({
    _id: u._id,
    firstName: u.firstName || "",
    lastName: u.lastName || "",
    username: u.username || "",
    bio: u.bio || "",
    skills: Array.isArray(u.skills) ? u.skills : [],
    profileImage: u.profileImage || null,
    relation: relationMap.get(String(u._id)) || null,
  }));

  return {
    users: sanitizedUsers,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      hasMore: skip + sanitizedUsers.length < total,
    },
  };
};

export const sendFriendRequest = async (requesterId, recipientId) => {
  if (!mongoose.Types.ObjectId.isValid(recipientId)) {
    throw new AppError("Valid recipient user ID is required", 400, "VALIDATION_ERROR");
  }
  if (String(requesterId) === String(recipientId)) {
    throw new AppError("Cannot send friend request to yourself", 400, "SELF_REQUEST");
  }

  const recipient = await User.findById(recipientId)
    .select("_id status")
    .lean();
  if (!recipient || (recipient.status && recipient.status !== "active")) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  const pairKey = buildPairKey(requesterId, recipientId);
  const existing = await Friendship.findOne({ pairKey });

  let savedDoc;
  if (existing) {
    if (existing.status === "blocked") {
      throw new AppError("Unable to send friend request", 403, "USER_BLOCKED");
    }
    if (existing.status === "accepted") {
      throw new AppError("Already friends", 409, "ALREADY_FRIENDS");
    }
    if (existing.status === "pending") {
      throw new AppError("Friend request already pending", 409, "DUPLICATE_REQUEST");
    }
    // Previously rejected -> allow re-request
    existing.requesterId = requesterId;
    existing.recipientId = recipientId;
    existing.status = "pending";
    existing.blockedBy = null;
    await existing.save();
    savedDoc = existing.toObject();
  } else {
    try {
      const created = await Friendship.create({
        requesterId,
        recipientId,
        pairKey,
        status: "pending",
      });
      savedDoc = created.toObject();
    } catch (err) {
      if (err?.code === 11000) {
        throw new AppError("Friend request already exists", 409, "DUPLICATE_REQUEST");
      }
      throw err;
    }
  }

  const requesterUser = await User.findById(requesterId)
    .select("firstName lastName emailId")
    .lean();
  const requesterName =
    [requesterUser?.firstName, requesterUser?.lastName]
      .filter(Boolean)
      .join(" ")
      .trim() ||
    requesterUser?.emailId ||
    "Someone";

  await createNotificationSafe({
    recipientActorKey: `user:${recipientId}`,
    actorKey: `user:${requesterId}`,
    actorName: requesterName,
    type: "friend_request",
    title: "New Friend Request",
    message: `${requesterName} sent you a friend request.`,
    entityType: "friendship",
    entityId: String(savedDoc._id),
    route: "/collab",
    actionStatus: "pending",
    idempotencyKey: `friend_req:${savedDoc._id}:${new Date(savedDoc.updatedAt || Date.now()).getTime()}`,
  });

  return savedDoc;
};

export const respondToFriendRequest = async (userId, friendshipId, action) => {
  if (!mongoose.Types.ObjectId.isValid(friendshipId)) {
    throw new AppError("Invalid friendship ID", 400, "VALIDATION_ERROR");
  }

  const doc = await Friendship.findById(friendshipId);
  if (!doc) {
    throw new AppError("Friend request not found", 404, "NOT_FOUND");
  }

  const isRecipient = String(doc.recipientId) === String(userId);
  const isParticipant =
    isRecipient || String(doc.requesterId) === String(userId);

  if (!isParticipant) {
    throw new AppError("Forbidden", 403, "FORBIDDEN");
  }

  if (action === "block") {
    doc.status = "blocked";
    doc.blockedBy = userId;
    await doc.save();
    return doc.toObject();
  }

  if (doc.status !== "pending") {
    throw new AppError("Friend request is no longer pending", 409, "INVALID_STATE");
  }
  if (!isRecipient) {
    throw new AppError(
      "Only the recipient can accept or reject this request",
      403,
      "FORBIDDEN",
    );
  }

  doc.status = action === "accept" ? "accepted" : "rejected";
  await doc.save();

  await updateNotificationActionStatus({
    recipientActorKey: `user:${userId}`,
    entityType: "friendship",
    entityId: String(doc._id),
    actionStatus: doc.status,
  });

  const responder = await User.findById(userId)
    .select("firstName lastName emailId")
    .lean();
  const responderName =
    [responder?.firstName, responder?.lastName]
      .filter(Boolean)
      .join(" ")
      .trim() ||
    responder?.emailId ||
    "Your peer";

  await createNotificationSafe({
    recipientActorKey: `user:${doc.requesterId}`,
    actorKey: `user:${userId}`,
    actorName: responderName,
    type: "friend_response",
    title:
      action === "accept"
        ? "Friend Request Accepted"
        : "Friend Request Declined",
    message:
      action === "accept"
        ? `${responderName} accepted your friend request.`
        : `${responderName} declined your friend request.`,
    entityType: "friendship",
    entityId: String(doc._id),
    route: "/collab",
    actionStatus: doc.status,
    idempotencyKey: `friend_resp:${doc._id}:${doc.status}:${new Date(doc.updatedAt || Date.now()).getTime()}`,
  });

  return doc.toObject();
};

export const removeFriendship = async (userId, friendshipId) => {
  if (!mongoose.Types.ObjectId.isValid(friendshipId)) {
    throw new AppError("Invalid friendship ID", 400, "VALIDATION_ERROR");
  }
  const deleted = await Friendship.findOneAndDelete({
    _id: friendshipId,
    $or: [{ requesterId: userId }, { recipientId: userId }],
  }).lean();
  if (!deleted) {
    throw new AppError("Friendship not found", 404, "NOT_FOUND");
  }
  return {
    deleted: true,
    friendshipId: deleted._id,
    requesterId: deleted.requesterId,
    recipientId: deleted.recipientId,
  };
};

export const areAcceptedFriends = async (userA, userB) => {
  const pairKey = buildPairKey(userA, userB);
  const doc = await Friendship.findOne({ pairKey, status: "accepted" })
    .select("_id")
    .lean();
  return Boolean(doc);
};
