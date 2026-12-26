import mongoose from "mongoose";

const { Schema } = mongoose;

const collabInvitationSchema = new Schema(
  {
    roomId: {
      type: Schema.Types.ObjectId,
      ref: "CollabRoom",
      required: true,
      index: true,
    },
    roomType: {
      type: String,
      enum: ["individual", "team"],
      required: true,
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
    },
    invitedByActorKey: {
      type: String,
      required: true,
    },
    invitedByName: {
      type: String,
      required: true,
      trim: true,
    },
    inviteeUserId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      default: null,
      index: true,
    },
    inviteeEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
      index: true,
    },
    singleUse: {
      type: Boolean,
      default: true,
    },
    maxUses: {
      type: Number,
      default: 1,
      min: 1,
      max: 100,
    },
    useCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ["pending", "accepted", "rejected", "revoked", "expired"],
      default: "pending",
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    acceptedByActorKeys: {
      type: [String],
      default: [],
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true },
);

collabInvitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
collabInvitationSchema.index({ roomId: 1, inviteeUserId: 1, status: 1 });

const CollabInvitation =
  mongoose.models.CollabInvitation ||
  mongoose.model("CollabInvitation", collabInvitationSchema);
export default CollabInvitation;
