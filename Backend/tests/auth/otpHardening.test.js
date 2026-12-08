import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../../src/app.js';
import User from '../../src/models/user.js';
import OtpRateLimit from '../../src/modules/identity/models/otpRateLimit.model.js';
import OtpVerification from '../../src/modules/identity/models/otpVerification.model.js';
import { setEmailTransportForTests } from '../../src/services/email.service.js';
import { setSmsTransportForTests } from '../../src/services/sms.service.js';
import { connectTestDB, clearTestDB, closeTestDB } from '../setup/testDatabase.js';

const PROVIDER_ENV_KEYS = [
  'RESEND_API_KEY',
  'RESEND_FROM_EMAIL',
  'EMAIL_USER',
  'EMAIL_PASS',
  'SMTP_USER',
  'SMTP_PASS',
  'SMTP_HOST',
  'SMS_PROVIDER',
  'SMS_WEBHOOK_URL',
  'SMS_WEBHOOK_TOKEN',
];

describe('OTP Rate-Limit, Concurrency & Atomic Attempt Hardening', () => {
  const savedEnv = {};

  beforeAll(async () => {
    for (const key of PROVIDER_ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || 'codex-auth-test-jwt-secret-32chars-min!!';
    await connectTestDB();
  });

  afterEach(async () => {
    setEmailTransportForTests(null);
    setSmsTransportForTests(null);
    jest.restoreAllMocks();
    await clearTestDB();
  });

  afterAll(async () => {
    for (const key of PROVIDER_ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    await closeTestDB();
  });

  it('counts failed deliveries toward 5-per-10m abuse cap while releasing 60s cooldown, across rotating IPs', async () => {
    setEmailTransportForTests(async () => ({
      delivered: false,
      provider: 'resend',
      reason: 'RESEND_TIMEOUT',
    }));

    // 5 failed requests across different X-Forwarded-For IPs all count toward per-identity cap
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app)
        .post('/api/user/requestEmailLoginOTP')
        .set('X-Forwarded-For', `203.0.113.${i + 1}`)
        .send({ email: 'abuse@example.com' });
      expect(res.status).toBe(503);
    }

    const rateDoc = await OtpRateLimit.findOne({ key: 'email:login:abuse@example.com' });
    expect(rateDoc).toBeTruthy();
    expect(rateDoc.attemptCount).toBe(5);
    expect(rateDoc.cooldownUntil).toBeNull();

    // 6th request is rejected with 429 even though all 5 prior deliveries failed
    setEmailTransportForTests(async () => ({
      delivered: true,
      provider: 'resend',
      messageId: 're_should_not_send',
    }));
    const sixth = await request(app)
      .post('/api/user/requestEmailLoginOTP')
      .set('X-Forwarded-For', '203.0.113.99')
      .send({ email: 'abuse@example.com' });
    expect(sixth.status).toBe(429);

    // Different purpose ('verify') has an isolated rate-limit key
    await User.create({
      firstName: 'AbuseUser',
      emailId: 'abuse@example.com',
      password: 'hashedpassword123',
      emailVerified: false,
    });
    const verifyPurposeRes = await request(app)
      .post('/api/user/requestEmailVerificationOTP')
      .send({ email: 'abuse@example.com' });
    expect(verifyPurposeRes.status).toBe(200);
  });

  it('resets abuse limit when 10-minute window expires and fails closed on DB error', async () => {
    setEmailTransportForTests(async () => ({
      delivered: true,
      provider: 'resend',
    }));

    // Seed an expired 10-minute window at max attempts
    await OtpRateLimit.create({
      key: 'email:login:window@example.com',
      windowStart: new Date(Date.now() - 11 * 60 * 1000),
      attemptCount: 5,
      cooldownUntil: null,
      inFlightUntil: null,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });

    const res = await request(app)
      .post('/api/user/requestEmailLoginOTP')
      .send({ email: 'window@example.com' });
    expect(res.status).toBe(200);

    const updated = await OtpRateLimit.findOne({ key: 'email:login:window@example.com' });
    expect(updated.attemptCount).toBe(1);

    // DB failure during reservation fails closed (500, never silently bypasses)
    jest.spyOn(OtpRateLimit, 'findOneAndUpdate').mockRejectedValueOnce(new Error('DB down'));
    const dbFailRes = await request(app)
      .post('/api/user/requestEmailLoginOTP')
      .send({ email: 'dbfail@example.com' });
    expect(dbFailRes.status).toBe(500);
  });

  it('handles 20 simultaneous OTP requests atomically without duplicate sends or exceeding cap', async () => {
    let providerSendCount = 0;
    setEmailTransportForTests(async () => {
      providerSendCount += 1;
      await new Promise((r) => setTimeout(r, 30));
      return { delivered: true, provider: 'resend', messageId: `re_${providerSendCount}` };
    });

    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        request(app)
          .post('/api/user/requestEmailLoginOTP')
          .send({ email: 'burst@example.com' }),
      ),
    );

    const okCount = responses.filter((r) => r.status === 200).length;
    const throttledCount = responses.filter((r) => r.status === 429).length;
    expect(okCount).toBe(1);
    expect(throttledCount).toBe(19);
    expect(providerSendCount).toBe(1);

    // Verify only 1 active usable OTP exists
    const activeOtps = await OtpVerification.countDocuments({
      channel: 'email',
      identifier: 'burst@example.com',
      usedAt: null,
    });
    expect(activeOtps).toBe(1);
  });

  it('enforces atomic OTP attempt increments under 10 concurrent wrong-OTP submissions', async () => {
    let capturedOtp = null;
    setEmailTransportForTests(async ({ otp }) => {
      capturedOtp = otp;
      return { delivered: true, provider: 'resend' };
    });

    await request(app)
      .post('/api/user/requestEmailLoginOTP')
      .send({ email: 'attempts@example.com' });
    expect(capturedOtp).toMatch(/^\d{6}$/);

    // Fire 10 simultaneous wrong-OTP verification requests
    const wrongResponses = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post('/api/user/verifyEmailLoginOTP')
          .send({ email: 'attempts@example.com', otp: '000000' }),
      ),
    );

    expect(wrongResponses.every((r) => r.status === 400 || r.status === 429)).toBe(true);
    const otpDoc = await OtpVerification.findOne({
      channel: 'email',
      identifier: 'attempts@example.com',
    });
    expect(otpDoc.attempts).toBeLessThanOrEqual(5);
    expect(otpDoc.attempts).toBe(5);
    expect(otpDoc.usedAt).not.toBeNull();

    // Even the correct OTP cannot authenticate after 5 failed attempts
    const afterLockout = await request(app)
      .post('/api/user/verifyEmailLoginOTP')
      .send({ email: 'attempts@example.com', otp: capturedOtp });
    expect([400, 429]).toContain(afterLockout.status);
    expect(afterLockout.body.token).toBeUndefined();
  });
});
