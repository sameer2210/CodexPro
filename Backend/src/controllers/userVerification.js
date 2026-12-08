import bcrypt from "bcryptjs";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import validator from "validator";
import redisWrapper from "../config/redis.js";
import EmailVerification from "../modules/identity/models/emailVerification.model.js";
import OtpVerification from "../modules/identity/models/otpVerification.model.js";
import OtpRateLimit from "../modules/identity/models/otpRateLimit.model.js";
import User from "../models/user.js";
import config from "../config/config.js";
import { sendVerificationEmail } from "../services/email.service.js";
import {
  normalizeE164Phone,
  sendMobileOTP,
} from "../services/sms.service.js";

const OTP_EXPIRY_MINUTES = Math.max(
  1,
  Number(process.env.OTP_EXPIRY_MINUTES) || 10,
);
const OTP_TTL_MS = OTP_EXPIRY_MINUTES * 60 * 1000;
const MAX_OTP_ATTEMPTS = Math.max(
  1,
  Number(process.env.OTP_MAX_ATTEMPTS) || 5,
);
const OTP_RESEND_COOLDOWN_MS =
  Math.max(10, Number(process.env.OTP_RESEND_COOLDOWN_SECONDS) || 60) * 1000;

const OTP_RATE_LIMIT = {
  windowMs: 10 * 60 * 1000,
  max: 5,
};
const OTP_INFLIGHT_RESERVATION_MS = 20 * 1000;

async function reserveOtpSlot({ channel, purpose, identifier }) {
  const key = `${channel}:${purpose}:${identifier}`;
  const now = new Date();
  const windowCutoff = new Date(now.getTime() - OTP_RATE_LIMIT.windowMs);
  const inFlightUntil = new Date(now.getTime() + OTP_INFLIGHT_RESERVATION_MS);
  const expiresAt = new Date(now.getTime() + OTP_RATE_LIMIT.windowMs + 60 * 60 * 1000);

  try {
    await OtpRateLimit.updateOne(
      { key },
      {
        $setOnInsert: {
          key,
          windowStart: now,
          attemptCount: 0,
          cooldownUntil: null,
          inFlightUntil: null,
          expiresAt,
        },
      },
      { upsert: true },
    );
  } catch (err) {
    // Concurrent initial upsert for the same key can raise E11000; doc now exists.
    if (err?.code !== 11000) {
      throw err;
    }
  }

  // Case A: Expired rate-limit window -> atomically reset window & reserve attempt 1
  const resetReserved = await OtpRateLimit.findOneAndUpdate(
    {
      key,
      windowStart: { $lte: windowCutoff },
      $or: [{ inFlightUntil: null }, { inFlightUntil: { $lte: now } }],
    },
    {
      $set: {
        windowStart: now,
        attemptCount: 1,
        cooldownUntil: null,
        inFlightUntil,
        expiresAt,
      },
    },
    { new: true },
  );

  if (resetReserved) {
    return { allowed: true, key };
  }

  // Case B: Active window -> atomically reserve next attempt if under cap, cooldown elapsed, and not in-flight
  const reserved = await OtpRateLimit.findOneAndUpdate(
    {
      key,
      windowStart: { $gt: windowCutoff },
      attemptCount: { $lt: OTP_RATE_LIMIT.max },
      $and: [
        { $or: [{ cooldownUntil: null }, { cooldownUntil: { $lte: now } }] },
        { $or: [{ inFlightUntil: null }, { inFlightUntil: { $lte: now } }] },
      ],
    },
    {
      $inc: { attemptCount: 1 },
      $set: { inFlightUntil, expiresAt },
    },
    { new: true },
  );

  if (reserved) {
    return { allowed: true, key };
  }

  const current = await OtpRateLimit.findOne({ key }).lean();
  if (current && current.windowStart > windowCutoff && current.attemptCount >= OTP_RATE_LIMIT.max) {
    return {
      allowed: false,
      status: 429,
      message: "Too many OTP requests. Please try again later.",
    };
  }
  if (current?.cooldownUntil && current.cooldownUntil > now) {
    const waitSeconds = Math.max(
      1,
      Math.ceil((current.cooldownUntil.getTime() - now.getTime()) / 1000),
    );
    return {
      allowed: false,
      status: 429,
      retryAfterSeconds: waitSeconds,
      message: `Please wait ${waitSeconds}s before requesting a new OTP.`,
    };
  }
  const waitSeconds = current?.inFlightUntil
    ? Math.max(1, Math.ceil((current.inFlightUntil.getTime() - now.getTime()) / 1000))
    : 5;
  return {
    allowed: false,
    status: 429,
    retryAfterSeconds: waitSeconds,
    message: `An OTP request is already in progress. Please wait ${waitSeconds}s before retrying.`,
  };
}

