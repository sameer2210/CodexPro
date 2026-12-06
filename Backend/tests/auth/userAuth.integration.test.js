import { jest } from '@jest/globals';
import request from 'supertest';
import { OAuth2Client } from 'google-auth-library';
import app from '../../src/app.js';
import User from '../../src/models/user.js';
import RevokedToken from '../../src/modules/identity/models/revokedToken.model.js';
import EmailVerification from '../../src/modules/identity/models/emailVerification.model.js';
import OtpVerification from '../../src/modules/identity/models/otpVerification.model.js';
import { hashVerificationOTP } from '../../src/controllers/userVerification.js';
import { setEmailTransportForTests } from '../../src/services/email.service.js';
import { setSmsTransportForTests } from '../../src/services/sms.service.js';
import { connectTestDB, clearTestDB, closeTestDB } from '../setup/testDatabase.js';

describe('User Auth, Email Verification, Stats & Google OAuth Integration Tests', () => {
  beforeAll(async () => {
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || 'codex-auth-test-jwt-secret-32chars-min!!';
    process.env.GOOGLE_CLIENT_ID =
      process.env.GOOGLE_CLIENT_ID || 'test-google-client-id.apps.googleusercontent.com';
    await connectTestDB();
  });

  afterEach(async () => {
    setEmailTransportForTests(null);
    setSmsTransportForTests(null);
    jest.restoreAllMocks();
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  describe('Registration, OTP Verification, Resend & Login Lifecycle', () => {
    it('registers unverified user with hashed OTP, blocks unverified login, verifies OTP, and allows login', async () => {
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

      // Resend OTP returns 503 when SMTP is not configured, while still invalidating old OTP and persisting new hashed OTP
      const resendRes = await request(app)
        .post('/api/user/requestEmailVerificationOTP')
        .send({ email: 'bob@example.com' });
      expect(resendRes.status).toBe(503);
      expect(resendRes.body.emailDelivered).toBe(false);
      expect([
        'EMAIL_PROVIDER_NOT_CONFIGURED',
        'SMTP_NOT_CONFIGURED',
        'SMTP_DELIVERY_FAILED',
      ]).toContain(resendRes.body.code);

      const records = await EmailVerification.find({ email: 'bob@example.com' }).sort({
        createdAt: 1,
      });
      expect(records.length).toBe(2);
      expect(records[0].usedAt).not.toBeNull();
      expect(records[1].usedAt).toBeNull();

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
});
