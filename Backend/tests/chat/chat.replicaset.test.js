import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import User from "../../src/models/user.js";
import Friendship from "../../src/models/friendship.model.js";
import ChatConversation from "../../src/models/chatConversation.model.js";
import ChatMessage from "../../src/models/chatMessage.model.js";
import {
  createDirectConversation,
  sendMessage,
} from "../../src/services/chat.service.js";

describe("Chat Persistence Replica-Set Transactions & Rollback", () => {
  let replSet;
  let userA;
  let userB;
  let actorA;
  let convId;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: "wiredTiger" },
    });
    await mongoose.connect(replSet.getUri());
    await Promise.all([
      Friendship.init(),
      ChatConversation.init(),
      ChatMessage.init(),
    ]);
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) {
      await replSet.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Friendship.deleteMany({}),
      ChatConversation.deleteMany({}),
      ChatMessage.deleteMany({}),
    ]);

    userA = await User.create({
      firstName: "ReplicaA",
      emailId: "replicaa@chat.test",
      password: "Password@123",
    });
    userB = await User.create({
      firstName: "ReplicaB",
      emailId: "replicab@chat.test",
      password: "Password@123",
    });

    await Friendship.create({
      requesterId: userA._id,
      recipientId: userB._id,
      pairKey: [userA._id.toString(), userB._id.toString()].sort().join("_"),
      status: "accepted",
      respondedAt: new Date(),
    });

    actorA = {
      actorType: "individual",
      actorKey: `user:${userA._id}`,
      userId: userA._id,
      displayName: "ReplicaA",
      isAdmin: false,
    };

    const conv = await createDirectConversation(actorA, userB._id.toString());
    convId = conv._id;
  });

  test("allocates monotonic seq atomically in replica-set transaction and handles concurrent duplicate clientMessageId", async () => {
    const results = await Promise.all([
      sendMessage(convId, actorA, { body: "Tx 1", clientMessageId: "tx-dup" }),
      sendMessage(convId, actorA, { body: "Tx 1", clientMessageId: "tx-dup" }),
    ]);
    const r3 = await sendMessage(convId, actorA, { body: "Tx 2", clientMessageId: "tx-2" });
    expect(r3.message.seq).toBe(2);

    const persisted = await ChatMessage.find({ conversationId: convId })
      .sort({ seq: 1 })
      .lean();
    expect(persisted.length).toBe(2);
    expect(results.some((r) => r.duplicate)).toBe(true);

    const conv = await ChatConversation.findById(convId).lean();
    expect(conv.lastMessage.seq).toBe(2);
  });

  test("rolls back lastSeq increment when ChatMessage persistence fails inside transaction", async () => {
    const spyCreate = ChatMessage.create;
    ChatMessage.create = async () => {
      throw new Error("Simulated write failure inside transaction");
    };

    try {
      await expect(
        sendMessage(convId, actorA, { body: "Should rollback" }),
      ).rejects.toThrow("Simulated write failure inside transaction");
    } finally {
      ChatMessage.create = spyCreate;
    }

    const convAfterRollback = await ChatConversation.findById(convId).lean();
    expect(convAfterRollback.lastSeq).toBe(0);
    expect(convAfterRollback.lastMessage).toBeNull();
  });
});