async function finalizeOtpSlot({ key, delivered }) {
  if (!key) return;
  const now = new Date();
  await OtpRateLimit.updateOne(
    { key },
    {
      $set: {
        cooldownUntil: delivered
          ? new Date(now.getTime() + OTP_RESEND_COOLDOWN_MS)
          : null,
        inFlightUntil: null,
      },
    },
  );
}

export async function sendOTPEmail(email, otp, purpose = "verification") {
  return sendVerificationEmail({
    to: email,
    otp,
    purpose,
    expiryMinutes: OTP_EXPIRY_MINUTES,
  });
}

function generateOTP() {
  return crypto.randomInt(100000, 1000000).toString();
}

export function hashVerificationOTP(email, otp) {
  const normalizedEmail = String(email).trim().toLowerCase();
  return crypto
    .createHash("sha256")
    .update(`${normalizedEmail}:${String(otp).trim()}`)
    .digest("hex");
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length || a.length % 2 !== 0) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

export async function issueEmailVerificationOTP(email, userId = null) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const otp = generateOTP();
  const otpHash = hashVerificationOTP(normalizedEmail, otp);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  // Invalidate any prior unused OTPs for this email
  await EmailVerification.updateMany(
    { email: normalizedEmail, usedAt: null },
    { $set: { usedAt: new Date() } },
  );

  const created = await EmailVerification.create({
    email: normalizedEmail,
    userId,
    otpHash,
    expiresAt,
    attempts: 0,
    usedAt: null,
    deliveryFailed: false,
  });

  const delivery = await sendOTPEmail(normalizedEmail, otp);
  if (!delivery.delivered) {
    await EmailVerification.updateOne(
      { _id: created._id, usedAt: null },
      { $set: { usedAt: new Date(), deliveryFailed: true } },
    );
  }
  return {
    delivered: delivery.delivered,
    reason: delivery.reason || null,
    expiresAt,
  };
}

export const requestEmailVerificationOTP = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res
        .status(400)
        .json({ success: false, message: "Email is required" });
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    if (!validator.isEmail(normalizedEmail)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid email format" });
    }

    const user = await User.findOne({ emailId: normalizedEmail });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account found with this email",
      });
    }
    if (user.emailVerified) {
      return res.status(400).json({
        success: false,
        message: "Email already verified",
      });
    }

    const slot = await reserveOtpSlot({
      channel: "email",
      purpose: "verify",
      identifier: normalizedEmail,
    });
    if (!slot.allowed) {
      return res.status(slot.status).json({
        success: false,
        retryAfterSeconds: slot.retryAfterSeconds,
        message: slot.message,
      });
    }

    let deliveryResult = { delivered: false, reason: "EMAIL_DELIVERY_FAILED" };
    try {
      deliveryResult = await issueEmailVerificationOTP(
        normalizedEmail,
        user._id,
      );
    } finally {
      await finalizeOtpSlot({
        key: slot.key,
        delivered: Boolean(deliveryResult?.delivered),
      });
    }
    const { delivered, reason } = deliveryResult;

    if (!delivered) {
      return res.status(503).json({
        success: false,
        emailDelivered: false,
        code: reason || "EMAIL_DELIVERY_FAILED",
        message:
          reason === "EMAIL_PROVIDER_NOT_CONFIGURED" ||
          reason === "SMTP_NOT_CONFIGURED"
            ? "Email delivery is not configured on the server. Please configure Resend or SMTP credentials."
            : "Failed to deliver verification email. Please try again later.",
      });
    }

    res.status(200).json({
      success: true,
      emailDelivered: true,
      message: "OTP sent to email",
    });
  } catch (error) {
    console.error("Error in requestEmailVerificationOTP:", error);
    res.status(500).json({
      success: false,
      message: "Failed to send OTP",
    });
  }
};

