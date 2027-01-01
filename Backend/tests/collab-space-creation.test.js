import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import CollabInvitation from "../src/models/collabInvitation.model.js";
import Notification from "../src/models/notification.model.js";
import Project from "../src/models/project.model.js";
import User from "../src/models/user.js";
import {
  createRoomInvitation,
  ensureProjectCollabRoom,
} from "../src/services/collab.service.js";

describe("Collaboration Space Creation & Invitation Validation", () => {
  let mongoServer;
  let ownerUser;
  let inviteeUser;
  let ownerActor;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    ownerUser = await User.create({
      firstName: "Owner",
      emailId: "owner-space@example.com",
      password: "HashedPassword123!",
      role: "user",
      emailVerified: true,
    });

    inviteeUser = await User.create({
      firstName: "Invitee",
      emailId: "invitee-space@example.com",
      password: "HashedPassword123!",
      role: "user",
      emailVerified: true,
    });

    ownerActor = {
      actorKey: `user:${ownerUser._id}`,
      actorType: "individual",
      userId: ownerUser._id,
      displayName: "Owner",
      isAdmin: false,
    };
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  afterEach(async () => {
    await Promise.all([
      Project.deleteMany({}),
      CollabInvitation.deleteMany({}),
      Notification.deleteMany({}),
    ]);
  });

  it("ensures a linked collaboration room for a project and validates email invitations", async () => {
    const project = await Project.create({
      name: "Algorithms Pod",
      ownerType: "individual",
      ownerId: ownerUser._id,
      code: "// starter",
    });

    const room = await ensureProjectCollabRoom(project._id, ownerActor);
    expect(room.linkedProjectId.toString()).toBe(project._id.toString());
    expect(room.ownerActorKey).toBe(ownerActor.actorKey);

    // Invalid email rejected
    await expect(
      createRoomInvitation(room._id, ownerActor, {
        inviteeEmail: "not-an-email",
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_EMAIL",
    });

    // Already a member (owner) rejected
    await expect(
      createRoomInvitation(room._id, ownerActor, {
        inviteeEmail: ownerUser.emailId,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "ALREADY_MEMBER",
    });

    // Valid email invitation succeeds and creates a persistent notification
    const createdInv = await createRoomInvitation(room._id, ownerActor, {
      inviteeEmail: inviteeUser.emailId,
    });
    expect(createdInv.invitation.status).toBe("pending");
    expect(createdInv.invitation.inviteeEmail).toBe(inviteeUser.emailId);

    const notif = await Notification.findOne({
      recipientActorKey: `user:${inviteeUser._id}`,
      type: "collab_invitation",
    }).lean();
    expect(notif).toBeTruthy();
    expect(notif.entityId).toBe(String(createdInv.invitation._id));

    // Duplicate pending email invitation rejected
    await expect(
      createRoomInvitation(room._id, ownerActor, {
        inviteeEmail: inviteeUser.emailId,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "DUPLICATE_INVITATION",
    });
  });
});
