import { AppError, ValidationError } from "../../common/errors/AppError.js";
import {
  assertSmsOtpRuntimeConfig,
  getSmsOtpConfig,
  SMS_OTP_HOUR_MS,
  SMS_OTP_IN_FLIGHT_MS,
  SMS_OTP_MINUTE_MS,
} from "../../config/smsOtpConfig.js";
import SmsOtp from "../../models/smsOtp.model.js";
import SmsOtpSendQuota from "../../models/smsOtpSendQuota.model.js";
import {
  generateNumericOtp,
  getConfiguredTestOtp,
  hashOtp,
  normalizeIndianPhone,
  sendOtpViaApitxt,
  verifyOtpHash,
} from "./apitxtOtp.service.js";

const ensureQuotaRecord = async (phone, now) => {
  try {
    await SmsOtpSendQuota.updateOne(
      { phone },
      {
        $setOnInsert: {
          phone,
          minuteWindowStart: now,
          minuteCount: 0,
          hourWindowStart: now,
          hourCount: 0,
          cooldownUntil: null,
          inFlightUntil: null,
          expiresAt: new Date(now.getTime() + SMS_OTP_HOUR_MS),
        },
      },
      { upsert: true },
    );
  } catch (err) {
    if (err?.code !== 11000) throw err;
  }

  // Roll over expired minute / hour windows atomically before slot reservation
  await SmsOtpSendQuota.updateOne(
    {
      phone,
      minuteWindowStart: { $lte: new Date(now.getTime() - SMS_OTP_MINUTE_MS) },
    },
    { $set: { minuteWindowStart: now, minuteCount: 0 } },
  );

  await SmsOtpSendQuota.updateOne(
    {
      phone,
      hourWindowStart: { $lte: new Date(now.getTime() - SMS_OTP_HOUR_MS) },
    },
    { $set: { hourWindowStart: now, hourCount: 0 } },
  );
};

const buildQuotaError = (doc, now, cfg) => {
  if (doc?.inFlightUntil && doc.inFlightUntil > now) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((doc.inFlightUntil.getTime() - now.getTime()) / 1000),
    );
    const err = new AppError(
      "An OTP request is already in progress. Please wait a moment.",
      429,
      "OTP_IN_PROGRESS",
      { retryAfterSeconds },
    );
    err.retryAfterSeconds = retryAfterSeconds;
    return err;
  }

  if (doc?.cooldownUntil && doc.cooldownUntil > now) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((doc.cooldownUntil.getTime() - now.getTime()) / 1000),
    );
    const err = new AppError(
      `Please wait ${retryAfterSeconds}s before requesting another OTP.`,
      429,
      "OTP_COOLDOWN_ACTIVE",
      { retryAfterSeconds },
    );
    err.retryAfterSeconds = retryAfterSeconds;
    return err;
  }

  if (doc && doc.minuteCount >= cfg.maxSendsPerPhonePerMinute) {
    const resetAt =
      doc.minuteWindowStart.getTime() + SMS_OTP_MINUTE_MS - now.getTime();
    const retryAfterSeconds = Math.max(1, Math.ceil(resetAt / 1000));
    const err = new AppError(
      "Too many OTP requests this minute. Please try again shortly.",
      429,
      "OTP_MINUTE_LIMIT_EXCEEDED",
      { retryAfterSeconds },
    );
    err.retryAfterSeconds = retryAfterSeconds;
    return err;
  }

  if (doc && doc.hourCount >= cfg.maxSendsPerPhonePerHour) {
    const resetAt =
      doc.hourWindowStart.getTime() + SMS_OTP_HOUR_MS - now.getTime();
    const retryAfterSeconds = Math.max(1, Math.ceil(resetAt / 1000));
    const err = new AppError(
      "Hourly OTP request limit reached. Please try again later.",
      429,
      "OTP_HOUR_LIMIT_EXCEEDED",
      { retryAfterSeconds },
    );
    err.retryAfterSeconds = retryAfterSeconds;
    return err;
  }

  const err = new AppError(
    "Too many OTP requests. Please try again later.",
    429,
    "OTP_RATE_LIMITED",
    { retryAfterSeconds: cfg.resendCooldownSeconds },
  );
  err.retryAfterSeconds = cfg.resendCooldownSeconds;
  return err;
};

