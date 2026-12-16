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

const logger = pino({
  level: process.env.LOG_LEVEL || "info",

  redact: LOG_REDACT_PATHS,

  timestamp: pino.stdTimeFunctions.isoTime,
});

export default logger;
