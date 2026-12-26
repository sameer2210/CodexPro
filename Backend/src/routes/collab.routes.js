import express from "express";
import * as collabController from "../controllers/collab.controller.js";
import { rateLimiter } from "../middlewares/authMiddleware.js";
import { authenticateCollabAccess } from "../services/collabAuth.service.js";

const collabRouter = express.Router();

collabRouter.use(authenticateCollabAccess);

collabRouter.get("/invitations/pending", collabController.listPendingInvitations);
collabRouter.post(
  "/invitations/id/:invitationId/accept",
  rateLimiter,
  collabController.acceptInvitationById,
);
collabRouter.post(
  "/invitations/id/:invitationId/reject",
  rateLimiter,
  collabController.rejectInvitationById,
);
collabRouter.get("/invitations/:token", collabController.previewInvitation);
collabRouter.post(
  "/invitations/:token/accept",
  rateLimiter,
  collabController.acceptInvitation,
);

collabRouter.get("/rooms", collabController.listRooms);
collabRouter.post("/rooms", rateLimiter, collabController.createRoom);
collabRouter.post(
  "/projects/:projectId/room",
  rateLimiter,
  collabController.ensureProjectRoom,
);
collabRouter.get("/rooms/:roomId", collabController.getRoom);
collabRouter.post("/rooms/:roomId/join", collabController.joinRoom);
collabRouter.post("/rooms/:roomId/leave", collabController.leaveRoom);
collabRouter.post("/rooms/:roomId/close", collabController.closeRoom);
collabRouter.post(
  "/rooms/:roomId/participants/:actorKey/remove",
  collabController.removeParticipant,
);
collabRouter.post(
  "/rooms/:roomId/execute",
  rateLimiter,
  collabController.executeCode,
);
collabRouter.get("/rooms/:roomId/messages", collabController.getMessages);

collabRouter.post(
  "/rooms/:roomId/invitations",
  rateLimiter,
  collabController.createInvitation,
);
collabRouter.get(
  "/rooms/:roomId/invitations",
  collabController.listInvitations,
);
collabRouter.delete(
  "/rooms/:roomId/invitations/:invitationId",
  collabController.revokeInvitation,
);

export default collabRouter;
