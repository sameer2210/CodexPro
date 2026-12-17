import mongoose from "mongoose";

const teamStudyAssignmentStatusSchema = new mongoose.Schema(
  {
    assignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TeamStudyAssignment",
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
    status: {
      type: String,
      enum: ["assigned", "in_progress", "completed"],
      default: "assigned",
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

teamStudyAssignmentStatusSchema.index(
  { assignmentId: 1, teamId: 1, memberId: 1 },
  { unique: true },
);
teamStudyAssignmentStatusSchema.index({ teamId: 1, memberId: 1 });

const TeamStudyAssignmentStatus =
  mongoose.models.TeamStudyAssignmentStatus ||
  mongoose.model("TeamStudyAssignmentStatus", teamStudyAssignmentStatusSchema);

export default TeamStudyAssignmentStatus;
