import mongoose from "mongoose";

export const MAX_STUDY_FILE_BYTES = 256 * 1024; // 256 KB

const studyFileSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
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
    folderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudyFolder",
      default: null,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    nameLower: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 120,
    },
    content: {
      type: String,
      default: "",
      validate: {
        validator: (val) =>
          Buffer.byteLength(String(val || ""), "utf8") <= MAX_STUDY_FILE_BYTES,
        message: "Study file content exceeds 256 KB limit",
      },
    },
    language: {
      type: String,
      trim: true,
      lowercase: true,
      default: "markdown",
      maxlength: 32,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  { timestamps: true },
);

studyFileSchema.pre("validate", function (next) {
  if (this.name) {
    this.name = this.name.trim();
    this.nameLower = this.name.toLowerCase();
  }
  next();
});

studyFileSchema.index(
  { ownerId: 1, category: 1, topicKey: 1, folderId: 1, nameLower: 1 },
  { unique: true },
);
studyFileSchema.index({ ownerId: 1, folderId: 1 });

const StudyFile =
  mongoose.models.StudyFile || mongoose.model("StudyFile", studyFileSchema);

export default StudyFile;
