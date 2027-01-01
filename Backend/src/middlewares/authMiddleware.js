import jwt from "jsonwebtoken";
import config from "../config/config.js";
import sessionStore from "../common/utils/sessionStore.js";
import User from "../models/user.js";
import authService from "../services/auth.service.js";
import { securityLogger } from "../utils/logger.js";

// Middleware to verify JWT token (Team Workspace)
export const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "No token provided or invalid format",
      });
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "No token provided",
      });
    }

    const decoded = authService.verifyToken(token);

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

    const validatedMember = await authService.getValidatedTeamMember(
      decoded.teamName,
      decoded.username,
    );

    if (!validatedMember) {
      return res.status(401).json({
        success: false,
        message: "Access denied - invalid team membership",
      });
    }

    req.user = {
      teamName: decoded.teamName,
      username: validatedMember.username || decoded.username,
      isAdmin: validatedMember.isAdmin,
      role: validatedMember.role,
      memberId: validatedMember.memberId || decoded.memberId,
    };

    next();
  } catch (error) {
    securityLogger.warn(
      { requestId: req?.id, reason: error.message },
      "Token verification error",
    );
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
};

// Middleware to check if user is admin
export const requireAdmin = (req, res, next) => {
  if (!req.user || !req.user.isAdmin) {
    return res.status(403).json({
      success: false,
      message: "Admin access required",
    });
  }
  next();
};

// Middleware to check team ownership
export const checkTeamAccess = (req, res, next) => {
  const { teamName } = req.params;

  if (!req.user || req.user.teamName.toLowerCase() !== teamName.toLowerCase()) {
    return res.status(403).json({
      success: false,
      message: "Access denied - not a member of this team",
    });
  }
  next();
};

// Authenticate both Team Workspace JWTs and Individual User JWTs (Bearer or HttpOnly cookie)
export const authenticateProjectAccess = async (req, res, next) => {
  try {
    let token = req.cookies?.token || null;
    if (
      !token &&
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer ")
    ) {
      token = req.headers.authorization.slice(7).trim();
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "No token provided or invalid format",
      });
    }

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

    let decoded;
    try {
      decoded = jwt.verify(token, config.JWT_SECRET, {
        algorithms: ["HS256"],
      });
    } catch {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token",
      });
    }

    if (decoded._id) {
      const user = await User.findById(decoded._id);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }
      if (user.status && user.status !== "active") {
        return res.status(403).json({
          success: false,
          message: `Account is ${user.status}. Please contact support.`,
        });
      }
      req.user = {
        _id: user._id,
        emailId: user.emailId || null,
        role: user.role || "user",
        authType: "individual",
      };
      return next();
    }

    if (decoded.teamName && decoded.username) {
      const hasAccess = await authService.validateTeamAccess(
        decoded.teamName,
        decoded.username,
      );
      if (!hasAccess) {
        return res.status(401).json({
          success: false,
          message: "Access denied - invalid team membership",
        });
      }
      req.user = {
        teamName: String(decoded.teamName).trim().toLowerCase(),
        username: decoded.username,
        isAdmin: Boolean(decoded.isAdmin),
        memberId: decoded.memberId,
        authType: "team",
      };
      return next();
    }

    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  } catch (error) {
    securityLogger.warn(
      { requestId: req?.id, reason: error.message },
      "Project auth error",
    );
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
};

export { rateLimiter } from "./rateLimiter.js";
