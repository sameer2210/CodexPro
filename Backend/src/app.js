import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import pinoHttp from "pino-http";
import logger, {
  resolveLogConfig,
  validateRequestId,
} from "./utils/logger.js";
import cookieParser from "cookie-parser";
import config from "./config/config.js";

import authRoutes from "./routes/auth.routes.js";
import projectRoutes from "./routes/project.routes.js";
import messageRoutes from "./routes/message.routes.js";
import webrtcRoutes from "./routes/webrtc.routes.js";

import authRouter from "./routes/userAuth.js";
import problemRouter from "./routes/problemRoutes.js";
import submissionRouter from "./routes/submit.js";
import aiRouter from "./routes/AiChat.js";
import videoRouter from "./routes/video.js";
import payRoute from "./routes/payment.js";
import interviewRouter from "./routes/aiInterview.js";
import contestRouter from "./routes/contestRoute.js";
import playlistRouter from "./routes/playlistRoute.js";
import discussionRouter from "./routes/discussionRoute.js";
import dsaRouter from "./routes/dsa.js";
import smsOtpRoutes from "./routes/smsOtp.routes.js";
import studyRouter from "./routes/study.routes.js";
import arenaRouter from "./routes/arena.routes.js";
import collabRouter from "./routes/collab.routes.js";
import friendRouter from "./routes/friend.routes.js";
import chatRouter from "./routes/chat.routes.js";
import notificationRouter from "./routes/notification.routes.js";
import redisWrapper from "./config/redis.js";
import errorHandler from "./common/middleware/errorHandler.js";
import mongoSanitizeMiddleware from "./middlewares/sanitize.js";
import { rateLimiter } from "./middlewares/rateLimiter.js";

const app = express();

const trustProxyValue =
  config.TRUST_PROXY === "true"
    ? true
    : config.TRUST_PROXY === "false"
      ? false
      : Number(config.TRUST_PROXY) || 1;
app.set("trust proxy", trustProxyValue);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);

const normalizeOrigin = (origin) =>
  origin ? origin.replace(/\/+$/, "") : origin;
const allowedOrigins = config.FRONTEND_URLS.map(normalizeOrigin);

logger.debug({ allowedOrigins }, "Allowed CORS origins configured");

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);

    const requestOrigin = normalizeOrigin(origin);
    if (allowedOrigins.includes(requestOrigin)) {
      return callback(null, true);
    }

    const corsErr = new Error("CORS not allowed");
    corsErr.statusCode = 403;
    corsErr.code = "CSRF_ORIGIN_DENIED";
    return callback(corsErr);
  },
  credentials: true,
  optionsSuccessStatus: 204,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Request-Id",
    "X-Requested-With",
    "Accept",
  ],
};

app.use(cors(corsOptions));
app.options("*", cors(corsOptions));

app.use(cookieParser());
app.use((req, res, next) => {
  const reqId = validateRequestId(req.headers["x-request-id"]);
  req.id = reqId;
  res.setHeader("X-Request-Id", reqId);
  next();
});
app.use(
  pinoHttp({
    logger,
    genReqId: (req) => req.id,
    autoLogging: () => {
      const cfg = resolveLogConfig();
      return cfg.enabled && cfg.httpEnabled;
    },
    customLogLevel: (req, res, err) => {
      if (res?.locals?.errorLogged) return "info";
      if (err || res.statusCode >= 500) return "error";
      if (res.statusCode >= 400) return "warn";
      return "info";
    },
  }),
);
app.use(
  express.json({
    limit: "1mb",
    verify: (req, res, buf) => {
      if (req.originalUrl === "/api/payments/webhook") {
        req.rawBody = buf.toString("utf8");
      }
    },
  }),
);
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(mongoSanitizeMiddleware);

app.get("/", (req, res) => {
  res.json({
    message: "CodeX API Server is running",
    status: "healthy",
    timestamp: new Date().toISOString(),
    version: "1.0.0",
  });
});

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.get("/ready", (req, res) => {
  const mongoReady = mongoose.connection.readyState === 1;
  const redisConfigured = Boolean(process.env.REDIS_STRING);
  const redisReady = redisConfigured
    ? Boolean(redisWrapper?.client?.isOpen)
    : true;
  const ready = mongoReady && redisReady;

  res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "not_ready",
    dependencies: {
      mongodb: mongoReady ? "connected" : "disconnected",
      redis: redisConfigured
        ? redisReady
          ? "connected"
          : "disconnected"
        : "optional_not_configured",
    },
    timestamp: new Date().toISOString(),
  });
});

app.use("/api", rateLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/webrtc", webrtcRoutes);

app.use("/api/user", authRouter);
app.use("/api/problem", problemRouter);
app.use("/api/submission", submissionRouter);
app.use("/api/ai", aiRouter);
app.use("/api/video", videoRouter);
app.use("/api/payments", payRoute);
app.use("/api/ai", interviewRouter);
app.use("/api/contest", contestRouter);
app.use("/api/playlists", playlistRouter);
app.use("/api/discussions", discussionRouter);
app.use("/api/dsa", dsaRouter);
app.use("/api/otp", smsOtpRoutes);
app.use("/api/study", studyRouter);
app.use("/api/arena", arenaRouter);
app.use("/api/collab", collabRouter);
app.use("/api/friends", friendRouter);
app.use("/api/chat", chatRouter);
app.use("/api/notifications", notificationRouter);

app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

// Centralized error handler (CastError, validation, JWT, etc.)
app.use(errorHandler);

export default app;
