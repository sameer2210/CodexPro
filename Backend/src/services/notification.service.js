import mongoose from "mongoose";
import { AppError } from "../common/errors/AppError.js";
import Notification from "../models/notification.model.js";
import { getIOSafe } from "../socket/index.js";
import { getActorSocketIds } from "../socket/socketAuth.middleware.js";
import logger from "../utils/logger.js";

export const serializeNotification = (doc) => {
  if (!doc) return null;
  return {
    _id: String(doc._id),
    id: String(doc._id),
    recipientActorKey: doc.recipientActorKey,
    actorKey: doc.actorKey || null,
    actorName: doc.actorName || "CodeX",
    type: doc.type,
    title: doc.title,
    message: doc.message || "",
    entityType: doc.entityType || null,
    entityId: doc.entityId || null,
    route: doc.route || "/notifications",
    actionStatus: doc.actionStatus || "none",
    metadata: doc.metadata || {},
    read: Boolean(doc.read),
    readAt: doc.readAt || null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
};

const emitToActor = (actorKey, eventName, payload) => {
  try {
    const io = getIOSafe();
    if (!io || !actorKey) return;

    const roomName = `actor:${actorKey}`;
    io.to(roomName).emit(eventName, payload);

    // Fallback for test doubles or sockets not yet joined to actor room
    const socketIds = getActorSocketIds(actorKey);
    for (const sid of socketIds) {
      const sock = io.sockets?.sockets?.get(sid);
      if (sock && !sock.rooms?.has?.(roomName)) {
        sock.emit(eventName, payload);
      }
    }
  } catch (err) {
    logger.warn(
      { actorKey, eventName, err: err?.message },
      "Failed to emit real-time notification",
    );
  }
};

export const createNotification = async ({
  recipientActorKey,
  actorKey = null,
  actorName = "CodeX",
  type,
  title,
  message = "",
  entityType = null,
  entityId = null,
  route = "/notifications",
  actionStatus = "none",
  metadata = {},
  idempotencyKey = null,
}) => {
  if (!recipientActorKey || typeof recipientActorKey !== "string") {
    throw new AppError("recipientActorKey is required", 400, "VALIDATION_ERROR");
  }
  if (!title || typeof title !== "string") {
    throw new AppError("Notification title is required", 400, "VALIDATION_ERROR");
  }

  let doc;
  let isNew = true;
  const basePayload = {
    recipientActorKey,
    actorKey,
    actorName: String(actorName || "CodeX").slice(0, 120),
    type,
    title: String(title).trim().slice(0, 200),
    message: String(message || "").trim().slice(0, 500),
    entityType,
    entityId: entityId ? String(entityId) : null,
    route: route || "/notifications",
    actionStatus,
    metadata,
    idempotencyKey: idempotencyKey || null,
  };

  if (idempotencyKey) {
    try {
      const res = await Notification.findOneAndUpdate(
        { recipientActorKey, idempotencyKey },
        { $setOnInsert: basePayload },
        {
          upsert: true,
          new: true,
          includeResultMetadata: true,
          setDefaultsOnInsert: true,
        },
      );
      doc = res?.value || res;
      isNew = !res?.lastErrorObject?.updatedExisting;
    } catch (err) {
      if (err?.code === 11000) {
        const existing = await Notification.findOne({
          recipientActorKey,
          idempotencyKey,
        }).lean();
        return serializeNotification(existing);
      }
      throw err;
    }
  } else {
    doc = await Notification.create(basePayload);
  }

  const serialized = serializeNotification(doc);
  if (isNew) {
    emitToActor(recipientActorKey, "notification:new", {
      notification: serialized,
    });
  }
  return serialized;
};

export const createNotificationSafe = async (payload) => {
  try {
    return await createNotification(payload);
  } catch (err) {
    logger.error(
      {
        recipientActorKey: payload?.recipientActorKey,
        type: payload?.type,
        entityId: payload?.entityId,
        err: err?.message || err,
      },
      "Non-fatal notification creation failure",
    );
    return null;
  }
};

export const listNotifications = async (
  actor,
  { page = 1, limit = 20, unreadOnly = false, type = null } = {},
) => {
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);
  const query = { recipientActorKey: actor.actorKey };
  if (unreadOnly) {
    query.read = false;
  }
  if (type && typeof type === "string" && type !== "all") {
    query.type = type;
  }

  const [docs, total, unreadCount] = await Promise.all([
    Notification.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    Notification.countDocuments(query),
    Notification.countDocuments({
      recipientActorKey: actor.actorKey,
      read: false,
    }),
  ]);

  return {
    notifications: docs.map(serializeNotification),
    unreadCount,
    total,
    page: safePage,
    limit: safeLimit,
    hasMore: safePage * safeLimit < total,
  };
};

export const getUnreadCount = async (actor) => {
  const unreadCount = await Notification.countDocuments({
    recipientActorKey: actor.actorKey,
    read: false,
  });
  return { unreadCount };
};

export const markAsRead = async (actor, notificationId) => {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    throw new AppError("Invalid notification ID", 400, "VALIDATION_ERROR");
  }

  const updated = await Notification.findOneAndUpdate(
    { _id: notificationId, recipientActorKey: actor.actorKey },
    { $set: { read: true, readAt: new Date() } },
    { new: true },
  ).lean();

  if (!updated) {
    throw new AppError("Notification not found", 404, "NOT_FOUND");
  }

  const serialized = serializeNotification(updated);
  emitToActor(actor.actorKey, "notification:updated", {
    notification: serialized,
  });
  return serialized;
};

export const markAllAsRead = async (actor) => {
  const now = new Date();
  const result = await Notification.updateMany(
    { recipientActorKey: actor.actorKey, read: false },
    { $set: { read: true, readAt: now } },
  );

  emitToActor(actor.actorKey, "notification:read_all", {
    readAt: now.toISOString(),
  });

  return {
    modifiedCount: result?.modifiedCount || 0,
    unreadCount: 0,
  };
};

export const deleteNotification = async (actor, notificationId) => {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    throw new AppError("Invalid notification ID", 400, "VALIDATION_ERROR");
  }

  const deleted = await Notification.findOneAndDelete({
    _id: notificationId,
    recipientActorKey: actor.actorKey,
  }).lean();

  if (!deleted) {
    throw new AppError("Notification not found", 404, "NOT_FOUND");
  }

  return { deleted: true, id: String(deleted._id) };
};

export const updateNotificationActionStatus = async ({
  recipientActorKey,
  entityType,
  entityId,
  actionStatus,
}) => {
  if (!recipientActorKey || !entityType || !entityId) return null;
  try {
    const updated = await Notification.findOneAndUpdate(
      {
        recipientActorKey,
        entityType,
        entityId: String(entityId),
      },
      {
        $set: {
          actionStatus,
          read: true,
          readAt: new Date(),
        },
      },
      { new: true },
    ).lean();

    if (updated) {
      const serialized = serializeNotification(updated);
      emitToActor(recipientActorKey, "notification:updated", {
        notification: serialized,
      });
      return serialized;
    }
    return null;
  } catch (err) {
    logger.warn(
      { recipientActorKey, entityType, entityId, err: err?.message },
      "Failed to update notification actionStatus",
    );
    return null;
  }
};
