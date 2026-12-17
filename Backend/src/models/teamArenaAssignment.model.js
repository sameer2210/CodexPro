import mongoose from "mongoose";

const teamArenaAssignmentSchema = new mongoose.Schema(
  {
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      required: true,
      index: true,
    },
    createdByMemberId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    problemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "problem",
      required: true,
    },
    title: {
      type: String,
      trim: true,
      default: "",
      maxlength: 140,
    },
    scope: {
      type: String,
      enum: ["team", "member"],
      required: true,
      default: "team",
    },
    targetMemberIds: {
      type: [mongoose.Schema.Types.ObjectId],
      default: [],
    },
    dueDate: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

teamArenaAssignmentSchema.index({ teamId: 1, createdAt: -1 });
teamArenaAssignmentSchema.index({ teamId: 1, targetMemberIds: 1 });

const TeamArenaAssignment =
  mongoose.models.TeamArenaAssignment ||
  mongoose.model("TeamArenaAssignment", teamArenaAssignmentSchema);

export default TeamArenaAssignment;
