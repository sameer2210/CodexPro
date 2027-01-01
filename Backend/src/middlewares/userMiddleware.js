import jwt from "jsonwebtoken";
import redisWrapper from "../config/redis.js";
import User from "../models/user.js";
import config from "../config/config.js";
import sessionStore from "../common/utils/sessionStore.js";
import Team from "../models/team.model.js";
import authService from "../services/auth.service.js";

const resolveOrProvisionTeamAcademyUser = async (payload) => {
  const hasAccess = await authService.validateTeamAccess(
    payload.teamName,
    payload.username,
  );
  if (!hasAccess) {
    return { errorStatus: 401, errorMessage: "Access denied - invalid team membership" };
  }

  if (payload.email) {
    const normalizedEmail = String(payload.email).trim().toLowerCase();
    const verifiedUser = await User.findOne({
      emailId: normalizedEmail,
      emailVerified: true,
    });
    if (verifiedUser) {
      return { user: verifiedUser };
    }
  }

  const safeTeam = String(payload.teamName)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "_");
  const safeUser = String(payload.username)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "_");
  const internalEmail = `${safeUser}.${safeTeam}@team.codex.internal`;

  let user = await User.findOne({ emailId: internalEmail });
  if (!user) {
    try {
      user = await User.create({
        firstName: String(payload.username).trim().slice(0, 20) || "Member",
        emailId: internalEmail,
        emailVerified: true,
        isPasswordless: true,
        role: payload.isAdmin ? "admin" : "user",
        status: "active",
      });
    } catch (err) {
      if (err?.code === 11000) {
        user = await User.findOne({ emailId: internalEmail });
      } else {
        throw err;
      }
    }
  }

  if (!user) {
    return { errorStatus: 404, errorMessage: "User not found" };
  }
  return { user };
};

export const userMiddleware = async (req, res, next) => {
  try {
    let token = req.cookies?.token || null;
    if (
      !token &&
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer ")
    ) {
      token = req.headers.authorization.substring(7).trim();
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication token missing",
      });
    }

    const payload = jwt.verify(token, config.JWT_SECRET, {
      algorithms: ["HS256"],
    });

    // Check token revocation via Redis (when connected) or MongoDB RevokedToken fallback.
    // Fail closed (503) if the revocation store itself is unavailable.
    let isBlocked;
    try {
      isBlocked = await sessionStore.isTokenRevoked(token);
    } catch {
      return res.status(503).json({
        success: false,
        message: "Authentication service temporarily unavailable",
      });
    }
    if (isBlocked) {
      return res.status(401).json({
        success: false,
        message: "Session expired",
      });
    }

    let result = null;
    if (payload._id) {
      result = await User.findById(payload._id);
      if (!result) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }
    } else if (payload.teamName && payload.username) {
      const resolved = await resolveOrProvisionTeamAcademyUser(payload);
      if (resolved.errorStatus) {
        return res.status(resolved.errorStatus).json({
          success: false,
          message: resolved.errorMessage,
        });
      }
      result = resolved.user;
      const teamDoc = await Team.findOne({
        teamName: String(payload.teamName).trim().toLowerCase(),
      })
        .select("_id members")
        .lean();
      if (teamDoc) {
        const memberDoc = (teamDoc.members || []).find(
          (m) =>
            (payload.memberId && String(m._id) === String(payload.memberId)) ||
            m.username === payload.username,
        );
        if (memberDoc) {
          req.teamContext = {
            teamId: teamDoc._id,
            memberId: memberDoc._id,
            isAdmin: Boolean(memberDoc.isAdmin || memberDoc.role === "admin"),
          };
        }
      }
    } else {
      return res.status(401).json({
        success: false,
        message: "Invalid token payload",
      });
    }

    if (result.status && result.status !== "active") {
      return res.status(403).json({
        success: false,
        message: `Account is ${result.status}. Please contact support.`,
      });
    }

    req.result = result;
    req.user = result;
    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      return res.status(401).json({
        success: false,
        message: "Token expired, please login again",
      });
    } else if (err instanceof jwt.JsonWebTokenError) {
      return res.status(401).json({
        success: false,
        message: "Invalid token",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Authentication failed",
    });
  }
};

export const optionalUserMiddleware = async (req, res, next) => {
  try {
    let token = req.cookies?.token || null;
    if (
      !token &&
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer ")
    ) {
      token = req.headers.authorization.substring(7).trim();
    }

    if (token) {
      const isBlocked = await sessionStore.isTokenRevoked(token).catch(() => true);
      if (!isBlocked) {
        const payload = jwt.verify(token, config.JWT_SECRET, {
      algorithms: ["HS256"],
    });
        const { _id } = payload;
        if (_id) {
          const result = await User.findById(_id);
          if (result && (!result.status || result.status === "active")) {
            req.result = result;
            req.user = result;
          }
        }
      }
    }
  } catch {
    // Ignore error for optional middleware
  }
  next();
};

export const checkPremiumAndTokens = (req, res, next) => {
  try {
    const user = req.result || req.user;

    if (!user || !user.isPremium) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Premium subscription required.",
      });
    }

    if (user.tokensLeft <= 0) {
      return res.status(403).json({
        success: false,
        message: "Insufficient tokens. Please purchase more.",
      });
    }

    next();
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "Middleware check failed",
      error: err.message,
    });
  }
};

export default {
  userMiddleware,
  optionalUserMiddleware,
  checkPremiumAndTokens,
};