export const verifyEmailOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: "Email and OTP are required",
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const normalizedOtp = String(otp).trim();

    if (!validator.isEmail(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Invalid email format",
      });
    }

    if (!/^\d{6}$/.test(normalizedOtp)) {
      return res.status(400).json({
        success: false,
        message: "OTP must be 6 digits",
      });
    }

    const record = await EmailVerification.findOne({
      email: normalizedEmail,
      usedAt: null,
    }).sort({ createdAt: -1 });

    if (!record || record.expiresAt <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "OTP expired or not found",
      });
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        message: "Maximum verification attempts exceeded. Please request a new OTP.",
      });
    }

    const providedHash = hashVerificationOTP(normalizedEmail, normalizedOtp);
    if (!timingSafeHexEqual(providedHash, record.otpHash)) {
      const updated = await EmailVerification.findOneAndUpdate(
        {
          _id: record._id,
          usedAt: null,
          expiresAt: { $gt: new Date() },
          attempts: { $lt: MAX_OTP_ATTEMPTS },
        },
        { $inc: { attempts: 1 } },
        { new: true },
      );

      if (!updated) {
        return res.status(record.attempts >= MAX_OTP_ATTEMPTS ? 429 : 400).json({
          success: false,
          message:
            record.attempts >= MAX_OTP_ATTEMPTS
              ? "Maximum verification attempts exceeded. Please request a new OTP."
              : "OTP expired or not found",
        });
      }

      if (updated.attempts >= MAX_OTP_ATTEMPTS) {
        await EmailVerification.updateOne(
          { _id: record._id, usedAt: null },
          { $set: { usedAt: new Date() } },
        );
        return res.status(429).json({
          success: false,
          message:
            "Maximum verification attempts exceeded. Please request a new OTP.",
        });
      }

      return res.status(400).json({
        success: false,
        message: `Invalid OTP (${MAX_OTP_ATTEMPTS - updated.attempts} attempts remaining)`,
      });
    }

    const user = await User.findOne({ emailId: normalizedEmail });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const consumed = await EmailVerification.findOneAndUpdate(
      {
        _id: record._id,
        usedAt: null,
        expiresAt: { $gt: new Date() },
        attempts: { $lt: MAX_OTP_ATTEMPTS },
      },
      { $set: { usedAt: new Date() } },
      { new: true },
    );
    if (!consumed) {
      return res.status(400).json({
        success: false,
        message: "OTP already used or expired",
      });
    }

    user.emailVerified = true;
    if (!user.authProviders?.includes("password") && user.password) {
      user.authProviders = [...(user.authProviders || []), "password"];
    }
    await user.save();

    const token = jwt.sign(
      { _id: user._id, emailId: user.emailId, role: user.role },
      config.JWT_SECRET,
      { expiresIn: 604800 },
    );

    res.cookie("token", token, {
      maxAge: 604800000,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });

    res.status(200).json({
      success: true,
      message: "Email verified successfully",
      token,
      user: {
        _id: user._id,
        firstName: user.firstName,
        emailId: user.emailId,
        phoneNumber: user.phoneNumber || null,
        role: user.role,
        profileImage: user.profileImage || null,
        emailVerified: user.emailVerified,
        phoneVerified: Boolean(user.phoneVerified),
      },
    });
  } catch (error) {
    console.error("Error in verifyEmailOTP:", error);
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: messages,
      });
    }

    res.status(500).json({
      success: false,
      message: "Failed to verify OTP",
    });
  }
};

export const requestPasswordResetOTP = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    if (!validator.isEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Invalid email format",
      });
    }

    const user = await User.findOne({ emailId: email.toLowerCase() });
    if (!user) {
      return res.status(200).json({
        success: true,
        message: "If an account exists, a password reset link has been sent",
      });
    }

    const token = jwt.sign({ id: user._id }, config.JWT_SECRET, {
      expiresIn: "1h",
    });
    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
    const resetLink = `${frontendUrl}/reset-password/${token}`;

    if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      const mailOptions = {
        from: process.env.EMAIL_USER,
        to: email,
        subject: "Password Reset Request for CodeX",
        text: `You requested a password reset. Click this link to reset your password: ${resetLink}`,
        html: `<p>You requested a password reset. Click this link to reset your password: <a href="${resetLink}">${resetLink}</a></p>`,
      };
      await transporter.sendMail(mailOptions);
    } else {
      console.log("[DEV MODE] Password reset email delivery is not configured");
    }

    res.status(200).json({
      success: true,
      message: "Password reset link sent to email",
    });
  } catch (error) {
    console.error("Error in requestPasswordResetOTP:", error);
    res.status(500).json({
      success: false,
      message: "Failed to send password reset link",
    });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { newPassword } = req.body;

    if (!newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password is required",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters",
      });
    }

    const decoded = jwt.verify(token, config.JWT_SECRET);
    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const isSamePassword = await bcrypt.compare(newPassword, user.password);
    if (isSamePassword) {
      return res.status(400).json({
        success: false,
        message: "New password cannot be same as old password",
      });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.status(200).json({
      success: true,
      message: "Password reset successfully",
    });
  } catch (error) {
    console.error("Error in resetPassword:", error);
    if (error.name === "JsonWebTokenError") {
      return res
        .status(400)
        .json({ success: false, message: "Invalid or expired token" });
    }
    res.status(500).json({
      success: false,
      message: "Failed to reset password",
    });
  }
};

