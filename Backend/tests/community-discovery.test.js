import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import app from "../src/app.js";
import config from "../src/config/config.js";
import Friendship from "../src/models/friendship.model.js";
import User from "../src/models/user.js";
import { createDirectConversation } from "../src/services/chat.service.js";
import { sendFriendRequest } from "../src/services/friend.service.js";

describe("Community User Discovery, Connections & Chat Reuse", () => {
  let mongoServer;
  let userA;
  let userB;
  let userC;
  let tokenA;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    userA = await User.create({
      firstName: "Alice",
      lastName: "Dev",
      username: "alice_dev",
      emailId: "alice-comm@example.com",
      password: "HashedPassword123!",
      role: "user",
      emailVerified: true,
    });

    userB = await User.create({
      firstName: "Bob",
      lastName: "Builder",
      username: "bob_b",
      bio: "Systems engineer",
      skills: ["Go", "Distributed Systems"],
      emailId: "bob-comm@example.com",
      password: "HashedPassword123!",
      role: "user",
      emailVerified: true,
    });

    userC = await User.create({
      firstName: "Charlie",
      username: "charlie_c",
      emailId: "charlie-comm@example.com",
      password: "HashedPassword123!",
      role: "user",
      emailVerified: true,
    });

    tokenA = jwt.sign(
      { _id: userA._id, emailId: userA.emailId, role: userA.role },
      config.JWT_SECRET,
      { expiresIn: "1h" },
    );
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  afterEach(async () => {
    await Friendship.deleteMany({});
  });

  it("requires authentication on /api/friends/discover", async () => {
    const res = await request(app).get("/api/friends/discover");
    expect(res.status).toBe(401);
  });

  it("returns paginated public user profiles excluding self and sensitive fields, and supports search", async () => {
    const res = await request(app)
      .get("/api/friends/discover?page=1&limit=10")
      .set("Authorization", `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.users.some((u) => u._id === String(userA._id))).toBe(false);

    const bob = res.body.users.find((u) => u._id === String(userB._id));
    expect(bob).toBeTruthy();
    expect(bob.username).toBe("bob_b");
    expect(bob.bio).toBe("Systems engineer");
    expect(bob.skills).toEqual(["Go", "Distributed Systems"]);
    // Sensitive fields must never be exposed
    expect(bob.emailId).toBeUndefined();
    expect(bob.password).toBeUndefined();
    expect(bob.googleId).toBeUndefined();

    const searchRes = await request(app)
      .get("/api/friends/discover?q=bob_b")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.users).toHaveLength(1);
    expect(searchRes.body.users[0]._id).toBe(String(userB._id));
  });

  it("blocks self-connection, prevents duplicate requests, and reuses existing 1-to-1 chat conversations", async () => {
    await expect(sendFriendRequest(userA._id, userA._id)).rejects.toMatchObject({
      statusCode: 400,
      code: "SELF_REQUEST",
    });

    const req1 = await sendFriendRequest(userA._id, userC._id);
    expect(req1.status).toBe("pending");

    await expect(sendFriendRequest(userA._id, userC._id)).rejects.toMatchObject({
      statusCode: 409,
      code: "DUPLICATE_REQUEST",
    });

    // Accepted friendship allows creating/reusing a single DM conversation
    await Friendship.findByIdAndUpdate(req1._id, { status: "accepted" });
    const actorA = {
      actorKey: `user:${userA._id}`,
      actorType: "individual",
      userId: userA._id,
      displayName: "Alice Dev",
    };

    const conv1 = await createDirectConversation(
      actorA,
      userC._id,
    );
    const conv2 = await createDirectConversation(
      actorA,
      userC._id,
    );
    expect(String(conv1._id)).toBe(String(conv2._id));
  });
});
