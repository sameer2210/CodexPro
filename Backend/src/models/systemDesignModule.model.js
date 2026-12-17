import mongoose from "mongoose";

const quizQuestionSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    prompt: { type: String, required: true },
    options: { type: [String], required: true },
    correctIndex: { type: Number, required: true },
    explanation: { type: String, default: "" },
  },
  { _id: false },
);

const systemDesignModuleSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true },
    category: {
      type: String,
      enum: ["fundamentals", "scalability", "databases", "distributed", "case-studies"],
      required: true,
    },
    summary: { type: String, required: true },
    sections: [
      {
        heading: { type: String, required: true },
        body: { type: String, required: true },
      },
    ],
    diagramNodes: [
      {
        id: String,
        label: String,
        role: String,
      },
    ],
    diagramEdges: [
      {
        from: String,
        to: String,
        label: String,
      },
    ],
    quiz: { type: [quizQuestionSchema], default: [] },
    version: { type: Number, default: 1 },
  },
  { timestamps: true },
);

const SystemDesignModule =
  mongoose.models.SystemDesignModule ||
  mongoose.model("SystemDesignModule", systemDesignModuleSchema);

export default SystemDesignModule;
