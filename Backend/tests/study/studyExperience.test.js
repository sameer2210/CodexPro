import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../../src/app.js";
import config from "../../src/config/config.js";
import User from "../../src/models/user.js";
import Problem from "../../src/models/problem.js";
import StudyDailyTask from "../../src/models/studyDailyTask.model.js";
import StudyPlan from "../../src/models/studyPlan.model.js";
import SystemDesignModule from "../../src/models/systemDesignModule.model.js";
import SystemDesignProgress from "../../src/models/systemDesignProgress.model.js";

describe("CodeX Study Experience Backend APIs", () => {
  let mongoServer;
  let userA;
  let userB;
  let tokenA;
  let tokenB;
  let sampleProblem;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await StudyDailyTask.init();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Problem.deleteMany({}),
      StudyDailyTask.deleteMany({}),
      StudyPlan.deleteMany({}),
      SystemDesignModule.deleteMany({}),
      SystemDesignProgress.deleteMany({}),
    ]);

    userA = await User.create({
      firstName: "Alice",
      emailId: "alice.study@example.com",
      emailVerified: true,
      isPasswordless: true,
      status: "active",
    });
    userB = await User.create({
      firstName: "Bob",
      emailId: "bob.study@example.com",
      emailVerified: true,
      isPasswordless: true,
      status: "active",
    });

    tokenA = jwt.sign({ _id: userA._id }, config.JWT_SECRET, { expiresIn: "1h" });
    tokenB = jwt.sign({ _id: userB._id }, config.JWT_SECRET, { expiresIn: "1h" });

    sampleProblem = await Problem.create({
      title: "0 and 1 Knapsack",
      description: "Maximize value within weight capacity W.",
      difficulty: "medium",
      tags: ["dynamic programming", "dp"],
      problemCreator: userA._id,
      hints: ["Use 1D DP array iterating weight backwards."],
      constraints: ["1 <= n <= 100", "1 <= W <= 1000"],
      companies: ["Amazon", "Google"],
      visibleTestCases: [{ input: "3 50", output: "220", explanation: "Pick items 2 and 3" }],
      hiddenTestCases: [{ input: "SECRET_HIDDEN_INPUT", output: "SECRET_HIDDEN_OUTPUT" }],
      startCode: [{ language: "javascript", initialCode: "function solve() {}" }],
      referenceSolution: [{ language: "javascript", completeCode: "function solve() { return 0; }" }],
    });
  });

  test("Today Tasks: concurrent requests reserve atomically once, use fallback without AI key, and isolate modes", async () => {
    const [res1, res2] = await Promise.all([
      request(app)
        .get("/api/study/today-tasks?mode=individual")
        .set("Authorization", `Bearer ${tokenA}`),
      request(app)
        .get("/api/study/today-tasks?mode=individual")
        .set("Authorization", `Bearer ${tokenA}`),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    const docs = [res1.body.dailyTask, res2.body.dailyTask];
    expect(
      docs.some(
        (d) =>
          d.tasks.length >= 1 &&
          ["READY", "FALLBACK_READY"].includes(d.status),
      ),
    ).toBe(true);

    const individualRecords = await StudyDailyTask.find({
      ownerId: userA._id,
      mode: "individual",
    });
    expect(individualRecords).toHaveLength(1);

    const teamRes = await request(app)
      .get("/api/study/today-tasks?mode=team")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(teamRes.status).toBe(200);

    const allRecords = await StudyDailyTask.find({ ownerId: userA._id });
    expect(allRecords).toHaveLength(2);
  });

  test("Today Tasks: toggle completion and preserve completed tasks on regenerate", async () => {
    const initial = await request(app)
      .get("/api/study/today-tasks?mode=individual")
      .set("Authorization", `Bearer ${tokenA}`);

    const firstTask = initial.body.dailyTask.tasks[0];
    expect(firstTask).toBeTruthy();

    const toggleRes = await request(app)
      .patch(`/api/study/today-tasks/${firstTask.taskId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ completed: true, mode: "individual" });

    expect(toggleRes.status).toBe(200);
    const updatedTask = toggleRes.body.dailyTask.tasks.find(
      (t) => t.taskId === firstTask.taskId,
    );
    expect(updatedTask.completed).toBe(true);

    const regenRes = await request(app)
      .post("/api/study/today-tasks/regenerate")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ mode: "individual" });

    expect(regenRes.status).toBe(200);
    const preserved = regenRes.body.dailyTask.tasks.find(
      (t) => t.taskId === firstTask.taskId,
    );
    expect(preserved).toBeTruthy();
    expect(preserved.completed).toBe(true);
  });

  test("Planly: creates, lists, updates items, deletes plans, and isolates cross-user access", async () => {
    const createRes = await request(app)
      .post("/api/study/plans")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        title: "30-Day DSA Sprint",
        goal: "Master DP and Graphs",
        items: [
          {
            title: "Solve 0 and 1 Knapsack",
            type: "dsa",
            priority: "high",
          },
        ],
      });

    expect(createRes.status).toBe(201);
    const plan = createRes.body.plan;
    expect(plan.title).toBe("30-Day DSA Sprint");
    expect(plan.items.length).toBeGreaterThanOrEqual(1);

    const listRes = await request(app)
      .get("/api/study/plans")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.plans).toHaveLength(1);

    const itemId = plan.items[0].itemId;
    const crossPatch = await request(app)
      .patch(`/api/study/plans/${plan._id}/items/${itemId}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ completed: true });
    expect(crossPatch.status).toBe(404);

    const patchRes = await request(app)
      .patch(`/api/study/plans/${plan._id}/items/${itemId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ completed: true });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.plan.items[0].completed).toBe(true);

    const delRes = await request(app)
      .delete(`/api/study/plans/${plan._id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(delRes.status).toBe(200);
  });

  test("System Design: seeds modules idempotently, submits quiz, and toggles bookmark", async () => {
    const list1 = await request(app)
      .get("/api/study/system-design")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(list1.status).toBe(200);
    expect(list1.body.modules.length).toBeGreaterThanOrEqual(5);

    const list2 = await request(app)
      .get("/api/study/system-design")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(list2.body.modules.length).toBe(list1.body.modules.length);

    const firstSlug = list1.body.modules[0].slug;
    const detailRes = await request(app)
      .get(`/api/study/system-design/${firstSlug}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.module.slug).toBe(firstSlug);

    const bookmarkRes = await request(app)
      .post(`/api/study/system-design/${firstSlug}/bookmark`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(bookmarkRes.status).toBe(200);
    expect(bookmarkRes.body.progress?.bookmarked).toBe(true);

    const quizCount = detailRes.body.module.quiz?.length || 0;
    if (quizCount > 0) {
      const quizRes = await request(app)
        .post(`/api/study/system-design/${firstSlug}/quiz`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ answers: new Array(quizCount).fill(0) });
      expect(quizRes.status).toBe(200);
      expect(typeof quizRes.body.score).toBe("number");
    }
  });

  test("Problem bookmarks toggle & getProblemById exposes hints/constraints/companies without hiddenTestCases", async () => {
    const bm1 = await request(app)
      .post(`/api/problem/${sampleProblem._id}/bookmark`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(bm1.status).toBe(200);
    expect(bm1.body.bookmarked).toBe(true);

    const listBm = await request(app)
      .get("/api/problem/bookmarks")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(listBm.status).toBe(200);
    expect(listBm.body.bookmarks).toContain(String(sampleProblem._id));

    const detail = await request(app)
      .get(`/api/problem/getProblemById/${sampleProblem._id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(detail.status).toBe(200);
    expect(detail.body.hints).toEqual(["Use 1D DP array iterating weight backwards."]);
    expect(detail.body.constraints).toEqual(["1 <= n <= 100", "1 <= W <= 1000"]);
    expect(detail.body.companies).toEqual(["Amazon", "Google"]);
    expect(detail.body.hiddenTestCases).toBeUndefined();
    expect(JSON.stringify(detail.body)).not.toContain("SECRET_HIDDEN_INPUT");
  });
});
