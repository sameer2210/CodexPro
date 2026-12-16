import { AppError } from "../common/errors/AppError.js";

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

const trimOrNull = (value) => {
  const trimmed = String(value ?? "").trim();
  return trimmed || null;
};

const validatePositiveIntEnv = (rawValue, fallback, { min = 1, max = Infinity } = {}) => {
  const trimmed = trimOrNull(rawValue);
  if (trimmed === null) return { value: fallback, valid: true };
  if (!/^\d+$/.test(trimmed)) return { value: fallback, valid: false };
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    return { value: fallback, valid: false };
  }
  return { value: parsed, valid: true };
};

export const SMS_OTP_MINUTE_MS = MINUTE_MS;
export const SMS_OTP_HOUR_MS = HOUR_MS;
export const SMS_OTP_IN_FLIGHT_MS = 15 * 1000;

/**
 * Read APITxT / SMS OTP settings on each call so tests can override process.env.
 * Academy email OTP continues to read OTP_EXPIRY_MINUTES and OTP_RESEND_COOLDOWN_SECONDS.
 */
export const getSmsOtpConfig = () => {
  const expiryCheck = validatePositiveIntEnv(process.env.SMS_OTP_EXPIRY_MINUTES, 5);
  const cooldownCheck = validatePositiveIntEnv(process.env.SMS_OTP_RESEND_COOLDOWN_SECONDS, 30);
  const otpLengthCheck = validatePositiveIntEnv(process.env.OTP_LENGTH, 6, { min: 4, max: 8 });
  const maxResendsCheck = validatePositiveIntEnv(process.env.OTP_MAX_RESENDS, 3);
  const maxVerifyCheck = validatePositiveIntEnv(process.env.SMS_OTP_MAX_VERIFY_ATTEMPTS, 5);
  const maxHourCheck = validatePositiveIntEnv(process.env.OTP_MAX_SENDS_PER_PHONE_PER_HOUR, 3);
  const maxMinuteCheck = validatePositiveIntEnv(process.env.OTP_MAX_SENDS_PER_PHONE_PER_MINUTE, 3);

  const policyInvalid = [
    expiryCheck,
    cooldownCheck,
    otpLengthCheck,
    maxResendsCheck,
    maxVerifyCheck,
    maxHourCheck,
    maxMinuteCheck,
  ].some((check) => !check.valid);

  const rawTemplate = trimOrNull(process.env.APITXT_TEMPLATE_ID);
  let apitxtTemplateId = null;
  let apitxtTemplateError = null;
  if (rawTemplate !== null) {
    if (!/^[1-9]\d*$/.test(rawTemplate)) {
      apitxtTemplateError = "APITXT_TEMPLATE_ID must be a positive integer";
    } else {
      apitxtTemplateId = Number(rawTemplate);
    }
  }

  return {
    expiryMinutes: expiryCheck.value,
    expiryMs: expiryCheck.value * MINUTE_MS,
    resendCooldownSeconds: cooldownCheck.value,
    resendCooldownMs: cooldownCheck.value * 1000,
    maxResends: maxResendsCheck.value,
    maxVerifyAttempts: maxVerifyCheck.value,
    otpLength: otpLengthCheck.value,
    maxSendsPerPhonePerHour: maxHourCheck.value,
    maxSendsPerPhonePerMinute: maxMinuteCheck.value,
    policyError: policyInvalid ? "Invalid SMS OTP policy configuration" : null,
    hashPepper: trimOrNull(process.env.OTP_HASH_PEPPER),
    apitxtAuthKey: trimOrNull(process.env.APITXT_AUTH_KEY),
    apitxtTemplateId,
    apitxtTemplateError,
    apitxtChannel: trimOrNull(process.env.APITXT_CHANNEL) || "sms",
    apitxtCountry: trimOrNull(process.env.APITXT_COUNTRY) || "91",
    enableTestOtp:
      process.env.ENABLE_TEST_OTP === "true" ||
      process.env.ENABLE_TEST_OTP === "1",
    testPhone: trimOrNull(process.env.TEST_PHONE_NUMBER),
    testOtpCode: trimOrNull(process.env.TEST_OTP_CODE),
    isProduction: process.env.NODE_ENV === "production",
  };
};

/**
 * Validate runtime SMS OTP configuration with distinct, actionable error codes.
 */
export const assertSmsOtpRuntimeConfig = (
  cfg = getSmsOtpConfig(),
  { requireProvider = true } = {},
) => {
  if (cfg.policyError) {
    throw new AppError(cfg.policyError, 500, "OTP_POLICY_INVALID");
  }
  if (!cfg.hashPepper) {
    throw new AppError(
      "OTP hash pepper is not configured",
      500,
      "OTP_PEPPER_MISSING",
    );
  }
  if (cfg.apitxtTemplateError) {
    throw new AppError(
      cfg.apitxtTemplateError,
      500,
      "APITXT_TEMPLATE_INVALID",
    );
  }
  if (requireProvider && !cfg.apitxtAuthKey) {
    throw new AppError(
      "APITxT authentication key is not configured",
      500,
      "APITXT_AUTH_KEY_MISSING",
    );
  }
};

/**
 * Fail closed before the HTTP server listens in production.
 * No-op in development and test so missing keys do not block local boot.
 */
export const assertSmsOtpProductionConfig = () => {
  if (process.env.NODE_ENV !== "production") return;

  const config = getSmsOtpConfig();
  if (config.policyError) {
    throw new Error(config.policyError);
  }
  if (config.apitxtTemplateError) {
    throw new Error(config.apitxtTemplateError);
  }

  const missing = [];
  if (!config.hashPepper) missing.push("OTP_HASH_PEPPER");
  if (!config.apitxtAuthKey) missing.push("APITXT_AUTH_KEY");

  if (missing.length > 0) {
    throw new Error(
      `SMS OTP configuration incomplete. Missing: ${missing.join(", ")}.`,
    );
  }

  if (config.enableTestOtp) {
    throw new Error("ENABLE_TEST_OTP must not be enabled in production.");
  }
};
