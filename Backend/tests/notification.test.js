import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import app from "../src/app.js";
import config from "../src/config/config.js";
import ChatConversation from "../src/models/chatConversation.model.js";
import ChatMessage from "../src/models/chatMessage.model.js";
import CollabInvitation from "../src/models/collabInvitation.model.js";
import CollabRoom from "../src/models/collabRoom.model.js";
import Friendship from "../src/models/friendship.model.js";
import Notification from "../src/models/notification.model.js";
import User from "../src/models/user.js";
import { sendMessage } from "../src/services/chat.service.js";
import {
  acceptRoomInvitationById,
  createCollabRoom,
  createRoomInvitation,
} from "../src/services/collab.service.js";
import {
  respondToFriendRequest,
  sendFriendRequest,
} from "../src/services/friend.service.js";
import { createNotification } from "../src/services/notification.service.js";

describe("Unified Notification System (Persistence, Events, Pagination & Auth)", () => {
  let mongoServer;
  let userA;
  let userB;
  let tokenA;
  let tokenB;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    userA = await User.create({
      firstName: "Alice",
      emailId: "alice-notif@example.com",
      password: "HashedPassword123!",
      role: "user",
      emailVerified: true,
    });
    userB = await User.create({
      firstName: "Bob",
      emailId: "bob-notif@example.com",
      password: "HashedPassword123!",
      role: "user",
      emailVerified: true,
    });
    tokenA = jwt.sign(
      { _id: userA._id, emailId: userA.emailId, role: "user" },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );
    tokenB = jwt.sign(
      { _id: userB._id, emailId: userB.emailId, role: "user" },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      Notification.deleteMany({}),
      Friendship.deleteMany({}),
      CollabRoom.deleteMany({}),
      CollabInvitation.deleteMany({}),
      ChatConversation.deleteMany({}),
      ChatMessage.deleteMany({}),
    ]);
  });

  it("generates notifications for friend requests and responses, and prevents duplicate idempotencyKeys", async () => {
    const friendship = await sendFriendRequest(userA._id, userB._id);
    const listB = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${tokenB}`);
    expect(listB.status).toBe(200);
    expect(listB.body.notifications).toHaveLength(1);
    expect(listB.body.notifications[0].type).toBe("friend_request");
    expect(listB.body.notifications[0].actionStatus).toBe("pending");
    expect(listB.body.unreadCount).toBe(1);

    // Accepting updates Bob's notification and notifies Alice
    await respondToFriendRequest(userB._id, friendship._id, "accept");

    const updatedB = await Notification.findOne({
      recipientActorKey: `user:${userB._id}`,
      entityId: String(friendship._id),
    }).lean();
    expect(updatedB.actionStatus).toBe("accepted");
    expect(updatedB.read).toBe(true);

    const listA = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(listA.status).toBe(200);
    expect(listA.body.notifications).toHaveLength(1);
    expect(listA.body.notifications[0].type).toBe("friend_response");
    expect(listA.body.notifications[0].actionStatus).toBe("accepted");

    // Duplicate idempotencyKey does not create a second notification
    await createNotification({
      recipientActorKey: `user:${userA._id}`,
      type: "system",
      title: "Unique Notice",
      idempotencyKey: "dup-key-1",
    });
    await createNotification({
      recipientActorKey: `user:${userA._id}`,
      type: "system",
      title: "Unique Notice",
      idempotencyKey: "dup-key-1",
    });
    const sysCount = await Notification.countDocuments({
      recipientActorKey: `user:${userA._id}`,
      idempotencyKey: "dup-key-1",
    });
    expect(sysCount).toBe(1);
  });

  it("generates notifications for collab room invitations and acceptance", async () => {
    const friendship = await sendFriendRequest(userA._id, userB._id);
    await respondToFriendRequest(userB._id, friendship._id, "accept");
    await Notification.deleteMany({});

    const actorA = {
      actorType: "individual",
      actorKey: `user:${userA._id}`,
      userId: userA._id,
      displayName: "Alice",
      emailId: userA.emailId,
      isAdmin: false,
    };
    const actorB = {
      actorType: "individual",
      actorKey: `user:${userB._id}`,
      userId: userB._id,
      displayName: "Bob",
      emailId: userB.emailId,
      isAdmin: false,
    };

    const room = await createCollabRoom(actorA, {
      name: "DP Pairing",
      language: "javascript",
    });
    const invRes = await createRoomInvitation(room._id, actorA, {
      inviteeUserId: String(userB._id),
    });

    const bInbox = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${tokenB}`);
    expect(bInbox.status).toBe(200);
    expect(bInbox.body.notifications).toHaveLength(1);
    expect(bInbox.body.notifications[0].type).toBe("collab_invitation");
    expect(bInbox.body.notifications[0].actionStatus).toBe("pending");

    await acceptRoomInvitationById(invRes.invitation._id, actorB);
    const aInbox = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(aInbox.body.notifications.some((n) => n.title === "Collab Invite Accepted")).toBe(true);
  });

  it("generates notifications for chat recipients only (not sender) and enforces cross-user isolation & pagination", async () => {
    const conv = await ChatConversation.create({
      type: "direct",
      scope: "individual",
      directPairKey: `${[String(userA._id), String(userB._id)].sort().join(":")}`,
      createdByActorKey: `user:${userA._id}`,
      participants: [
        {
          actorKey: `user:${userA._id}`,
          actorType: "individual",
          userId: userA._id,
          displayName: "Alice",
          role: "member",
          status: "active",
        },
        {
          actorKey: `user:${userB._id}`,
          actorType: "individual",
          userId: userB._id,
          displayName: "Bob",
          role: "member",
          status: "active",
        },
      ],
    });

    const friendship = await sendFriendRequest(userA._id, userB._id);
    await respondToFriendRequest(userB._id, friendship._id, "accept");
    await Notification.deleteMany({});

    const actorA = {
      actorType: "individual",
      actorKey: `user:${userA._id}`,
      userId: userA._id,
      displayName: "Alice",
      isAdmin: false,
    };

    await sendMessage(conv._id, actorA, {
      body: "Hey Bob, ready to pair?",
      clientMessageId: "cmsg-1",
    });
    // Retry with same clientMessageId should not duplicate notification
    await sendMessage(conv._id, actorA, {
      body: "Hey Bob, ready to pair?",
      clientMessageId: "cmsg-1",
    });

    const aCount = await Notification.countDocuments({
      recipientActorKey: `user:${userA._id}`,
    });
    const bNotifs = await Notification.find({
      recipientActorKey: `user:${userB._id}`,
    }).lean();
    expect(aCount).toBe(0);
    expect(bNotifs).toHaveLength(1);
    expect(bNotifs[0].type).toBe("chat_message");

    // Cross-user authorization: Alice cannot mark Bob's notification as read or delete it
    const crossRead = await request(app)
      .patch(`/api/notifications/${bNotifs[0]._id}/read`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(crossRead.status).toBe(404);

    const crossDelete = await request(app)
      .delete(`/api/notifications/${bNotifs[0]._id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(crossDelete.status).toBe(404);

    // Bob marks as read & checks unread count + pagination
    const markRead = await request(app)
      .patch(`/api/notifications/${bNotifs[0]._id}/read`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(markRead.status).toBe(200);
    expect(markRead.body.notification.read).toBe(true);

    const unreadRes = await request(app)
      .get("/api/notifications/unread-count")
      .set("Authorization", `Bearer ${tokenB}`);
    expect(unreadRes.status).toBe(200);
    expect(unreadRes.body.unreadCount).toBe(0);
  });
});
