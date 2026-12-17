import mongoose from "mongoose";

const systemDesignProgressSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    slug: { type: String, required: true },
    completed: { type: Boolean, default: false },
    bookmarked: { type: Boolean, default: false },
    bestQuizScore: { type: Number, default: 0 },
    totalQuizQuestions: { type: Number, default: 0 },
    lastAttemptAt: { type: Date, default: null },
  },
  { timestamps: true },
);

systemDesignProgressSchema.index({ ownerId: 1, slug: 1 }, { unique: true });

const SystemDesignProgress =
  mongoose.models.SystemDesignProgress ||
  mongoose.model("SystemDesignProgress", systemDesignProgressSchema);

export default SystemDesignProgress;