const reserveSendSlot = async (phone, now, cfg) => {
  await ensureQuotaRecord(phone, now);

  const reserved = await SmsOtpSendQuota.findOneAndUpdate(
    {
      phone,
      minuteCount: { $lt: cfg.maxSendsPerPhonePerMinute },
      hourCount: { $lt: cfg.maxSendsPerPhonePerHour },
      $and: [
        { $or: [{ cooldownUntil: null }, { cooldownUntil: { $lte: now } }] },
        { $or: [{ inFlightUntil: null }, { inFlightUntil: { $lte: now } }] },
      ],
    },
    {
      $inc: { minuteCount: 1, hourCount: 1 },
      $set: {
        cooldownUntil: new Date(now.getTime() + cfg.resendCooldownMs),
        inFlightUntil: new Date(now.getTime() + SMS_OTP_IN_FLIGHT_MS),
        expiresAt: new Date(now.getTime() + SMS_OTP_HOUR_MS),
      },
    },
    { new: true },
  );

  if (!reserved) {
    const current = await SmsOtpSendQuota.findOne({ phone }).lean();
    throw buildQuotaError(current, now, cfg);
  }

  return reserved;
};

const clearInFlightLease = async (phone) => {
  await SmsOtpSendQuota.updateOne({ phone }, { $set: { inFlightUntil: null } });
};

const releaseCooldownOnFailure = async (phone) => {
  await SmsOtpSendQuota.updateOne(
    { phone },
    { $set: { inFlightUntil: null, cooldownUntil: null } },
  );
};

const invalidatePreviousPendingOtps = async (phone, excludeId = null) => {
  const filter = { phone, status: "pending" };
  if (excludeId) {
    filter._id = { $ne: excludeId };
  }
  await SmsOtp.updateMany(filter, { $set: { status: "invalidated" } });
};

const issueOtpAndDeliver = async ({ phone, resendCount, cfg }) => {
  const now = new Date();
  const testOtp = getConfiguredTestOtp(phone);

  if (testOtp) {
    assertSmsOtpRuntimeConfig(cfg, { requireProvider: false });
    const otpHash = hashOtp(testOtp, phone);
    const created = await SmsOtp.create({
      phone,
      otpHash,
      status: "pending",
      resendCount,
      verifyAttempts: 0,
      expiresAt: new Date(now.getTime() + cfg.expiryMs),
      lastSentAt: now,
    });
    await invalidatePreviousPendingOtps(phone, created._id);
    return;
  }

  assertSmsOtpRuntimeConfig(cfg, { requireProvider: true });

  await reserveSendSlot(phone, now, cfg);

  const otp = generateNumericOtp(cfg.otpLength);
  const otpHash = hashOtp(otp, phone);
  const created = await SmsOtp.create({
    phone,
    otpHash,
    status: "pending",
    resendCount,
    verifyAttempts: 0,
    expiresAt: new Date(now.getTime() + cfg.expiryMs),
    lastSentAt: now,
  });

  try {
    const { providerRequestId } = await sendOtpViaApitxt(phone, otp);
    await clearInFlightLease(phone);
    if (providerRequestId) {
      await SmsOtp.updateOne(
        { _id: created._id },
        { $set: { providerRequestId } },
      );
    }
    await invalidatePreviousPendingOtps(phone, created._id);
  } catch (err) {
    await SmsOtp.updateOne(
      { _id: created._id, status: "pending" },
      { $set: { status: "invalidated" } },
    );
    await releaseCooldownOnFailure(phone);
    throw err;
  }
};

export const sendSmsOtp = async (rawPhone) => {
  const phone = normalizeIndianPhone(rawPhone);
  const cfg = getSmsOtpConfig();
  assertSmsOtpRuntimeConfig(cfg, {
    requireProvider: !getConfiguredTestOtp(phone),
  });

  await issueOtpAndDeliver({ phone, resendCount: 0, cfg });
  return { success: true, message: "OTP sent successfully" };
};

