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

    const emptyRes = await request(app)
      .post(`/api/collab/rooms/${roomId}/execute`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "   ", language: "javascript" });
    expect(emptyRes.status).toBe(400);

    const badLang = await request(app)
      .post(`/api/collab/rooms/${roomId}/execute`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "puts 1", language: "ruby" });
    expect(badLang.status).toBe(400);

    const noProvider = await request(app)
      .post(`/api/collab/rooms/${roomId}/execute`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ code: "console.log(1);", language: "javascript" });
    expect(noProvider.status).toBe(503);
    expect(noProvider.body.code).toBe("EXECUTION_UNAVAILABLE");
  });
});
