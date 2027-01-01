import express from "express";
import authController from "../controllers/auth.controllers.js";
import {
  checkTeamAccess,
  requireAdmin,
  verifyToken,
} from "../middlewares/authMiddleware.js";
import {
  authVerifyRateLimiter,
  loginRateLimiter,
  rateLimiter,
  registerRateLimiter,
} from "../middlewares/rateLimiter.js";

const router = express.Router();

router.post("/register", registerRateLimiter, authController.register);
router.post("/login", loginRateLimiter, authController.login);
router.post("/google", loginRateLimiter, authController.googleAuth);
router.get("/invitations/:token", authVerifyRateLimiter, authController.getInvitationPreview);
router.post("/invitations/:token/accept", registerRateLimiter, authController.acceptInvitation);

router.use(rateLimiter);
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
