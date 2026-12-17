import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { jest } from "@jest/globals";
import { MongoMemoryServer } from "mongodb-memory-server";
import axios from "axios";
import app from "../../src/app.js";
import config from "../../src/config/config.js";
import redisWrapper from "../../src/config/redis.js";
import User from "../../src/models/user.js";
import Team from "../../src/models/team.model.js";
import Problem from "../../src/models/problem.js";
import Contest from "../../src/models/contest.js";
import ContestSubmission from "../../src/models/contestSubmission.js";

describe("Arena Security, Lifecycle, Concurrency & Hidden Testcase Isolation", () => {
  let mongoServer;
  let adminUser;
  let adminToken;
  let userA;
  let tokenA;
  let teamA;
  let teamB;
  let tokenTeamA;
  let problemDoc;
  let otherProblemDoc;
  let liveContest;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    jest.restoreAllMocks();
    jest.spyOn(redisWrapper, "exists").mockResolvedValue(0);
    process.env.JUDGE_0_API_KEY = "test-judge0-key";
    process.env.JUDGE_0_HOST_API = "judge0-ce.p.rapidapi.com";

    await Promise.all([
      User.deleteMany({}),
      Team.deleteMany({}),
      Problem.deleteMany({}),
      Contest.deleteMany({}),
      ContestSubmission.deleteMany({}),
    ]);

    adminUser = await User.create({
      firstName: "Admin",
      emailId: "admin-arena@example.com",
      emailVerified: true,
      isPasswordless: true,
      role: "admin",
      status: "active",
    });
    adminToken = jwt.sign(
      { _id: adminUser._id, role: "admin" },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );

    userA = await User.create({
      firstName: "Alice",
      lastName: "Tester",
      emailId: "alice-sec@example.com",
      emailVerified: true,
      isPasswordless: true,
      status: "active",
    });
    tokenA = jwt.sign({ _id: userA._id }, config.JWT_SECRET, { expiresIn: "1h" });

    teamA = await Team.create({
      teamName: "SecTeamA",
      adminName: "bossA",
      adminEmail: "bossa@example.com",
      password: "hashedpassword123",
      members: [
        { username: "alice_a", email: "alice-sec@example.com", role: "member" },
      ],
    });
    teamB = await Team.create({
      teamName: "SecTeamB",
      adminName: "bossB",
      adminEmail: "bossb@example.com",
      password: "hashedpassword123",
      members: [{ username: "bob_b", email: "bob@example.com", role: "member" }],
    });

    tokenTeamA = jwt.sign(
      {
        teamId: teamA._id,
        teamName: teamA.teamName,
        username: "alice_a",
        email: "alice-sec@example.com",
        role: "member",
      },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );

    problemDoc = await Problem.create({
      title: "Secret Test Problem",
      description: "Compute secret",
      difficulty: "easy",
      tags: ["array"],
      visibleTestCases: [{ input: "1", output: "VISIBLE_OK", explanation: "ex" }],
      hiddenTestCases: [{ input: "SECRET_IN_777", output: "SECRET_HIDDEN_OUT_999" }],
      startCode: [{ language: "javascript", initialCode: "function solve(){}" }],
      problemCreator: adminUser._id,
    });

    otherProblemDoc = await Problem.create({
      title: "Unrelated Problem",
      description: "Other",
      difficulty: "medium",
      tags: ["string"],
      visibleTestCases: [{ input: "a", output: "a", explanation: "ex" }],
      hiddenTestCases: [{ input: "b", output: "b" }],
      startCode: [{ language: "javascript", initialCode: "function other(){}" }],
      problemCreator: adminUser._id,
    });

    const now = Date.now();
    liveContest = await Contest.create({
      name: "Hardened Weekly",
      description: "Security test contest",
      problems: [problemDoc._id],
      startTime: new Date(now - 600_000),
      endTime: new Date(now + 1_800_000),
      createdBy: adminUser._id,
      isPublic: true,
      teamRegistrations: [
        {
          teamId: teamB._id,
          memberId: teamB.members[0]._id,
          userId: adminUser._id,
          username: "secret_team_b_member",
        },
      ],
    });
  });

  test("GET /api/contest/overview strips participants, teamRegistrations, and draft contests", async () => {
    await Contest.create({
      name: "Hidden Draft Contest",
      problems: [problemDoc._id],
      startTime: new Date(Date.now() + 60_000),
      endTime: new Date(Date.now() + 600_000),
      createdBy: adminUser._id,
      isPublic: true,
      status: "draft",
    });

    const res = await request(app)
      .get("/api/contest/overview")
      .set("Authorization", `Bearer ${tokenTeamA}`);

    expect(res.status).toBe(200);
    expect(res.body.contests.map((c) => c.name)).not.toContain("Hidden Draft Contest");
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain("secret_team_b_member");
    expect(serialized).not.toContain(String(teamB._id));
    expect(res.body.contests[0].participants).toBeUndefined();
    expect(res.body.contests[0].teamRegistrations).toBeUndefined();
  });

  test("GET /api/contest/:contestId/problems enforces registration and ObjectId validation", async () => {
    const invalidRes = await request(app)
      .get("/api/contest/not-an-object-id/problems")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(invalidRes.status).toBe(400);

    const unregRes = await request(app)
      .get(`/api/contest/${liveContest._id}/problems`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(unregRes.status).toBe(403);
  });

  test("concurrent team registration is atomic and prevents duplicate teamRegistrations", async () => {
    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/contest/${liveContest._id}/register`)
        .set("Authorization", `Bearer ${tokenTeamA}`),
      request(app)
        .post(`/api/contest/${liveContest._id}/register`)
        .set("Authorization", `Bearer ${tokenTeamA}`),
    ]);

    expect([200]).toContain(r1.status);
    expect([200]).toContain(r2.status);

    const updated = await Contest.findById(liveContest._id).lean();
    const teamARegs = updated.teamRegistrations.filter(
      (tr) => String(tr.teamId) === String(teamA._id),
    );
    expect(teamARegs.length).toBe(1);
  });

  test("pause, resume, and cancel lifecycle transitions enforce run/submit restrictions", async () => {
    await request(app)
      .post(`/api/contest/${liveContest._id}/register`)
      .set("Authorization", `Bearer ${tokenA}`);

    const pauseRes = await request(app)
      .post(`/api/contest/${liveContest._id}/pause`)
      .set("Cookie", [`token=${adminToken}`]);
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.status).toBe("paused");

    const pausedRun = await request(app)
      .post(`/api/contest/${liveContest._id}/problem/${problemDoc._id}/run`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "console.log(1)", language: "javascript" });
    expect(pausedRun.status).toBe(403);

    const resumeRes = await request(app)
      .post(`/api/contest/${liveContest._id}/resume`)
      .set("Cookie", [`token=${adminToken}`]);
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.status).toBe("live");

    const cancelRes = await request(app)
      .post(`/api/contest/${liveContest._id}/cancel`)
      .set("Cookie", [`token=${adminToken}`]);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.status).toBe("cancelled");

    const cancelledSubmit = await request(app)
      .post(`/api/contest/${liveContest._id}/problem/${problemDoc._id}/submit`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "console.log(1)", language: "javascript" });
    expect(cancelledSubmit.status).toBe(410);
  });

  test("submitContestCode never leaks hidden testcase output on Wrong Answer and handles Judge0 failure without stuck Processing", async () => {
    await request(app)
      .post(`/api/contest/${liveContest._id}/register`)
      .set("Authorization", `Bearer ${tokenA}`);

    // 1. Mock Judge0 returning wrong stdout on hidden test
    const reqSpy = jest.spyOn(axios, "request").mockImplementation((opts) => {
      if (opts.method === "POST") {
        return Promise.resolve({ data: [{ token: "tok-1" }] });
      }
      return Promise.resolve({
        data: {
          submissions: [
            {
              token: "tok-1",
              status_id: 3,
              status: { id: 3, description: "Accepted" },
              stdout: "WRONG_STDOUT_123",
              time: "0.01",
              memory: 1024,
            },
          ],
        },
      });
    });

    const wrongRes = await request(app)
      .post(`/api/contest/${liveContest._id}/problem/${problemDoc._id}/submit`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "console.log('WRONG_STDOUT_123')", language: "javascript" });

    expect(wrongRes.status).toBe(200);
    expect(wrongRes.body.submission.status).toBe("Wrong Answer");
    const serializedWrong = JSON.stringify(wrongRes.body);
    expect(serializedWrong).not.toContain("SECRET_HIDDEN_OUT_999");
    expect(serializedWrong).not.toContain("WRONG_STDOUT_123");
    expect(serializedWrong).not.toContain("SECRET_IN_777");

    // 2. Mock Judge0 batch failure -> must update submission to Error (not Processing) and return 503
    reqSpy.mockRejectedValueOnce(new Error("Judge0 timeout"));
    const failRes = await request(app)
      .post(`/api/contest/${liveContest._id}/problem/${problemDoc._id}/submit`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "console.log(1)", language: "javascript" });

    expect(failRes.status).toBe(503);
    const stuckProcessing = await ContestSubmission.find({
      contestId: liveContest._id,
      status: "Processing",
    });
    expect(stuckProcessing.length).toBe(0);
  });

  test("leaderboard omits participant emails and submissions endpoint validates contest-problem membership", async () => {
    await ContestSubmission.create({
      userId: userA._id,
      contestId: liveContest._id,
      problemId: problemDoc._id,
      code: "console.log(1)",
      language: "javascript",
      status: "Accepted",
      score: 10,
      runtime: 0.02,
      testCasesPassed: 1,
      totalTestCases: 1,
    });

    const lbRes = await request(app)
      .get(`/api/contest/${liveContest._id}/leaderboard`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(lbRes.status).toBe(200);
    expect(JSON.stringify(lbRes.body)).not.toContain("alice-sec@example.com");

    const invalidSub = await request(app)
      .get(`/api/contest/${liveContest._id}/problem/${otherProblemDoc._id}/submissions`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(invalidSub.status).toBe(404);
  });

  test("private contests are blocked on participants, leaderboard, getContestById, and draft contests are excluded from getAllContests", async () => {
    const privateContest = await Contest.create({
      name: "Private Vault",
      problems: [problemDoc._id],
      startTime: new Date(Date.now() - 60_000),
      endTime: new Date(Date.now() + 600_000),
      createdBy: adminUser._id,
      isPublic: false,
    });
    await Contest.create({
      name: "Draft Only",
      problems: [problemDoc._id],
      startTime: new Date(Date.now() + 60_000),
      endTime: new Date(Date.now() + 600_000),
      createdBy: adminUser._id,
      isPublic: true,
      status: "draft",
    });

    const pRes = await request(app)
      .get(`/api/contest/${privateContest._id}/participants`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(pRes.status).toBe(403);

    const lbRes = await request(app)
      .get(`/api/contest/${privateContest._id}/leaderboard`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(lbRes.status).toBe(403);

    const byIdRes = await request(app)
      .get(`/api/contest/${privateContest._id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(byIdRes.status).toBe(403);

    const allRes = await request(app).get("/api/contest/");
    expect(allRes.status).toBe(200);
    expect(allRes.body.map((c) => c.name)).not.toContain("Draft Only");
    expect(allRes.body.map((c) => c.name)).not.toContain("Private Vault");
  });

  test("duplicate Accepted submissions do not inflate leaderboard score", async () => {
    await ContestSubmission.create([
      {
        userId: userA._id,
        contestId: liveContest._id,
        problemId: problemDoc._id,
        code: "console.log(1)",
        language: "javascript",
        status: "Accepted",
        score: 10,
        runtime: 0.05,
        testCasesPassed: 1,
        totalTestCases: 1,
      },
      {
        userId: userA._id,
        contestId: liveContest._id,
        problemId: problemDoc._id,
        code: "console.log(1)",
        language: "javascript",
        status: "Accepted",
        score: 10,
        runtime: 0.01,
        testCasesPassed: 1,
        totalTestCases: 1,
      },
    ]);

    const lbRes = await request(app)
      .get(`/api/contest/${liveContest._id}/leaderboard`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard.rankings).toHaveLength(1);
    expect(lbRes.body.leaderboard.rankings[0].score).toBe(10);
    expect(lbRes.body.leaderboard.rankings[0].problemsSolved).toBe(1);
  });
});
