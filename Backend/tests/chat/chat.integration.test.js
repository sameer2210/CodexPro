import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../../src/app.js";
import config from "../../src/config/config.js";
import { setIO } from "../../src/config/socket.js";
import {
  createSocketAuthMiddleware,
  disconnectSocketsByToken,
  registerAuthenticatedSocket,
} from "../../src/socket/socketAuth.middleware.js";
import {
  evictChatMemberSockets,
  registerChatHandlers,
} from "../../src/socket/handlers/chat.handler.js";
import { registerProjectHandlers } from "../../src/socket/handlers/project.handler.js";
import User from "../../src/models/user.js";
import Team from "../../src/models/team.model.js";
import Project from "../../src/models/project.model.js";
import Message from "../../src/models/message.model.js";
import Friendship from "../../src/models/friendship.model.js";
import ChatConversation from "../../src/models/chatConversation.model.js";
import ChatMessage from "../../src/models/chatMessage.model.js";

const signUserToken = (user) =>
  jwt.sign(
    { _id: user._id.toString(), emailId: user.emailId, role: user.role || "user" },
    config.JWT_SECRET,
    { expiresIn: "1h" },
  );

const signTeamToken = (team, member) =>
  jwt.sign(
    {
      teamId: team._id.toString(),
      teamName: team.teamName,
      username: member.username,
      isAdmin: Boolean(member.isAdmin || member.role === "admin"),
      memberId: member._id.toString(),
    },
    config.JWT_SECRET,
    { expiresIn: "1h" },
  );

