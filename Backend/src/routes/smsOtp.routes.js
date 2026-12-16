import express from "express";
import {
  resendOtpController,
  sendOtpController,
  verifyOtpController,
} from "../controllers/smsOtp.controller.js";
import { rateLimiter } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.post("/send", rateLimiter, sendOtpController);
router.post("/verify", rateLimiter, verifyOtpController);
router.post("/resend", rateLimiter, resendOtpController);

export default router;
