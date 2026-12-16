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

const projectModel = mongoose.model("Project", projectSchema);
export default projectModel;