export const changePassword = async (req, res) => {
  try {
    const userId = req.result._id;
    const { oldPassword, newPassword } = req.body;

    if (!oldPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Old and new passwords are required",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 6 characters",
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const match = await bcrypt.compare(oldPassword, user.password);
    if (!match) {
      return res.status(400).json({
        success: false,
        message: "Old password is incorrect",
      });
    }

    const isSamePassword = await bcrypt.compare(newPassword, user.password);
    if (isSamePassword) {
      return res.status(400).json({
        success: false,
        message: "New password cannot be same as old password",
      });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.status(200).json({
      success: true,
      message: "Password changed successfully",
    });
  } catch (error) {
    console.error("Error in changePassword:", error);
    res.status(500).json({
      success: false,
      message: "Failed to change password",
    });
  }
};

function hashChannelOTP(channel, purpose, identifier, otp) {
  return crypto
    .createHash("sha256")
    .update(`${channel}:${purpose}:${String(identifier).trim()}:${String(otp).trim()}`)
    .digest("hex");
}

function sanitizeFirstName(rawName) {
  if (!rawName || typeof rawName !== "string") return "CodeX User";
  const cleaned = rawName.trim().slice(0, 20);
  if (cleaned.length < 3) return "CodeX User";
  return cleaned;
}

function buildAuthPayload(user) {
  const token = jwt.sign(
    {
      _id: user._id,
      emailId: user.emailId || undefined,
      phoneNumber: user.phoneNumber || undefined,
      role: user.role,
    },
    config.JWT_SECRET,
    { expiresIn: 604800 },
  );

  return {
    token,
    user: {
      _id: user._id,
      firstName: user.firstName,
      emailId: user.emailId || null,
      phoneNumber: user.phoneNumber || null,
      role: user.role,
      profileImage: user.profileImage || null,
      emailVerified: Boolean(user.emailVerified),
      phoneVerified: Boolean(user.phoneVerified),
      authProviders: user.authProviders || [],
    },
  };
}

function setAuthCookie(res, token) {
  res.cookie("token", token, {
    maxAge: 604800000,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}

async function checkOtpCooldownAndRateLimit(channel, identifier, purpose) {
  const windowStart = new Date(Date.now() - OTP_RATE_LIMIT.windowMs);
  const recentCount = await OtpVerification.countDocuments({
    channel,
    identifier,
    purpose,
    createdAt: { $gte: windowStart },
    deliveryFailed: { $ne: true },
  });
  if (recentCount >= OTP_RATE_LIMIT.max) {
    return {
      allowed: false,
      status: 429,
      message: "Too many OTP requests. Please try again later.",
    };
  }

  const latest = await OtpVerification.findOne({
    channel,
    identifier,
    purpose,
    usedAt: null,
    deliveryFailed: { $ne: true },
  }).sort({ createdAt: -1 });

  if (latest && Date.now() - latest.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
    const waitSeconds = Math.ceil(
      (OTP_RESEND_COOLDOWN_MS - (Date.now() - latest.createdAt.getTime())) / 1000,
    );
    return {
      allowed: false,
      status: 429,
      retryAfterSeconds: waitSeconds,
      message: `Please wait ${waitSeconds}s before requesting a new OTP.`,
    };
  }

  return { allowed: true };
}

async function issueChannelOTP({ channel, identifier, purpose, userId = null }) {
  const otp = generateOTP();
  const otpHash = hashChannelOTP(channel, purpose, identifier, otp);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await OtpVerification.updateMany(
    { channel, identifier, purpose, usedAt: null },
    { $set: { usedAt: new Date() } },
  );

  const created = await OtpVerification.create({
    channel,
    identifier,
    purpose,
    userId,
    otpHash,
    expiresAt,
    attempts: 0,
    usedAt: null,
    deliveryFailed: false,
  });

  return { otp, expiresAt, recordId: created._id };
}

async function markChannelOtpDeliveryFailed(recordId) {
  if (!recordId) return;
  await OtpVerification.updateOne(
    { _id: recordId, usedAt: null },
    { $set: { usedAt: new Date(), deliveryFailed: true } },
  );
}

function isDuplicateKeyForField(err, field) {
  if (!err || err.code !== 11000) return false;
  if (err.keyPattern && Object.prototype.hasOwnProperty.call(err.keyPattern, field)) {
    return true;
  }
  if (err.keyValue && Object.prototype.hasOwnProperty.call(err.keyValue, field)) {
    return true;
  }
  return false;
}

async function verifyAndConsumeChannelOTP({ channel, identifier, purpose, otp }) {
  const normalizedOtp = String(otp || "").trim();
  if (!/^\d{6}$/.test(normalizedOtp)) {
    return { ok: false, status: 400, message: "OTP must be 6 digits" };
  }

  const record = await OtpVerification.findOne({
    channel,
    identifier,
    purpose,
    usedAt: null,
  }).sort({ createdAt: -1 });

  if (!record || record.expiresAt <= new Date()) {
    return { ok: false, status: 400, message: "OTP expired or not found" };
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    return {
      ok: false,
      status: 429,
      message: "Maximum verification attempts exceeded. Please request a new OTP.",
    };
  }

  const providedHash = hashChannelOTP(channel, purpose, identifier, normalizedOtp);
  if (!timingSafeHexEqual(providedHash, record.otpHash)) {
    const updated = await OtpVerification.findOneAndUpdate(
      {
        _id: record._id,
        usedAt: null,
        expiresAt: { $gt: new Date() },
        attempts: { $lt: MAX_OTP_ATTEMPTS },
      },
      { $inc: { attempts: 1 } },
      { new: true },
    );

    if (!updated) {
      return {
        ok: false,
        status: record.attempts >= MAX_OTP_ATTEMPTS ? 429 : 400,
        message:
          record.attempts >= MAX_OTP_ATTEMPTS
            ? "Maximum verification attempts exceeded. Please request a new OTP."
            : "OTP expired or not found",
      };
    }

    if (updated.attempts >= MAX_OTP_ATTEMPTS) {
      await OtpVerification.updateOne(
        { _id: record._id, usedAt: null },
        { $set: { usedAt: new Date() } },
      );
      return {
        ok: false,
        status: 429,
        message: "Maximum verification attempts exceeded. Please request a new OTP.",
      };
    }

    return {
      ok: false,
      status: 400,
      message: `Invalid OTP (${MAX_OTP_ATTEMPTS - updated.attempts} attempts remaining)`,
    };
  }

  const consumed = await OtpVerification.findOneAndUpdate(
    {
      _id: record._id,
      usedAt: null,
      expiresAt: { $gt: new Date() },
      attempts: { $lt: MAX_OTP_ATTEMPTS },
    },
    { $set: { usedAt: new Date() } },
    { new: true },
  );
  if (!consumed) {
    return { ok: false, status: 400, message: "OTP already used or expired" };
  }

  return { ok: true, record: consumed };
}

async function executeChannelOtpRequest({
  channel,
  identifier,
  purpose,
  userId = null,
  sendFn,
}) {
  const slot = await reserveOtpSlot({ channel, purpose, identifier });
  if (!slot.allowed) {
    return {
      allowed: false,
      status: slot.status,
      retryAfterSeconds: slot.retryAfterSeconds,
      message: slot.message,
    };
  }

  let delivery = { delivered: false, reason: "DELIVERY_FAILED" };
  let recordId = null;
  try {
    const issued = await issueChannelOTP({
      channel,
      identifier,
      purpose,
      userId,
    });
    recordId = issued.recordId;
    delivery = await sendFn(issued.otp);
    if (!delivery?.delivered) {
      await markChannelOtpDeliveryFailed(recordId);
    }
  } catch (err) {
    await markChannelOtpDeliveryFailed(recordId);
    throw err;
  } finally {
    await finalizeOtpSlot({
      key: slot.key,
      delivered: Boolean(delivery?.delivered),
    });
  }

  return { allowed: true, delivery };
}

export const requestEmailLoginOTP = async (req, res) => {
  try {
    const rawEmail = req.body?.email;
    if (!rawEmail) {
      return res.status(400).json({ success: false, message: "Email is required" });
    }
    const normalizedEmail = String(rawEmail).trim().toLowerCase();
    if (!validator.isEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: "Invalid email format" });
    }

    const existingUser = await User.findOne({ emailId: normalizedEmail }).select("_id");
    const outcome = await executeChannelOtpRequest({
      channel: "email",
      identifier: normalizedEmail,
      purpose: "login",
      userId: existingUser?._id || null,
      sendFn: (otp) =>
        sendVerificationEmail({
          to: normalizedEmail,
          otp,
          purpose: "login",
          expiryMinutes: OTP_EXPIRY_MINUTES,
        }),
    });

    if (!outcome.allowed) {
      return res.status(outcome.status).json({
        success: false,
        retryAfterSeconds: outcome.retryAfterSeconds,
        message: outcome.message,
      });
    }

    const { delivery } = outcome;
    if (!delivery.delivered) {
      return res.status(503).json({
        success: false,
        emailDelivered: false,
        code: delivery.reason || "EMAIL_DELIVERY_FAILED",
        message:
          delivery.reason === "EMAIL_PROVIDER_NOT_CONFIGURED"
            ? "Email delivery is not configured on the server. Please configure Resend or SMTP credentials."
            : "Failed to deliver verification email. Please try again later.",
      });
    }

    return res.status(200).json({
      success: true,
      emailDelivered: true,
      cooldownSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
      message: "If an account is eligible, a verification code has been sent to your email.",
    });
  } catch (error) {
    console.error("Error in requestEmailLoginOTP:", error.message);
    return res.status(500).json({ success: false, message: "Failed to send OTP" });
  }
};

export const verifyEmailLoginOTP = async (req, res) => {
  try {
    const { email, otp, firstName } = req.body || {};
    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: "Email and OTP are required",
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (!validator.isEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: "Invalid email format" });
    }

    const verification = await verifyAndConsumeChannelOTP({
      channel: "email",
      identifier: normalizedEmail,
      purpose: "login",
      otp,
    });
    if (!verification.ok) {
      return res.status(verification.status).json({
        success: false,
        message: verification.message,
      });
    }

    let user = await User.findOne({ emailId: normalizedEmail });
    if (!user) {
      try {
        user = await User.create({
          firstName: sanitizeFirstName(firstName),
          emailId: normalizedEmail,
          emailVerified: true,
          isPasswordless: true,
          role: "user",
          authProviders: ["email_otp"],
        });
      } catch (err) {
        if (err.code === 11000) {
          if (isDuplicateKeyForField(err, "emailId")) {
            user = await User.findOne({ emailId: normalizedEmail });
          }
          if (!user) {
            return res.status(409).json({
              success: false,
              message: "An account with this identity already exists.",
            });
          }
        } else {
          throw err;
        }
      }
    } else {
      let dirty = false;
      if (!user.emailVerified) {
        user.emailVerified = true;
        dirty = true;
      }
      if (!user.authProviders?.includes("email_otp")) {
        user.authProviders = [...(user.authProviders || []), "email_otp"];
        dirty = true;
      }
      if (dirty) await user.save();
    }

    const { token, user: serializedUser } = buildAuthPayload(user);
    setAuthCookie(res, token);

    return res.status(200).json({
      success: true,
      message: "Signed in with Email OTP successfully",
      token,
      user: serializedUser,
    });
  } catch (error) {
    console.error("Error in verifyEmailLoginOTP:", error.message);
    return res.status(500).json({ success: false, message: "Failed to verify OTP" });
  }
};

