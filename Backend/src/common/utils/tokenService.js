import crypto from "crypto";
import jwt from "jsonwebtoken";
import config from "../../config/config.js";

export class TokenService {
  constructor() {
    if (!config.JWT_SECRET) {
      throw new Error("JWT_SECRET must be configured");
    }
    this.secret = config.JWT_SECRET;
    this.accessExpiresIn = process.env.ACCESS_TOKEN_EXPIRES_IN || "15m";
    this.refreshExpiresInDays = 30;
  }

  generateAccessToken(payload) {
    const claims = {
      _id: payload._id
        ? payload._id.toString()
        : payload.userId
          ? payload.userId.toString()
          : undefined,
      userId: payload._id
        ? payload._id.toString()
        : payload.userId
          ? payload.userId.toString()
          : undefined,
      emailId: payload.emailId || payload.email,
      email: payload.email || payload.emailId,
      phoneNumber: payload.phoneNumber || undefined,
      username:
        payload.username ||
        (payload.emailId ? payload.emailId.split("@")[0] : "user"),
      role: payload.role || "user",
      teamName: payload.teamName || "personal",
      isAdmin: payload.isAdmin || payload.role === "admin",
    };

    return jwt.sign(claims, this.secret, {
      algorithm: "HS256",
      expiresIn: this.accessExpiresIn,
    });
  }

  verifyAccessToken(token) {
    return jwt.verify(token, this.secret, { algorithms: ["HS256"] });
  }

  generateRefreshToken() {
    const rawToken = crypto.randomBytes(40).toString("hex");
    const hash = this.hashToken(rawToken);
    const expiresAt = new Date(
      Date.now() + this.refreshExpiresInDays * 24 * 60 * 60 * 1000,
    );
    return { rawToken, hash, expiresAt };
  }

  hashToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
  }

  generateOtp() {
    return crypto.randomInt(100000, 1000000).toString();
  }
}

export default new TokenService();
