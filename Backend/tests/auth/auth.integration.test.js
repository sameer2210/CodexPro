import request from 'supertest';
import app from '../../src/app.js';
import { connectTestDB, clearTestDB, closeTestDB } from '../setup/testDatabase.js';

describe('Authentication API Integration Tests (/api/auth)', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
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
});
