import { jest } from '@jest/globals';
import request from 'supertest';
import { OAuth2Client } from 'google-auth-library';
import app from '../../src/app.js';
import User from '../../src/models/user.js';
import RevokedToken from '../../src/modules/identity/models/revokedToken.model.js';
import EmailVerification from '../../src/modules/identity/models/emailVerification.model.js';
import OtpVerification from '../../src/modules/identity/models/otpVerification.model.js';
import { hashVerificationOTP } from '../../src/controllers/userVerification.js';
import {
  setEmailTransportForTests,
} from '../../src/services/email.service.js';
import {
  setSmsTransportForTests,
  validateSmsWebhookUrl,
} from '../../src/services/sms.service.js';
import { connectTestDB, clearTestDB, closeTestDB } from '../setup/testDatabase.js';

const PROVIDER_ENV_KEYS = [
  'RESEND_API_KEY',
  'RESEND_FROM_EMAIL',
  'EMAIL_USER',
  'EMAIL_PASS',
  'EMAIL_FROM',
  'SMTP_USER',
  'SMTP_PASS',
  'SMTP_HOST',
  'SMTP_FROM',
  'SMS_PROVIDER',
  'SMS_WEBHOOK_URL',
  'SMS_WEBHOOK_TOKEN',
];

describe('User Auth, Email Verification, Stats & Google OAuth Integration Tests', () => {
  const savedEnv = {};

  const clearProviderEnv = () => {
    for (const key of PROVIDER_ENV_KEYS) {
      delete process.env[key];
    }
  };

  beforeAll(async () => {
    for (const key of PROVIDER_ENV_KEYS) {
      savedEnv[key] = process.env[key];
    }
    clearProviderEnv();
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || 'codex-auth-test-jwt-secret-32chars-min!!';
    process.env.GOOGLE_CLIENT_ID =
      process.env.GOOGLE_CLIENT_ID || 'test-google-client-id.apps.googleusercontent.com';
    await connectTestDB();
  });

  afterEach(async () => {
    setEmailTransportForTests(null);
    setSmsTransportForTests(null);
    clearProviderEnv();
    jest.restoreAllMocks();
    await clearTestDB();
  });

  afterAll(async () => {
    for (const key of PROVIDER_ENV_KEYS) {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
    await closeTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  describe('Registration, OTP Verification, Resend & Login Lifecycle', () => {
    it('registers unverified user with hashed OTP, blocks unverified login, verifies OTP, and allows login', async () => {
      setEmailTransportForTests(async () => ({
        delivered: true,
        provider: 'resend',
        messageId: 're_alice_1',
      }));
      const regRes = await request(app).post('/api/user/register').send({
        firstName: 'Alice',
        emailId: 'alice@example.com',
        password: 'password123',
        confirmPassword: 'password123',
      });

      expect(regRes.status).toBe(201);
      expect(regRes.body.success).toBe(true);
      expect(regRes.body.needsVerification).toBe(true);
      expect(regRes.body.token).toBeUndefined();

      const savedUser = await User.findOne({ emailId: 'alice@example.com' });
      expect(savedUser).toBeTruthy();
      expect(savedUser.emailVerified).toBe(false);

      const otpRecord = await EmailVerification.findOne({ email: 'alice@example.com' });
      expect(otpRecord).toBeTruthy();
      expect(otpRecord.otpHash).toHaveLength(64); // SHA-256 hex
      expect(otpRecord.usedAt).toBeNull();

      // Unverified login must be rejected with 403
      const unverifiedLogin = await request(app).post('/api/user/login').send({
        emailId: 'alice@example.com',
        password: 'password123',
      });
      expect(unverifiedLogin.status).toBe(403);
      expect(unverifiedLogin.body.needsVerification).toBe(true);

      // Duplicate registration must be rejected while preserving existing user
      const dupRes = await request(app).post('/api/user/register').send({
        firstName: 'Alice',
        emailId: 'alice@example.com',
        password: 'password123',
        confirmPassword: 'password123',
      });
      expect(dupRes.status).toBe(400);
      expect(dupRes.body.needsVerification).toBe(true);

      // Set a known OTP hash to test verification deterministically without SMTP
      otpRecord.otpHash = hashVerificationOTP('alice@example.com', '654321');
      await otpRecord.save();

      // Wrong OTP increments attempts
      const badOtpRes = await request(app).post('/api/user/verifyEmailOTP').send({
        email: 'alice@example.com',
        otp: '000000',
      });
      expect(badOtpRes.status).toBe(400);
      expect(badOtpRes.body.message).toContain('attempts remaining');

      // Correct OTP verifies email and returns token
      const verifyRes = await request(app).post('/api/user/verifyEmailOTP').send({
        email: 'alice@example.com',
        otp: '654321',
      });
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.success).toBe(true);
      expect(verifyRes.body.token).toBeDefined();
      expect(verifyRes.body.user.emailVerified).toBe(true);

      // Subsequent login succeeds
      const loginRes = await request(app).post('/api/user/login').send({
        emailId: 'alice@example.com',
        password: 'password123',
      });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.token).toBeDefined();
    });

    it('rejects expired OTP, enforces 5-attempt limit, and invalidates prior OTP on resend', async () => {
      await request(app).post('/api/user/register').send({
        firstName: 'Bob',
        emailId: 'bob@example.com',
        password: 'password123',
        confirmPassword: 'password123',
      });

      // Resend OTP returns 503 when email provider is not configured and marks failed record unusable
      const resendRes = await request(app)
        .post('/api/user/requestEmailVerificationOTP')
        .send({ email: 'bob@example.com' });
      expect(resendRes.status).toBe(503);
      expect(resendRes.body.emailDelivered).toBe(false);
      expect(resendRes.body.code).toBe('EMAIL_PROVIDER_NOT_CONFIGURED');

      const failedRecords = await EmailVerification.find({ email: 'bob@example.com' }).sort({
        createdAt: 1,
      });
      expect(failedRecords.length).toBe(2);
      expect(failedRecords[0].usedAt).not.toBeNull();
      expect(failedRecords[1].deliveryFailed).toBe(true);
      expect(failedRecords[1].usedAt).not.toBeNull();

      // Immediate retry succeeds once provider is available (failed delivery did not trigger cooldown)
      setEmailTransportForTests(async () => ({
        delivered: true,
        provider: 'resend',
        messageId: 're_bob_1',
      }));
      const retryRes = await request(app)
        .post('/api/user/requestEmailVerificationOTP')
        .send({ email: 'bob@example.com' });
      expect(retryRes.status).toBe(200);
      expect(retryRes.body.emailDelivered).toBe(true);

      const records = await EmailVerification.find({ email: 'bob@example.com' }).sort({
        createdAt: 1,
      });
      expect(records.length).toBe(3);
      expect(records[2].usedAt).toBeNull();

      // Test 5-attempt lockout on latest record
      for (let i = 0; i < 4; i++) {
        const res = await request(app).post('/api/user/verifyEmailOTP').send({
          email: 'bob@example.com',
          otp: '111111',
        });
        expect(res.status).toBe(400);
      }
      const fifthRes = await request(app).post('/api/user/verifyEmailOTP').send({
        email: 'bob@example.com',
        otp: '111111',
      });
      expect(fifthRes.status).toBe(429);

      // Test expired OTP rejection
      await EmailVerification.create({
        email: 'bob@example.com',
        otpHash: hashVerificationOTP('bob@example.com', '999999'),
        expiresAt: new Date(Date.now() - 1000),
      });
      const expiredRes = await request(app).post('/api/user/verifyEmailOTP').send({
        email: 'bob@example.com',
        otp: '999999',
      });
      expect(expiredRes.status).toBe(400);
      expect(expiredRes.body.message).toContain('expired');
    });
  });

  describe('Stats Endpoints & Token Revocation Without Redis', () => {
    it('serves all 8 stats endpoints with 200 when Redis is offline and rejects revoked token after logout', async () => {
      const user = await User.create({
        firstName: 'StatsUser',
        emailId: 'stats@example.com',
        password: '$2a$10$dummyhashedpasswordplaceholder000000000000000000000',
        emailVerified: true,
      });

      // Real login using bcrypt
      setEmailTransportForTests(async () => ({
        delivered: true,
        provider: 'resend',
        messageId: 're_stats_1',
      }));
      const reg = await request(app).post('/api/user/register').send({
        firstName: 'RealStats',
        emailId: 'realstats@example.com',
        password: 'password123',
        confirmPassword: 'password123',
      });
      expect(reg.status).toBe(201);

      const otpRec = await EmailVerification.findOne({
        email: 'realstats@example.com',
        usedAt: null,
      });
      otpRec.otpHash = hashVerificationOTP('realstats@example.com', '123456');
      await otpRec.save();

      const verifyRes = await request(app).post('/api/user/verifyEmailOTP').send({
        email: 'realstats@example.com',
        otp: '123456',
      });
      const token = verifyRes.body.token;
      expect(token).toBeDefined();

      const endpoints = [
        '/api/user/getProfile',
        '/api/problem/problemsSolvedByUser',
        '/api/problem/getAllProblems',
        '/api/user/streaks',
        '/api/user/badges',
        '/api/user/rank',
        '/api/user/submissions',
        '/api/user/heatmap',
      ];

      for (const endpoint of endpoints) {
        const res = await request(app)
          .get(endpoint)
          .set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(200);
      }

      // Logout revokes token in MongoDB RevokedToken fallback
      const logoutRes = await request(app)
        .post('/api/user/logout')
        .set('Authorization', `Bearer ${token}`);
      expect(logoutRes.status).toBe(200);

      // Revoked token is rejected with 401
      const afterLogout = await request(app)
        .get('/api/user/getProfile')
        .set('Authorization', `Bearer ${token}`);
      expect(afterLogout.status).toBe(401);
      expect(afterLogout.body.message).toBe('Session expired');

      // MongoDB revocation store failure must fail closed (503), not silently authorize
      jest
        .spyOn(RevokedToken, 'exists')
        .mockRejectedValueOnce(new Error('MongoDB timeout'));
      const dbErrorRes = await request(app)
        .get('/api/user/getProfile')
        .set('Authorization', `Bearer ${token}`);
      expect(dbErrorRes.status).toBe(503);
      expect(dbErrorRes.body.message).toBe(
        'Authentication service temporarily unavailable',
      );

      void user;
    });
  });

  describe('Google OAuth (POST /api/user/googleLogin)', () => {
    it('creates a new verified user, logs in existing Google user, rejects unlinked email collision, and rejects invalid token', async () => {
      jest.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({
        getPayload: () => ({
          iss: 'https://accounts.google.com',
          sub: 'google-sub-123',
          email: 'guser@example.com',
          email_verified: true,
          given_name: 'Google',
          family_name: 'Tester',
          picture: 'https://example.com/avatar.png',
        }),
      });

      // New user creation
      const res1 = await request(app)
        .post('/api/user/googleLogin')
        .send({ credential: 'mock-valid-id-token' });
      expect(res1.status).toBe(200);
      expect(res1.body.token).toBeDefined();
      expect(res1.body.user.emailVerified).toBe(true);

      // Existing Google user login
      const res2 = await request(app)
        .post('/api/user/googleLogin')
        .send({ credential: 'mock-valid-id-token' });
      expect(res2.status).toBe(200);
      expect(res2.body.user._id).toBe(res1.body.user._id);

      // Verified email account links safely on verified Google login (no duplicate user)
      const verifiedPwUser = await User.create({
        firstName: 'PasswordUser',
        emailId: 'pwuser@example.com',
        password: 'hashedpassword123',
        emailVerified: true,
      });
      jest.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({
        getPayload: () => ({
          iss: 'accounts.google.com',
          sub: 'google-sub-999',
          email: 'pwuser@example.com',
          email_verified: true,
        }),
      });

      const linkedRes = await request(app)
        .post('/api/user/googleLogin')
        .send({ credential: 'mock-verified-link-token' });
      expect(linkedRes.status).toBe(200);
      expect(linkedRes.body.user._id).toBe(String(verifiedPwUser._id));
      expect(await User.countDocuments({ emailId: 'pwuser@example.com' })).toBe(1);

      // Unverified email account must NOT be silently merged by Google login
      await User.create({
        firstName: 'UnverifiedUser',
        emailId: 'unverified@example.com',
        password: 'hashedpassword123',
        emailVerified: false,
      });
      jest.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({
        getPayload: () => ({
          iss: 'accounts.google.com',
          sub: 'google-sub-888',
          email: 'unverified@example.com',
          email_verified: true,
        }),
      });

      const collisionRes = await request(app)
        .post('/api/user/googleLogin')
        .send({ credential: 'mock-collision-token' });
      expect(collisionRes.status).toBe(409);

      // Invalid Google token
      jest
        .spyOn(OAuth2Client.prototype, 'verifyIdToken')
        .mockRejectedValue(new Error('Wrong recipient'));
      const invalidRes = await request(app)
        .post('/api/user/googleLogin')
        .send({ credential: 'bad-token' });
      expect(invalidRes.status).toBe(401);
    });
  });

  describe('Email + OTP Login (Resend) & Mobile + OTP Login', () => {
    it('authenticates via Email + OTP, prevents OTP reuse, and surfaces delivery failures', async () => {
      // Unconfigured email delivery returns 503 honestly
      const failRes = await request(app)
        .post('/api/user/requestEmailLoginOTP')
        .send({ email: 'otpuser@example.com' });
      expect(failRes.status).toBe(503);
      expect(failRes.body.emailDelivered).toBe(false);

      // Clear rate-limit record for clean test with transport mock
      await OtpVerification.deleteMany({});

      let capturedOtp = null;
      setEmailTransportForTests(async ({ otp }) => {
        capturedOtp = otp;
        return { delivered: true, provider: 'resend', messageId: 're_test_1' };
      });

      const reqRes = await request(app)
        .post('/api/user/requestEmailLoginOTP')
        .send({ email: 'otpuser@example.com' });
      expect(reqRes.status).toBe(200);
      expect(reqRes.body.emailDelivered).toBe(true);
      expect(capturedOtp).toMatch(/^\d{6}$/);

      // OTP is stored hashed, not plaintext
      const otpDoc = await OtpVerification.findOne({
        channel: 'email',
        identifier: 'otpuser@example.com',
      });
      expect(otpDoc).toBeTruthy();
      expect(otpDoc.otpHash).not.toBe(capturedOtp);

      // Verify & sign in
      const verifyRes = await request(app)
        .post('/api/user/verifyEmailLoginOTP')
        .send({ email: 'otpuser@example.com', otp: capturedOtp });
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.token).toBeDefined();
      expect(verifyRes.body.user.emailVerified).toBe(true);

      // Single-use: reusing same OTP fails
      const reuseRes = await request(app)
        .post('/api/user/verifyEmailLoginOTP')
        .send({ email: 'otpuser@example.com', otp: capturedOtp });
      expect(reuseRes.status).toBe(400);
    });

    it('normalizes E.164 mobile numbers, authenticates via Mobile OTP, supports multiple mobile-only users, and links email safely', async () => {
      let capturedSmsOtp = null;
      setSmsTransportForTests(async ({ otp }) => {
        capturedSmsOtp = otp;
        return { delivered: true, provider: 'webhook', messageId: 'sms_1' };
      });

      // Invalid phone rejected
      const badPhoneRes = await request(app)
        .post('/api/user/requestMobileOTP')
        .send({ phoneNumber: '123', countryCode: '+91' });
      expect(badPhoneRes.status).toBe(400);

      // Valid mobile OTP request
      const smsReq1 = await request(app)
        .post('/api/user/requestMobileOTP')
        .send({ phoneNumber: '9876543210', countryCode: '+91' });
      expect(smsReq1.status).toBe(200);
      expect(smsReq1.body.phoneNumber).toBe('+919876543210');
      expect(capturedSmsOtp).toMatch(/^\d{6}$/);

      // Wrong OTP increments attempts
      const wrongRes = await request(app)
        .post('/api/user/verifyMobileOTP')
        .send({ phoneNumber: '+919876543210', otp: '000000' });
      expect(wrongRes.status).toBe(400);

      // Valid OTP creates & signs in mobile user
      const verifyRes1 = await request(app)
        .post('/api/user/verifyMobileOTP')
        .send({ phoneNumber: '+919876543210', otp: capturedSmsOtp });
      expect(verifyRes1.status).toBe(200);
      expect(verifyRes1.body.token).toBeDefined();
      expect(verifyRes1.body.user.phoneNumber).toBe('+919876543210');
      expect(verifyRes1.body.user.phoneVerified).toBe(true);
      const mobileUserToken = verifyRes1.body.token;

      // Second mobile-only user without emailId must NOT collide on partial unique index
      const smsReq2 = await request(app)
        .post('/api/user/requestMobileOTP')
        .send({ phoneNumber: '9123456789', countryCode: '+91' });
      expect(smsReq2.status).toBe(200);
      const verifyRes2 = await request(app)
        .post('/api/user/verifyMobileOTP')
        .send({ phoneNumber: '+919123456789', otp: capturedSmsOtp });
      expect(verifyRes2.status).toBe(200);
      expect(verifyRes2.body.user._id).not.toBe(verifyRes1.body.user._id);

      // Link verified email to first mobile user
      let linkEmailOtp = null;
      setEmailTransportForTests(async ({ otp }) => {
        linkEmailOtp = otp;
        return { delivered: true, provider: 'resend' };
      });
      const linkReq = await request(app)
        .post('/api/user/link/email/request')
        .set('Authorization', `Bearer ${mobileUserToken}`)
        .send({ email: 'linked@example.com' });
      expect(linkReq.status).toBe(200);

      const linkVerify = await request(app)
        .post('/api/user/link/email/verify')
        .set('Authorization', `Bearer ${mobileUserToken}`)
        .send({ email: 'linked@example.com', otp: linkEmailOtp });
      expect(linkVerify.status).toBe(200);
      expect(linkVerify.body.user.emailId).toBe('linked@example.com');
      expect(linkVerify.body.user.emailVerified).toBe(true);
      expect(linkVerify.body.user.phoneNumber).toBe('+919876543210');

      // Second user trying to link the same email gets 409 Conflict
      const conflictLink = await request(app)
        .post('/api/user/link/email/request')
        .set('Authorization', `Bearer ${verifyRes2.body.token}`)
        .send({ email: 'linked@example.com' });
      expect(conflictLink.status).toBe(409);
    });
  });

  describe('Hardening: Cooldown Recovery, Concurrency, E11000, SSRF & Passwordless', () => {
    it('does not block immediate retry after failed Email/Mobile OTP delivery, and enforces 60s cooldown after success', async () => {
      // Failed Email Login OTP (503) does not consume cooldown
      const failEmail = await request(app)
        .post('/api/user/requestEmailLoginOTP')
        .send({ email: 'retry@example.com' });
      expect(failEmail.status).toBe(503);

      setEmailTransportForTests(async () => ({
        delivered: true,
        provider: 'resend',
        messageId: 're_retry_1',
      }));
      const okEmail = await request(app)
        .post('/api/user/requestEmailLoginOTP')
        .send({ email: 'retry@example.com' });
      expect(okEmail.status).toBe(200);

      // Immediate second request after success is blocked by 60s cooldown (429)
      const cooldownEmail = await request(app)
        .post('/api/user/requestEmailLoginOTP')
        .send({ email: 'retry@example.com' });
      expect(cooldownEmail.status).toBe(429);
      expect(cooldownEmail.body.retryAfterSeconds).toBeGreaterThan(0);

      // Failed Mobile OTP (503) does not consume cooldown
      const failMobile = await request(app)
        .post('/api/user/requestMobileOTP')
        .send({ phoneNumber: '9876500001', countryCode: '+91' });
      expect(failMobile.status).toBe(503);

      setSmsTransportForTests(async () => ({
        delivered: true,
        provider: 'webhook',
        messageId: 'sms_retry_1',
      }));
      const okMobile = await request(app)
        .post('/api/user/requestMobileOTP')
        .send({ phoneNumber: '9876500001', countryCode: '+91' });
      expect(okMobile.status).toBe(200);

      const cooldownMobile = await request(app)
        .post('/api/user/requestMobileOTP')
        .send({ phoneNumber: '9876500001', countryCode: '+91' });
      expect(cooldownMobile.status).toBe(429);
    });

    it('rejects OTP purpose mismatch, identity mismatch, and concurrent OTP replay', async () => {
      let loginOtp = null;
      setEmailTransportForTests(async ({ otp }) => {
        loginOtp = otp;
        return { delivered: true, provider: 'resend' };
      });

      await request(app)
        .post('/api/user/requestEmailLoginOTP')
        .send({ email: 'scope@example.com' });

      // Identity mismatch
      const wrongIdentity = await request(app)
        .post('/api/user/verifyEmailLoginOTP')
        .send({ email: 'other@example.com', otp: loginOtp });
      expect(wrongIdentity.status).toBe(400);

      // Purpose mismatch (login OTP cannot verify registration email)
      const wrongPurpose = await request(app)
        .post('/api/user/verifyEmailOTP')
        .send({ email: 'scope@example.com', otp: loginOtp });
      expect(wrongPurpose.status).toBe(400);

      // Concurrent verification: only 1 succeeds atomically
      const [v1, v2] = await Promise.all([
        request(app)
          .post('/api/user/verifyEmailLoginOTP')
          .send({ email: 'scope@example.com', otp: loginOtp }),
        request(app)
          .post('/api/user/verifyEmailLoginOTP')
          .send({ email: 'scope@example.com', otp: loginOtp }),
      ]);
      const statuses = [v1.status, v2.status].sort();
      expect(statuses).toEqual([200, 400]);
    });

    it('handles concurrent duplicate registration and unexpected E11000 collisions with 409 (never 500)', async () => {
      const [r1, r2] = await Promise.all([
        request(app).post('/api/user/register').send({
          firstName: 'RaceUser',
          emailId: 'race@example.com',
          password: 'password123',
          confirmPassword: 'password123',
        }),
        request(app).post('/api/user/register').send({
          firstName: 'RaceUser',
          emailId: 'race@example.com',
          password: 'password123',
          confirmPassword: 'password123',
        }),
      ]);
      const regStatuses = [r1.status, r2.status].sort();
      expect(regStatuses[0]).toBe(201);
      expect([400, 409]).toContain(regStatuses[1]);
      expect(await User.countDocuments({ emailId: 'race@example.com' })).toBe(1);

      // Unexpected E11000 during verifyMobileOTP (e.g. legacy emailId_1 null collision) returns 409, never 500
      let mobileOtp = null;
      setSmsTransportForTests(async ({ otp }) => {
        mobileOtp = otp;
        return { delivered: true, provider: 'webhook' };
      });
      await request(app)
        .post('/api/user/requestMobileOTP')
        .send({ phoneNumber: '9876511111', countryCode: '+91' });

      const e11000 = new Error('E11000 duplicate key error index: emailId_1');
      e11000.code = 11000;
      e11000.keyPattern = { emailId: 1 };
      jest.spyOn(User, 'create').mockRejectedValueOnce(e11000);

      const conflictRes = await request(app)
        .post('/api/user/verifyMobileOTP')
        .send({ phoneNumber: '+919876511111', otp: mobileOtp });
      expect(conflictRes.status).toBe(409);
      expect(conflictRes.body.token).toBeUndefined();
    });

    it('returns accurate 403 message for passwordless Email-OTP accounts on password login and blocks SSRF webhook URLs', async () => {
      let otpCode = null;
      setEmailTransportForTests(async ({ otp }) => {
        otpCode = otp;
        return { delivered: true, provider: 'resend' };
      });
      await request(app)
        .post('/api/user/requestEmailLoginOTP')
        .send({ email: 'nopass@example.com' });
      await request(app)
        .post('/api/user/verifyEmailLoginOTP')
        .send({ email: 'nopass@example.com', otp: otpCode });

      const pwAttempt = await request(app)
        .post('/api/user/login')
        .send({ emailId: 'nopass@example.com', password: 'password123' });
      expect(pwAttempt.status).toBe(403);
      expect(pwAttempt.body.message).toMatch(/passwordless otp/i);
      expect(pwAttempt.body.message).not.toMatch(/uses google sign-in\. please continue/i);

      // SSRF validation on SMS webhook URLs
      expect(validateSmsWebhookUrl('http://169.254.169.254/latest/meta-data').valid).toBe(false);
      expect(validateSmsWebhookUrl('http://127.0.0.1:8080/sms').valid).toBe(false);
      expect(validateSmsWebhookUrl('https://10.0.0.5/sms').valid).toBe(false);
      expect(validateSmsWebhookUrl('https://sms-gateway.example.com/send').valid).toBe(true);
    });
  });
});
