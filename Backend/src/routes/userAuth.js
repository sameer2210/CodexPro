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
  logoutAllDevices,
  refreshSession,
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
import {
  authVerifyRateLimiter,
  expensiveDbRateLimiter,
  loginRateLimiter,
  rateLimiter,
  registerRateLimiter,
} from "../middlewares/rateLimiter.js";

const authRouter = express.Router();

authRouter.post("/register", registerRateLimiter, register);
authRouter.post("/login", loginRateLimiter, login);
authRouter.post("/logout", userMiddleware, logout);
authRouter.post("/logout-all", userMiddleware, logoutAllDevices);
authRouter.post("/refresh", authVerifyRateLimiter, refreshSession);
authRouter.post("/admin/register", registerRateLimiter, adminMiddleware, adminRegister);
authRouter.get("/getProfile", userMiddleware, getProfile);
authRouter.put("/updateProfile", userMiddleware, updateProfile);
authRouter.delete("/deleteProfile", userMiddleware, deleteProfile);
authRouter.get("/activeuser", expensiveDbRateLimiter, adminMiddleware, activeUsers);
authRouter.get("/users", expensiveDbRateLimiter, adminMiddleware, getAllUsers);
authRouter.get("/platform-stats", expensiveDbRateLimiter, adminMiddleware, getPlatformStats);
authRouter.put(
  "/admin/update-all-profile-images",
  adminMiddleware,
  updateAllProfileImages,
);

authRouter.post("/googleLogin", loginRateLimiter, googleLogin);

authRouter.post(
  "/requestEmailVerificationOTP",
  authVerifyRateLimiter,
  requestEmailVerificationOTP,
);
authRouter.post("/verifyEmailOTP", authVerifyRateLimiter, verifyEmailOTP);
authRouter.post("/requestEmailLoginOTP", authVerifyRateLimiter, requestEmailLoginOTP);
authRouter.post("/verifyEmailLoginOTP", authVerifyRateLimiter, verifyEmailLoginOTP);
authRouter.post("/verifyMobileOTP", authVerifyRateLimiter, verifyMobileOTP);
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
