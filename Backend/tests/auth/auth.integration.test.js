import { jest } from '@jest/globals';
import request from 'supertest';
import { OAuth2Client } from 'google-auth-library';
import app from '../../src/app.js';
import { connectTestDB, clearTestDB, closeTestDB } from '../setup/testDatabase.js';

describe('Authentication API Integration Tests (/api/auth)', () => {
  beforeAll(async () => {
    process.env.GOOGLE_CLIENT_ID =
      process.env.GOOGLE_CLIENT_ID || 'test-google-client-id.apps.googleusercontent.com';
    await connectTestDB();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  describe('POST /api/auth/register', () => {
    it('should register a new team successfully', async () => {
      const res = await request(app).post('/api/auth/register').send({
        teamName: 'alpha-team',
        username: 'alice',
        password: 'password123',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.teamName).toBe('alpha-team');
      expect(res.body.message).toBe('Team created successfully');
    });

    it('should reject registration when required fields are missing', async () => {
      const res = await request(app).post('/api/auth/register').send({
        teamName: 'beta-team',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('required');
    });

    it('should reject registration when field lengths are invalid', async () => {
      // teamName < 3 chars
      const resTeam = await request(app).post('/api/auth/register').send({
        teamName: 'ab',
        username: 'alice',
        password: 'password123',
      });
      expect(resTeam.status).toBe(400);
      expect(resTeam.body.message).toContain('Team name must be at least 3 characters');

      // username < 2 chars
      const resUser = await request(app).post('/api/auth/register').send({
        teamName: 'validteam',
        username: 'a',
        password: 'password123',
      });
      expect(resUser.status).toBe(400);
      expect(resUser.body.message).toContain('Username must be at least 2 characters');

      // password < 6 chars
      const resPass = await request(app).post('/api/auth/register').send({
        teamName: 'validteam',
        username: 'alice',
        password: '123',
      });
      expect(resPass.status).toBe(400);
      expect(resPass.body.message).toContain('Password must be at least 6 characters');
    });

    it('should reject duplicate team registration', async () => {
      await request(app).post('/api/auth/register').send({
        teamName: 'unique-team',
        username: 'owner',
        password: 'password123',
      });

      const res = await request(app).post('/api/auth/register').send({
        teamName: 'unique-team',
        username: 'otheruser',
        password: 'password123',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Team name already exists');
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send({
        teamName: 'login-team',
        username: 'john',
        password: 'secretPassword1',
      });
    });

    it('should log in successfully with valid credentials', async () => {
      const res = await request(app).post('/api/auth/login').send({
        teamName: 'login-team',
        username: 'john',
        password: 'secretPassword1',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.token).toBeDefined();
      expect(res.body.user).toMatchObject({
        teamName: 'login-team',
        username: 'john',
        isAdmin: true,
      });
    });

    it('should reject login with incorrect password', async () => {
      const res = await request(app).post('/api/auth/login').send({
        teamName: 'login-team',
        username: 'john',
        password: 'wrongPassword',
      });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Invalid team credentials');
    });

    it('should reject login with missing fields', async () => {
      const res = await request(app).post('/api/auth/login').send({
        teamName: 'login-team',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('required');
    });
  });

  describe('GET /api/auth/verify', () => {
    let validToken;

    beforeEach(async () => {
      await request(app).post('/api/auth/register').send({
        teamName: 'verify-team',
        username: 'verifyme',
        password: 'password123',
      });

      const loginRes = await request(app).post('/api/auth/login').send({
        teamName: 'verify-team',
        username: 'verifyme',
        password: 'password123',
      });

      validToken = loginRes.body.token;
    });

    it('should verify valid JWT and return user info', async () => {
      const res = await request(app)
        .get('/api/auth/verify')
        .set('Authorization', `Bearer ${validToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user).toMatchObject({
        teamName: 'verify-team',
        username: 'verifyme',
        isAdmin: true,
      });
    });

    it('should reject request when token is missing', async () => {
      const res = await request(app).get('/api/auth/verify');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('No token provided');
    });

    it('should reject request when token is invalid', async () => {
      const res = await request(app)
        .get('/api/auth/verify')
        .set('Authorization', 'Bearer invalid.token.value');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Invalid or expired token');
    });
  });

  describe('POST /api/auth/logout', () => {
    let token;

    beforeEach(async () => {
      await request(app).post('/api/auth/register').send({
        teamName: 'logout-team',
        username: 'logoutuser',
        password: 'password123',
      });

      const loginRes = await request(app).post('/api/auth/login').send({
        teamName: 'logout-team',
        username: 'logoutuser',
        password: 'password123',
      });

      token = loginRes.body.token;
    });

    it('should logout an authenticated user successfully', async () => {
      const res = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe('Logged out successfully');
    });
  });

  describe('Team Resource Access Control', () => {
    let teamAToken;
    let teamBToken;

    beforeEach(async () => {
      // Register Team A
      await request(app).post('/api/auth/register').send({
        teamName: 'team-a',
        username: 'usera',
        password: 'password123',
      });
      const loginA = await request(app).post('/api/auth/login').send({
        teamName: 'team-a',
        username: 'usera',
        password: 'password123',
      });
      teamAToken = loginA.body.token;

      // Register Team B
      await request(app).post('/api/auth/register').send({
        teamName: 'team-b',
        username: 'userb',
        password: 'password123',
      });
      const loginB = await request(app).post('/api/auth/login').send({
        teamName: 'team-b',
        username: 'userb',
        password: 'password123',
      });
      teamBToken = loginB.body.token;
    });

    it('should allow team members to get team member list', async () => {
      const res = await request(app)
        .get('/api/auth/team/team-a/members')
        .set('Authorization', `Bearer ${teamAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.teamName).toBe('team-a');
      expect(Array.isArray(res.body.members)).toBe(true);
      expect(res.body.totalMembers).toBe(1);
    });

    it('should forbid unauthorized users from accessing another team member list', async () => {
      const res = await request(app)
        .get('/api/auth/team/team-b/members')
        .set('Authorization', `Bearer ${teamAToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Access denied');
    });

    it('should allow valid activity update for authenticated team member', async () => {
      const res = await request(app)
        .put('/api/auth/team/team-a/member/usera/activity')
        .set('Authorization', `Bearer ${teamAToken}`)
        .send({ isActive: true });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain('Member activity updated');
    });

    it('should forbid activity update across different teams or users', async () => {
      const res = await request(app)
        .put('/api/auth/team/team-b/member/userb/activity')
        .set('Authorization', `Bearer ${teamAToken}`)
        .send({ isActive: true });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Access denied');
    });

    it('should allow team members to get team messages', async () => {
      const res = await request(app)
        .get('/api/auth/team/team-a/messages')
        .set('Authorization', `Bearer ${teamAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.messages)).toBe(true);
    });

    it('should forbid unauthorized team message access', async () => {
      const res = await request(app)
        .get('/api/auth/team/team-b/messages')
        .set('Authorization', `Bearer ${teamAToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Team Admin Registration, Google OAuth & Shareable Invitations', () => {
    it('registers workspace with adminName & adminEmail and logs in by email', async () => {
      const regRes = await request(app).post('/api/auth/register').send({
        teamName: 'admin-ws',
        adminName: 'Alice Admin',
        adminEmail: 'alice.admin@example.com',
        password: 'password123',
      });

      expect(regRes.status).toBe(201);
      expect(regRes.body.adminName).toBe('Alice Admin');
      expect(regRes.body.adminEmail).toBe('alice.admin@example.com');

      const loginRes = await request(app).post('/api/auth/login').send({
        teamName: 'admin-ws',
        email: 'alice.admin@example.com',
        password: 'password123',
      });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.user.isAdmin).toBe(true);
      expect(loginRes.body.user.role).toBe('admin');
      expect(loginRes.body.user.adminName).toBe('Alice Admin');
    });

    it('supports Team Google OAuth registration, login, and collision protection', async () => {
      jest.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({
        getPayload: () => ({
          iss: 'https://accounts.google.com',
          sub: 'team-google-sub-1',
          email: 'tadmin@example.com',
          email_verified: true,
          name: 'Team Google Admin',
        }),
      });

      const regRes = await request(app).post('/api/auth/google').send({
        credential: 'valid-google-token',
        teamName: 'google-ws',
        action: 'register',
      });
      expect(regRes.status).toBe(200);
      expect(regRes.body.token).toBeDefined();
      expect(regRes.body.user.isAdmin).toBe(true);

      const loginRes = await request(app).post('/api/auth/google').send({
        credential: 'valid-google-token',
        teamName: 'google-ws',
        action: 'login',
      });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.user.teamName).toBe('google-ws');

      // Collision with password-based workspace
      await request(app).post('/api/auth/register').send({
        teamName: 'pw-ws',
        adminName: 'PW Admin',
        adminEmail: 'pwadmin@example.com',
        password: 'password123',
      });
      jest.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({
        getPayload: () => ({
          iss: 'accounts.google.com',
          sub: 'team-google-sub-2',
          email: 'pwadmin@example.com',
          email_verified: true,
        }),
      });
      const collisionRes = await request(app).post('/api/auth/google').send({
        credential: 'valid-google-token',
        teamName: 'pw-ws',
        action: 'login',
      });
      expect(collisionRes.status).toBe(409);
    });

    it('creates, previews, accepts (non-admin only), prevents reuse, and revokes invitations', async () => {
      await request(app).post('/api/auth/register').send({
        teamName: 'invite-ws',
        adminName: 'Owner',
        adminEmail: 'owner@example.com',
        password: 'password123',
      });
      const ownerLogin = await request(app).post('/api/auth/login').send({
        teamName: 'invite-ws',
        email: 'owner@example.com',
        password: 'password123',
      });
      const adminToken = ownerLogin.body.token;

      // Attempting to create admin invite must fail
      const adminInviteAttempt = await request(app)
        .post('/api/auth/team/invite-ws/invitations')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: 'admin' });
      expect(adminInviteAttempt.status).toBe(400);

      // Create valid member invitation
      const createRes = await request(app)
        .post('/api/auth/team/invite-ws/invitations')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: 'member' });
      expect(createRes.status).toBe(201);
      expect(createRes.body.inviteToken).toBeDefined();
      expect(createRes.body.inviteUrl).toContain('/invite/');

      const rawToken = createRes.body.inviteToken;

      // Preview
      const previewRes = await request(app).get(`/api/auth/invitations/${rawToken}`);
      expect(previewRes.status).toBe(200);
      expect(previewRes.body.invitation.teamName).toBe('invite-ws');
      expect(previewRes.body.invitation.role).toBe('member');

      // Accept
      const acceptRes = await request(app)
        .post(`/api/auth/invitations/${rawToken}/accept`)
        .send({ name: 'Bob Member', email: 'bob.member@example.com' });
      expect(acceptRes.status).toBe(200);
      expect(acceptRes.body.token).toBeDefined();
      expect(acceptRes.body.user.isAdmin).toBe(false);
      expect(acceptRes.body.user.role).toBe('member');

      // Single-use: second accept must fail
      const reuseRes = await request(app)
        .post(`/api/auth/invitations/${rawToken}/accept`)
        .send({ name: 'Eve', email: 'eve@example.com' });
      expect(reuseRes.status).toBe(400);

      // Create & revoke second invitation
      const createRes2 = await request(app)
        .post('/api/auth/team/invite-ws/invitations')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ inviteeEmail: 'charlie@example.com', role: 'moderator' });
      const invId2 = createRes2.body.invitation._id;
      const rawToken2 = createRes2.body.inviteToken;

      const revokeRes = await request(app)
        .delete(`/api/auth/team/invite-ws/invitations/${invId2}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(revokeRes.status).toBe(200);

      const acceptRevoked = await request(app)
        .post(`/api/auth/invitations/${rawToken2}/accept`)
        .send({ name: 'Charlie', email: 'charlie@example.com' });
      expect(acceptRevoked.status).toBe(400);
    });
  });
});
