import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../../src/app.js";
import config from "../../src/config/config.js";
import User from "../../src/models/user.js";
import Team from "../../src/models/team.model.js";
import StudyFolder from "../../src/models/studyFolder.model.js";
import StudyFile from "../../src/models/studyFile.model.js";

describe("Study Dashboard Backend APIs (Individual & Team)", () => {
  let mongoServer;
  let userA;
  let userB;
  let tokenA;
  let tokenB;
  let teamDoc;
  let adminMember;
  let regularMember;
  let adminTeamToken;
  let memberTeamToken;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Team.deleteMany({}),
      StudyFolder.deleteMany({}),
      StudyFile.deleteMany({}),
    ]);

    userA = await User.create({
      firstName: "Alice",
      emailId: "alice@example.com",
      emailVerified: true,
      isPasswordless: true,
      status: "active",
    });
    userB = await User.create({
      firstName: "Bob",
      emailId: "bob@example.com",
      emailVerified: true,
      isPasswordless: true,
      status: "active",
    });

    tokenA = jwt.sign({ _id: userA._id }, config.JWT_SECRET, { expiresIn: "1h" });
    tokenB = jwt.sign({ _id: userB._id }, config.JWT_SECRET, { expiresIn: "1h" });

    teamDoc = await Team.create({
      teamName: "alpha-team",
      adminName: "lead",
      members: [
        { username: "lead", role: "admin", isAdmin: true, isActive: true },
        { username: "dev1", role: "member", isAdmin: false, isActive: true },
      ],
    });
    adminMember = teamDoc.members[0];
    regularMember = teamDoc.members[1];

    adminTeamToken = jwt.sign(
      {
        teamName: "alpha-team",
        username: "lead",
        isAdmin: true,
        memberId: adminMember._id,
      },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );
    memberTeamToken = jwt.sign(
      {
        teamName: "alpha-team",
        username: "dev1",
        isAdmin: false,
        memberId: regularMember._id,
      },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );
  });

  test("rejects unauthenticated access to /api/study/categories", async () => {
    const res = await request(app).get("/api/study/categories");
    expect(res.status).toBe(401);
  });

  test("creates folders & files, prevents duplicates, circular hierarchy, and cross-user access", async () => {
    const f1 = await request(app)
      .post("/api/study/folders")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ category: "dsa", topicKey: "arrays", name: "Sliding Window" });
    expect(f1.status).toBe(201);

    const dupFolder = await request(app)
      .post("/api/study/folders")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ category: "dsa", topicKey: "arrays", name: "sliding window" });
    expect(dupFolder.status).toBe(409);

    const f2 = await request(app)
      .post("/api/study/folders")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        category: "dsa",
        topicKey: "arrays",
        name: "Subfolder",
        parentId: f1.body.folder._id,
      });
    expect(f2.status).toBe(201);

    const circular = await request(app)
      .patch(`/api/study/folders/${f1.body.folder._id}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ parentId: f2.body.folder._id });
    expect(circular.status).toBe(400);

    const fileRes = await request(app)
      .post("/api/study/files")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        category: "dsa",
        topicKey: "arrays",
        folderId: f1.body.folder._id,
        name: "Notes.md",
        content: "# Sliding Window Notes",
      });
    expect(fileRes.status).toBe(201);

    // Cross-user private file isolation
    const crossRead = await request(app)
      .get(`/api/study/files/${fileRes.body.file._id}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(crossRead.status).toBe(404);

    // Optimistic concurrency conflict
    const save1 = await request(app)
      .patch(`/api/study/files/${fileRes.body.file._id}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ content: "Updated v2", expectedVersion: 1 });
    expect(save1.status).toBe(200);
    expect(save1.body.file.version).toBe(2);

    const staleSave = await request(app)
      .patch(`/api/study/files/${fileRes.body.file._id}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ content: "Stale write", expectedVersion: 1 });
    expect(staleSave.status).toBe(409);

    // Non-empty folder deletion guard
    const delNonEmpty = await request(app)
      .delete(`/api/study/folders/${f1.body.folder._id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(delNonEmpty.status).toBe(409);

    const delCascade = await request(app)
      .delete(`/api/study/folders/${f1.body.folder._id}?cascade=true`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(delCascade.status).toBe(200);
    expect(delCascade.body.deletedFolders).toBe(2);
    expect(delCascade.body.deletedFiles).toBe(1);
  });

  test("rejects oversized study file (>256 KB) and persists topic progress", async () => {
    const bigContent = "a".repeat(256 * 1024 + 10);
    const res = await request(app)
      .post("/api/study/files")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        category: "system-design",
        topicKey: "caching",
        name: "huge.md",
        content: bigContent,
      });
    expect(res.status).toBe(413);

    const prog = await request(app)
      .put("/api/study/progress")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ category: "system-design", topicKey: "caching", completed: true });
    expect(prog.status).toBe(200);
    expect(prog.body.progress.completed).toBe(true);
  });

  test("Team Study assignments enforce Admin role, memberId scoping, and keep personal notes private", async () => {
    const memberTry = await request(app)
      .post("/api/study/team/assignments")
      .set("Authorization", `Bearer ${memberTeamToken}`)
      .send({
        title: "Learn Trees",
        category: "dsa",
        topicKey: "trees",
        scope: "team",
      });
    expect(memberTry.status).toBe(403);

    const adminCreate = await request(app)
      .post("/api/study/team/assignments")
      .set("Authorization", `Bearer ${adminTeamToken}`)
      .send({
        title: "Master Graph BFS",
        category: "dsa",
        topicKey: "graphs",
        scope: "member",
        targetMemberIds: [String(regularMember._id)],
      });
    expect(adminCreate.status).toBe(201);

    const memberList = await request(app)
      .get("/api/study/team/assignments")
      .set("Authorization", `Bearer ${memberTeamToken}`);
    expect(memberList.status).toBe(200);
    expect(memberList.body.assignments.length).toBe(1);
    expect(memberList.body.assignments[0].myStatus).toBe("assigned");

    const statusUpdate = await request(app)
      .patch(`/api/study/team/assignments/${adminCreate.body.assignment._id}/status`)
      .set("Authorization", `Bearer ${memberTeamToken}`)
      .send({ status: "completed" });
    expect(statusUpdate.status).toBe(200);
    expect(statusUpdate.body.assignmentStatus.status).toBe("completed");

    // Member creates a private file; Team Admin must not be able to read it
    const memberPrivateFile = await request(app)
      .post("/api/study/files")
      .set("Authorization", `Bearer ${memberTeamToken}`)
      .send({
        category: "dsa",
        topicKey: "graphs",
        name: "MyPrivateNote.md",
        content: "Private thoughts",
      });
    expect(memberPrivateFile.status).toBe(201);

    const adminReadPrivate = await request(app)
      .get(`/api/study/files/${memberPrivateFile.body.file._id}`)
      .set("Authorization", `Bearer ${adminTeamToken}`);
    expect(adminReadPrivate.status).toBe(404);
  });
});
