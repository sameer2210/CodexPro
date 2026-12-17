import mongoose from "mongoose";

const dailyTaskItemSchema = new mongoose.Schema(
  {
    taskId: { type: String, required: true },
    type: {
      type: String,
      enum: ["dsa_practice", "dsa_visualizer", "system_design", "potd", "revision"],
      required: true,
    },
    title: { type: String, required: true, maxlength: 140 },
    description: { type: String, default: "", maxlength: 300 },
    targetId: { type: String, default: "" },
    targetRoute: { type: String, default: "/study/dsa" },
    durationMinutes: { type: Number, default: 20, min: 5, max: 180 },
    priority: { type: String, enum: ["high", "medium", "low"], default: "medium" },
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
  },
  { _id: false },
);

const studyDailyTaskSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    dateKey: { type: String, required: true },
    mode: { type: String, enum: ["individual", "team"], default: "individual" },
    status: {
      type: String,
      enum: ["PENDING", "GENERATING", "READY", "FALLBACK_READY", "FAILED"],
      default: "PENDING",
    },
    source: {
      type: String,
      enum: ["ai_generated", "deterministic_fallback"],
      default: "deterministic_fallback",
    },
    leaseExpiresAt: { type: Date, default: null },
    regeneratedCount: { type: Number, default: 0 },
    tasks: { type: [dailyTaskItemSchema], default: [] },
  },
  { timestamps: true },
);

studyDailyTaskSchema.index(
  { ownerId: 1, dateKey: 1, mode: 1 },
  { unique: true },
);

const StudyDailyTask =
  mongoose.models.StudyDailyTask ||
  mongoose.model("StudyDailyTask", studyDailyTaskSchema);

export default StudyDailyTask;
