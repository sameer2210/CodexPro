import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "project name is required"],
    },
    teamName: {
      type: String,
      lowercase: true,
      default: null,
      required: function () {
        return this.ownerType !== "individual";
      },
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      default: null,
      index: true,
    },
    ownerType: {
      type: String,
      enum: ["team", "individual"],
      default: "team",
    },
    collaborators: [
      {
        _id: false,
        userId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "user",
          required: true,
        },
        role: {
          type: String,
          enum: ["editor", "viewer"],
          default: "editor",
        },
        addedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    code: {
      type: String,
      default: "",
    },
    review: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  },
);

projectSchema.index({ "collaborators.userId": 1 });

const projectModel = mongoose.model("Project", projectSchema);
export default projectModel;
