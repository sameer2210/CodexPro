import mongoose from "mongoose";

const studyRecommendationSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    mode: {
      type: String,
      enum: ["individual", "team"],
      required: true,
      default: "individual",
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      default: null,
    },
    roadmap: {
      type: [
        {
          category: String,
          topicKey: String,
          title: String,
          priority: String,
          reason: String,
        },
      ],
      default: [],
    },
    summary: {
      type: String,
      default: "",
      maxlength: 2000,
    },
    status: {
      type: String,
      enum: ["ready", "failed"],
      default: "ready",
    },
    errorReason: {
      type: String,
      default: "",
      maxlength: 300,
    },
    generatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true },
);

studyRecommendationSchema.index(
  { ownerId: 1, mode: 1, teamId: 1 },
  { unique: true },
);

const StudyRecommendation =
  mongoose.models.StudyRecommendation ||
  mongoose.model("StudyRecommendation", studyRecommendationSchema);

export default StudyRecommendation;