export const requestMobileOTP = async (req, res) => {
  try {
    const { phoneNumber, countryCode } = req.body || {};
    const normalizedPhone = normalizeE164Phone(phoneNumber, countryCode);
    if (!normalizedPhone) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid mobile number in international format (e.g., +919876543210)",
      });
    }

    const existingUser = await User.findOne({ phoneNumber: normalizedPhone }).select("_id");
    const outcome = await executeChannelOtpRequest({
      channel: "mobile",
      identifier: normalizedPhone,
      purpose: "login",
      userId: existingUser?._id || null,
      sendFn: (otp) =>
        sendMobileOTP({
          phoneNumber: normalizedPhone,
          otp,
          expiryMinutes: OTP_EXPIRY_MINUTES,
        }),
    });

    if (!outcome.allowed) {
      return res.status(outcome.status).json({
        success: false,
        retryAfterSeconds: outcome.retryAfterSeconds,
        message: outcome.message,
      });
    }

    const { delivery } = outcome;
    if (!delivery.delivered) {
      return res.status(503).json({
        success: false,
        smsDelivered: false,
        code: delivery.reason || "SMS_DELIVERY_FAILED",
        message:
          delivery.reason === "SMS_PROVIDER_NOT_CONFIGURED"
            ? "SMS delivery provider is not configured on the server."
            : "Failed to deliver SMS verification code. Please try again later.",
      });
    }

    return res.status(200).json({
      success: true,
      smsDelivered: true,
      phoneNumber: normalizedPhone,
      cooldownSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
      message: "Verification code sent to your mobile number.",
    });
  } catch (error) {
    console.error("Error in requestMobileOTP:", error.message);
    return res.status(500).json({ success: false, message: "Failed to send SMS OTP" });
  }
};