const createHarness = () => {
  const roomEvents = [];
  const globalEvents = [];
  const socketsMap = new Map();

  const io = {
    sockets: { sockets: socketsMap },
    emit: (event, payload) => globalEvents.push({ event, payload }),
    to: (room) => ({
      emit: (event, payload) => roomEvents.push({ room, event, payload }),
    }),
  };

  const authMiddleware = createSocketAuthMiddleware();

  const connectSocket = async (id, token) => {
    const handlers = {};
    const emitted = [];
    const rooms = new Set();

    const socket = {
      id,
      handshake: { auth: { token }, headers: {} },
      handlers,
      emitted,
      rooms,
      on: (evt, fn) => {
        if (!handlers[evt]) handlers[evt] = [];
        handlers[evt].push(fn);
      },
      emit: (evt, payload) => emitted.push({ event: evt, payload }),
      join: (room) => rooms.add(room),
      leave: (room) => rooms.delete(room),
      to: (room) => ({
        emit: (event, payload) => roomEvents.push({ room, event, payload }),
      }),
      disconnect: () => {
        for (const fn of handlers.disconnect || []) {
          fn("forced");
        }
        socketsMap.delete(id);
      },
      trigger: (evt, payload) =>
        new Promise((resolve) => {
          const list = handlers[evt] || [];
          if (list.length === 0) return resolve(undefined);
          list[0](payload, (ack) => resolve(ack));
        }),
      triggerNoAck: async (evt, payload) => {
        const list = handlers[evt] || [];
        if (list.length === 0) return undefined;
        return list[0](payload);
      },
    };

    await new Promise((resolve, reject) => {
      authMiddleware(socket, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });

    socketsMap.set(id, socket);
    registerAuthenticatedSocket(socket);
    registerChatHandlers(io, socket);
    if (socket.user) {
      registerProjectHandlers(io, socket);
    }

    return socket;
  };

  return { io, roomEvents, globalEvents, connectSocket };
};

describe("CodeX Individual & Group Chat + Socket Architecture Integration", () => {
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
      ChatConversation.init(),
      ChatMessage.init(),
      Message.init(),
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
      Message.deleteMany({}),
      Friendship.deleteMany({}),
      ChatConversation.deleteMany({}),
      ChatMessage.deleteMany({}),
    ]);

    userA = await User.create({
      firstName: "Alice",
      lastName: "Dev",
      emailId: "alice@chat.test",
      password: "Password@123",
      role: "user",
    });
    userB = await User.create({
      firstName: "Bob",
      lastName: "Dev",
      emailId: "bob@chat.test",
      password: "Password@123",
      role: "user",
    });
    userC = await User.create({
      firstName: "Charlie",
      lastName: "Outsider",
      emailId: "charlie@chat.test",
      password: "Password@123",
      role: "user",
    });

    tokenA = signUserToken(userA);
    tokenB = signUserToken(userB);
    tokenC = signUserToken(userC);

    await Friendship.create({
      requesterId: userA._id,
      recipientId: userB._id,
      pairKey: [userA._id.toString(), userB._id.toString()].sort().join("_"),
      status: "accepted",
      respondedAt: new Date(),
    });

    teamAlpha = await Team.create({
      teamName: "alpha",
      password: "TeamPassword@123",
      adminName: "alpha_admin",
      members: [
        {
          username: "alpha_admin",
          password: "MemberPassword@123",
          role: "admin",
          isAdmin: true,
        },
        {
          username: "alpha_member",
          password: "MemberPassword@123",
          role: "member",
          isAdmin: false,
        },
      ],
    });
    teamBeta = await Team.create({
      teamName: "beta",
      password: "TeamPassword@123",
      adminName: "beta_admin",
      members: [
        {
          username: "beta_admin",
          password: "MemberPassword@123",
          role: "admin",
          isAdmin: true,
        },
      ],
    });

    alphaAdminToken = signTeamToken(teamAlpha, teamAlpha.members[0]);
    alphaMemberToken = signTeamToken(teamAlpha, teamAlpha.members[1]);
    betaAdminToken = signTeamToken(teamBeta, teamBeta.members[0]);
  });

  test("health and readiness probes return 200 when MongoDB is connected", async () => {
    const health = await request(app).get("/health");
    expect(health.status).toBe(200);
    expect(health.body.status).toBe("ok");

    const ready = await request(app).get("/ready");
    expect(ready.status).toBe(200);
    expect(ready.body.status).toBe("ready");
    expect(ready.body.dependencies.mongodb).toBe("connected");
  });

  test("Individual DM requires accepted friendship and prevents duplicates", async () => {
    const denied = await request(app)
      .post("/api/chat/conversations/direct")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ targetUserId: userC._id.toString() });
    expect(denied.status).toBe(403);

    const res1 = await request(app)
      .post("/api/chat/conversations/direct")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ targetUserId: userB._id.toString() });
    expect(res1.status).toBe(201);
    expect(res1.body.conversation.type).toBe("direct");

    const res2 = await request(app)
      .post("/api/chat/conversations/direct")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ targetUserId: userA._id.toString() });
    expect(res2.status).toBe(201);
    expect(res2.body.conversation._id).toBe(res1.body.conversation._id);
  });

  test("Team Group RBAC enforces Team Admin and blocks cross-team access", async () => {
    const memberCreate = await request(app)
      .post("/api/chat/conversations/group")
      .set("Authorization", `Bearer ${alphaMemberToken}`)
      .send({ name: "Unauthorized Group" });
    expect(memberCreate.status).toBe(403);

    const adminCreate = await request(app)
      .post("/api/chat/conversations/group")
      .set("Authorization", `Bearer ${alphaAdminToken}`)
      .send({ name: "Alpha Engineering", memberUsernames: ["alpha_member"] });
    expect(adminCreate.status).toBe(201);
    const convId = adminCreate.body.conversation._id;

    const crossTeam = await request(app)
      .get(`/api/chat/conversations/${convId}/messages`)
      .set("Authorization", `Bearer ${betaAdminToken}`);
    expect(crossTeam.status).toBe(403);

    const crossScope = await request(app)
      .get(`/api/chat/conversations/${convId}/messages`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(crossScope.status).toBe(403);
  });

  test("Socket chat:send concurrency, clientMessageId idempotency, receipts, and afterSeq recovery", async () => {
    const { connectSocket, roomEvents } = createHarness();

    await expect(connectSocket("bad", "invalid.jwt.token")).rejects.toThrow();

    const dmRes = await request(app)
      .post("/api/chat/conversations/direct")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ targetUserId: userB._id.toString() });
    const convId = dmRes.body.conversation._id;

    const clientA = await connectSocket("sA", tokenA);
    const clientB = await connectSocket("sB", tokenB);

    const joinA = await clientA.trigger("chat:join", { conversationId: convId });
    const joinB = await clientB.trigger("chat:join", { conversationId: convId });
    expect(joinA.ok).toBe(true);
    expect(joinB.ok).toBe(true);

    const acks = await Promise.all(
      [1, 2, 3, 4, 5].map((i) =>
        clientA.trigger("chat:send", {
          conversationId: convId,
          body: `Concurrent message ${i}`,
          clientMessageId: `cid-${i}`,
        }),
      ),
    );
    const seqs = acks.map((a) => a.message.seq).sort((x, y) => x - y);
    expect(seqs).toEqual([1, 2, 3, 4, 5]);

    const broadcasted = roomEvents.filter(
      (e) => e.room === `chat:${convId}` && e.event === "chat:message",
    );
    expect(broadcasted.length).toBe(5);

    const dupAck = await clientA.trigger("chat:send", {
      conversationId: convId,
      body: "Concurrent message 1",
      clientMessageId: "cid-1",
    });
    expect(dupAck.ok).toBe(true);
    expect(dupAck.duplicate).toBe(true);
    expect(dupAck.message.seq).toBe(
      acks.find((a) => a.message.clientMessageId === "cid-1").message.seq,
    );

    const readAck = await clientB.trigger("chat:read", {
      conversationId: convId,
      seq: 5,
    });
    expect(readAck.ok).toBe(true);
    expect(readAck.seq).toBe(5);

    await clientB.trigger("chat:read", { conversationId: convId, seq: 2 });
    const convDoc = await ChatConversation.findById(convId).lean();
    const bPart = convDoc.participants.find(
      (p) => p.actorKey === `user:${userB._id}`,
    );
    expect(bPart.lastReadSeq).toBe(5);

    const missedRes = await request(app)
      .get(`/api/chat/conversations/${convId}/messages?afterSeq=3`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(missedRes.status).toBe(200);
    expect(missedRes.body.messages.map((m) => m.seq)).toEqual([4, 5]);

    clientA.disconnect();
    clientB.disconnect();
  });

  test("Member removal evicts active sockets and logout revokes token sockets", async () => {
    const { io, connectSocket } = createHarness();

    const groupRes = await request(app)
      .post("/api/chat/conversations/group")
      .set("Authorization", `Bearer ${alphaAdminToken}`)
      .send({ name: "Alpha Ops", memberUsernames: ["alpha_member"] });
    const convId = groupRes.body.conversation._id;

    const memberSocket = await connectSocket("sMem", alphaMemberToken);
    await memberSocket.trigger("chat:join", { conversationId: convId });

    const memberActorKey = `team:${teamAlpha._id}:${teamAlpha.members[1]._id}`;
    const removeRes = await request(app)
      .delete(
        `/api/chat/conversations/${convId}/members/${encodeURIComponent(memberActorKey)}`,
      )
      .set("Authorization", `Bearer ${alphaAdminToken}`);
    expect(removeRes.status).toBe(200);

    evictChatMemberSockets(io, convId, memberActorKey);
    expect(
      memberSocket.emitted.some(
        (e) => e.event === "chat:evicted" && e.payload.conversationId === convId,
      ),
    ).toBe(true);

    const postRemoveSend = await memberSocket.trigger("chat:send", {
      conversationId: convId,
      body: "Should be rejected",
    });
    expect(postRemoveSend.ok).toBe(false);

    const count = disconnectSocketsByToken(io, alphaMemberToken);
    expect(count).toBe(1);
    expect(
      memberSocket.emitted.some(
        (e) => e.event === "session:revoked" && e.payload.reason === "logout",
      ),
    ).toBe(true);
  });

  test("Legacy Project Chat regression remains intact via unified socket handlers", async () => {
    const { connectSocket, roomEvents } = createHarness();
    const project = await Project.create({
      name: "LegacyChatProject",
      teamName: "alpha",
      createdBy: "alpha_admin",
    });

    const adminSocket = await connectSocket("sAdmin", alphaAdminToken);
    await adminSocket.triggerNoAck("join-project", { projectId: project._id.toString() });
    await adminSocket.triggerNoAck("chat-message", {
      projectId: project._id.toString(),
      text: "Hello Project Room",
      clientMessageId: "proj-cid-1",
    });

    const projMsg = roomEvents.find((e) => e.event === "chat-message");
    expect(projMsg).toBeDefined();
    expect(projMsg.payload.message.message).toBe("Hello Project Room");
    adminSocket.disconnect();
  });

  test("Blocked friendship blocks DM writes, inactive team member rejected, and multi-device logout isolates independent tokens", async () => {
    const { io, connectSocket } = createHarness();

    // 1. DM created while friends, then blocked -> send fails with 403 USER_BLOCKED
    const dmRes = await request(app)
      .post("/api/chat/conversations/direct")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ targetUserId: userB._id.toString() });
    expect(dmRes.status).toBe(201);
    const dmId = dmRes.body.conversation._id;

    const pairKey = [userA._id.toString(), userB._id.toString()].sort().join("_");
    await Friendship.updateOne({ pairKey }, { $set: { status: "blocked" } });

    const blockedSend = await request(app)
      .post(`/api/chat/conversations/${dmId}/messages`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ body: "Should be blocked" });
    expect(blockedSend.status).toBe(403);
    expect(blockedSend.body.code).toBe("USER_BLOCKED");

    // Socket read/delivered also reject blocked DM
    const sBlocked = await connectSocket("sBlocked", tokenA);
    const blockedRead = await sBlocked.trigger("chat:read", {
      conversationId: dmId,
      seq: 1,
    });
    expect(blockedRead.ok).toBe(false);
    expect(blockedRead.code).toBe("USER_BLOCKED");
    sBlocked.disconnect();

    // Deleted friendship rejects DM writes with FRIENDSHIP_REQUIRED
    await Friendship.deleteOne({ pairKey });
    const deletedFriendSend = await request(app)
      .post(`/api/chat/conversations/${dmId}/messages`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ body: "After unfriend" });
    expect(deletedFriendSend.status).toBe(403);
    expect(deletedFriendSend.body.code).toBe("FRIENDSHIP_REQUIRED");

    // 2. Inactive team member rejected on socket handshake
    await Team.updateOne(
      { _id: teamAlpha._id, "members.username": "alpha_member" },
      { $set: { "members.$.isActive": false } },
    );
    await expect(connectSocket("sInactive", alphaMemberToken)).rejects.toThrow();

    // 3. Independent session tokens for the same user: logging out tokenA1 does not disconnect tokenA2
    const tokenA2 = jwt.sign(
      { _id: userA._id.toString(), emailId: userA.emailId, role: "user", device: "tablet" },
      config.JWT_SECRET,
      { expiresIn: "2h" },
    );
    const sDev1 = await connectSocket("sDev1", tokenA);
    const sDev2 = await connectSocket("sDev2", tokenA2);

    const disconnected = disconnectSocketsByToken(io, tokenA);
    expect(disconnected).toBe(1);
    expect(sDev1.emitted.some((e) => e.event === "session:revoked")).toBe(true);
    expect(sDev2.emitted.some((e) => e.event === "session:revoked")).toBe(false);
    sDev2.disconnect();
  });

  test("Individual group membership, pagination (beforeSeq), archive lock, and invalid payload validation", async () => {
    // Non-friend rejected when creating Individual group
    const badGroup = await request(app)
      .post("/api/chat/conversations/group")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Bad Squad", participantIds: [userC._id.toString()] });
    expect(badGroup.status).toBe(403);

    // Accepted friend succeeds
    const goodGroup = await request(app)
      .post("/api/chat/conversations/group")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Good Squad", participantIds: [userB._id.toString()] });
    expect(goodGroup.status).toBe(201);
    const gid = goodGroup.body.conversation._id;

    // Non-admin Bob cannot remove Alice or archive
    const nonAdminArchive = await request(app)
      .post(`/api/chat/conversations/${gid}/archive`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(nonAdminArchive.status).toBe(403);

    // Send 4 messages via REST and paginate with beforeSeq
    for (let i = 1; i <= 4; i += 1) {
      const mRes = await request(app)
        .post(`/api/chat/conversations/${gid}/messages`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ body: `Msg ${i}`, clientMessageId: `rest-cid-${i}` });
      expect(mRes.status).toBe(201);
    }

    const pageRes = await request(app)
      .get(`/api/chat/conversations/${gid}/messages?beforeSeq=4&limit=2`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(pageRes.status).toBe(200);
    expect(pageRes.body.messages.map((m) => m.seq)).toEqual([2, 3]);

    // Empty body rejected with 400
    const emptyMsg = await request(app)
      .post(`/api/chat/conversations/${gid}/messages`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ body: "   " });
    expect(emptyMsg.status).toBe(400);

    // Archive group -> further sends return 410
    const archRes = await request(app)
      .post(`/api/chat/conversations/${gid}/archive`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(archRes.status).toBe(200);

    const postArchSend = await request(app)
      .post(`/api/chat/conversations/${gid}/messages`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ body: "After archive" });
    expect(postArchSend.status).toBe(410);
  });

  test("Accepted friends appear in GET /api/chat/conversations without duplicates, pending/blocked omitted, and friend accept emits socket sync", async () => {
    const { io, roomEvents } = createHarness();
    setIO(io);

    // 1. Before any DM exists, accepted friend Bob appears with hasConversation: false
    const listBefore = await request(app)
      .get("/api/chat/conversations")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(listBefore.status).toBe(200);
    const bobVirtual = listBefore.body.conversations.find(
      (c) => c.peer?.actorKey === `user:${userB._id}`,
    );
    expect(bobVirtual).toBeDefined();
    expect(bobVirtual.hasConversation).toBe(false);
    expect(bobVirtual.conversationId).toBeNull();

    // 2. Pending request from Charlie does NOT appear yet
    const reqRes = await request(app)
      .post("/api/friends/request")
      .set("Authorization", `Bearer ${tokenC}`)
      .send({ recipientId: userA._id.toString() });
    expect(reqRes.status).toBe(201);
    const friendshipId = reqRes.body.friendship._id;

    const listPending = await request(app)
      .get("/api/chat/conversations")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(
      listPending.body.conversations.some(
        (c) => c.peer?.actorKey === `user:${userC._id}`,
      ),
    ).toBe(false);

    // 3. Accepting Charlie emits chat:friendship:updated to both actor rooms and adds Charlie to chat list
    const acceptRes = await request(app)
      .post(`/api/friends/${friendshipId}/accept`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(acceptRes.status).toBe(200);

    const syncEvents = roomEvents.filter(
      (e) => e.event === "chat:friendship:updated",
    );
    expect(syncEvents.some((e) => e.room === `actor:user:${userA._id}`)).toBe(true);
    expect(syncEvents.some((e) => e.room === `actor:user:${userC._id}`)).toBe(true);

    const listAfterAccept = await request(app)
      .get("/api/chat/conversations")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(
      listAfterAccept.body.conversations.some(
        (c) => c.peer?.actorKey === `user:${userC._id}` && c.hasConversation === false,
      ),
    ).toBe(true);

    // 4. Concurrent DM creation for Bob converges to 1 DM and list shows only 1 entry for Bob
    const [dm1, dm2] = await Promise.all([
      request(app)
        .post("/api/chat/conversations/direct")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ targetUserId: userB._id.toString() }),
      request(app)
        .post("/api/chat/conversations/direct")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ targetUserId: userB._id.toString() }),
    ]);
    expect(dm1.body.conversation._id).toBe(dm2.body.conversation._id);

    const listAfterDm = await request(app)
      .get("/api/chat/conversations")
      .set("Authorization", `Bearer ${tokenA}`);
    const bobEntries = listAfterDm.body.conversations.filter(
      (c) => c.peer?.actorKey === `user:${userB._id}`,
    );
    expect(bobEntries.length).toBe(1);
    expect(bobEntries[0].hasConversation).toBe(true);
    expect(bobEntries[0].conversationId).toBe(dm1.body.conversation._id);

    // 5. Removing Charlie removes him from friend-only list and emits update
    const removeRes = await request(app)
      .delete(`/api/friends/${friendshipId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(removeRes.status).toBe(200);

    const listAfterRemove = await request(app)
      .get("/api/chat/conversations")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(
      listAfterRemove.body.conversations.some(
        (c) => c.peer?.actorKey === `user:${userC._id}`,
      ),
    ).toBe(false);
  });
});
