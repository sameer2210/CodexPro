import mongoose from "mongoose";

const teamStudyAssignmentSchema = new mongoose.Schema(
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
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2000,
    },
    category: {
      type: String,
      enum: ["languages", "dsa", "system-design"],
      required: true,
    },
    topicKey: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 80,
    },
    resourceUrl: {
      type: String,
      trim: true,
      default: "",
      maxlength: 500,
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

teamStudyAssignmentSchema.index({ teamId: 1, createdAt: -1 });
teamStudyAssignmentSchema.index({ teamId: 1, targetMemberIds: 1 });

const TeamStudyAssignment =
  mongoose.models.TeamStudyAssignment ||
  mongoose.model("TeamStudyAssignment", teamStudyAssignmentSchema);

export default TeamStudyAssignment;