export const verifyMobileOTP = async (req, res) => {
  try {
    const { phoneNumber, countryCode, otp, firstName } = req.body || {};
    const normalizedPhone = normalizeE164Phone(phoneNumber, countryCode);
    if (!normalizedPhone || !otp) {
      return res.status(400).json({
        success: false,
        message: "Valid mobile number and 6-digit OTP are required",
      });
    }

    const verification = await verifyAndConsumeChannelOTP({
      channel: "mobile",
      identifier: normalizedPhone,
      purpose: "login",
      otp,
    });
    if (!verification.ok) {
      return res.status(verification.status).json({
        success: false,
        message: verification.message,
      });
    }

    let user = await User.findOne({ phoneNumber: normalizedPhone });
    if (!user) {
      try {
        user = await User.create({
          firstName: sanitizeFirstName(firstName),
          phoneNumber: normalizedPhone,
          phoneVerified: true,
          isPasswordless: true,
          role: "user",
          authProviders: ["mobile_otp"],
        });
      } catch (err) {
        if (err.code === 11000) {
          if (isDuplicateKeyForField(err, "phoneNumber")) {
            user = await User.findOne({ phoneNumber: normalizedPhone });
          }
          if (!user) {
            return res.status(409).json({
              success: false,
              message: "An account with this identity already exists.",
            });
          }
        } else {
          throw err;
        }
      }
    } else {
      let dirty = false;
      if (!user.phoneVerified) {
        user.phoneVerified = true;
        dirty = true;
      }
      if (!user.authProviders?.includes("mobile_otp")) {
        user.authProviders = [...(user.authProviders || []), "mobile_otp"];
        dirty = true;
      }
      if (dirty) await user.save();
    }

    const { token, user: serializedUser } = buildAuthPayload(user);
    setAuthCookie(res, token);

    return res.status(200).json({
      success: true,
      message: "Signed in with Mobile OTP successfully",
      token,
      user: serializedUser,
    });
  } catch (error) {
    console.error("Error in verifyMobileOTP:", error.message);
    return res.status(500).json({ success: false, message: "Failed to verify Mobile OTP" });
  }
};

