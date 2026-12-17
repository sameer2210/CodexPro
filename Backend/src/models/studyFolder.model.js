import mongoose from "mongoose";

const studyFolderSchema = new mongoose.Schema(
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
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    nameLower: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 100,
    },
    parentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudyFolder",
      default: null,
    },
  },
  { timestamps: true },
);

studyFolderSchema.pre("validate", function (next) {
  if (this.name) {
    this.name = this.name.trim();
    this.nameLower = this.name.toLowerCase();
  }
  next();
});

studyFolderSchema.index(
  { ownerId: 1, category: 1, topicKey: 1, parentId: 1, nameLower: 1 },
  { unique: true },
);
studyFolderSchema.index({ ownerId: 1, parentId: 1 });

const StudyFolder =
  mongoose.models.StudyFolder ||
  mongoose.model("StudyFolder", studyFolderSchema);

export default StudyFolder;
