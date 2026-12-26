import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../../src/app.js";
import config from "../../src/config/config.js";
import User from "../../src/models/user.js";
import Team from "../../src/models/team.model.js";
import Problem from "../../src/models/problem.js";
import Submission from "../../src/models/submission.js";
import ArenaDailyProblem from "../../src/models/arenaDailyProblem.model.js";

describe("Arena Dashboard Backend APIs (Individual & Team)", () => {
  let mongoServer;
  let userA;
  let tokenA;
  let problem1;
  let problem2;
  let teamDoc;
  let adminTeamToken;
  let memberTeamToken;
  const origJudgeKey = process.env.JUDGE_0_API_KEY;
  const origJudgeHost = process.env.JUDGE_0_HOST_API;
  const origJudgeUrl = process.env.JUDGE0_URL;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    process.env.JUDGE_0_API_KEY = origJudgeKey;
    process.env.JUDGE_0_HOST_API = origJudgeHost;
    if (origJudgeUrl !== undefined) process.env.JUDGE0_URL = origJudgeUrl;
    else delete process.env.JUDGE0_URL;
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    delete process.env.JUDGE_0_API_KEY;
    delete process.env.JUDGE_0_HOST_API;
    delete process.env.JUDGE0_URL;

    await Promise.all([
      User.deleteMany({}),
      Team.deleteMany({}),
      Problem.deleteMany({}),
      Submission.deleteMany({}),
      ArenaDailyProblem.deleteMany({}),
    ]);

    userA = await User.create({
      firstName: "Alice",
      emailId: "alice-arena@example.com",
      emailVerified: true,
      isPasswordless: true,
      status: "active",
    });
    tokenA = jwt.sign({ _id: userA._id }, config.JWT_SECRET, { expiresIn: "1h" });

    problem1 = await Problem.create({
      title: "Two Sum",
      description: "Find two numbers adding to target",
      difficulty: "easy",
      tags: ["array", "hashmap"],
      visibleTestCases: [{ input: "2 7", output: "0 1", explanation: "2+7=9" }],
      hiddenTestCases: [{ input: "3 3", output: "0 1" }],
      startCode: [{ language: "javascript", initialCode: "function solve(){}" }],
      referenceSolution: [
        { language: "javascript", completeCode: "function solve(){}" },
      ],
      problemCreator: userA._id,
    });

    problem2 = await Problem.create({
      title: "Longest Substring",
      description: "Sliding window string",
      difficulty: "medium",
      tags: ["string", "sliding window"],
      visibleTestCases: [{ input: "abc", output: "3", explanation: "abc" }],
      hiddenTestCases: [{ input: "bbbbb", output: "1" }],
      startCode: [{ language: "javascript", initialCode: "function solve(){}" }],
      referenceSolution: [
        { language: "javascript", completeCode: "function solve(){}" },
      ],
      problemCreator: userA._id,
    });

    teamDoc = await Team.create({
      teamName: "arena-team",
      adminName: "lead",
      members: [
        { username: "lead", role: "admin", isAdmin: true, isActive: true },
        { username: "coder", role: "member", isAdmin: false, isActive: true },
      ],
    });

    adminTeamToken = jwt.sign(
      {
        teamName: "arena-team",
        username: "lead",
        isAdmin: true,
        memberId: teamDoc.members[0]._id,
      },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );
    memberTeamToken = jwt.sign(
      {
        teamName: "arena-team",
        username: "coder",
        isAdmin: false,
        memberId: teamDoc.members[1]._id,
      },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );
  });

  test("returns deterministic Asia/Kolkata daily problem and strips hiddenTestCases", async () => {
    const [r1, r2] = await Promise.all([
      request(app).get("/api/arena/daily").set("Authorization", `Bearer ${tokenA}`),
      request(app).get("/api/arena/daily").set("Authorization", `Bearer ${tokenA}`),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r1.body.timezone).toBe("Asia/Kolkata");
    expect(r1.body.problem._id).toBe(r2.body.problem._id);
    expect(r1.body.problem.hiddenTestCases).toBeUndefined();

    const listRes = await request(app)
      .get("/api/arena/problems?difficulty=medium")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.problems.length).toBe(1);
    expect(listRes.body.problems[0].hiddenTestCases).toBeUndefined();
  });

  test("gracefully returns 503 Internal Execution Error when Judge0 is unconfigured", async () => {
    const runRes = await request(app)
      .post(`/api/submission/run/${problem1._id}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "console.log(1)", language: "javascript" });
    expect(runRes.status).toBe(503);

    const subRes = await request(app)
      .post(`/api/submission/submit/${problem1._id}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "console.log(1)", language: "javascript" });
    expect(subRes.status).toBe(503);
    expect(subRes.body.status).toBe("Internal Execution Error");
  });

  test("tracks progress and prevents duplicate solved problem counts", async () => {
    await User.findByIdAndUpdate(userA._id, {
      $addToSet: { problemSolved: problem1._id },
    });
    await User.findByIdAndUpdate(userA._id, {
      $addToSet: { problemSolved: problem1._id },
    });

    await Submission.create([
      {
        userId: userA._id,
        problemId: problem1._id,
        code: "ok",
        language: "javascript",
        status: "Accepted",
      },
      {
        userId: userA._id,
        problemId: problem2._id,
        code: "bad",
        language: "javascript",
        status: "Wrong Answer",
      },
    ]);

    const prog = await request(app)
      .get("/api/arena/progress")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(prog.status).toBe(200);
    expect(prog.body.progress.solvedCount).toBe(1);
    expect(prog.body.progress.attemptedCount).toBe(2);
    expect(prog.body.progress.accuracy).toBe(50);
    expect(prog.body.progress.weakTopics).toContain("string");
  });

  test("Team Arena assignments enforce Admin role and never mutate global daily problem", async () => {
    const dailyBefore = await request(app)
      .get("/api/arena/daily")
      .set("Authorization", `Bearer ${tokenA}`);

    const nonAdmin = await request(app)
      .post("/api/arena/team/assignments")
      .set("Authorization", `Bearer ${memberTeamToken}`)
      .send({ problemId: problem2._id, scope: "team" });
    expect(nonAdmin.status).toBe(403);

    const adminAssign = await request(app)
      .post("/api/arena/team/assignments")
      .set("Authorization", `Bearer ${adminTeamToken}`)
      .send({ problemId: problem2._id, scope: "team" });
    expect(adminAssign.status).toBe(201);

    const memberList = await request(app)
      .get("/api/arena/team/assignments")
      .set("Authorization", `Bearer ${memberTeamToken}`);
    expect(memberList.status).toBe(200);
    expect(memberList.body.assignments.length).toBe(1);
    expect(memberList.body.assignments[0].problem.hiddenTestCases).toBeUndefined();

    const dailyAfter = await request(app)
      .get("/api/arena/daily")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(dailyAfter.body.problem._id).toBe(dailyBefore.body.problem._id);
  });
});
