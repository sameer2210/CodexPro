import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../../src/app.js';
import aiService from '../../src/services/ai.service.js';
import { connectTestDB, clearTestDB, closeTestDB } from '../setup/testDatabase.js';

describe('Projects API Integration Tests (/api/projects)', () => {
  let teamAToken;
  let teamBToken;

  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  beforeEach(async () => {
    // Register & login Team A
    await request(app).post('/api/auth/register').send({
      teamName: 'team-alpha',
      username: 'alice',
      password: 'password123',
    });
    const loginA = await request(app).post('/api/auth/login').send({
      teamName: 'team-alpha',
      username: 'alice',
      password: 'password123',
    });
    teamAToken = loginA.body.token;

    // Register & login Team B
    await request(app).post('/api/auth/register').send({
      teamName: 'team-beta',
      username: 'bob',
      password: 'password123',
    });
    const loginB = await request(app).post('/api/auth/login').send({
      teamName: 'team-beta',
      username: 'bob',
      password: 'password123',
    });
    teamBToken = loginB.body.token;
  });

  describe('POST /api/projects/create', () => {
    it('should create a project successfully when authenticated', async () => {
      const res = await request(app)
        .post('/api/projects/create')
        .set('Authorization', `Bearer ${teamAToken}`)
        .send({ projectName: 'SuperApp' });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeDefined();
      expect(res.body.data.name).toBe('SuperApp');
      expect(res.body.data.teamName).toBe('team-alpha');
    });

    it('should reject project creation when project name is missing', async () => {
      const res = await request(app)
        .post('/api/projects/create')
        .set('Authorization', `Bearer ${teamAToken}`)
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Project name is required');
    });

    it('should reject unauthenticated request', async () => {
      const res = await request(app)
        .post('/api/projects/create')
        .send({ projectName: 'UnauthorizedApp' });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });

  describe('GET /api/projects/get-all', () => {
    it('should return empty list when team has no projects', async () => {
      const res = await request(app)
        .get('/api/projects/get-all')
        .set('Authorization', `Bearer ${teamAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toEqual([]);
    });

    it('should fetch all projects for the authenticated team and maintain team isolation', async () => {
      // Create project in Team A
      await request(app)
        .post('/api/projects/create')
        .set('Authorization', `Bearer ${teamAToken}`)
        .send({ projectName: 'AlphaProject1' });

      // Create project in Team B
      await request(app)
        .post('/api/projects/create')
        .set('Authorization', `Bearer ${teamBToken}`)
        .send({ projectName: 'BetaProject1' });

      // Team A query
      const resA = await request(app)
        .get('/api/projects/get-all')
        .set('Authorization', `Bearer ${teamAToken}`);

      expect(resA.status).toBe(200);
      expect(resA.body.data.length).toBe(1);
      expect(resA.body.data[0].name).toBe('AlphaProject1');

      // Team B query
      const resB = await request(app)
        .get('/api/projects/get-all')
        .set('Authorization', `Bearer ${teamBToken}`);

      expect(resB.status).toBe(200);
      expect(resB.body.data.length).toBe(1);
      expect(resB.body.data[0].name).toBe('BetaProject1');
    });
  });

  describe('GET /api/projects/:id', () => {
    let projectAId;

    beforeEach(async () => {
      const createRes = await request(app)
        .post('/api/projects/create')
        .set('Authorization', `Bearer ${teamAToken}`)
        .send({ projectName: 'TargetProject' });

      projectAId = createRes.body.data._id;
    });

    it('should retrieve existing project for authorized team', async () => {
      const res = await request(app)
        .get(`/api/projects/${projectAId}`)
        .set('Authorization', `Bearer ${teamAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data._id).toBe(projectAId);
      expect(res.body.data.name).toBe('TargetProject');
    });

    it('should return 404 for nonexistent project ID', async () => {
      const fakeId = '507f1f77bcf86cd799439011';
      const res = await request(app)
        .get(`/api/projects/${fakeId}`)
        .set('Authorization', `Bearer ${teamAToken}`);

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Project not found');
    });

    it('should prevent access to another team project (isolation)', async () => {
      const res = await request(app)
        .get(`/api/projects/${projectAId}`)
        .set('Authorization', `Bearer ${teamBToken}`);

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });

  describe('PUT /api/projects/:id', () => {
    let projectAId;

    beforeEach(async () => {
      const createRes = await request(app)
        .post('/api/projects/create')
        .set('Authorization', `Bearer ${teamAToken}`)
        .send({ projectName: 'CodeProject' });

      projectAId = createRes.body.data._id;
    });

    it('should update project code successfully', async () => {
      const updatedCode = 'console.log("Hello, World!");';
      const res = await request(app)
        .put(`/api/projects/${projectAId}`)
        .set('Authorization', `Bearer ${teamAToken}`)
        .send({ code: updatedCode });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.code).toBe(updatedCode);
    });

    it('should return 404 when updating nonexistent project', async () => {
      const fakeId = '507f1f77bcf86cd799439011';
      const res = await request(app)
        .put(`/api/projects/${fakeId}`)
        .set('Authorization', `Bearer ${teamAToken}`)
        .send({ code: 'let x = 10;' });

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it('should forbid updating another team project', async () => {
      const res = await request(app)
        .put(`/api/projects/${projectAId}`)
        .set('Authorization', `Bearer ${teamBToken}`)
        .send({ code: 'malicious change' });

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });

  describe('POST /api/projects/:id/review (AI Review)', () => {
    let projectAId;

    beforeEach(async () => {
      const createRes = await request(app)
        .post('/api/projects/create')
        .set('Authorization', `Bearer ${teamAToken}`)
        .send({ projectName: 'AIReviewProject' });

      projectAId = createRes.body.data._id;

      // Update project with code to review
      await request(app)
        .put(`/api/projects/${projectAId}`)
        .set('Authorization', `Bearer ${teamAToken}`)
        .send({ code: 'function add(a, b) { return a + b; }' });
    });

    it('should successfully complete AI review using mocked Gemini service', async () => {
      const mockReviewText = '## 1️⃣ Code Behavior\nFunction performs addition cleanly.';
      jest.spyOn(aiService, 'reviewCode').mockResolvedValue(mockReviewText);

      const res = await request(app)
        .post(`/api/projects/${projectAId}/review`)
        .set('Authorization', `Bearer ${teamAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe('Review completed');
      expect(res.body.data.review).toBe(mockReviewText);
    });

    it('should handle AI service failure gracefully', async () => {
      jest.spyOn(aiService, 'reviewCode').mockRejectedValue(new Error('AI Service rate limit exceeded'));

      const res = await request(app)
        .post(`/api/projects/${projectAId}/review`)
        .set('Authorization', `Bearer ${teamAToken}`);

      expect(res.status).toBe(500);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('AI Service rate limit exceeded');
    });
  });

  describe('Individual / OTP-Authenticated Project Creation & Ownership Isolation', () => {
    let originalFetch;

    beforeEach(() => {
      originalFetch = global.fetch;
      process.env.APITXT_AUTH_KEY = 'test-apitxt-key';
      process.env.OTP_HASH_PEPPER = 'test-otp-hash-pepper-secret';
      process.env.ENABLE_TEST_OTP = 'false';
    });

    afterEach(() => {
      global.fetch = originalFetch;
    });

    it('allows OTP-authenticated individual user (cookie or Bearer) to create projects and isolates ownership', async () => {
      let otp1 = null;
      let otp2 = null;
      global.fetch = jest.fn().mockImplementation(async (_url, init) => {
        const params = new URLSearchParams(init.body);
        if (params.get('mobile') === '9876541111') otp1 = params.get('otp');
        else otp2 = params.get('otp');
        return {
          ok: true,
          status: 200,
          json: async () => ({ status: 'success', data: { request_id: 'req_proj' } }),
        };
      });

      // User 1 logs in via APITxT Mobile OTP
      await request(app).post('/api/otp/send').send({ phone: '9876541111' });
      const login1 = await request(app)
        .post('/api/user/verifyMobileOTP')
        .send({ phoneNumber: '+919876541111', otp: otp1 });
      expect(login1.status).toBe(200);
      const token1 = login1.body.token;
      const userId1 = login1.body.user._id;
      const tokenCookie1 = (login1.headers['set-cookie'] || [])
        .find((c) => c.startsWith('token='))
        .split(';')[0];

      // Create project using Bearer token (even if client tries to spoof ownerId/teamName)
      const createRes1 = await request(app)
        .post('/api/projects/create')
        .set('Authorization', `Bearer ${token1}`)
        .send({
          projectName: 'IndividualCookieProject',
          ownerId: '507f1f77bcf86cd799439011',
          teamName: 'teama',
        });
      expect(createRes1.status).toBe(201);
      expect(createRes1.body.data.ownerType).toBe('individual');
      expect(createRes1.body.data.ownerId).toBe(userId1);
      expect(createRes1.body.data.teamName).toBeNull();

      // Create project using HttpOnly token cookie only
      const createCookieRes = await request(app)
        .post('/api/projects/create')
        .set('Cookie', tokenCookie1)
        .send({ projectName: 'CookieOnlyProject' });
      expect(createCookieRes.status).toBe(201);

      // User 2 logs in via APITxT Mobile OTP and cannot read User 1's individual project
      await request(app).post('/api/otp/send').send({ phone: '9876542222' });
      const login2 = await request(app)
        .post('/api/user/verifyMobileOTP')
        .send({ phoneNumber: '+919876542222', otp: otp2 });
      const token2 = login2.body.token;

      const list2 = await request(app)
        .get('/api/projects/get-all')
        .set('Authorization', `Bearer ${token2}`);
      expect(list2.status).toBe(200);
      expect(list2.body.data).toHaveLength(0);

      const getOther = await request(app)
        .get(`/api/projects/${createRes1.body.data._id}`)
        .set('Authorization', `Bearer ${token2}`);
      expect(getOther.status).toBe(404);
    });
  });
});
