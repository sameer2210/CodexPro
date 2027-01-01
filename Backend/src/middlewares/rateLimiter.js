import redisWrapper from "../config/redis.js";
import { securityLogger } from "../utils/logger.js";

const parseIntEnv = (name, fallback) => {
  const val = Number(process.env[name]);
  return Number.isFinite(val) && val > 0 ? Math.floor(val) : fallback;
};

/**
 * Independent rate-limit policies per endpoint class.
 * All windows and limits are configurable via environment variables.
 */
export const RATE_LIMIT_POLICIES = {
  login: {
    name: "login",
    windowMs: parseIntEnv("RATE_LIMIT_LOGIN_WINDOW_MS", 15 * 60 * 1000),
    max: parseIntEnv("RATE_LIMIT_LOGIN_MAX", 10),
    burstWindowMs: 60 * 1000,
    burstMax: parseIntEnv("RATE_LIMIT_LOGIN_BURST_MAX", 5),
    keyScope: "ip_and_identifier",
    onRedisUnavailable: "fail_closed",
  },
  register: {
    name: "register",
    windowMs: parseIntEnv("RATE_LIMIT_REGISTER_WINDOW_MS", 15 * 60 * 1000),
    max: parseIntEnv("RATE_LIMIT_REGISTER_MAX", 5),
    burstWindowMs: 60 * 1000,
    burstMax: 3,
    keyScope: "ip",
    onRedisUnavailable: "fail_closed",
  },
  authVerify: {
    name: "authVerify",
    windowMs: parseIntEnv("RATE_LIMIT_AUTH_VERIFY_WINDOW_MS", 15 * 60 * 1000),
    max: parseIntEnv("RATE_LIMIT_AUTH_VERIFY_MAX", 30),
    burstWindowMs: 60 * 1000,
    burstMax: 10,
    keyScope: "ip_or_user",
    onRedisUnavailable: "strict_cap",
  },
  general: {
    name: "general",
    windowMs: parseIntEnv("RATE_LIMIT_GENERAL_WINDOW_MS", 60 * 1000),
    max: parseIntEnv("RATE_LIMIT_GENERAL_MAX", 120),
    burstWindowMs: 10 * 1000,
    burstMax: 40,
    keyScope: "user_or_ip",
    onRedisUnavailable: "strict_cap",
  },
  aiChat: {
    name: "aiChat",
    windowMs: parseIntEnv("RATE_LIMIT_AI_CHAT_WINDOW_MS", 60 * 1000),
    max: parseIntEnv("RATE_LIMIT_AI_CHAT_MAX", 15),
    burstWindowMs: 10 * 1000,
    burstMax: 4,
    teamWindowMs: 60 * 60 * 1000,
    teamMax: parseIntEnv("RATE_LIMIT_AI_CHAT_TEAM_HOURLY_MAX", 120),
    maxConcurrent: parseIntEnv("RATE_LIMIT_AI_MAX_CONCURRENT", 2),
    keyScope: "user_and_ip",
    onRedisUnavailable: "fail_closed",
  },
  aiReview: {
    name: "aiReview",
    windowMs: parseIntEnv("RATE_LIMIT_AI_REVIEW_WINDOW_MS", 5 * 60 * 1000),
    max: parseIntEnv("RATE_LIMIT_AI_REVIEW_MAX", 10),
    burstWindowMs: 60 * 1000,
    burstMax: 3,
    teamWindowMs: 60 * 60 * 1000,
    teamMax: parseIntEnv("RATE_LIMIT_AI_REVIEW_TEAM_HOURLY_MAX", 60),
    maxConcurrent: 2,
    keyScope: "user_and_ip",
    onRedisUnavailable: "fail_closed",
  },
  aiStudy: {
    name: "aiStudy",
    windowMs: parseIntEnv("RATE_LIMIT_AI_STUDY_WINDOW_MS", 5 * 60 * 1000),
    max: parseIntEnv("RATE_LIMIT_AI_STUDY_MAX", 15),
    burstWindowMs: 60 * 1000,
    burstMax: 5,
    maxConcurrent: 2,
    keyScope: "user_and_ip",
    onRedisUnavailable: "fail_closed",
  },
  projectWrite: {
    name: "projectWrite",
    windowMs: parseIntEnv("RATE_LIMIT_PROJECT_WRITE_WINDOW_MS", 15 * 60 * 1000),
    max: parseIntEnv("RATE_LIMIT_PROJECT_WRITE_MAX", 30),
    burstWindowMs: 60 * 1000,
    burstMax: 10,
    keyScope: "user_or_ip",
    onRedisUnavailable: "strict_cap",
  },
  codeExecution: {
    name: "codeExecution",
    windowMs: parseIntEnv("RATE_LIMIT_EXECUTION_WINDOW_MS", 5 * 60 * 1000),
    max: parseIntEnv("RATE_LIMIT_EXECUTION_MAX", 25),
    burstWindowMs: 15 * 1000,
    burstMax: 5,
    keyScope: "user_or_ip",
    onRedisUnavailable: "strict_cap",
  },
  expensiveDb: {
    name: "expensiveDb",
    windowMs: parseIntEnv("RATE_LIMIT_EXPENSIVE_DB_WINDOW_MS", 60 * 1000),
    max: parseIntEnv("RATE_LIMIT_EXPENSIVE_DB_MAX", 30),
    burstWindowMs: 10 * 1000,
    burstMax: 10,
    keyScope: "user_or_ip",
    onRedisUnavailable: "strict_cap",
  },
};

