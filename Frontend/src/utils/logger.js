const LEVEL_PRIORITY = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

const SENSITIVE_KEY_PATTERN =
  /pass(word)?|token|auth(orization)?|otp|secret|cookie|pepper|api.?key|localStorage|sessionStorage|credential/i;

const parseStrictBool = (raw, fallback) => {
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return fallback;
  }
  const normalized = String(raw).trim().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  return fallback;
};

export const sanitizeMeta = (value, seen = new WeakSet(), depth = 0) => {
  if (value === null || value === undefined) return value;
  if (depth > 4) return "[Truncated]";

  if (typeof value === "string") {
    return value.length > 500 ? `${value.slice(0, 500)}...` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeMeta(item, seen, depth + 1));
  }
  if (typeof value === "object") {
    if (seen.has(value)) return "[Circular]";
    seen.add(value);

    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = "[REDACTED]";
      } else if (k === "user" && v && typeof v === "object") {
        out.user = { id: v._id || v.id || "[REDACTED]" };
      } else {
        out[k] = sanitizeMeta(v, seen, depth + 1);
      }
    }
    return out;
  }
  return String(value);
};

export const createBrowserLogger = (overrides = {}) => {
  const env = import.meta?.env || {};
  const isProd = overrides.isProd ?? Boolean(env.PROD);
  const enabled =
    overrides.enabled ??
    parseStrictBool(env.VITE_ENABLE_LOGS, !isProd);

  const rawLevel = String(overrides.level ?? env.VITE_LOG_LEVEL ?? "")
    .trim()
    .toLowerCase();
  const level =
    rawLevel in LEVEL_PRIORITY ? rawLevel : isProd ? "info" : "debug";

  const minPriority = enabled ? LEVEL_PRIORITY[level] : LEVEL_PRIORITY.silent;
  const consoleImpl = overrides.consoleImpl || globalThis.console;

  const emit = (method, lvlName, scope, message, meta) => {
    if (LEVEL_PRIORITY[lvlName] < minPriority) return;
    const prefix = `[CodeX][${lvlName.toUpperCase()}][${scope || "app"}]`;
    const fn = consoleImpl?.[method] || consoleImpl?.log;
    if (typeof fn !== "function") return;

    if (meta !== undefined) {
      fn.call(consoleImpl, prefix, message, sanitizeMeta(meta));
    } else {
      fn.call(consoleImpl, prefix, message);
    }
  };

  return {
    debug: (scope, message, meta) => emit("debug", "debug", scope, message, meta),
    info: (scope, message, meta) => emit("info", "info", scope, message, meta),
    warn: (scope, message, meta) => emit("warn", "warn", scope, message, meta),
    error: (scope, message, meta) => emit("error", "error", scope, message, meta),
  };
};

const logger = createBrowserLogger();
export default logger;
