import bcrypt from "bcryptjs";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import validator from "validator";
import redisWrapper from "../config/redis.js";
import EmailVerification from "../modules/identity/models/emailVerification.model.js";
import User from "../models/user.js";
import config from "../config/config.js";

function getSmtpConfig() {
  const user = process.env.SMTP_USER || process.env.EMAIL_USER;
  const pass = process.env.SMTP_PASS || process.env.EMAIL_PASS;
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587;
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const from = process.env.SMTP_FROM || process.env.EMAIL_FROM || user;

  if (!user || !pass) return null;

  if (host) {
    return {
      from,
      transportOptions: {
        host,
        port,
        secure,
        auth: { user, pass },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      },
    };
  }

  return {
    from,
    transportOptions: {
      service: "gmail",
      auth: { user, pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    },
  };
}

export async function sendOTPEmail(email, otp) {
  const smtpConfig = getSmtpConfig();
  if (!smtpConfig) {
    console.warn(
      "[Email] SMTP credentials are not configured; verification email was not sent.",
    );
    return { delivered: false, reason: "SMTP_NOT_CONFIGURED" };
  }

  try {
    const transporter = nodemailer.createTransport(smtpConfig.transportOptions);
    const mailOptions = {
      from: smtpConfig.from,
      to: email,
      subject: "Your OTP for CodeX Verification",
      text: `Your CodeX verification OTP is: ${otp}. It is valid for 10 minutes.`,
      html: `<p>Your CodeX verification OTP is: <strong>${otp}</strong>. It is valid for 10 minutes.</p>`,
    };
    await transporter.sendMail(mailOptions);
    return { delivered: true };
  } catch (err) {
    console.error("[Email] SMTP delivery failed:", err.message);
    return {
      delivered: false,
      reason: "SMTP_DELIVERY_FAILED",
      error: err.message,
    };
  }
}

const OTP_RATE_LIMIT = {
  windowMs: 10 * 60 * 1000,
  max: 5,
};
const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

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

  await EmailVerification.create({
    email: normalizedEmail,
    userId,
    otpHash,
    expiresAt,
    attempts: 0,
    usedAt: null,
  });

  const delivery = await sendOTPEmail(normalizedEmail, otp);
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

    const windowStart = new Date(Date.now() - OTP_RATE_LIMIT.windowMs);
    const recentCount = await EmailVerification.countDocuments({
      email: normalizedEmail,
      createdAt: { $gte: windowStart },
    });

    if (recentCount >= OTP_RATE_LIMIT.max) {
      return res.status(429).json({
        success: false,
        message: "Too many OTP requests. Please try again later.",
      });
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

    const { delivered, reason } = await issueEmailVerificationOTP(
      normalizedEmail,
      user._id,
    );

    if (!delivered) {
      return res.status(503).json({
        success: false,
        emailDelivered: false,
        code: reason || "SMTP_DELIVERY_FAILED",
        message:
          reason === "SMTP_NOT_CONFIGURED"
            ? "Email delivery is not configured on the server. Please configure SMTP credentials."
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
    if (providedHash !== record.otpHash) {
      record.attempts += 1;
      await record.save();

      if (record.attempts >= MAX_OTP_ATTEMPTS) {
        return res.status(429).json({
          success: false,
          message:
            "Maximum verification attempts exceeded. Please request a new OTP.",
        });
      }

      return res.status(400).json({
        success: false,
        message: `Invalid OTP (${MAX_OTP_ATTEMPTS - record.attempts} attempts remaining)`,
      });
    }

    const user = await User.findOne({ emailId: normalizedEmail });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    record.usedAt = new Date();
    await record.save();

    user.emailVerified = true;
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
        role: user.role,
        profileImage: user.profileImage || null,
        emailVerified: user.emailVerified,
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

export default {
  requestEmailVerificationOTP,
  verifyEmailOTP,
  requestPasswordResetOTP,
  resetPassword,
  changePassword,
};
