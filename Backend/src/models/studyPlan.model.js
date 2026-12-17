import mongoose from "mongoose";

const studyPlanItemSchema = new mongoose.Schema(
  {
    itemId: { type: String, required: true },
    dateKey: { type: String, required: true },
    title: { type: String, required: true, maxlength: 140 },
    type: {
      type: String,
      enum: ["dsa", "system_design", "visualizer", "custom"],
      default: "dsa",
    },
    targetRoute: { type: String, default: "/study/dsa" },
    durationMinutes: { type: Number, default: 30, min: 5, max: 300 },
    priority: { type: String, enum: ["high", "medium", "low"], default: "medium" },
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
  },
  { _id: false },
);

const studyPlanSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    goal: { type: String, default: "", maxlength: 400 },
    targetDate: { type: String, default: "" },
    items: { type: [studyPlanItemSchema], default: [] },
  },
  { timestamps: true },
);

studyPlanSchema.index({ ownerId: 1, updatedAt: -1 });

const StudyPlan =
  mongoose.models.StudyPlan || mongoose.model("StudyPlan", studyPlanSchema);

export default StudyPlan;
