import { ValidationError } from "../common/errors/AppError.js";
import {
  resendSmsOtp,
  sendSmsOtp,
  verifySmsOtp,
} from "../services/otp/smsOtp.service.js";

const requireBodyObject = (req) => {
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    throw new ValidationError("Request body must be a JSON object");
  }
};

export const sendOtpController = async (req, res, next) => {
  try {
    requireBodyObject(req);
    const { phone } = req.body;
    const result = await sendSmsOtp(phone);
    return res.status(200).json(result);
  } catch (err) {
    if (err?.retryAfterSeconds) {
      res.set("Retry-After", String(err.retryAfterSeconds));
    }
    return next(err);
  }
};

export const verifyOtpController = async (req, res, next) => {
  try {
    requireBodyObject(req);
    const { phone, otp } = req.body;
    const result = await verifySmsOtp(phone, otp);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
};

export const resendOtpController = async (req, res, next) => {
  try {
    requireBodyObject(req);
    const { phone } = req.body;
    const result = await resendSmsOtp(phone);
    return res.status(200).json(result);
  } catch (err) {
    if (err?.retryAfterSeconds) {
      res.set("Retry-After", String(err.retryAfterSeconds));
    }
    return next(err);
  }
};

export default {
  sendOtpController,
  verifyOtpController,
  resendOtpController,
};
