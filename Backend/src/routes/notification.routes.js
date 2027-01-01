import express from "express";
import * as notificationController from "../controllers/notification.controller.js";
import { authenticateCollabAccess } from "../services/collabAuth.service.js";

const router = express.Router();

router.use(authenticateCollabAccess);

router.get("/", notificationController.listNotifications);
router.get("/unread-count", notificationController.getUnreadCount);
router.patch("/read-all", notificationController.markAllAsRead);
router.patch("/:id/read", notificationController.markAsRead);
router.delete("/:id", notificationController.deleteNotification);

export default router;
