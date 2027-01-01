import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import {
  INITIAL_DSA_PROBLEMS,
  seedDsaProblems,
} from "../scripts/seed-dsa-problems.js";
import app from "../src/app.js";
import config from "../src/config/config.js";
import ArenaDailyProblem from "../src/models/arenaDailyProblem.model.js";
import Problem from "../src/models/problem.js";
import User from "../src/models/user.js";
import {
  getDailyProblem,
  getKolkataDateKey,
} from "../src/services/arena.service.js";
import { initializePlatformProblems } from "../src/services/problemInitialization.service.js";

describe("DSA Seed, Startup Initialization & Problem of the Day", () => {
  let mongoServer;
  let testUser;
  let authToken;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    testUser = await User.create({
      firstName: "Test",
      emailId: "potd-test@example.com",
      password: "HashedTestPassword123!",
      role: "user",
      emailVerified: true,
    });
    authToken = jwt.sign(
      { _id: testUser._id, emailId: testUser.emailId, role: "user" },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await Problem.deleteMany({});
    await ArenaDailyProblem.deleteMany({});
  });

  it("seeds 5 initial DSA problems idempotently without duplicating or overwriting customized records", async () => {
    const first = await seedDsaProblems();
    expect(first.totalSeeded).toBe(5);
    expect(first.totalSkipped).toBe(0);
    expect(await Problem.countDocuments({})).toBe(5);

    await Problem.updateOne(
      { title: "Two Sum" },
      { $set: { description: "Custom description preserved" } },
    );

    const second = await seedDsaProblems();
    expect(second.totalSeeded).toBe(0);
    expect(second.totalSkipped).toBe(5);
    expect(await Problem.countDocuments({})).toBe(5);

    const customized = await Problem.findOne({ title: "Two Sum" }).lean();
    expect(customized.description).toBe("Custom description preserved");
    expect(INITIAL_DSA_PROBLEMS).toHaveLength(5);
  });

  it("initializePlatformProblems runs idempotently under concurrent calls, initializes POTD, and exposes problems via Problems & Arena APIs", async () => {
    const [init1, init2] = await Promise.all([
      initializePlatformProblems(),
      initializePlatformProblems(),
    ]);

    expect(init1.totalProblems).toBe(5);
    expect(init2.totalProblems).toBe(5);
    expect(await Problem.countDocuments({})).toBe(5);
    expect(init1.dailyProblemTitle).toBe(init2.dailyProblemTitle);

    // Verify Problems listing endpoint
    const problemsRes = await request(app)
      .get("/api/problem/getAllProblems")
      .set("Authorization", `Bearer ${authToken}`);
    expect(problemsRes.status).toBe(200);
    expect(problemsRes.body).toHaveLength(5);
    expect(problemsRes.body.map((p) => p.title)).toEqual(
      expect.arrayContaining([
        "Two Sum",
        "Valid Parentheses",
        "Binary Search",
        "Reverse Linked List",
        "Maximum Subarray",
      ]),
    );

    // Verify Arena problems listing endpoint (no hiddenTestCases leaked)
    const arenaRes = await request(app)
      .get("/api/arena/problems")
      .set("Authorization", `Bearer ${authToken}`);
    expect(arenaRes.status).toBe(200);
    expect(arenaRes.body.problems).toHaveLength(5);
    for (const p of arenaRes.body.problems) {
      expect(p.hiddenTestCases).toBeUndefined();
      expect(p.referenceSolution).toBeUndefined();
    }

    // Verify Arena daily POTD endpoint
    const dailyRes = await request(app)
      .get("/api/arena/daily")
      .set("Authorization", `Bearer ${authToken}`);
    expect(dailyRes.status).toBe(200);
    expect(dailyRes.body.problem).toBeTruthy();
    expect(dailyRes.body.problem.hiddenTestCases).toBeUndefined();
    expect(dailyRes.body.problem.referenceSolution).toBeUndefined();
  });

  it("throws a stage-tagged error if initialization is invoked without an active MongoDB connection", async () => {
    await mongoose.disconnect();
    try {
      await expect(initializePlatformProblems()).rejects.toThrow(
        /stage \[connection_check\]/i,
      );
    } finally {
      await mongoose.connect(mongoServer.getUri());
    }
  });

  it("returns controlled empty state when database has no eligible problems", async () => {
    const res = await getDailyProblem(testUser._id, new Date("2027-01-01T10:00:00Z"));
    expect(res.problem).toBeNull();
    expect(res.dateKey).toBe(getKolkataDateKey(new Date("2027-01-01T10:00:00Z")));
  });

  it("assigns and persists Problem of the Day safely under concurrent requests and avoids consecutive-day repeats", async () => {
    await seedDsaProblems();

    const today = new Date("2027-01-05T10:00:00Z");
    const tomorrow = new Date("2027-01-06T10:00:00Z");

    const [r1, r2, r3] = await Promise.all([
      getDailyProblem(testUser._id, today),
      getDailyProblem(testUser._id, today),
      getDailyProblem(testUser._id, today),
    ]);

    expect(r1.problem).toBeTruthy();
    expect(String(r1.problem._id)).toBe(String(r2.problem._id));
    expect(String(r1.problem._id)).toBe(String(r3.problem._id));
    expect(r1.problem.hiddenTestCases).toBeUndefined();

    const nextDay = await getDailyProblem(testUser._id, tomorrow);
    expect(nextDay.problem).toBeTruthy();
    expect(String(nextDay.problem._id)).not.toBe(String(r1.problem._id));
  });
});
