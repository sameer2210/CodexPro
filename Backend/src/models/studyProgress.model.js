import mongoose from "mongoose";

const studyProgressSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    category: {
      type: String,
      enum: ["languages", "dsa", "system-design", "visualizer"],
      required: true,
    },
    topicKey: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 80,
    },
    completed: {
      type: Boolean,
      default: false,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

studyProgressSchema.index(
  { ownerId: 1, category: 1, topicKey: 1 },
  { unique: true },
);

const StudyProgress =
  mongoose.models.StudyProgress ||
  mongoose.model("StudyProgress", studyProgressSchema);

export default StudyProgress;
