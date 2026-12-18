import mongoose from "mongoose";

const { Schema } = mongoose;

const participantSchema = new Schema(
  {
    actorKey: {
      type: String,
      required: true,
      trim: true,
    },
    actorType: {
      type: String,
      enum: ["individual", "team"],
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },
    memberId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    teamName: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
    },
    role: {
      type: String,
      enum: ["owner", "editor", "viewer"],
      default: "editor",
    },
    status: {
      type: String,
      enum: ["active", "removed", "left"],
      default: "active",
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    leftAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false },
);

const collabRoomSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, "Room name is required"],
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    roomType: {
      type: String,
      enum: ["individual", "team"],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["active", "closed"],
      default: "active",
      index: true,
    },
    ownerActorKey: {
      type: String,
      required: true,
      index: true,
    },
    ownerUserId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      default: null,
      index: true,
    },
    teamId: {
      type: Schema.Types.ObjectId,
      ref: "Team",
      default: null,
      index: true,
    },
    teamName: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
      index: true,
    },
    createdByMemberId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    linkedProjectId: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      default: null,
    },
    language: {
      type: String,
      enum: ["javascript", "typescript", "python", "cpp", "java"],
      default: "javascript",
    },
    code: {
      type: String,
      default: "// Welcome to CodeX Collab Room\n",
      maxlength: 200000,
    },
    docVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxParticipants: {
      type: Number,
      default: 12,
      min: 2,
      max: 50,
    },
    participants: [participantSchema],
    closedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

collabRoomSchema.index({ roomType: 1, status: 1, updatedAt: -1 });
collabRoomSchema.index({ teamId: 1, status: 1, updatedAt: -1 });
collabRoomSchema.index({ "participants.actorKey": 1, status: 1 });

const CollabRoom =
  mongoose.models.CollabRoom || mongoose.model("CollabRoom", collabRoomSchema);
export default CollabRoom;
