import * as friendService from "../services/friend.service.js";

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
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
};