// Bounded emergency fallback store (used ONLY in non-production when Redis is unconfigured,
// or in strict_cap mode at 25% of normal limit — never unlimited).
const emergencyStore = new Map();
const MAX_EMERGENCY_KEYS = 10_000;

const emergencyIncr = (key, windowMs) => {
  const now = Date.now();
  if (emergencyStore.size >= MAX_EMERGENCY_KEYS) {
    // Evict oldest expired entries
    for (const [k, entry] of emergencyStore.entries()) {
      if (entry.resetAt <= now) emergencyStore.delete(k);
      if (emergencyStore.size < MAX_EMERGENCY_KEYS * 0.8) break;
    }
    if (emergencyStore.size >= MAX_EMERGENCY_KEYS) {
      emergencyStore.clear();
    }
  }
  const existing = emergencyStore.get(key);
  if (!existing || existing.resetAt <= now) {
    const entry = { count: 1, resetAt: now + windowMs };
    emergencyStore.set(key, entry);
    return { count: 1, ttlMs: windowMs };
  }
  existing.count += 1;
  return { count: existing.count, ttlMs: Math.max(1, existing.resetAt - now) };
};

export const clearEmergencyRateLimitStore = () => {
  emergencyStore.clear();
};

const normalizeIp = (rawIp) => {
  if (!rawIp || typeof rawIp !== "string") return "unknown";
  const trimmed = rawIp.trim();
  if (trimmed.startsWith("::ffff:")) {
    return trimmed.slice(7);
  }
  if (trimmed === "::1") {
    return "127.0.0.1";
  }
  return trimmed;
};

const getClientIp = (req) =>
  normalizeIp(req.ip || req.socket?.remoteAddress || "unknown");

const getActorId = (req) => {
  if (req.result?._id) return `u:${req.result._id}`;
  if (req.user?._id) return `u:${req.user._id}`;
  if (req.actor?.actorKey) return `a:${req.actor.actorKey}`;
  if (req.user?.teamName && req.user?.username) {
    return `t:${req.user.teamName}:${req.user.username}`;
  }
  return null;
};

const getTeamKey = (req) => {
  const team = req.user?.teamName || req.actor?.teamName || req.body?.teamName;
  return team ? String(team).trim().toLowerCase() : null;
};

const buildRateKeys = (req, policy) => {
  const ip = getClientIp(req);
  const actorId = getActorId(req);
  const keys = [];

  if (policy.keyScope === "ip") {
    keys.push(`rl:${policy.name}:ip:${ip}`);
  } else if (policy.keyScope === "ip_and_identifier") {
    keys.push(`rl:${policy.name}:ip:${ip}`);
    const rawId =
      req.body?.emailId ||
      req.body?.email ||
      req.body?.username ||
      req.body?.phone;
    if (rawId) {
      keys.push(
        `rl:${policy.name}:id:${String(rawId).trim().toLowerCase().slice(0, 64)}`,
      );
    }
  } else if (policy.keyScope === "user_and_ip") {
    keys.push(`rl:${policy.name}:ip:${ip}`);
    if (actorId) keys.push(`rl:${policy.name}:${actorId}`);
  } else {
    keys.push(`rl:${policy.name}:${actorId || `ip:${ip}`}`);
  }

  return keys;
};

const consumeLimit = async (key, windowMs, max, onRedisUnavailable) => {
  let result = null;
  let redisFailed = false;

  try {
    result = await redisWrapper.incrWindow(key, windowMs);
  } catch {
    redisFailed = true;
  }

  if (result !== null) {
    return {
      allowed: result.count <= max,
      remaining: Math.max(0, max - result.count),
      limit: max,
      retryAfterSec: Math.ceil(result.ttlMs / 1000),
      source: "redis",
    };
  }

  // Redis is unavailable or not connected
  const isProd = process.env.NODE_ENV === "production";
  const redisConfigured = Boolean(process.env.REDIS_STRING);

  if ((isProd || redisConfigured) && onRedisUnavailable === "fail_closed") {
    if (redisFailed || isProd) {
      return {
        allowed: false,
        unavailable: true,
        retryAfterSec: 30,
        limit: max,
        remaining: 0,
        source: "redis_unavailable",
      };
    }
  }

  // Strict bounded emergency cap (25% of normal limit in prod/redisFailed, full in local dev)
  const effectiveMax =
    isProd || redisFailed ? Math.max(1, Math.floor(max * 0.25)) : max;
  const fallback = emergencyIncr(key, windowMs);
  return {
    allowed: fallback.count <= effectiveMax,
    remaining: Math.max(0, effectiveMax - fallback.count),
    limit: effectiveMax,
    retryAfterSec: Math.ceil(fallback.ttlMs / 1000),
    source: "emergency_fallback",
  };
};

