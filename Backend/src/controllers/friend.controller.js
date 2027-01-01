import * as friendService from "../services/friend.service.js";
import { getIOSafe } from "../socket/index.js";
import { getActorRoomId } from "../socket/handlers/chat.handler.js";

const notifyFriendshipUpdate = (
  { friendshipId, requesterId, recipientId, status },
  action,
) => {
  const io = getIOSafe();
  if (!io) return;
  const payload = {
    friendshipId: friendshipId ? String(friendshipId) : null,
    status,
    action,
    timestamp: Date.now(),
  };
  if (requesterId) {
    io.to(getActorRoomId(`user:${requesterId}`)).emit(
      "chat:friendship:updated",
      payload,
    );
  }
  if (recipientId) {
    io.to(getActorRoomId(`user:${recipientId}`)).emit(
      "chat:friendship:updated",
      payload,
    );
  }
};

export const listFriends = async (req, res, next) => {
  try {
    const data = await friendService.getFriendships(req.result._id);
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
};

export const searchUsers = async (req, res, next) => {
  try {
    const users = await friendService.searchUsersForFriend(
      req.result._id,
      req.query.q,
    );
    return res.json({ success: true, users });
  } catch (err) {
    return next(err);
  }
};

export const discoverUsers = async (req, res, next) => {
  try {
    const data = await friendService.discoverCommunityUsers(req.result._id, {
      q: req.query.q,
      page: req.query.page,
      limit: req.query.limit,
    });
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
};

export const sendRequest = async (req, res, next) => {
  try {
    const friendship = await friendService.sendFriendRequest(
      req.result._id,
      req.body?.recipientId,
    );
    return res.status(201).json({ success: true, friendship });
  } catch (err) {
    return next(err);
  }
};

export const acceptRequest = async (req, res, next) => {
  try {
    const friendship = await friendService.respondToFriendRequest(
      req.result._id,
      req.params.friendshipId,
      "accept",
    );
    notifyFriendshipUpdate(friendship, "accept");
    return res.json({ success: true, friendship });
  } catch (err) {
    return next(err);
  }
};

export const rejectRequest = async (req, res, next) => {
  try {
    const friendship = await friendService.respondToFriendRequest(
      req.result._id,
      req.params.friendshipId,
      "reject",
    );
    return res.json({ success: true, friendship });
  } catch (err) {
    return next(err);
  }
};

export const blockUser = async (req, res, next) => {
  try {
    const friendship = await friendService.respondToFriendRequest(
      req.result._id,
      req.params.friendshipId,
      "block",
    );
    notifyFriendshipUpdate(friendship, "block");
    return res.json({ success: true, friendship });
  } catch (err) {
    return next(err);
  }
};

export const removeFriend = async (req, res, next) => {
  try {
    const result = await friendService.removeFriendship(
      req.result._id,
      req.params.friendshipId,
    );
    notifyFriendshipUpdate(
      { ...result, status: "removed" },
      "remove",
    );
    return res.json({ success: true, deleted: result.deleted });
  } catch (err) {
    return next(err);
  }
};
