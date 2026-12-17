import mongoose from "mongoose";

const arenaDailyProblemSchema = new mongoose.Schema(
  {
    dateKey: {
      type: String,
      required: true,
      unique: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    problemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "problem",
      required: true,
    },
    timezonePolicy: {
      type: String,
      default: "Asia/Kolkata",
    },
  },
  { timestamps: true },
);

const ArenaDailyProblem =
  mongoose.models.ArenaDailyProblem ||
  mongoose.model("ArenaDailyProblem", arenaDailyProblemSchema);

export default ArenaDailyProblem;
