import express from "express";
import authController from "../controllers/auth.controllers.js";
import {
  checkTeamAccess,
  rateLimiter,
  requireAdmin,
  verifyToken,
} from "../middlewares/authMiddleware.js";

const router = express.Router();
router.use(rateLimiter);

router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/google", authController.googleAuth);
router.get("/invitations/:token", authController.getInvitationPreview);
router.post("/invitations/:token/accept", authController.acceptInvitation);

router.use(verifyToken);

router.get("/verify", authController.verifyToken);
router.post("/logout", authController.logout);

router.get(
  "/team/:teamName/members",
  checkTeamAccess,
  authController.getTeamMembers,
);
router.put(
  "/team/:teamName/member/:username/activity",
  checkTeamAccess,
  authController.updateMemberActivity,
);

router.get(
  "/team/:teamName/messages",
  checkTeamAccess,
  authController.getTeamMessages,
);

router.post(
  "/team/:teamName/invitations",
  checkTeamAccess,
  requireAdmin,
  authController.createInvitation,
);
router.get(
  "/team/:teamName/invitations",
  checkTeamAccess,
  requireAdmin,
  authController.listInvitations,
);
router.delete(
  "/team/:teamName/invitations/:invitationId",
  checkTeamAccess,
  requireAdmin,
  authController.revokeInvitation,
);

export default router;
