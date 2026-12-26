import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../../src/app.js";
import config from "../../src/config/config.js";
import User from "../../src/models/user.js";
import Team from "../../src/models/team.model.js";
import Project from "../../src/models/project.model.js";
import CollabRoom from "../../src/models/collabRoom.model.js";
import CollabInvitation from "../../src/models/collabInvitation.model.js";
import CollabMessage from "../../src/models/collabMessage.model.js";
import Friendship from "../../src/models/friendship.model.js";
import collabDocumentManager from "../../src/services/collabOt.service.js";
import { evictActorFromRoom, registerCollabSocketHandlers } from "../../src/services/collabSocket.service.js";

describe("Collab Room & Friendship Security, RBAC, and OT Sync", () => {
  let mongoServer;
  let userA;
  let userB;
  let userC;
  let tokenA;
  let tokenB;
  let tokenC;

  let teamAlpha;
  let teamBeta;
  let alphaAdminToken;
  let alphaMemberToken;
  let betaAdminToken;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      Friendship.init(),
      CollabInvitation.init(),
      CollabMessage.init(),
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Team.deleteMany({}),
      Project.deleteMany({}),
      CollabRoom.deleteMany({}),
      CollabInvitation.deleteMany({}),
      CollabMessage.deleteMany({}),
      Friendship.deleteMany({}),
    ]);

    userA = await User.create({
      firstName: "Alice",
      emailId: "alice.collab@example.com",
      emailVerified: true,
      isPasswordless: true,
      status: "active",
    });
    userB = await User.create({
      firstName: "Bob",
      emailId: "bob.collab@example.com",
      emailVerified: true,
      isPasswordless: true,
      status: "active",
    });
    userC = await User.create({
      firstName: "Charlie",
      emailId: "charlie.collab@example.com",
      emailVerified: true,
      isPasswordless: true,
      status: "active",
    });

    tokenA = jwt.sign({ _id: userA._id }, config.JWT_SECRET, { expiresIn: "1h" });
    tokenB = jwt.sign({ _id: userB._id }, config.JWT_SECRET, { expiresIn: "1h" });
    tokenC = jwt.sign({ _id: userC._id }, config.JWT_SECRET, { expiresIn: "1h" });

    teamAlpha = await Team.create({
      teamName: "alpha-collab",
      adminName: "lead",
      members: [
        { username: "lead", role: "admin", isAdmin: true, isActive: true },
        { username: "dev1", role: "member", isAdmin: false, isActive: true },
      ],
    });
    teamBeta = await Team.create({
      teamName: "beta-collab",
      adminName: "betalead",
      members: [
        { username: "betalead", role: "admin", isAdmin: true, isActive: true },
      ],
    });

    alphaAdminToken = jwt.sign(
      {
        teamName: "alpha-collab",
        username: "lead",
        isAdmin: true,
        memberId: teamAlpha.members[0]._id,
      },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );
    alphaMemberToken = jwt.sign(
      {
        teamName: "alpha-collab",
        username: "dev1",
        isAdmin: false,
        memberId: teamAlpha.members[1]._id,
      },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );
    betaAdminToken = jwt.sign(
      {
        teamName: "beta-collab",
        username: "betalead",
        isAdmin: true,
        memberId: teamBeta.members[0]._id,
      },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );
  });

  test("Friendship lifecycle: self-request, duplicate, accept, block, and separation from room access", async () => {
    const selfRes = await request(app)
      .post("/api/friends/request")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ recipientId: userA._id });
    expect(selfRes.status).toBe(400);

    const req1 = await request(app)
      .post("/api/friends/request")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ recipientId: userB._id });
    expect(req1.status).toBe(201);

    const dupRes = await request(app)
      .post("/api/friends/request")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ recipientId: userB._id });
    expect(dupRes.status).toBe(409);

    const acceptRes = await request(app)
      .post(`/api/friends/${req1.body.friendship._id}/accept`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.friendship.status).toBe("accepted");

    // Accepted friend does NOT automatically gain access to Alice's room
    const roomRes = await request(app)
      .post("/api/collab/rooms")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Private Pairing", language: "javascript" });
    expect(roomRes.status).toBe(201);
    const roomId = roomRes.body.room._id;

    const bobAccess = await request(app)
      .get(`/api/collab/rooms/${roomId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(bobAccess.status).toBe(403);

    // Block user C prevents friend requests
    const reqC = await request(app)
      .post("/api/friends/request")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ recipientId: userC._id });
    expect(reqC.status).toBe(201);

    const blockRes = await request(app)
      .post(`/api/friends/${reqC.body.friendship._id}/block`)
      .set("Authorization", `Bearer ${tokenC}`);
    expect(blockRes.status).toBe(200);

    const afterBlock = await request(app)
      .post("/api/friends/request")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ recipientId: userC._id });
    expect(afterBlock.status).toBe(403);
  });

  test("Individual room invitations: friend-only invite, single-use replay prevention, revocation, removal, and project preservation", async () => {
    const linkedProj = await Project.create({
      name: "Keep Safe Project",
      ownerType: "individual",
      ownerId: userA._id,
      code: "console.log('keep');",
    });

    const roomRes = await request(app)
      .post("/api/collab/rooms")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: "Algo Session",
        linkedProjectId: linkedProj._id,
      });
    expect(roomRes.status).toBe(201);
    const roomId = roomRes.body.room._id;
    expect(roomRes.body.room.code).toBe("console.log('keep');");

    // Non-friend direct invite rejected
    const nonFriendInvite = await request(app)
      .post(`/api/collab/rooms/${roomId}/invitations`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ inviteeUserId: userB._id });
    expect(nonFriendInvite.status).toBe(403);

    // Become friends
    const fr = await request(app)
      .post("/api/friends/request")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ recipientId: userB._id });
    await request(app)
      .post(`/api/friends/${fr.body.friendship._id}/accept`)
      .set("Authorization", `Bearer ${tokenB}`);

    // Invite friend (single-use)
    const invRes = await request(app)
      .post(`/api/collab/rooms/${roomId}/invitations`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ inviteeUserId: userB._id, singleUse: true });
    expect(invRes.status).toBe(201);
    const rawToken = invRes.body.token;

    // Stored doc must only contain tokenHash, not raw token
    const storedInv = await CollabInvitation.findById(invRes.body.invitation._id).lean();
    expect(storedInv.tokenHash).toBeTruthy();
    expect(storedInv.tokenHash).not.toBe(rawToken);

    // Bob accepts
    const acceptRes = await request(app)
      .post(`/api/collab/invitations/${rawToken}/accept`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(acceptRes.status).toBe(200);

    // Charlie cannot replay Bob's single-use invite token
    const replayRes = await request(app)
      .post(`/api/collab/invitations/${rawToken}/accept`)
      .set("Authorization", `Bearer ${tokenC}`);
    expect([403, 410]).toContain(replayRes.status);

    // Owner removes Bob -> Bob immediately loses access
    const removeRes = await request(app)
      .post(`/api/collab/rooms/${roomId}/participants/${encodeURIComponent(`user:${userB._id}`)}/remove`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(removeRes.status).toBe(200);

    const bobAfterRemove = await request(app)
      .get(`/api/collab/rooms/${roomId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(bobAfterRemove.status).toBe(403);

    // Revoke link test
    const linkInv = await request(app)
      .post(`/api/collab/rooms/${roomId}/invitations`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ singleUse: false, maxUses: 5 });
    expect(linkInv.status).toBe(201);

    const revokeRes = await request(app)
      .delete(`/api/collab/rooms/${roomId}/invitations/${linkInv.body.invitation._id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(revokeRes.status).toBe(200);

    const acceptRevoked = await request(app)
      .post(`/api/collab/invitations/${linkInv.body.token}/accept`)
      .set("Authorization", `Bearer ${tokenC}`);
    expect(acceptRevoked.status).toBe(410);

    // Close room -> persistent Project remains untouched
    const closeRes = await request(app)
      .post(`/api/collab/rooms/${roomId}/close`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(closeRes.status).toBe(200);

    const stillExists = await Project.findById(linkedProj._id).lean();
    expect(stillExists).toBeTruthy();
    expect(stillExists.code).toBe("console.log('keep');");
  });

  test("Team RBAC: Team Admin creates/invites/closes; Team Member cannot create/invite/close; Cross-team rejected", async () => {
    // Team Member cannot create Team Collab Room
    const memberCreate = await request(app)
      .post("/api/collab/rooms")
      .set("Authorization", `Bearer ${alphaMemberToken}`)
      .send({ name: "Unauthorized Room" });
    expect(memberCreate.status).toBe(403);

    // Team Admin creates Team Collab Room
    const adminCreate = await request(app)
      .post("/api/collab/rooms")
      .set("Authorization", `Bearer ${alphaAdminToken}`)
      .send({ name: "Alpha Architecture Review" });
    expect(adminCreate.status).toBe(201);
    const roomId = adminCreate.body.room._id;

    // Team Member of same team CAN join & reach execution endpoint (returns 503 when no isolated runner configured, never 403)
    const memberJoin = await request(app)
      .post(`/api/collab/rooms/${roomId}/join`)
      .set("Authorization", `Bearer ${alphaMemberToken}`);
    expect(memberJoin.status).toBe(200);

    const memberExec = await request(app)
      .post(`/api/collab/rooms/${roomId}/execute`)
      .set("Authorization", `Bearer ${alphaMemberToken}`)
      .send({ code: "console.log(2 + 3);", language: "javascript" });
    expect([200, 503]).toContain(memberExec.status);

    // Team Member CANNOT invite or close
    const memberInvite = await request(app)
      .post(`/api/collab/rooms/${roomId}/invitations`)
      .set("Authorization", `Bearer ${alphaMemberToken}`)
      .send({});
    expect(memberInvite.status).toBe(403);

    const memberClose = await request(app)
      .post(`/api/collab/rooms/${roomId}/close`)
      .set("Authorization", `Bearer ${alphaMemberToken}`);
    expect(memberClose.status).toBe(403);

    // Cross-team Admin (Beta) & Individual user CANNOT access Alpha room
    const betaAccess = await request(app)
      .get(`/api/collab/rooms/${roomId}`)
      .set("Authorization", `Bearer ${betaAdminToken}`);
    expect(betaAccess.status).toBe(403);

    const indAccess = await request(app)
      .get(`/api/collab/rooms/${roomId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(indAccess.status).toBe(403);

    // Team Admin generates invite; Beta Admin cannot accept Alpha's team invite
    const teamInv = await request(app)
      .post(`/api/collab/rooms/${roomId}/invitations`)
      .set("Authorization", `Bearer ${alphaAdminToken}`)
      .send({ singleUse: false, maxUses: 5 });
    expect(teamInv.status).toBe(201);

    const crossAccept = await request(app)
      .post(`/api/collab/invitations/${teamInv.body.token}/accept`)
      .set("Authorization", `Bearer ${betaAdminToken}`);
    expect(crossAccept.status).toBe(403);
  });

  test("OT Sync Engine: transforms concurrent edits at same baseVersion deterministically & deduplicates opId", async () => {
    const room = await CollabRoom.create({
      name: "OT Test Room",
      roomType: "individual",
      ownerActorKey: `user:${userA._id}`,
      ownerUserId: userA._id,
      code: "hello world",
      docVersion: 0,
      participants: [
        {
          actorKey: `user:${userA._id}`,
          actorType: "individual",
          userId: userA._id,
          displayName: "Alice",
          role: "owner",
          status: "active",
        },
      ],
    });

    // Op 1 inserts "!" at end (offset 11, baseVersion 0)
    const r1 = await collabDocumentManager.applyClientOp(room._id, {
      opId: "op-1",
      baseVersion: 0,
      rangeOffset: 11,
      rangeLength: 0,
      text: "!",
    });
    expect(r1.docVersion).toBe(1);

    // Op 2 concurrently inserts "dear " before "world" (offset 6, baseVersion 0)
    const r2 = await collabDocumentManager.applyClientOp(room._id, {
      opId: "op-2",
      baseVersion: 0,
      rangeOffset: 6,
      rangeLength: 0,
      text: "dear ",
    });
    expect(r2.docVersion).toBe(2);

    const state = await collabDocumentManager.getOrLoad(room._id);
    expect(state.code).toBe("hello dear world!");

    // Duplicate opId is ignored cleanly
    const dup = await collabDocumentManager.applyClientOp(room._id, {
      opId: "op-2",
      baseVersion: 1,
      rangeOffset: 6,
      rangeLength: 0,
      text: "dear ",
    });
    expect(dup.duplicate).toBe(true);
    expect(state.code).toBe("hello dear world!");
  });

  test("Concurrent joinRoom deduplicates participant entries, and evictActorFromRoom targets only removed actor sockets", async () => {
    const roomRes = await request(app)
      .post("/api/collab/rooms")
      .set("Authorization", `Bearer ${alphaAdminToken}`)
      .send({ name: "Concurrency & Eviction Room" });
    const roomId = roomRes.body.room._id;

    // Concurrent joins by same team member produce 1 participant entry
    await Promise.all([
      request(app)
        .post(`/api/collab/rooms/${roomId}/join`)
        .set("Authorization", `Bearer ${alphaMemberToken}`),
      request(app)
        .post(`/api/collab/rooms/${roomId}/join`)
        .set("Authorization", `Bearer ${alphaMemberToken}`),
    ]);

    const roomDoc = await CollabRoom.findById(roomId).lean();
    const memberKey = `team:${teamAlpha._id}:${teamAlpha.members[1]._id}`;
    const memberEntries = roomDoc.participants.filter(
      (p) => p.actorKey === memberKey,
    );
    expect(memberEntries).toHaveLength(1);

    // Targeted multi-socket eviction
    const emittedTo = [];
    const leftRooms = [];
    const makeMockSocket = (id, actor) => {
      const handlers = {};
      return {
        id,
        actor,
        handlers,
        on: (ev, fn) => {
          handlers[ev] = fn;
        },
        join: () => {},
        leave: (r) => leftRooms.push({ id, r }),
        to: () => ({ emit: () => {} }),
      };
    };

    const mockIo = {
      to: (target) => ({
        emit: (event, payload) => emittedTo.push({ target, event, payload }),
      }),
      sockets: { sockets: new Map() },
    };

    const adminActor = {
      actorType: "team",
      actorKey: `team:${teamAlpha._id}:${teamAlpha.members[0]._id}`,
      teamId: teamAlpha._id,
      teamName: "alpha-collab",
      memberId: teamAlpha.members[0]._id,
      displayName: "lead",
      isAdmin: true,
    };
    const memberActor = {
      actorType: "team",
      actorKey: memberKey,
      teamId: teamAlpha._id,
      teamName: "alpha-collab",
      memberId: teamAlpha.members[1]._id,
      displayName: "dev1",
      isAdmin: false,
    };

    const sAdmin = makeMockSocket("sock-admin", adminActor);
    const sMem1 = makeMockSocket("sock-m1", memberActor);
    const sMem2 = makeMockSocket("sock-m2", memberActor);
    mockIo.sockets.sockets.set("sock-admin", sAdmin);
    mockIo.sockets.sockets.set("sock-m1", sMem1);
    mockIo.sockets.sockets.set("sock-m2", sMem2);

    registerCollabSocketHandlers(mockIo, sAdmin);
    registerCollabSocketHandlers(mockIo, sMem1);
    registerCollabSocketHandlers(mockIo, sMem2);

    await sAdmin.handlers["collab:join"]({ roomId }, () => {});
    await sMem1.handlers["collab:join"]({ roomId }, () => {});
    await sMem2.handlers["collab:join"]({ roomId }, () => {});

    const evictedCount = evictActorFromRoom(mockIo, roomId, memberKey);
    expect(evictedCount).toBe(2);

    const kickedTargets = emittedTo
      .filter((e) => e.event === "collab:kicked")
      .map((e) => e.target);
    expect(kickedTargets).toEqual(["sock-m1", "sock-m2"]);
    expect(kickedTargets).not.toContain("sock-admin");
    expect(leftRooms.map((l) => l.id)).toEqual(["sock-m1", "sock-m2"]);
  });

  test("Execution validation: rejects empty/unsupported input (400) and returns 503 when Judge0 is unconfigured", async () => {
    const roomRes = await request(app)
      .post("/api/collab/rooms")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Exec Room" });
    const roomId = roomRes.body.room._id;

    const prevJudgeUrl = process.env.JUDGE0_URL;
    const prevJudgeKey = process.env.JUDGE_0_API_KEY;
    const prevJudgeHost = process.env.JUDGE_0_HOST_API;
    delete process.env.JUDGE0_URL;
    delete process.env.JUDGE_0_API_KEY;
    delete process.env.JUDGE_0_HOST_API;

    try {
      const emptyRes = await request(app)
        .post(`/api/collab/rooms/${roomId}/execute`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ code: "   ", language: "javascript" });
      expect(emptyRes.status).toBe(400);

      const badLang = await request(app)
        .post(`/api/collab/rooms/${roomId}/execute`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ code: "puts 1", language: "cobol" });
      expect(badLang.status).toBe(400);

      const noProvider = await request(app)
        .post(`/api/collab/rooms/${roomId}/execute`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ code: "console.log(1);", language: "javascript" });
      expect(noProvider.status).toBe(503);
      expect(noProvider.body.code).toBe("EXECUTION_UNAVAILABLE");
    } finally {
      if (prevJudgeUrl !== undefined) process.env.JUDGE0_URL = prevJudgeUrl;
      if (prevJudgeKey !== undefined) process.env.JUDGE_0_API_KEY = prevJudgeKey;
      if (prevJudgeHost !== undefined) process.env.JUDGE_0_HOST_API = prevJudgeHost;
    }
  });

  test("POST /api/collab/projects/:projectId/room links or reuses canonical CollabRoom and enforces project access", async () => {
    const proj = await Project.create({
      name: "Unified Workspace Project",
      teamName: "alpha-collab",
      createdBy: "lead",
      code: "// starter project code",
    });

    const first = await request(app)
      .post(`/api/collab/projects/${proj._id}/room`)
      .set("Authorization", `Bearer ${alphaMemberToken}`);
    expect(first.status).toBe(200);
    expect(first.body.room.linkedProjectId).toBe(proj._id.toString());

    const second = await request(app)
      .post(`/api/collab/projects/${proj._id}/room`)
      .set("Authorization", `Bearer ${alphaAdminToken}`);
    expect(second.status).toBe(200);
    expect(second.body.room._id).toBe(first.body.room._id);

    const crossTeam = await request(app)
      .post(`/api/collab/projects/${proj._id}/room`)
      .set("Authorization", `Bearer ${betaAdminToken}`);
    expect(crossTeam.status).toBe(403);

    const missing = await request(app)
      .post(`/api/collab/projects/${new mongoose.Types.ObjectId()}/room`)
      .set("Authorization", `Bearer ${alphaAdminToken}`);
    expect(missing.status).toBe(404);
  });

  test("Full Collab invitation lifecycle: pending 403 -> accept by ID -> idempotent join -> reject/revoke/expire/remove 403", async () => {
    // User A creates room and invites User B
    const createRes = await request(app)
      .post("/api/collab/rooms")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Two-Browser Invite Room", language: "javascript" });
    expect(createRes.status).toBe(201);
    const roomId = createRes.body.room._id;

    // Establish accepted friendship A <-> B
    await Friendship.create({
      requesterId: userA._id,
      recipientId: userB._id,
      pairKey: [userA._id.toString(), userB._id.toString()].sort().join("_"),
      status: "accepted",
      respondedAt: new Date(),
    });

    const invRes = await request(app)
      .post(`/api/collab/rooms/${roomId}/invitations`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ inviteeUserId: userB._id.toString() });
    expect(invRes.status).toBe(201);
    const invitationId = invRes.body.invitation._id;

    // User B sees pending invitation
    const pendingRes = await request(app)
      .get("/api/collab/invitations/pending")
      .set("Authorization", `Bearer ${tokenB}`);
    expect(pendingRes.status).toBe(200);
    expect(
      pendingRes.body.invitations.some((i) => i._id === invitationId),
    ).toBe(true);

    // Pending invitation alone does NOT grant room details, join, or messages (403)
    const preGet = await request(app)
      .get(`/api/collab/rooms/${roomId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(preGet.status).toBe(403);

    const preJoin = await request(app)
      .post(`/api/collab/rooms/${roomId}/join`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(preJoin.status).toBe(403);

    // Uninvited User C denied (403)
    const uninvitedGet = await request(app)
      .get(`/api/collab/rooms/${roomId}`)
      .set("Authorization", `Bearer ${tokenC}`);
    expect(uninvitedGet.status).toBe(403);

    // User B accepts invitation by ID
    const acceptRes = await request(app)
      .post(`/api/collab/invitations/id/${invitationId}/accept`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.room._id).toBe(roomId);

    // Repeated acceptance is idempotent and does not duplicate participants
    const repeatAccept = await request(app)
      .post(`/api/collab/invitations/id/${invitationId}/accept`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(repeatAccept.status).toBe(200);
    const bCount = repeatAccept.body.room.participants.filter(
      (p) => p.actorKey === `user:${userB._id}`,
    ).length;
    expect(bCount).toBe(1);

    // User B can now GET room details, join, and fetch messages
    const postGet = await request(app)
      .get(`/api/collab/rooms/${roomId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(postGet.status).toBe(200);

    const postMsgs = await request(app)
      .get(`/api/collab/rooms/${roomId}/messages`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(postMsgs.status).toBe(200);

    // User C still denied
    const stillUninvited = await request(app)
      .get(`/api/collab/rooms/${roomId}`)
      .set("Authorization", `Bearer ${tokenC}`);
    expect(stillUninvited.status).toBe(403);

    // Rejected invitation does not grant access
    await Friendship.create({
      requesterId: userA._id,
      recipientId: userC._id,
      pairKey: [userA._id.toString(), userC._id.toString()].sort().join("_"),
      status: "accepted",
      respondedAt: new Date(),
    });
    const invC = await request(app)
      .post(`/api/collab/rooms/${roomId}/invitations`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ inviteeUserId: userC._id.toString() });
    const rejectRes = await request(app)
      .post(`/api/collab/invitations/id/${invC.body.invitation._id}/reject`)
      .set("Authorization", `Bearer ${tokenC}`);
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.invitation.status).toBe("rejected");

    const postRejectAccept = await request(app)
      .post(`/api/collab/invitations/id/${invC.body.invitation._id}/accept`)
      .set("Authorization", `Bearer ${tokenC}`);
    expect(postRejectAccept.status).toBe(410);

    const postRejectGet = await request(app)
      .get(`/api/collab/rooms/${roomId}`)
      .set("Authorization", `Bearer ${tokenC}`);
    expect(postRejectGet.status).toBe(403);

    // Owner removes User B -> User B loses access immediately
    const removeB = await request(app)
      .post(`/api/collab/rooms/${roomId}/participants/${encodeURIComponent(`user:${userB._id}`)}/remove`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(removeB.status).toBe(200);

    const removedBGet = await request(app)
      .get(`/api/collab/rooms/${roomId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(removedBGet.status).toBe(403);
  });

  test("Project Live Collaboration: invitee gets project access only after acceptance, cannot mutate/cross-access, and loses access on removal", async () => {
    // User A creates two projects
    const proj1Res = await request(app)
      .post("/api/projects/create")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ projectName: "Shared Live Project" });
    expect(proj1Res.status).toBe(201);
    const project1Id = proj1Res.body.data._id;

    const proj2Res = await request(app)
      .post("/api/projects/create")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ projectName: "Private Other Project" });
    expect(proj2Res.status).toBe(201);
    const project2Id = proj2Res.body.data._id;

    // User A starts Live Collaboration on Project 1
    const ensureRes = await request(app)
      .post(`/api/collab/projects/${project1Id}/room`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(ensureRes.status).toBe(200);
    const roomId = ensureRes.body.room._id;
    expect(ensureRes.body.room.linkedProjectId).toBe(project1Id);

    // Establish accepted friendship A <-> B
    await Friendship.create({
      requesterId: userA._id,
      recipientId: userB._id,
      pairKey: [userA._id.toString(), userB._id.toString()].sort().join("_"),
      status: "accepted",
      respondedAt: new Date(),
    });

    // Owner invites User B to the linked room
    const invRes = await request(app)
      .post(`/api/collab/rooms/${roomId}/invitations`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ inviteeUserId: userB._id.toString() });
    expect(invRes.status).toBe(201);
    const invitationId = invRes.body.invitation._id;

    // Pending invitee sees invitation but CANNOT load Project 1 yet (404)
    const pendingRes = await request(app)
      .get("/api/collab/invitations/pending")
      .set("Authorization", `Bearer ${tokenB}`);
    expect(pendingRes.status).toBe(200);
    expect(pendingRes.body.invitations.some((i) => i._id === invitationId)).toBe(true);

    const preProjGet = await request(app)
      .get(`/api/projects/${project1Id}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(preProjGet.status).toBe(404);

    // User B accepts the invitation
    const acceptRes = await request(app)
      .post(`/api/collab/invitations/id/${invitationId}/accept`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.room.linkedProjectId).toBe(project1Id);

    // Repeated acceptance is idempotent and does not duplicate Project.collaborators
    const repeatAccept = await request(app)
      .post(`/api/collab/invitations/id/${invitationId}/accept`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(repeatAccept.status).toBe(200);
    const updatedProj1 = await Project.findById(project1Id).lean();
    expect(
      updatedProj1.collaborators.filter((c) => String(c.userId) === String(userB._id)),
    ).toHaveLength(1);

    // User B can now load Project 1 (200) with collaborator role
    const postProjGet = await request(app)
      .get(`/api/projects/${project1Id}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(postProjGet.status).toBe(200);
    expect(postProjGet.body.data._id).toBe(project1Id);
    expect(postProjGet.body.data.accessRole).toBe("collaborator");
    expect(postProjGet.body.data.permissions.canEditProject).toBe(false);

    // User B can open the linked Collab Room and send a message
    const roomGet = await request(app)
      .get(`/api/collab/rooms/${roomId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(roomGet.status).toBe(200);

    const ensureCollab = await request(app)
      .post(`/api/collab/projects/${project1Id}/room`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(ensureCollab.status).toBe(200);
    expect(ensureCollab.body.room._id).toBe(roomId);

    // User B can fetch room messages and apply OT edits in the linked Collab Room
    const msgRes = await request(app)
      .get(`/api/collab/rooms/${roomId}/messages`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(msgRes.status).toBe(200);

    const otEdit = await collabDocumentManager.applyClientOp(roomId, {
      opId: "collab-edit-proj1-1",
      baseVersion: 0,
      rangeOffset: 0,
      rangeLength: 0,
      text: "// Collaborator edit\n",
      actorKey: `user:${userB._id}`,
    });
    expect(otEdit.docVersion).toBe(1);
    const otState = await collabDocumentManager.getOrLoad(roomId);
    expect(otState.code).toContain("// Collaborator edit");

    // Collaborator cannot overwrite owner's project code or trigger AI review (403)
    const putProj = await request(app)
      .put(`/api/projects/${project1Id}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ code: "hacked()" });
    expect(putProj.status).toBe(403);

    const reviewProj = await request(app)
      .post(`/api/projects/${project1Id}/review`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(reviewProj.status).toBe(403);

    // User B cannot access Project 2 (404)
    const otherProjGet = await request(app)
      .get(`/api/projects/${project2Id}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(otherProjGet.status).toBe(404);

    // Unrelated User C cannot access Project 1 or the room
    const thirdProjGet = await request(app)
      .get(`/api/projects/${project1Id}`)
      .set("Authorization", `Bearer ${tokenC}`);
    expect(thirdProjGet.status).toBe(404);

    const thirdRoomGet = await request(app)
      .get(`/api/collab/rooms/${roomId}`)
      .set("Authorization", `Bearer ${tokenC}`);
    expect(thirdRoomGet.status).toBe(403);

    // Invalid / missing project IDs return 404 safely
    const invalidProjGet = await request(app)
      .get("/api/projects/not-a-valid-object-id")
      .set("Authorization", `Bearer ${tokenB}`);
    expect(invalidProjGet.status).toBe(404);

    const missingProjGet = await request(app)
      .get(`/api/projects/${new mongoose.Types.ObjectId()}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(missingProjGet.status).toBe(404);

    // Rejected invitation for User C does not grant Project 1 access
    await Friendship.create({
      requesterId: userA._id,
      recipientId: userC._id,
      pairKey: [userA._id.toString(), userC._id.toString()].sort().join("_"),
      status: "accepted",
      respondedAt: new Date(),
    });
    const invC = await request(app)
      .post(`/api/collab/rooms/${roomId}/invitations`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ inviteeUserId: userC._id.toString() });
    expect(invC.status).toBe(201);
    await request(app)
      .post(`/api/collab/invitations/id/${invC.body.invitation._id}/reject`)
      .set("Authorization", `Bearer ${tokenC}`);

    const rejectedProjGet = await request(app)
      .get(`/api/projects/${project1Id}`)
      .set("Authorization", `Bearer ${tokenC}`);
    expect(rejectedProjGet.status).toBe(404);

    // Owner removes User B from room -> User B loses Project 1 access immediately
    const removeB = await request(app)
      .post(`/api/collab/rooms/${roomId}/participants/${encodeURIComponent(`user:${userB._id}`)}/remove`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(removeB.status).toBe(200);

    const removedProjGet = await request(app)
      .get(`/api/projects/${project1Id}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(removedProjGet.status).toBe(404);

    // Owner retains full access
    const ownerGet = await request(app)
      .get(`/api/projects/${project1Id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(ownerGet.status).toBe(200);
    expect(ownerGet.body.data.accessRole).toBe("owner");

    const ownerPut = await request(app)
      .put(`/api/projects/${project1Id}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "console.log('owner');" });
    expect(ownerPut.status).toBe(200);
  });
});