export const requestLinkMobileOTP = async (req, res) => {
  try {
    const currentUser = req.result;
    const { phoneNumber, countryCode } = req.body || {};
    const normalizedPhone = normalizeE164Phone(phoneNumber, countryCode);
    if (!normalizedPhone) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid mobile number in international format (e.g., +919876543210)",
      });
    }

    const existingOwner = await User.findOne({ phoneNumber: normalizedPhone }).select("_id");
    if (existingOwner && String(existingOwner._id) !== String(currentUser._id)) {
      return res.status(409).json({
        success: false,
        message: "This mobile number is already linked to another account.",
      });
    }

    const outcome = await executeChannelOtpRequest({
      channel: "mobile",
      identifier: normalizedPhone,
      purpose: "link",
      userId: currentUser._id,
      sendFn: (otp) =>
        sendMobileOTP({
          phoneNumber: normalizedPhone,
          otp,
          expiryMinutes: OTP_EXPIRY_MINUTES,
        }),
    });

    if (!outcome.allowed) {
      return res.status(outcome.status).json({
        success: false,
        retryAfterSeconds: outcome.retryAfterSeconds,
        message: outcome.message,
      });
    }

    const { delivery } = outcome;
    if (!delivery.delivered) {
      return res.status(503).json({
        success: false,
        smsDelivered: false,
        code: delivery.reason || "SMS_DELIVERY_FAILED",
        message: "SMS delivery provider is not configured or failed.",
      });
    }

    return res.status(200).json({
      success: true,
      smsDelivered: true,
      phoneNumber: normalizedPhone,
      message: "Verification code sent to link your mobile number.",
    });
  } catch (error) {
    console.error("Error in requestLinkMobileOTP:", error.message);
    return res.status(500).json({ success: false, message: "Failed to send SMS OTP" });
  }
};

export const verifyLinkMobileOTP = async (req, res) => {
  try {
    const currentUser = req.result;
    const { phoneNumber, countryCode, otp } = req.body || {};
    const normalizedPhone = normalizeE164Phone(phoneNumber, countryCode);
    if (!normalizedPhone || !otp) {
      return res.status(400).json({
        success: false,
        message: "Valid mobile number and 6-digit OTP are required",
      });
    }

    const existingOwner = await User.findOne({ phoneNumber: normalizedPhone }).select("_id");
    if (existingOwner && String(existingOwner._id) !== String(currentUser._id)) {
      return res.status(409).json({
        success: false,
        message: "This mobile number is already linked to another account.",
      });
    }

    const verification = await verifyAndConsumeChannelOTP({
      channel: "mobile",
      identifier: normalizedPhone,
      purpose: "link",
      otp,
    });
    if (!verification.ok) {
      return res.status(verification.status).json({
        success: false,
        message: verification.message,
      });
    }

    try {
      currentUser.phoneNumber = normalizedPhone;
      currentUser.phoneVerified = true;
      if (!currentUser.authProviders?.includes("mobile_otp")) {
        currentUser.authProviders = [...(currentUser.authProviders || []), "mobile_otp"];
      }
      await currentUser.save();
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "This mobile number is already linked to another account.",
        });
      }
      throw err;
    }

    return res.status(200).json({
      success: true,
      message: "Mobile number verified and linked successfully",
      user: {
        _id: currentUser._id,
        firstName: currentUser.firstName,
        emailId: currentUser.emailId || null,
        phoneNumber: currentUser.phoneNumber,
        emailVerified: Boolean(currentUser.emailVerified),
        phoneVerified: Boolean(currentUser.phoneVerified),
        role: currentUser.role,
      },
    });
  } catch (error) {
    console.error("Error in verifyLinkMobileOTP:", error.message);
    return res.status(500).json({ success: false, message: "Failed to link mobile number" });
  }
};

