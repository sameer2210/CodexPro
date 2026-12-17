import mongoose from "mongoose";
const { Schema } = mongoose;

const ContestSchema = new Schema(
  {
    name: { type: String, required: true },
    description: { type: String },
    problems: [
      {
        type: Schema.Types.ObjectId,
        ref: "problem",
        required: true,
      },
    ],
    startTime: {
      type: Date,
      required: true,
    },
    endTime: {
      type: Date,
      required: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    participants: [
      {
        type: Schema.Types.ObjectId,
        ref: "user",
      },
    ],
    teamRegistrations: [
      {
        teamId: {
          type: Schema.Types.ObjectId,
          ref: "Team",
          required: true,
        },
        memberId: {
          type: Schema.Types.ObjectId,
          required: true,
        },
        userId: {
          type: Schema.Types.ObjectId,
          ref: "user",
          required: true,
        },
        username: {
          type: String,
          trim: true,
        },
        registeredAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    date: String,
    isPublic: { type: Boolean, default: true },
    status: {
      type: String,
      enum: [
        "draft",
        "scheduled",
        "registration_open",
        "registration_closed",
        "live",
        "paused",
        "completed",
        "cancelled",
      ],
    },
    registrationOpenAt: { type: Date },
    registrationCloseAt: { type: Date },
    pausedAt: { type: Date },
    pausedDurationMs: { type: Number, default: 0 },
    cancelledAt: { type: Date },
  },
  { timestamps: true },
);

ContestSchema.index({ startTime: 1, endTime: 1 });
ContestSchema.index({ "teamRegistrations.teamId": 1 });

const Contest =
  mongoose.models.contest || mongoose.model("contest", ContestSchema);
export default Contest;
