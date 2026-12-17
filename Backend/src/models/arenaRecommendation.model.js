import mongoose from "mongoose";

const arenaRecommendationSchema = new mongoose.Schema(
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
    weakTopics: {
      type: [String],
      default: [],
    },
    recommendations: {
      type: [
        {
          problemId: { type: mongoose.Schema.Types.ObjectId, ref: "problem" },
          reason: String,
        },
      ],
      default: [],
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

arenaRecommendationSchema.index(
  { ownerId: 1, mode: 1, teamId: 1 },
  { unique: true },
);

const ArenaRecommendation =
  mongoose.models.ArenaRecommendation ||
  mongoose.model("ArenaRecommendation", arenaRecommendationSchema);

export default ArenaRecommendation;
