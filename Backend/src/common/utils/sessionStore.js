import mongoose from "mongoose";
import UserSession from "../../modules/identity/models/userSession.model.js";
import RevokedToken from "../../modules/identity/models/revokedToken.model.js";
import redisWrapper from "../../config/redis.js";
import tokenService from "./tokenService.js";

const buildCookieOptions = ({ path = "/", maxAge } = {}) => {
  const isProd = process.env.NODE_ENV === "production";
  const opts = {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    path,
  };
  if (typeof maxAge === "number") {
    opts.maxAge = maxAge;
  }
  return opts;
};

export const serializeAuthUser = (user) => ({
  _id: user._id,
  firstName: user.firstName,
  emailId: user.emailId || null,
  phoneNumber: user.phoneNumber || null,
  emailVerified: Boolean(user.emailVerified),
  phoneVerified: Boolean(user.phoneVerified),
  role: user.role || "user",
  profileImage: user.profileImage || null,
});

export class SessionStore {
  async createSession(userId, rawRefreshToken, expiresAt, req = null) {
    const refreshTokenHash = tokenService.hashToken(rawRefreshToken);
    const userAgent = req?.headers ? req.headers["user-agent"] || "" : "";
    const ipAddress =
      req?.ip || req?.headers?.["x-forwarded-for"]?.split(",")[0]?.trim() || "";

    const session = await UserSession.create({
      userId,
      refreshTokenHash,
      userAgent,
      ipAddress,
      expiresAt,
      isValid: true,
    });

    try {
      await redisWrapper.set(`session:${session._id}`, "valid");
    } catch {
      // Redis optional cache
    }

    return session;
  }

  async validateAndRotateSession(
    rawRefreshToken,
    newRawRefreshToken,
    newExpiresAt,
    req = null,
  ) {
    const oldHash = tokenService.hashToken(rawRefreshToken);
    const existing = await UserSession.findOne({
      $or: [
        { refreshTokenHash: oldHash },
        { previousTokenHashes: oldHash },
      ],
    });

    if (!existing) {
      return { valid: false, reused: false, session: null };
    }

    if (
      !existing.isValid ||
      (Array.isArray(existing.previousTokenHashes) &&
        existing.previousTokenHashes.includes(oldHash))
    ) {
      // Refresh token reuse detected: revoke entire user session family
      await this.revokeAllUserSessions(existing.userId);
      return { valid: false, reused: true, session: null };
    }

    if (existing.expiresAt <= new Date()) {
      await this.revokeSession(existing._id);
      return { valid: false, reused: false, session: null };
    }

    const newHash = tokenService.hashToken(newRawRefreshToken);
    const updateSet = {
      refreshTokenHash: newHash,
      expiresAt: newExpiresAt,
      lastUsedAt: new Date(),
    };
    if (req?.headers) {
      updateSet.userAgent = req.headers["user-agent"] || existing.userAgent;
      updateSet.ipAddress = req.ip || existing.ipAddress;
    }

    const rotated = await UserSession.findOneAndUpdate(
      {
        _id: existing._id,
        refreshTokenHash: oldHash,
        isValid: true,
        expiresAt: { $gt: new Date() },
      },
      {
        $set: updateSet,
        $push: { previousTokenHashes: { $each: [oldHash], $slice: -20 } },
      },
      { new: true },
    );

    if (!rotated) {
      return {
        valid: false,
        reused: false,
        concurrentConflict: true,
        session: null,
      };
    }

    return { valid: true, reused: false, session: rotated };
  }

  async revokeSession(sessionId) {
    await UserSession.findByIdAndUpdate(sessionId, { isValid: false });
    try {
      await redisWrapper.del(`session:${sessionId}`);
    } catch {
      // ignore
    }
  }

  async revokeByRefreshToken(rawRefreshToken) {
    if (!rawRefreshToken) return;
    const refreshTokenHash = tokenService.hashToken(rawRefreshToken);
    await UserSession.updateOne(
      { refreshTokenHash },
      { $set: { isValid: false } },
    );
  }

  async revokeAllUserSessions(userId) {
    await UserSession.updateMany({ userId }, { isValid: false });
  }

  setAuthCookies(res, accessToken, rawRefreshToken) {
    res.cookie(
      "token",
      accessToken,
      buildCookieOptions({ path: "/", maxAge: 15 * 60 * 1000 }),
    );
    if (rawRefreshToken) {
      res.cookie(
        "refreshToken",
        rawRefreshToken,
        buildCookieOptions({
          path: "/api/user",
          maxAge: tokenService.refreshExpiresInDays * 24 * 60 * 60 * 1000,
        }),
      );
    }
  }

  clearAuthCookies(res) {
    res.clearCookie("token", buildCookieOptions({ path: "/" }));
    res.clearCookie("refreshToken", buildCookieOptions({ path: "/api/user" }));
  }

  async issueUserAuthSession(res, req, user) {
    const accessToken = tokenService.generateAccessToken(user);
    const { rawToken, expiresAt } = tokenService.generateRefreshToken();
    const canPersistSession =
      mongoose.connection.readyState === 1 &&
      mongoose.Types.ObjectId.isValid(user._id);
    if (canPersistSession) {
      await this.createSession(user._id, rawToken, expiresAt, req);
    }
    this.setAuthCookies(res, accessToken, rawToken);
    return {
      token: accessToken,
      user: serializeAuthUser(user),
    };
  }

  async isTokenRevoked(token) {
    if (!token) return false;
    try {
      if (redisWrapper.isReady()) {
        const isBlocked = await redisWrapper.exists(`token:${token}`);
        if (isBlocked === 1 || isBlocked === true) {
          return true;
        }
      }
    } catch {
      // Fall through to MongoDB revocation check
    }

    const tokenHash = tokenService.hashToken(token);
    const revoked = await RevokedToken.exists({
      tokenHash,
      expiresAt: { $gt: new Date() },
    });
    return !!revoked;
  }

  async blockToken(token, expiresInSeconds = 86400, userId = null) {
    if (!token) return;
    try {
      if (redisWrapper.isReady()) {
        await redisWrapper.set(`token:${token}`, "blocked");
        await redisWrapper.expire(`token:${token}`, expiresInSeconds);
      }
    } catch {
      // Redis optional; MongoDB fallback below persists revocation
    }

    try {
      const tokenHash = tokenService.hashToken(token);
      const expiresAt = new Date(
        Date.now() + Math.max(expiresInSeconds, 60) * 1000,
      );
      await RevokedToken.updateOne(
        { tokenHash },
        { $setOnInsert: { tokenHash, userId, expiresAt } },
        { upsert: true },
      );
    } catch {
      // Ignore duplicate or transient write errors
    }
  }
}

export default new SessionStore();
