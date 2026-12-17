import crypto from "crypto";
import pino from "pino";

export const LOG_REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.cookies",
  'res.headers["set-cookie"]',
  "password",
  "token",
  "accessToken",
  "refreshToken",
  "otp",
  "authkey",
  "otpHash",
  "hashPepper",
  "apitxtAuthKey",
  "*.token",
  "*.accessToken",
  "*.refreshToken",
  "*.otp",
  "*.authkey",
  "*.otpHash",
  "*.hashPepper",
  "*.apitxtAuthKey",
  "req.body.otp",
  "req.body.authkey",
  "req.body.password",
];

const VALID_LEVELS = new Set([
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
  "trace",
  "silent",
]);

const REQUEST_ID_REGEX = /^[A-Za-z0-9._-]{1,128}$/;

export const parseStrictBool = (raw, fallback) => {
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return fallback;
  }
  const normalized = String(raw).trim().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  return fallback;
};

export const validateRequestId = (rawHeader) => {
  if (typeof rawHeader === "string") {
    const trimmed = rawHeader.trim();
    if (REQUEST_ID_REGEX.test(trimmed)) {
      return trimmed;
    }
  }
  return crypto.randomUUID();
};

export const resolveLogConfig = () => {
  const isProd = process.env.NODE_ENV === "production";
  const enabled = parseStrictBool(process.env.LOG_ENABLED, true);
  const httpEnabled = parseStrictBool(process.env.LOG_HTTP_ENABLED, true);
  const pretty = !isProd && parseStrictBool(process.env.LOG_PRETTY, false);
  const securityEnabled = parseStrictBool(
    process.env.SECURITY_LOG_ENABLED,
    true,
  );
  const rawLevel = String(process.env.LOG_LEVEL ?? "")
    .trim()
    .toLowerCase();
  const level = VALID_LEVELS.has(rawLevel)
    ? rawLevel
    : isProd
      ? "info"
      : "debug";

  return {
    isProd,
    enabled,
    httpEnabled,
    pretty,
    securityEnabled,
    level,
  };
};

export const buildSerializers = (includeStack = false) => ({
  req(req) {
    if (!req) return undefined;
    return {
      id: req.id,
      method: req.method,
      url: req.url,
      remoteAddress: req.ip || req.remoteAddress,
    };
  },
  res(res) {
    if (!res) return undefined;
    return {
      statusCode: res.statusCode,
    };
  },
  err(err) {
    if (!err) return undefined;
    const serialized = {
      type: err.name || err.type || "Error",
      message: err.message,
      ...(err.code ? { code: err.code } : {}),
      ...(err.statusCode ? { statusCode: err.statusCode } : {}),
    };
    if (includeStack && err.stack) {
      serialized.stack = err.stack;
    }
    return serialized;
  },
});

export const createLogger = ({ destination = null, forcePretty = null } = {}) => {
  const cfg = resolveLogConfig();
  const usePretty = forcePretty !== null ? forcePretty && !cfg.isProd : cfg.pretty;
  const includeStack = !cfg.isProd && cfg.enabled;

  const baseOptions = {
    level: cfg.enabled ? cfg.level : "silent",
    redact: LOG_REDACT_PATHS,
    serializers: buildSerializers(includeStack),
    timestamp: pino.stdTimeFunctions.isoTime,
  };

  if (destination) {
    return pino(baseOptions, destination);
  }

  if (usePretty) {
    try {
      const transport = pino.transport({
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "SYS:standard",
          ignore: "pid,hostname",
        },
      });
      return pino(baseOptions, transport);
    } catch {
      // Fallback to structured JSON if pino-pretty is not installed
    }
  }

  return pino(baseOptions);
};

const cfg = resolveLogConfig();

const logger = createLogger();

export const securityLogger = pino({
  level: cfg.securityEnabled ? "info" : "silent",
  redact: LOG_REDACT_PATHS,
  serializers: buildSerializers(false),
  timestamp: pino.stdTimeFunctions.isoTime,
  base: { audit: "security" },
});

export const fatalLogger = pino({
  level: "fatal",
  redact: LOG_REDACT_PATHS,
  serializers: buildSerializers(!cfg.isProd),
  timestamp: pino.stdTimeFunctions.isoTime,
});

export const flushLogs = async () => {
  const instances = [logger, securityLogger, fatalLogger];
  await Promise.all(
    instances.map(
      (inst) =>
        new Promise((resolve) => {
          if (typeof inst?.flush === "function") {
            try {
              inst.flush(() => resolve());
            } catch {
              resolve();
            }
          } else {
            resolve();
          }
        }),
    ),
  );
};

export default logger;