export const requestLinkEmailOTP = async (req, res) => {
  try {
    const currentUser = req.result;
    const rawEmail = req.body?.email;
    if (!rawEmail) {
      return res.status(400).json({ success: false, message: "Email is required" });
    }
    const normalizedEmail = String(rawEmail).trim().toLowerCase();
    if (!validator.isEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: "Invalid email format" });
    }

    const existingOwner = await User.findOne({ emailId: normalizedEmail }).select("_id");
    if (existingOwner && String(existingOwner._id) !== String(currentUser._id)) {
      return res.status(409).json({
        success: false,
        message: "This email is already linked to another account.",
      });
    }

    const outcome = await executeChannelOtpRequest({
      channel: "email",
      identifier: normalizedEmail,
      purpose: "link",
      userId: currentUser._id,
      sendFn: (otp) =>
        sendVerificationEmail({
          to: normalizedEmail,
          otp,
          purpose: "verification",
          expiryMinutes: OTP_EXPIRY_MINUTES,
        }),
    });

    if (!outcome.allowed) {
      return res.status(outcome.status).json({
        success: false,
        retryAfterSeconds: outcome.retryAfterSeconds,
        message: outcome.message,
      });
    }

    const { delivery } = outcome;
    if (!delivery.delivered) {
      return res.status(503).json({
        success: false,
        emailDelivered: false,
        code: delivery.reason || "EMAIL_DELIVERY_FAILED",
        message: "Failed to deliver verification email.",
      });
    }

    return res.status(200).json({
      success: true,
      emailDelivered: true,
      message: "Verification code sent to link your email.",
    });
  } catch (error) {
    console.error("Error in requestLinkEmailOTP:", error.message);
    return res.status(500).json({ success: false, message: "Failed to send OTP" });
  }
};

export const verifyLinkEmailOTP = async (req, res) => {
  try {
    const currentUser = req.result;
    const { email, otp } = req.body || {};
    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: "Email and OTP are required",
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (!validator.isEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: "Invalid email format" });
    }

    const existingOwner = await User.findOne({ emailId: normalizedEmail }).select("_id");
    if (existingOwner && String(existingOwner._id) !== String(currentUser._id)) {
      return res.status(409).json({
        success: false,
        message: "This email is already linked to another account.",
      });
    }

    const verification = await verifyAndConsumeChannelOTP({
      channel: "email",
      identifier: normalizedEmail,
      purpose: "link",
      otp,
    });
    if (!verification.ok) {
      return res.status(verification.status).json({
        success: false,
        message: verification.message,
      });
    }

    try {
      currentUser.emailId = normalizedEmail;
      currentUser.emailVerified = true;
      if (!currentUser.authProviders?.includes("email_otp")) {
        currentUser.authProviders = [...(currentUser.authProviders || []), "email_otp"];
      }
      await currentUser.save();
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "This email is already linked to another account.",
        });
      }
      throw err;
    }

    return res.status(200).json({
      success: true,
      message: "Email verified and linked successfully",
      user: {
        _id: currentUser._id,
        firstName: currentUser.firstName,
        emailId: currentUser.emailId,
        phoneNumber: currentUser.phoneNumber || null,
        emailVerified: Boolean(currentUser.emailVerified),
        phoneVerified: Boolean(currentUser.phoneVerified),
        role: currentUser.role,
      },
    });
  } catch (error) {
    console.error("Error in verifyLinkEmailOTP:", error.message);
    return res.status(500).json({ success: false, message: "Failed to link email" });
  }
};

export default {
  requestEmailVerificationOTP,
  verifyEmailOTP,
  requestEmailLoginOTP,
  verifyEmailLoginOTP,
  requestMobileOTP,
  verifyMobileOTP,
  requestLinkMobileOTP,
  verifyLinkMobileOTP,
  requestLinkEmailOTP,
  verifyLinkEmailOTP,
  requestPasswordResetOTP,
  resetPassword,
  changePassword,
};
