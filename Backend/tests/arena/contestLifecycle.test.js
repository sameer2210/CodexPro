import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../../src/app.js";
import config from "../../src/config/config.js";
import User from "../../src/models/user.js";
import Team from "../../src/models/team.model.js";
import Problem from "../../src/models/problem.js";
import Contest from "../../src/models/contest.js";
import ContestSubmission from "../../src/models/contestSubmission.js";

describe("Arena Contest Lifecycle, Team Isolation & Leaderboard", () => {
  let mongoServer;
  let userA;
  let tokenA;
  let problemDoc;
  let teamA;
  let teamB;
  let tokenTeamA;
  let tokenTeamB;
  let liveContest;
  let upcomingContest;
  let endedContest;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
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
      Contest.deleteMany({}),
      ContestSubmission.deleteMany({}),
    ]);

    userA = await User.create({
      firstName: "Alice",
      emailId: "alice-contest@example.com",
      emailVerified: true,
      isPasswordless: true,
      status: "active",
    });
    tokenA = jwt.sign({ _id: userA._id }, config.JWT_SECRET, { expiresIn: "1h" });

    problemDoc = await Problem.create({
      title: "Contest Two Sum",
      description: "Find pair",
      difficulty: "easy",
      tags: ["array"],
      visibleTestCases: [{ input: "1 2", output: "3", explanation: "1+2" }],
      hiddenTestCases: [{ input: "4 5", output: "9" }],
      startCode: [{ language: "javascript", initialCode: "function solve(){}" }],
      problemCreator: userA._id,
    });

    const now = Date.now();
    liveContest = await Contest.create({
      name: "Live Weekly",
      description: "Active contest",
      problems: [problemDoc._id],
      startTime: new Date(now - 600_000),
      endTime: new Date(now + 1_800_000),
      createdBy: userA._id,
      isPublic: true,
    });
    upcomingContest = await Contest.create({
      name: "Upcoming Weekly",
      problems: [problemDoc._id],
      startTime: new Date(now + 3_600_000),
      endTime: new Date(now + 7_200_000),
      createdBy: userA._id,
      isPublic: true,
    });
    endedContest = await Contest.create({
      name: "Past Weekly",
      problems: [problemDoc._id],
      startTime: new Date(now - 7_200_000),
      endTime: new Date(now - 3_600_000),
      createdBy: userA._id,
      isPublic: true,
    });

    teamA = await Team.create({
      teamName: "team-alpha",
      members: [{ username: "devA", role: "member", isAdmin: false, isActive: true }],
    });
    teamB = await Team.create({
      teamName: "team-beta",
      members: [{ username: "devB", role: "member", isAdmin: false, isActive: true }],
    });

    tokenTeamA = jwt.sign(
      { teamName: "team-alpha", username: "devA", isAdmin: false, memberId: teamA.members[0]._id },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );
    tokenTeamB = jwt.sign(
      { teamName: "team-beta", username: "devB", isAdmin: false, memberId: teamB.members[0]._id },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );
  });

  test("enforces registration, prevents duplicates, and blocks registration for ended contests", async () => {
    const reg1 = await request(app)
      .post(`/api/contest/${liveContest._id}/register`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(reg1.status).toBe(200);

    const regDup = await request(app)
      .post(`/api/contest/${liveContest._id}/register`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(regDup.status).toBe(200);
    expect(regDup.body.message).toMatch(/already registered/i);

    const regEnded = await request(app)
      .post(`/api/contest/${endedContest._id}/register`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(regEnded.status).toBe(400);
  });

  test("isolates Team participants and hides Team B members from Team A", async () => {
    await request(app)
      .post(`/api/contest/${liveContest._id}/register`)
      .set("Authorization", `Bearer ${tokenTeamA}`);
    await request(app)
      .post(`/api/contest/${liveContest._id}/register`)
      .set("Authorization", `Bearer ${tokenTeamB}`);

    const teamAParts = await request(app)
      .get(`/api/contest/${liveContest._id}/participants`)
      .set("Authorization", `Bearer ${tokenTeamA}`);
    expect(teamAParts.status).toBe(200);
    expect(teamAParts.body.mode).toBe("team");
    expect(teamAParts.body.participants).toHaveLength(1);
    expect(teamAParts.body.participants[0].username).toBe("devA");

    const globalParts = await request(app)
      .get(`/api/contest/${liveContest._id}/participants`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(globalParts.status).toBe(200);
    expect(globalParts.body.mode).toBe("individual");
    expect(globalParts.body.participants.length).toBe(2);
  });

  test("blocks upcoming/ended/unregistered contest submissions and hides hiddenTestCases", async () => {
    // Upcoming contest problems blocked
    const upProbs = await request(app)
      .get(`/api/contest/${upcomingContest._id}/problems`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(upProbs.status).toBe(403);

    // Unregistered submission blocked
    const unregSub = await request(app)
      .post(`/api/contest/${liveContest._id}/problem/${problemDoc._id}/submit`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "console.log(1)", language: "javascript" });
    expect(unregSub.status).toBe(403);

    // Register for upcoming & ended directly to verify deadline checks
    await Contest.updateMany(
      { _id: { $in: [upcomingContest._id, endedContest._id, liveContest._id] } },
      { $addToSet: { participants: userA._id } },
    );

    const upSub = await request(app)
      .post(`/api/contest/${upcomingContest._id}/problem/${problemDoc._id}/submit`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "console.log(1)", language: "javascript" });
    expect(upSub.status).toBe(403);

    const endSub = await request(app)
      .post(`/api/contest/${endedContest._id}/problem/${problemDoc._id}/submit`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "console.log(1)", language: "javascript" });
    expect(endSub.status).toBe(403);

    // Live contest problems strip hiddenTestCases
    const liveProbs = await request(app)
      .get(`/api/contest/${liveContest._id}/problems`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(liveProbs.status).toBe(200);
    expect(liveProbs.body.problems[0].hiddenTestCases).toBeUndefined();

    // Live submission without Judge0 returns 503 cleanly
    const liveSub = await request(app)
      .post(`/api/contest/${liveContest._id}/problem/${problemDoc._id}/submit`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "console.log(1)", language: "javascript" });
    expect(liveSub.status).toBe(503);
  });

  test("computes deterministic leaderboard and scopes Team leaderboard", async () => {
    await request(app)
      .post(`/api/contest/${liveContest._id}/register`)
      .set("Authorization", `Bearer ${tokenTeamA}`);
    await request(app)
      .post(`/api/contest/${liveContest._id}/register`)
      .set("Authorization", `Bearer ${tokenTeamB}`);

    const devAUser = await User.findOne({ emailId: "deva.team-alpha@team.codex.internal" });
    const devBUser = await User.findOne({ emailId: "devb.team-beta@team.codex.internal" });

    await ContestSubmission.create([
      {
        userId: devAUser._id,
        contestId: liveContest._id,
        problemId: problemDoc._id,
        code: "ok",
        language: "javascript",
        status: "Accepted",
        score: 10,
        runtime: 0.02,
      },
      {
        userId: devBUser._id,
        contestId: liveContest._id,
        problemId: problemDoc._id,
        code: "ok",
        language: "javascript",
        status: "Accepted",
        score: 10,
        runtime: 0.01,
      },
    ]);

    const lbTeamA = await request(app)
      .get(`/api/contest/${liveContest._id}/leaderboard`)
      .set("Authorization", `Bearer ${tokenTeamA}`);
    expect(lbTeamA.status).toBe(200);
    expect(lbTeamA.body.mode).toBe("team");
    expect(lbTeamA.body.leaderboard.rankings).toHaveLength(1);
    expect(String(lbTeamA.body.leaderboard.rankings[0].userId._id)).toBe(String(devAUser._id));
  });
});
