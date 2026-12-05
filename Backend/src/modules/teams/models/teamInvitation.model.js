import mongoose from "mongoose";

const { Schema } = mongoose;

const teamInvitationSchema = new Schema(
  {
    teamId: {
      type: Schema.Types.ObjectId,
      ref: "Team",
      required: true,
      index: true,
    },
    teamName: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    inviterId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    inviterName: {
      type: String,
      required: true,
      trim: true,
    },
    inviteeEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
      index: true,
    },
    role: {
      type: String,
      enum: ["moderator", "member"],
      default: "member",
    },
    status: {
      type: String,
      enum: ["pending", "accepted", "revoked", "expired"],
      default: "pending",
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    acceptedBy: {
      type: String,
      default: null,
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

teamInvitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
teamInvitationSchema.index({ teamId: 1, inviteeEmail: 1, status: 1 });

const TeamInvitation =
  mongoose.models.TeamInvitation ||
  mongoose.model("TeamInvitation", teamInvitationSchema);
export default TeamInvitation;
