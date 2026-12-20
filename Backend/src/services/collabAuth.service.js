import jwt from "jsonwebtoken";
import config from "../config/config.js";
import sessionStore from "../common/utils/sessionStore.js";
import { AppError } from "../common/errors/AppError.js";
import Team from "../models/team.model.js";
import User from "../models/user.js";

/**
 * Resolves a verified canonical actor from a Team or Individual JWT.
 * Derives live membership, active status, and Team Admin role from MongoDB.
 */
export const resolveActorFromToken = async (token) => {
  if (!token || typeof token !== "string") {
    throw new AppError("Authentication required", 401, "UNAUTHORIZED");
  }

  let revoked = false;
  try {
    revoked = await sessionStore.isTokenRevoked(token);
  } catch {
    throw new AppError(
      "Authentication service temporarily unavailable",
      503,
      "AUTH_UNAVAILABLE",
    );
  }
  if (revoked) {
    throw new AppError("Session expired", 401, "SESSION_EXPIRED");
  }

  let decoded;
  try {
    decoded = jwt.verify(token, config.JWT_SECRET);
  } catch {
    throw new AppError("Invalid or expired token", 401, "INVALID_TOKEN");
  }

  if (decoded._id) {
    const user = await User.findById(decoded._id)
      .select("_id firstName lastName emailId role status")
      .lean();
    if (!user) {
      throw new AppError("User not found", 401, "USER_NOT_FOUND");
    }
    if (user.status && user.status !== "active") {
      throw new AppError(`Account is ${user.status}`, 403, "ACCOUNT_INACTIVE");
    }
    const displayName =
      [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
      user.emailId ||
      "Learner";
    return {
      actorType: "individual",
      actorKey: `user:${user._id}`,
      userId: user._id,
      displayName,
      emailId: user.emailId || null,
      isAdmin: false,
    };
  }

  if (decoded.teamName && decoded.username) {
    const normalizedTeam = String(decoded.teamName).trim().toLowerCase();
    const team = await Team.findOne({ teamName: normalizedTeam }).lean();
    if (!team) {
      throw new AppError(
        "Access denied - invalid team membership",
        401,
        "INVALID_TEAM",
      );
    }

    const member = (team.members || []).find(
      (m) =>
        m.username?.toLowerCase() === String(decoded.username).toLowerCase(),
    );
    if (!member || member.isActive === false) {
      throw new AppError(
        "Access denied - invalid team membership",
        401,
        "INVALID_TEAM_MEMBER",
      );
    }

    const isAdmin = Boolean(member.isAdmin || member.role === "admin");
    return {
      actorType: "team",
      actorKey: `team:${team._id}:${member._id}`,
      teamId: team._id,
      teamName: team.teamName,
      memberId: member._id,
      username: member.username,
      displayName: member.username,
      isAdmin,
    };
  }

  throw new AppError("Invalid or expired token", 401, "INVALID_TOKEN");
};

export const authenticateCollabAccess = async (req, res, next) => {
  try {
    let token = req.cookies?.token || null;
    if (
      !token &&
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer ")
    ) {
      token = req.headers.authorization.slice(7).trim();
    }
    const actor = await resolveActorFromToken(token);
    req.actor = actor;
    next();
  } catch (err) {
    next(err);
  }
};
