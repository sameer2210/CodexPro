import * as notificationService from "../services/notification.service.js";

export const listNotifications = async (req, res, next) => {
  try {
    const data = await notificationService.listNotifications(req.actor, {
      page: req.query.page,
      limit: req.query.limit,
      unreadOnly: req.query.unreadOnly === "true",
      type: req.query.type || null,
    });
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
};

export const getUnreadCount = async (req, res, next) => {
  try {
    const data = await notificationService.getUnreadCount(req.actor);
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
};

export const markAsRead = async (req, res, next) => {
  try {
    const notification = await notificationService.markAsRead(
      req.actor,
      req.params.id,
    );
    res.json({ success: true, notification });
  } catch (err) {
    next(err);
  }
};

export const markAllAsRead = async (req, res, next) => {
  try {
    const data = await notificationService.markAllAsRead(req.actor);
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
};

export const deleteNotification = async (req, res, next) => {
  try {
    const data = await notificationService.deleteNotification(
      req.actor,
      req.params.id,
    );
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
};
