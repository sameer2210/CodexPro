import mongoose from "mongoose";

const { Schema } = mongoose;

const friendshipSchema = new Schema(
  {
    requesterId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    recipientId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    pairKey: {
      type: String,
      required: true,
      unique: true,
    },
    status: {
      type: String,
      enum: ["pending", "accepted", "rejected", "blocked"],
      default: "pending",
      index: true,
    },
    blockedBy: {
      type: Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },
  },
  { timestamps: true },
);

friendshipSchema.index({ recipientId: 1, status: 1 });
friendshipSchema.index({ requesterId: 1, status: 1 });

const Friendship =
  mongoose.models.Friendship || mongoose.model("Friendship", friendshipSchema);
export default Friendship;
