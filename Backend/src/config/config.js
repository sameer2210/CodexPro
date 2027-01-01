import { config } from "dotenv";
config();

const parseOrigins = (value) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => item.replace(/\/+$/, ""));

const isProduction = process.env.NODE_ENV === "production";

const envOrigins = process.env.FRONTEND_URLS || process.env.FRONTEND_URL;

const requiredSecret = (name) => {
  const value = process.env[name];
  if (
    !value ||
    value.trim().length < 32 ||
    value === "your-secret-key" ||
    value.includes("replace-with") ||
    value.includes("Default_Development_Secret")
  ) {
    throw new Error(
      `${name} must be configured with a non-default value of at least 32 characters`,
    );
  }
  return value;
};

const resolveProductionRequired = (name, devFallback) => {
  const value = process.env[name];
  if (isProduction && (!value || !value.trim())) {
    throw new Error(`${name} is required in production`);
  }
  return value && value.trim() ? value.trim() : devFallback;
};

const resolveOrigins = () => {
  if (envOrigins) {
    const parsed = parseOrigins(envOrigins);
    if (isProduction && parsed.some((o) => o === "*" || o.includes("localhost"))) {
      throw new Error(
        "FRONTEND_URLS in production must be an explicit non-localhost allowlist without wildcards",
      );
    }
    return parsed;
  }
  if (isProduction) {
    throw new Error("FRONTEND_URLS is required in production");
  }
  return ["http://localhost:5173"];
};

const _config = {
  NODE_ENV: process.env.NODE_ENV || "development",
  IS_PRODUCTION: isProduction,
  FRONTEND_URLS: resolveOrigins(),

  PORT: process.env.PORT || 5000,
  TRUST_PROXY: process.env.TRUST_PROXY ?? "1",
  MONGODB_URI: resolveProductionRequired(
    "MONGODB_URI",
    "mongodb://localhost:27017/codex",
  ),
  JWT_SECRET: requiredSecret("JWT_SECRET"),
  GOOGLE_API_KEY:
    process.env.GOOGLE_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.GEMINI_KEY_1 ||
    "",
  GEMINI_API_KEYS: process.env.GEMINI_API_KEYS || "",
  TURN_URLS: process.env.TURN_URLS || "",
  TURN_USERNAME: process.env.TURN_USERNAME || "",
  TURN_CREDENTIAL: process.env.TURN_CREDENTIAL || "",
  STUN_URLS: process.env.STUN_URLS || "stun:stun.l.google.com:19302",
  REDIS_STRING: process.env.REDIS_STRING || "",
  REDIS_PORT_NO: process.env.REDIS_PORT_NO || "",
  REDIS_PASSWORD: process.env.REDIS_PASSWORD || "",
  RAZORPAY_KEY: process.env.RAZORPAY_KEY || "",
  RAZORPAY_SECRET: process.env.RAZORPAY_SECRET || "",
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "",
  EXECUTION_PROVIDER: process.env.EXECUTION_PROVIDER || "auto",
  JUDGE0_URL: process.env.JUDGE0_URL || "",
  JUDGE0_AUTH_HEADER: process.env.JUDGE0_AUTH_HEADER || "X-Auth-Token",
  JUDGE0_AUTH_TOKEN: process.env.JUDGE0_AUTH_TOKEN || "",
};

export default Object.freeze(_config);