// Track in-flight AI requests per actor to prevent concurrent cost/token abuse
const inFlightAi = new Map();

export const createRateLimiter = (policyOrName = "general") => {
  const policy =
    typeof policyOrName === "string"
      ? RATE_LIMIT_POLICIES[policyOrName] || RATE_LIMIT_POLICIES.general
      : { ...RATE_LIMIT_POLICIES.general, ...policyOrName };

  return async (req, res, next) => {
    if (
      process.env.NODE_ENV === "test" &&
      process.env.ENABLE_RATE_LIMIT_IN_TEST !== "true" &&
      req.headers?.["x-enable-test-ratelimit"] !== "true"
    ) {
      return next();
    }

    const keys = buildRateKeys(req, policy);
    const checks = [];

    for (const k of keys) {
      checks.push(
        consumeLimit(k, policy.windowMs, policy.max, policy.onRedisUnavailable),
      );
      if (policy.burstWindowMs && policy.burstMax) {
        checks.push(
          consumeLimit(
            `${k}:burst`,
            policy.burstWindowMs,
            policy.burstMax,
            policy.onRedisUnavailable,
          ),
        );
      }
    }

    if (policy.teamWindowMs && policy.teamMax) {
      const team = getTeamKey(req);
      if (team) {
        checks.push(
          consumeLimit(
            `rl:${policy.name}:team:${team}`,
            policy.teamWindowMs,
            policy.teamMax,
            policy.onRedisUnavailable,
          ),
        );
      }
    }

    const results = await Promise.all(checks);
    const unavailable = results.find((r) => r.unavailable);
    if (unavailable) {
      securityLogger.warn(
        {
          event: "rate_limit_redis_unavailable",
          policy: policy.name,
          requestId: req?.id,
        },
        "Rate limiter failing closed because Redis is unavailable",
      );
      res.setHeader("Retry-After", String(unavailable.retryAfterSec));
      return res.status(503).json({
        success: false,
        code: "RATE_LIMIT_SERVICE_UNAVAILABLE",
        message: "Service temporarily unavailable. Please try again shortly.",
      });
    }

    const blocked = results.find((r) => !r.allowed);
    const primary = results[0];
    if (primary) {
      res.setHeader("X-RateLimit-Limit", String(primary.limit));
      res.setHeader("X-RateLimit-Remaining", String(primary.remaining));
    }

    if (blocked) {
      res.setHeader("Retry-After", String(blocked.retryAfterSec));
      securityLogger.warn(
        {
          event: "rate_limit_exceeded",
          policy: policy.name,
          ip: getClientIp(req),
          actor: getActorId(req),
          retryAfterSec: blocked.retryAfterSec,
          requestId: req?.id,
        },
        "Rate limit exceeded",
      );
      return res.status(429).json({
        success: false,
        code: "RATE_LIMIT_EXCEEDED",
        message: "Too many requests. Please try again later.",
        retryAfter: blocked.retryAfterSec,
      });
    }

    // Concurrency guard for AI endpoints
    if (policy.maxConcurrent) {
      const actorKey = getActorId(req) || `ip:${getClientIp(req)}`;
      const current = inFlightAi.get(actorKey) || 0;
      if (current >= policy.maxConcurrent) {
        res.setHeader("Retry-After", "5");
        return res.status(429).json({
          success: false,
          code: "AI_CONCURRENCY_LIMIT",
          message: "Too many concurrent AI requests. Please wait for the current request to finish.",
          retryAfter: 5,
        });
      }
      inFlightAi.set(actorKey, current + 1);
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        const c = inFlightAi.get(actorKey) || 1;
        if (c <= 1) inFlightAi.delete(actorKey);
        else inFlightAi.set(actorKey, c - 1);
      };
      res.on("finish", release);
      res.on("close", release);
    }

    return next();
  };
};

export const rateLimiter = createRateLimiter("general");
export const loginRateLimiter = createRateLimiter("login");
export const registerRateLimiter = createRateLimiter("register");
export const authVerifyRateLimiter = createRateLimiter("authVerify");
export const aiChatRateLimiter = createRateLimiter("aiChat");
export const aiReviewRateLimiter = createRateLimiter("aiReview");
export const aiStudyRateLimiter = createRateLimiter("aiStudy");
export const projectWriteRateLimiter = createRateLimiter("projectWrite");
export const executionRateLimiter = createRateLimiter("codeExecution");
export const expensiveDbRateLimiter = createRateLimiter("expensiveDb");

export default rateLimiter;
