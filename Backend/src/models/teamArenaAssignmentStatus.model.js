import mongoose from "mongoose";

const teamArenaAssignmentStatusSchema = new mongoose.Schema(
  {
    assignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TeamArenaAssignment",
      required: true,
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      required: true,
    },
    memberId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    problemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "problem",
      required: true,
    },
    status: {
      type: String,
      enum: ["assigned", "attempted", "solved"],
      default: "assigned",
    },
    solvedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

teamArenaAssignmentStatusSchema.index(
  { assignmentId: 1, teamId: 1, memberId: 1 },
  { unique: true },
);
teamArenaAssignmentStatusSchema.index({ teamId: 1, memberId: 1, problemId: 1 });

const TeamArenaAssignmentStatus =
  mongoose.models.TeamArenaAssignmentStatus ||
  mongoose.model("TeamArenaAssignmentStatus", teamArenaAssignmentStatusSchema);

export default TeamArenaAssignmentStatus;
