import { OAuth2Client } from "google-auth-library";
import bcrypt from "bcryptjs";
import { v2 as cloudinary } from "cloudinary";
import jwt from "jsonwebtoken";
import multer from "multer";
import sessionStore, { serializeAuthUser } from "../common/utils/sessionStore.js";
import tokenService from "../common/utils/tokenService.js";
import Contest from "../models/contest.js";
import Problem from "../models/problem.js";
import Submission from "../models/submission.js";
import User from "../models/user.js";
import { generateProfileImage } from "../services/profileImageGenerator.js";
import config from "../config/config.js";
import logger, { securityLogger } from "../utils/logger.js";
import { issueEmailVerificationOTP } from "./userVerification.js";
import { getIOSafe } from "../socket/index.js";
import {
  disconnectSocketsByActor,
  disconnectSocketsByToken,
} from "../socket/socketAuth.middleware.js";
import { validateStrongPassword } from "../middlewares/validate.js";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const getGoogleClient = () => {
  const clientId = config.GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return null;
  return new OAuth2Client(clientId);
};

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png/;
    const extname = allowedTypes.test(file.originalname.toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) cb(null, true);
    else cb(new Error("Only images are allowed (jpeg, jpg, png)"));
  },
}).single("profileImage");

export const register = async (req, res) => {
  try {
    const { firstName, emailId, password, confirmPassword } = req.body;

    if (!firstName || !emailId || !password || !confirmPassword) {
      return res
        .status(400)
        .json({ success: false, message: "All fields are required" });
    }
    if (password !== confirmPassword) {
      return res
        .status(400)
        .json({ success: false, message: "Passwords do not match" });
    }

    const passwordError = validateStrongPassword(password);
    if (passwordError) {
      return res.status(400).json({ success: false, message: passwordError });
    }

    const normalizedEmail = String(emailId).trim().toLowerCase();
    const existingUser = await User.findOne({ emailId: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: existingUser.emailVerified
          ? "User with this email already exists"
          : "User with this email already exists and is not verified. Please verify your email or request a new OTP.",
        needsVerification: !existingUser.emailVerified,
        email: normalizedEmail,
      });
    }

    const saltRounds = process.env.NODE_ENV === "test" ? 4 : 12;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    const newUser = new User({
      firstName,
      emailId: normalizedEmail,
      password: hashedPassword,
      emailVerified: false,
    });

    if (!newUser.profileImage) {
      const imageUrl = await generateProfileImage(
        newUser.firstName,
        newUser._id,
      );
      newUser.profileImage = imageUrl;
    }

    await newUser.save();

    let emailDelivered = false;
    try {
      const otpResult = await issueEmailVerificationOTP(
        normalizedEmail,
        newUser._id,
      );
      emailDelivered = !!otpResult?.delivered;
    } catch (otpError) {
      logger.error({ err: otpError, requestId: req?.id }, "Failed to issue verification OTP on register");
    }

    res.status(201).json({
      success: true,
      needsVerification: true,
      email: newUser.emailId,
      emailDelivered,
      message: emailDelivered
        ? "User registered successfully. Verification OTP sent to your email."
        : "User registered successfully. Email verification is required (Email delivery is not configured in this environment).",
      user: {
        _id: newUser._id,
        firstName: newUser.firstName,
        emailId: newUser.emailId,
        emailVerified: newUser.emailVerified,
        profileImage: newUser.profileImage,
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const login = async (req, res) => {
  try {
    const { emailId, password } = req.body;
    if (!emailId || !password) throw new Error("Credentials Missing");

    const normalizedEmail = String(emailId).trim().toLowerCase();
    const user = await User.findOne({ emailId: normalizedEmail });
    if (!user) {
      return res
        .status(403)
        .json({ success: false, message: "Error Invalid Credentials" });
    }

    if (!user.password) {
      const providers = Array.isArray(user.authProviders)
        ? user.authProviders
        : [];
      const hasOtpProvider =
        providers.includes("email_otp") ||
        providers.includes("mobile_otp") ||
        Boolean(user.isPasswordless);
      const hasGoogle = Boolean(user.googleId) || providers.includes("google");

      let message =
        "This account uses passwordless sign-in. Please sign in with Email OTP or Google.";
      if (hasGoogle && !hasOtpProvider) {
        message =
          "This account uses Google Sign-In. Please continue with Google.";
      } else if (hasOtpProvider && !hasGoogle) {
        message =
          "This account uses passwordless OTP sign-in. Please sign in with Email OTP or Mobile OTP.";
      }

      return res.status(403).json({
        success: false,
        message,
      });
    }

    if (!user.emailVerified) {
      return res.status(403).json({
        success: false,
        message:
          "Email not verified. Please verify your email before logging in.",
        needsVerification: true,
        email: normalizedEmail,
      });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res
        .status(403)
        .json({ success: false, message: "Error Invalid Credentials" });
    }

    if (user.status && user.status !== "active") {
      return res.status(403).json({
        success: false,
        message: `Account is ${user.status}. Please contact support.`,
      });
    }

    const { token, user: reply } = await sessionStore.issueUserAuthSession(
      res,
      req,
      user,
    );

    res
      .status(200)
      .json({ user: reply, token, message: "Logged In Successfully" });
  } catch (err) {
    logger.warn({ err, requestId: req?.id }, "Individual login error");
    res.status(403).json({ success: false, message: "Invalid credentials" });
  }
};

export const logout = async (req, res) => {
  try {
    const token =
      req.cookies?.token ||
      (req.headers.authorization?.startsWith("Bearer ")
        ? req.headers.authorization.slice(7).trim()
        : null);
    if (token) {
      const payload = jwt.decode(token);
      const ttlSeconds = payload?.exp
        ? Math.max(payload.exp - Math.floor(Date.now() / 1000), 60)
        : 604800;
      await sessionStore.blockToken(token, ttlSeconds, req.result?._id || null);
      disconnectSocketsByToken(getIOSafe(), token);
    }

    if (req.cookies?.refreshToken) {
      await sessionStore.revokeByRefreshToken(req.cookies.refreshToken);
    }

    sessionStore.clearAuthCookies(res);
    res
      .status(200)
      .json({ success: true, message: "User Logged Out Successfully" });
  } catch (err) {
    logger.warn({ err, requestId: req?.id }, "Logout error");
    res.status(401).json({ success: false, message: "Logout failed" });
  }
};

export const logoutAllDevices = async (req, res) => {
  try {
    const userId = req.result?._id || req.user?._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const token =
      req.cookies?.token ||
      (req.headers.authorization?.startsWith("Bearer ")
        ? req.headers.authorization.slice(7).trim()
        : null);
    if (token) {
      const payload = jwt.decode(token);
      const ttlSeconds = payload?.exp
        ? Math.max(payload.exp - Math.floor(Date.now() / 1000), 60)
        : 604800;
      await sessionStore.blockToken(token, ttlSeconds, userId);
    }

    await sessionStore.revokeAllUserSessions(userId);
    disconnectSocketsByActor(getIOSafe(), `user:${userId}`);
    sessionStore.clearAuthCookies(res);

    return res.status(200).json({
      success: true,
      message: "Logged out from all devices successfully",
    });
  } catch (err) {
    logger.error({ err, requestId: req?.id }, "Logout all devices failed");
    return res.status(500).json({
      success: false,
      message: "Failed to log out from all devices",
    });
  }
};

export const refreshSession = async (req, res) => {
  try {
    const originHeader = req.headers.origin;
    const refererHeader = req.headers.referer;
    const allowedOrigins = Array.isArray(config.FRONTEND_URLS)
      ? config.FRONTEND_URLS
      : [];

    if (originHeader && allowedOrigins.length > 0) {
      const normalizedOrigin = originHeader.replace(/\/+$/, "");
      if (!allowedOrigins.includes(normalizedOrigin)) {
        return res.status(403).json({
          success: false,
          code: "CSRF_ORIGIN_DENIED",
          message: "Untrusted request origin",
        });
      }
    } else if (!originHeader && refererHeader && allowedOrigins.length > 0) {
      try {
        const refOrigin = new URL(refererHeader).origin.replace(/\/+$/, "");
        if (!allowedOrigins.includes(refOrigin)) {
          return res.status(403).json({
            success: false,
            code: "CSRF_ORIGIN_DENIED",
            message: "Untrusted request origin",
          });
        }
      } catch {
        return res.status(403).json({
          success: false,
          code: "CSRF_ORIGIN_DENIED",
          message: "Untrusted request origin",
        });
      }
    }

    const rawRefreshToken = req.cookies?.refreshToken;
    if (!rawRefreshToken) {
      sessionStore.clearAuthCookies(res);
      return res.status(401).json({
        success: false,
        code: "REFRESH_TOKEN_MISSING",
        message: "Refresh token missing",
      });
    }

    const { rawToken: newRefreshToken, expiresAt } =
      tokenService.generateRefreshToken();
    const rotation = await sessionStore.validateAndRotateSession(
      rawRefreshToken,
      newRefreshToken,
      expiresAt,
      req,
    );

    if (rotation.reused) {
      sessionStore.clearAuthCookies(res);
      return res.status(401).json({
        success: false,
        code: "REFRESH_TOKEN_REUSE_DETECTED",
        message: "Refresh token reuse detected. Please log in again.",
      });
    }

    if (!rotation.valid || !rotation.session) {
      sessionStore.clearAuthCookies(res);
      return res.status(401).json({
        success: false,
        code: "INVALID_REFRESH_TOKEN",
        message: "Invalid or expired refresh token",
      });
    }

    const user = await User.findById(rotation.session.userId);
    if (!user || (user.status && user.status !== "active")) {
      await sessionStore.revokeSession(rotation.session._id);
      sessionStore.clearAuthCookies(res);
      return res.status(403).json({
        success: false,
        message: "Account is inactive or unavailable",
      });
    }

    const accessToken = tokenService.generateAccessToken(user);
    sessionStore.setAuthCookies(res, accessToken, newRefreshToken);

    return res.status(200).json({
      success: true,
      token: accessToken,
      user: serializeAuthUser(user),
    });
  } catch (err) {
    logger.error({ err, requestId: req?.id }, "Error in refreshSession");
    return res.status(500).json({
      success: false,
      message: "Failed to refresh session",
    });
  }
};

export const getProfile = async (req, res) => {
  try {
    const userId = req.result._id;
    const user = await User.findById(userId)
      .populate({
        path: "problemSolved",
        select: "title difficulty tags createdAt",
        options: { sort: { createdAt: -1 }, limit: 5 },
      })
      .select("-password -confirmPassword -__v");

    if (!user) return res.status(404).json({ message: "User not found" });

    const problemStats = (user.problemSolved || []).reduce(
      (acc, problem) => {
        acc.total++;
        if (problem?.difficulty && acc[problem.difficulty] !== undefined) {
          acc[problem.difficulty]++;
        }
        return acc;
      },
      { total: 0, easy: 0, medium: 0, hard: 0 },
    );

    res.status(200).json({
      user: {
        _id: user._id,
        firstName: user.firstName,
        lastName: user.lastName || "",
        username: user.username || "",
        bio: user.bio || "",
        skills: Array.isArray(user.skills) ? user.skills : [],
        age: user.age || "",
        emailId: user.emailId,
        role: user.role,
        createdAt: user.createdAt,
        problemStats,
        recentSubmissions: user.problemSolved,
        profileImage: user.profileImage,
        emailVerified: user.emailVerified,
        socialLinks: user.socialLinks || {},
        streak: user.streak || 0,
        isPremium: user.isPremium,
        tokensLeft: user.tokensLeft,
        paymentHistory: user.paymentHistory || [],
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const updateProfile = (req, res) => {
  upload(req, res, async function (err) {
    if (err) return res.status(400).json({ error: err.message });

    try {
      const userId = req.result._id;
      const allowedFields = [
        "firstName",
        "lastName",
        "username",
        "bio",
        "skills",
        "age",
        "socialLinks",
      ];
      const updateData = Object.fromEntries(
        allowedFields
          .filter((field) => req.body[field] !== undefined)
          .map((field) => [field, req.body[field]]),
      );

      if (req.file) {
        const uploadToCloudinary = () => {
          return new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
              {
                folder: "profileImages",
                public_id: userId.toString(),
                overwrite: true,
              },
              (error, result) => (error ? reject(error) : resolve(result)),
            );
            stream.end(req.file.buffer);
          });
        };
        const result = await uploadToCloudinary();
        updateData.profileImage = result.secure_url;
      }

      if (updateData.skills !== undefined) {
        try {
          const parsedSkills =
            typeof updateData.skills === "string"
              ? JSON.parse(updateData.skills)
              : updateData.skills;
          updateData.skills = Array.isArray(parsedSkills)
            ? parsedSkills
                .map((s) => String(s || "").trim())
                .filter(Boolean)
                .slice(0, 20)
            : [];
        } catch (e) {
          return res.status(400).json({ error: "Invalid skills format" });
        }
      }

      if (updateData.socialLinks) {
        try {
          if (typeof updateData.socialLinks === "string") {
            updateData.socialLinks = JSON.parse(updateData.socialLinks);
          }
        } catch (e) {
          return res.status(400).json({ error: "Invalid socialLinks format" });
        }
      }

      const user = await User.findByIdAndUpdate(userId, updateData, {
        new: true,
      }).select("-password -confirmPassword -__v");

      if (!user) return res.status(404).json({ message: "User not found" });

      res.status(200).json({
        message: "Profile updated successfully",
        user: {
          _id: user._id,
          firstName: user.firstName,
          lastName: user.lastName || "",
          username: user.username || "",
          bio: user.bio || "",
          skills: Array.isArray(user.skills) ? user.skills : [],
          age: user.age || "",
          emailId: user.emailId,
          role: user.role,
          createdAt: user.createdAt,
          profileImage: user.profileImage,
          emailVerified: user.emailVerified,
          socialLinks: user.socialLinks || {},
        },
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
};

export const deleteProfile = async (req, res) => {
  try {
    const userId = req.result._id;
    await User.findByIdAndDelete(userId);
    res
      .status(200)
      .json({ success: true, message: "User Deleted Successfully" });
  } catch (err) {
    res
      .status(403)
      .json({ success: false, message: "Error Occurred: " + err.message });
  }
};

export const activeUsers = async (req, res) => {
  try {
    const userCount = await User.countDocuments({});
    res
      .status(200)
      .json({ message: "User count fetched successfully", count: userCount });
  } catch (err) {
    res
      .status(500)
      .json({ message: "Error while fetching user Count", error: err.message });
  }
};

export const getAllUsers = async (req, res) => {
  try {
    const users = await User.find({}, "-password -confirmPassword -__v");
    res.status(200).json({
      message: "All users fetched successfully",
      users,
    });
  } catch (err) {
    res
      .status(500)
      .json({ message: "Error while fetching users", error: err.message });
  }
};

export const getPlatformStats = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const totalSubmissions = await Submission.countDocuments();
    const totalContests = await Contest.countDocuments();
    const totalProblems = await Problem.countDocuments();

    res.status(200).json({
      message: "Platform stats fetched successfully",
      stats: {
        totalUsers,
        totalSubmissions,
        totalContests,
        totalProblems,
      },
    });
  } catch (err) {
    res.status(500).json({
      message: "Error while fetching platform stats",
      error: err.message,
    });
  }
};

export const updateAllProfileImages = async (req, res) => {
  try {
    const usersWithoutImage = await User.find({
      profileImage: { $in: [null, ""] },
    });
    let updatedCount = 0;

    for (const user of usersWithoutImage) {
      try {
        const imageUrl = await generateProfileImage(user.firstName, user._id);
        await User.findByIdAndUpdate(user._id, { profileImage: imageUrl });
        updatedCount++;
      } catch (error) {
        logger.error(
          { userId: user._id, err: error },
          "Failed to update profile image",
        );
      }
    }

    res
      .status(200)
      .json({ message: `Updated profile images for ${updatedCount} users.` });
  } catch (error) {
    res.status(500).json({
      message: "An error occurred during the update process:",
      error: error.message,
    });
  }
};

/**
 * Academy Google Sign-In — verifies Google ID token (GIS credential).
 * Body: { credential: "<Google ID token>" }
 * Does not silently link to existing password accounts by email alone.
 */
export const googleLogin = async (req, res) => {
  try {
    const clientId = config.GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return res.status(503).json({
        success: false,
        message: "Google Sign-In is not configured on the server",
      });
    }

    const credential = req.body?.credential || req.body?.idToken;
    if (!credential || typeof credential !== "string") {
      return res.status(400).json({
        success: false,
        message: "Google ID token credential is required",
      });
    }

    const client = getGoogleClient();
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: clientId,
    });
    const payload = ticket.getPayload();

    const issuer = payload?.iss;
    const allowedIssuers = [
      "accounts.google.com",
      "https://accounts.google.com",
    ];
    if (!allowedIssuers.includes(issuer)) {
      return res.status(401).json({
        success: false,
        message: "Invalid Google token issuer",
      });
    }

    if (payload?.aud && payload.aud !== clientId) {
      return res.status(401).json({
        success: false,
        message: "Google token audience mismatch",
      });
    }

    const sub = payload?.sub;
    const email = payload?.email ? String(payload.email).toLowerCase() : null;
    const emailVerified = payload?.email_verified === true;

    if (!sub) {
      return res.status(401).json({
        success: false,
        message: "Google token missing subject identifier",
      });
    }
    if (!email) {
      return res.status(401).json({
        success: false,
        message: "Google token missing email",
      });
    }
    if (!emailVerified) {
      return res.status(403).json({
        success: false,
        message: "Google email is not verified",
      });
    }

    let user = await User.findOne({ googleId: sub });

    if (!user) {
      const existingByEmail = await User.findOne({ emailId: email });
      if (existingByEmail) {
        if (existingByEmail.googleId && existingByEmail.googleId !== sub) {
          return res.status(409).json({
            success: false,
            message: "This email is linked to a different Google account",
          });
        }
        if (!existingByEmail.emailVerified) {
          return res.status(409).json({
            success: false,
            message:
              "An unverified account with this email already exists. Please verify your email first before linking Google Sign-In.",
          });
        }
        // Existing email is already verified and Google ID token is verified server-side:
        // safely link Google ID to the existing user without creating a duplicate account.
        existingByEmail.googleId = sub;
        if (!existingByEmail.profileImage && payload.picture) {
          existingByEmail.profileImage = payload.picture;
        }
        if (!existingByEmail.authProviders?.includes("google")) {
          existingByEmail.authProviders = [
            ...(existingByEmail.authProviders || []),
            "google",
          ];
        }
        await existingByEmail.save();
        user = existingByEmail;
      }
    }

    if (!user) {
      const givenName = (payload.given_name || email.split("@")[0] || "User")
        .toString()
        .slice(0, 20);
      const safeFirstName =
        givenName.length >= 3 ? givenName : `${givenName}usr`.slice(0, 20);

      user = new User({
        firstName: safeFirstName,
        lastName: payload.family_name
          ? String(payload.family_name).slice(0, 20)
          : undefined,
        emailId: email,
        googleId: sub,
        profileImage: payload.picture || null,
        emailVerified: true,
        authProviders: ["google"],
        role: "user",
        socialLinks: {},
      });
      await user.save();
    }

    if (user.status && user.status !== "active") {
      return res.status(403).json({
        success: false,
        message: `Account is ${user.status}. Please contact support.`,
      });
    }

    const { token: jwtToken, user: serializedUser } =
      await sessionStore.issueUserAuthSession(res, req, user);

    res.status(200).json({
      user: serializedUser,
      token: jwtToken,
      message: "Logged in with Google successfully",
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this Google identity or email already exists.",
      });
    }
    securityLogger.warn(
      { requestId: req?.id, reason: error.message },
      "Google login verification failed",
    );
    const message =
      error.message?.includes("Wrong recipient") ||
      error.message?.includes("Token used too early") ||
      error.message?.includes("Invalid token signature") ||
      error.message?.includes("jwt")
        ? "Invalid or expired Google credential"
        : "Google login failed";
    res.status(401).json({ success: false, message });
  }
};

export default {
  register,
  login,
  logout,
  refreshSession,
  getProfile,
  updateProfile,
  deleteProfile,
  activeUsers,
  googleLogin,
  getAllUsers,
  getPlatformStats,
  updateAllProfileImages,
};
