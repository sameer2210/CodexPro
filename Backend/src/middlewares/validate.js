import mongoose from "mongoose";

/**
 * Validates password strength against CodeX security policy:
 * - At least 8 characters, max 128 characters
 * - At least 1 uppercase letter, 1 lowercase letter, 1 digit, and 1 special character
 */
export const validateStrongPassword = (password) => {
  if (typeof password !== "string") {
    return "Password must be a string";
  }
  if (password.length < 8) {
    return "Password must be at least 8 characters long";
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    return "Password must be at most 72 bytes (UTF-8)";
  }
  if (!/[A-Z]/.test(password)) {
    return "Password must contain at least one uppercase letter";
  }
  if (!/[a-z]/.test(password)) {
    return "Password must contain at least one lowercase letter";
  }
  if (!/[0-9]/.test(password)) {
    return "Password must contain at least one number";
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return "Password must contain at least one special character";
  }
  return null;
};

/**
 * Validates that a route parameter is a valid MongoDB ObjectId.
 */
export const validateObjectIdParam = (paramName = "id") => (req, res, next) => {
  const value = req.params?.[paramName];
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    return res.status(400).json({
      success: false,
      code: "INVALID_RESOURCE_ID",
      message: `Invalid ${paramName} parameter`,
    });
  }
  return next();
};

/**
 * Generic request validator using a predicate/parser function returning
 * { success: true, data } or { success: false, message, details? }.
 */
export const validateRequest = (target = "body", validatorFn) => (req, res, next) => {
  const result = validatorFn(req[target] || {});
  if (!result || !result.success) {
    return res.status(400).json({
      success: false,
      code: "VALIDATION_ERROR",
      message: result?.message || "Invalid request payload",
      ...(result?.details ? { details: result.details } : {}),
    });
  }
  if (result.data !== undefined) {
    req[target] = result.data;
  }
  return next();
};