export const resendSmsOtp = async (rawPhone) => {
  const phone = normalizeIndianPhone(rawPhone);
  const cfg = getSmsOtpConfig();
  assertSmsOtpRuntimeConfig(cfg, {
    requireProvider: !getConfiguredTestOtp(phone),
  });

  const now = new Date();
  const latestPending = await SmsOtp.findOne({
    phone,
    status: "pending",
    expiresAt: { $gt: now },
  }).sort({ createdAt: -1 });

  if (!latestPending) {
    throw new AppError(
      "No active OTP session found. Please request a new OTP.",
      400,
      "NO_ACTIVE_OTP",
    );
  }

  if (latestPending.resendCount >= cfg.maxResends) {
    throw new AppError(
      "Maximum OTP resend limit reached. Please try again later.",
      429,
      "OTP_MAX_RESENDS_EXCEEDED",
    );
  }

  await issueOtpAndDeliver({
    phone,
    resendCount: latestPending.resendCount + 1,
    cfg,
  });
  return { success: true, message: "OTP resent successfully" };
};

export const verifySmsOtp = async (rawPhone, rawOtp) => {
  const phone = normalizeIndianPhone(rawPhone);
  const cfg = getSmsOtpConfig();

  const otp = typeof rawOtp === "string" || typeof rawOtp === "number"
    ? String(rawOtp).trim()
    : "";
  const exactDigitsRegex = new RegExp(`^\\d{${cfg.otpLength}}$`);
  if (!exactDigitsRegex.test(otp)) {
    throw new ValidationError(`Please enter a valid ${cfg.otpLength}-digit OTP`);
  }

  assertSmsOtpRuntimeConfig(cfg, { requireProvider: false });

  const now = new Date();
  const record = await SmsOtp.findOne({
    phone,
    status: "pending",
  }).sort({ createdAt: -1 });

  if (!record) {
    throw new AppError("Invalid or expired OTP", 400, "INVALID_OR_EXPIRED_OTP");
  }

  if (record.expiresAt <= now) {
    await SmsOtp.updateOne(
      { _id: record._id, status: "pending" },
      { $set: { status: "expired" } },
    );
    throw new AppError("Invalid or expired OTP", 400, "INVALID_OR_EXPIRED_OTP");
  }

  if (record.verifyAttempts >= cfg.maxVerifyAttempts) {
    await SmsOtp.updateOne(
      { _id: record._id, status: "pending" },
      { $set: { status: "invalidated" } },
    );
    throw new AppError("Invalid or expired OTP", 400, "INVALID_OR_EXPIRED_OTP");
  }

  const isMatch = verifyOtpHash(otp, phone, record.otpHash);

  if (isMatch) {
    const consumed = await SmsOtp.findOneAndUpdate(
      {
        _id: record._id,
        status: "pending",
        expiresAt: { $gt: now },
        verifyAttempts: { $lt: cfg.maxVerifyAttempts },
      },
      {
        $set: {
          status: "verified",
          verifiedAt: now,
        },
      },
      { new: true },
    );

    if (!consumed) {
      throw new AppError("Invalid or expired OTP", 400, "INVALID_OR_EXPIRED_OTP");
    }

    return { success: true, message: "OTP verified successfully" };
  }

  const updated = await SmsOtp.findOneAndUpdate(
    {
      _id: record._id,
      status: "pending",
      expiresAt: { $gt: now },
      verifyAttempts: { $lt: cfg.maxVerifyAttempts },
    },
    { $inc: { verifyAttempts: 1 } },
    { new: true },
  );

  if (updated && updated.verifyAttempts >= cfg.maxVerifyAttempts) {
    await SmsOtp.updateOne(
      {
        _id: record._id,
        status: "pending",
        verifyAttempts: { $gte: cfg.maxVerifyAttempts },
      },
      { $set: { status: "invalidated" } },
    );
  }

  throw new AppError("Invalid or expired OTP", 400, "INVALID_OR_EXPIRED_OTP");
};

export default {
  sendSmsOtp,
  resendSmsOtp,
  verifySmsOtp,
};
