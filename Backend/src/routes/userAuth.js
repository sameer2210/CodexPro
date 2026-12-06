import express from "express";
import adminRegister from "../controllers/adminAuthenticate.js";
import dashboardController from "../controllers/dashboardController.js";
import {
  activeUsers,
  deleteProfile,
  getAllUsers,
  getPlatformStats,
  getProfile,
  googleLogin,
  login,
  logout,
  register,
  updateAllProfileImages,
  updateProfile,
} from "../controllers/userAuthenticate.js";
import {
  signupWithVerification,
  verifySignupOTP,
} from "../controllers/userSignupVerification.js";
import {
  changePassword,
  requestEmailLoginOTP,
  requestEmailVerificationOTP,
  requestLinkEmailOTP,
  requestLinkMobileOTP,
  requestMobileOTP,
  requestPasswordResetOTP,
  resetPassword,
  verifyEmailLoginOTP,
  verifyEmailOTP,
  verifyLinkEmailOTP,
  verifyLinkMobileOTP,
  verifyMobileOTP,
} from "../controllers/userVerification.js";
import adminMiddleware from "../middlewares/adminMiddleware.js";
import { userMiddleware } from "../middlewares/userMiddleware.js";
import { rateLimiter } from "../middlewares/authMiddleware.js";

const authRouter = express.Router();

authRouter.post("/register", rateLimiter, register);
authRouter.post("/login", rateLimiter, login);
authRouter.post("/logout", userMiddleware, logout);
authRouter.post("/admin/register", rateLimiter, adminMiddleware, adminRegister);
authRouter.get("/getProfile", userMiddleware, getProfile);
authRouter.put("/updateProfile", userMiddleware, updateProfile);
authRouter.delete("/deleteProfile", userMiddleware, deleteProfile);
authRouter.get("/activeuser", adminMiddleware, activeUsers);
authRouter.get("/users", adminMiddleware, getAllUsers);
authRouter.get("/platform-stats", adminMiddleware, getPlatformStats);
authRouter.put(
  "/admin/update-all-profile-images",
  adminMiddleware,
  updateAllProfileImages,
);

authRouter.post("/googleLogin", rateLimiter, googleLogin);

authRouter.post(
  "/requestEmailVerificationOTP",
  rateLimiter,
  requestEmailVerificationOTP,
);
authRouter.post("/verifyEmailOTP", rateLimiter, verifyEmailOTP);
authRouter.post("/requestEmailLoginOTP", rateLimiter, requestEmailLoginOTP);
authRouter.post("/verifyEmailLoginOTP", rateLimiter, verifyEmailLoginOTP);
authRouter.post("/requestMobileOTP", rateLimiter, requestMobileOTP);
authRouter.post("/verifyMobileOTP", rateLimiter, verifyMobileOTP);
authRouter.post(
  "/link/mobile/request",
  rateLimiter,
  userMiddleware,
  requestLinkMobileOTP,
);
authRouter.post(
  "/link/mobile/verify",
  rateLimiter,
  userMiddleware,
  verifyLinkMobileOTP,
);
authRouter.post(
  "/link/email/request",
  rateLimiter,
  userMiddleware,
  requestLinkEmailOTP,
);
authRouter.post(
  "/link/email/verify",
  rateLimiter,
  userMiddleware,
  verifyLinkEmailOTP,
);

authRouter.post("/signupWithVerification", rateLimiter, signupWithVerification);
authRouter.post("/verifySignupOTP", rateLimiter, verifySignupOTP);
authRouter.post("/forgot-password", rateLimiter, requestPasswordResetOTP);
authRouter.post("/reset-password/:token", rateLimiter, resetPassword);
authRouter.post("/changePassword", userMiddleware, changePassword);

authRouter.get("/streaks", userMiddleware, dashboardController.getUserStreaks);
authRouter.get("/badges", userMiddleware, dashboardController.getUserBadges);
authRouter.get("/rank", userMiddleware, dashboardController.getUserRank);
authRouter.get(
  "/submissions",
  userMiddleware,
  dashboardController.getAllUserSubmissions,
);
authRouter.get("/heatmap", userMiddleware, dashboardController.getHeatmapData);

authRouter.get("/check", userMiddleware, (req, res) => {
  try {
    const reply = {
      firstName: req.result.firstName,
      emailId: req.result.emailId,
      _id: req.result._id,
      role: req.result.role,
      profileImage: req.result.profileImage || null,
    };

    res.status(200).json({
      user: reply,
      message: "Valid User",
    });
  } catch (err) {
    res.status(500).send(" Error Occurred " + err.message);
  }
});

export default authRouter;
