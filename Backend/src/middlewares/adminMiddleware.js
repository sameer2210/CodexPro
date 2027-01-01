import jwt from "jsonwebtoken";
import User from "../models/user.js";
import config from "../config/config.js";
import sessionStore from "../common/utils/sessionStore.js";

const adminMiddleware = async (req, res, next) => {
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
      return res.status(401).json({ success: false, message: "Authentication token missing" });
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
      return res.status(401).json({ success: false, message: "Session expired" });
    }

    const payload = jwt.verify(token, config.JWT_SECRET, {
      algorithms: ["HS256"],
    });

    if (payload.role !== "admin") {
      return res
        .status(403)
        .json({ success: false, message: "Admin access required" });
    }

    const { _id } = payload;
    if (!_id) {
      return res.status(401).json({ success: false, message: "Invalid token payload" });
    }

    const result = await User.findById(_id);
    if (!result) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    if (result.status && result.status !== "active") {
      return res.status(403).json({
        success: false,
        message: `Account is ${result.status}. Please contact support.`,
      });
    }

    if (result.role !== "admin") {
      return res
        .status(403)
        .json({ success: false, message: "Admin access required" });
    }

    req.result = result;
    req.user = result;
    next();
  } catch (err) {
    return res
      .status(401)
      .json({ success: false, message: "Invalid or expired token" });
  }
};

export default adminMiddleware;
