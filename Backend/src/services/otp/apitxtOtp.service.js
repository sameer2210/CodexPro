import crypto from "crypto";
import { AppError, ValidationError } from "../../common/errors/AppError.js";
import { getSmsOtpConfig } from "../../config/smsOtpConfig.js";
import logger from "../../utils/logger.js";

const APITXT_SEND_OTP_URL = "https://apitxt.com/api/sendOTP";
const APITXT_TIMEOUT_MS = 10000;
const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

/**
 * Normalize Indian mobile input (10-digit, 0-prefixed, 91-prefixed, or +91-prefixed)
 * into a 10-digit national number starting with 6-9.
 */
export const normalizeIndianPhone = (rawPhone) => {
  if (typeof rawPhone !== "string" && typeof rawPhone !== "number") {
    throw new ValidationError("Phone number is required");
  }

  let digits = String(rawPhone).trim().replace(/[\s\-().]/g, "");
  if (digits.startsWith("+")) {
    digits = digits.slice(1);
  }
  if (!/^\d+$/.test(digits)) {
    throw new ValidationError("Please enter a valid 10-digit Indian mobile number");
  }

  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  if (!INDIAN_MOBILE_REGEX.test(digits)) {
    throw new ValidationError("Please enter a valid 10-digit Indian mobile number");
  }

  return digits;
};

/**
 * Mask a phone number so logs never record the full number.
 */
export const maskPhone = (nationalPhone) => {
  const str = String(nationalPhone || "");
  if (str.length <= 4) return "****";
  return `${"*".repeat(str.length - 4)}${str.slice(-4)}`;
};

/**
 * Generate a cryptographically random numeric OTP of `length` digits.
 */
export const generateNumericOtp = (length = getSmsOtpConfig().otpLength) => {
  let code = "";
  for (let i = 0; i < length; i += 1) {
    code += String(crypto.randomInt(0, 10));
  }
  return code;
};

/**
 * Compute HMAC-SHA256 over `otp:nationalPhone` using OTP_HASH_PEPPER.
 */
export const hashOtp = (otp, nationalPhone) => {
  const { hashPepper } = getSmsOtpConfig();
  if (!hashPepper) {
    throw new AppError(
      "OTP hash pepper is not configured",
      500,
      "OTP_PEPPER_MISSING",
    );
  }
  return crypto
    .createHmac("sha256", hashPepper)
    .update(`${otp}:${nationalPhone}`)
    .digest("hex");
};

/**
 * Constant-time comparison of an OTP against a stored HMAC-SHA256 hex digest.
 */
export const verifyOtpHash = (otp, nationalPhone, expectedHash) => {
  if (typeof expectedHash !== "string" || expectedHash.length === 0) {
    return false;
  }
  const actualHash = hashOtp(otp, nationalPhone);
  const actualBuf = Buffer.from(actualHash, "hex");
  const expectedBuf = Buffer.from(expectedHash, "hex");
  if (actualBuf.length === 0 || actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
};

/**
 * Return the configured static test OTP only when non-production test mode
 * matches the exact normalized test phone and valid OTP_LENGTH digit code.
 */
export const getConfiguredTestOtp = (nationalPhone) => {
  const cfg = getSmsOtpConfig();
  if (!cfg.enableTestOtp || cfg.isProduction) return null;
  if (!cfg.testPhone || !cfg.testOtpCode) return null;

  let normalizedTestPhone;
  try {
    normalizedTestPhone = normalizeIndianPhone(cfg.testPhone);
  } catch {
    return null;
  }

  if (normalizedTestPhone !== nationalPhone) return null;

  const exactDigitsRegex = new RegExp(`^\\d{${cfg.otpLength}}$`);
  if (!exactDigitsRegex.test(cfg.testOtpCode)) {
    return null;
  }

  return cfg.testOtpCode;
};

export const isTestOtpPhone = (nationalPhone) =>
  getConfiguredTestOtp(nationalPhone) !== null;

/**
 * Send an OTP via APITxT POST https://apitxt.com/api/sendOTP with a 10s timeout.
 * Never logs OTP, authkey, pepper, or full phone number.
 */
export const sendOtpViaApitxt = async (nationalPhone, otp) => {
  const cfg = getSmsOtpConfig();
  if (cfg.apitxtTemplateError) {
    throw new AppError(
      cfg.apitxtTemplateError,
      500,
      "APITXT_TEMPLATE_INVALID",
    );
  }
  if (!cfg.apitxtAuthKey) {
    throw new AppError(
      "APITxT authentication key is not configured",
      500,
      "APITXT_AUTH_KEY_MISSING",
    );
  }

  const params = new URLSearchParams({
    authkey: cfg.apitxtAuthKey,
    mobile: nationalPhone,
    otp: String(otp),
    channel: cfg.apitxtChannel,
    country: cfg.apitxtCountry,
  });

  if (cfg.apitxtTemplateId) {
    params.set("template_id", String(cfg.apitxtTemplateId));
  }

  let response;
  try {
    response = await fetch(APITXT_SEND_OTP_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
      signal: AbortSignal.timeout(APITXT_TIMEOUT_MS),
    });
  } catch (err) {
    logger.warn(
      {
        maskedPhone: maskPhone(nationalPhone),
        reason: err?.name === "TimeoutError" || err?.name === "AbortError"
          ? "timeout"
          : "network_error",
      },
      "APITxT OTP delivery failed",
    );
    throw new AppError(
      "Unable to send OTP at this time. Please try again later.",
      502,
      "OTP_PROVIDER_ERROR",
    );
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    logger.warn(
      {
        status: response.status,
        maskedPhone: maskPhone(nationalPhone),
        reason: "invalid_json",
      },
      "APITxT OTP delivery failed",
    );
    throw new AppError(
      "Unable to send OTP at this time. Please try again later.",
      502,
      "OTP_PROVIDER_ERROR",
    );
  }

  if (!response.ok || payload?.status !== "success") {
    logger.warn(
      {
        status: response.status,
        maskedPhone: maskPhone(nationalPhone),
        reason: "provider_rejected",
      },
      "APITxT OTP delivery failed",
    );
    throw new AppError(
      "Unable to send OTP at this time. Please try again later.",
      502,
      "OTP_PROVIDER_ERROR",
    );
  }

  const rawRequestId = payload?.data?.request_id;
  const providerRequestId =
    typeof rawRequestId === "string" || typeof rawRequestId === "number"
      ? String(rawRequestId)
      : null;

  return { providerRequestId };
};

export default {
  normalizeIndianPhone,
  maskPhone,
  generateNumericOtp,
  hashOtp,
  verifyOtpHash,
  getConfiguredTestOtp,
  isTestOtpPhone,
  sendOtpViaApitxt,
};
