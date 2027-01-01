const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Recursively strips MongoDB query operators (`$` prefix) and dot-notation keys
 * from untrusted request objects to prevent NoSQL injection and prototype pollution.
 */
export const sanitizeNoSqlObject = (value, depth = 0) => {
  if (depth > 20 || value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeNoSqlObject(item, depth + 1));
  }

  if (typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (DANGEROUS_KEYS.has(key)) continue;
      if (key.startsWith("$") || key.includes(".")) continue;
      clean[key] = sanitizeNoSqlObject(val, depth + 1);
    }
    return clean;
  }

  if (typeof value === "object" && !(value instanceof Date)) {
    const clean = {};
    for (const key of Object.keys(value)) {
      if (DANGEROUS_KEYS.has(key)) continue;
      if (key.startsWith("$") || key.includes(".")) continue;
      clean[key] = sanitizeNoSqlObject(value[key], depth + 1);
    }
    return clean;
  }

  return value;
};

/**
 * Express middleware that sanitizes req.body, req.query, and req.params in-place.
 */
export const mongoSanitizeMiddleware = (req, res, next) => {
  if (req.body && typeof req.body === "object") {
    req.body = sanitizeNoSqlObject(req.body);
  }
  if (req.query && typeof req.query === "object") {
    req.query = sanitizeNoSqlObject(req.query);
  }
  if (req.params && typeof req.params === "object") {
    req.params = sanitizeNoSqlObject(req.params);
  }
  next();
};

export default mongoSanitizeMiddleware;
