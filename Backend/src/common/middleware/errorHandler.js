import { AppError } from "../errors/AppError.js";
import logger from "../../utils/logger.js";

export function errorHandler(err, req, res, next) {
  let error = err;
  const isProd = process.env.NODE_ENV === "production";

  // Malformed JSON request body from express.json()
  if (
    err.type === "entity.parse.failed" ||
    (err instanceof SyntaxError && err.status === 400)
  ) {
    error = new AppError("Invalid JSON request body", 400, "VALIDATION_ERROR");
  }

  // Payload too large
  if (err.type === "entity.too.large" || err.status === 413) {
    error = new AppError("Request payload too large", 413, "PAYLOAD_TOO_LARGE");
  }

  // Mongoose bad ObjectId
  if (err.name === "CastError") {
    error = new AppError(
      isProd ? "Resource not found" : `Resource not found with id of ${err.value}`,
      404,
      "INVALID_RESOURCE_ID",
    );
  }

  // Mongoose duplicate key (E11000)
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || "field";
    const value = err.keyValue ? err.keyValue[field] : "";
    error = new AppError(
      isProd
        ? "Duplicate value already exists"
        : `Duplicate value entered for ${field}: "${value}". Please use another value.`,
      409,
      "DUPLICATE_KEY_ERROR",
      isProd ? undefined : { field, value },
    );
  }

  // Mongoose validation error
  if (err.name === "ValidationError") {
    const details = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    error = new AppError(
      "Validation failed on input data",
      400,
      "VALIDATION_ERROR",
      isProd ? undefined : details,
    );
  }

  // JWT errors
  if (err.name === "JsonWebTokenError") {
    error = new AppError("Invalid authentication token", 401, "INVALID_TOKEN");
  }
  if (err.name === "TokenExpiredError") {
    error = new AppError(
      "Authentication token has expired. Please log in again",
      401,
      "TOKEN_EXPIRED",
    );
  }

  const statusCode = error.statusCode || 500;
  const message =
    statusCode >= 500 && isProd
      ? "Internal Server Error"
      : error.message || "Internal Server Error";
  const code = error.code || "INTERNAL_ERROR";

  res.locals.errorLogged = true;

  if (statusCode >= 500) {
    logger.error(
      { err: error, requestId: req?.id, path: req?.originalUrl, method: req?.method },
      "Unhandled Exception",
    );
  } else {
    logger.warn(
      {
        statusCode,
        code,
        message,
        requestId: req?.id,
        path: req?.originalUrl,
        method: req?.method,
      },
      "Handled Client Error",
    );
  }

  res.status(statusCode).json({
    success: false,
    message,
    code,
    ...(error.details ? { details: error.details } : {}),
    ...(process.env.NODE_ENV === "development" ? { stack: err.stack } : {}),
  });
}

export default errorHandler;
