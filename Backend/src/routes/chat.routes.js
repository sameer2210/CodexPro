import express from "express";
import * as chatController from "../controllers/chat.controller.js";
import { rateLimiter } from "../middlewares/authMiddleware.js";
import { authenticateCollabAccess } from "../services/collabAuth.service.js";

const chatRouter = express.Router();

chatRouter.use(authenticateCollabAccess);

chatRouter.get("/conversations", chatController.listConversations);
chatRouter.post(
  "/conversations/direct",
  rateLimiter,
  chatController.createDirectConversation,
);
chatRouter.post(
  "/conversations/group",
  rateLimiter,
  chatController.createGroupConversation,
);
chatRouter.post(
  "/conversations/:conversationId/members",
  chatController.addMember,
);
chatRouter.delete(
  "/conversations/:conversationId/members/:actorKey",
  chatController.removeMember,
);
chatRouter.post(
  "/conversations/:conversationId/archive",
  chatController.archiveConversation,
);
chatRouter.get(
  "/conversations/:conversationId/messages",
  chatController.getMessages,
);
chatRouter.post(
  "/conversations/:conversationId/messages",
  rateLimiter,
  chatController.sendMessage,
);
chatRouter.post("/conversations/:conversationId/read", chatController.markRead);
chatRouter.post(
  "/conversations/:conversationId/delivered",
  chatController.markDelivered,
);

export default chatRouter;
