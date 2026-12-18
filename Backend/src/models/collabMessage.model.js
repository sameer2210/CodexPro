import mongoose from "mongoose";

const { Schema } = mongoose;

const collabMessageSchema = new Schema(
  {
    roomId: {
      type: Schema.Types.ObjectId,
      ref: "CollabRoom",
      required: true,
      index: true,
    },
    senderActorKey: {
      type: String,
      required: true,
      trim: true,
    },
    senderName: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    type: {
      type: String,
      enum: ["user", "system"],
      default: "user",
    },
    clientMessageId: {
      type: String,
      trim: true,
      default: null,
    },
  },
  { timestamps: true },
);

collabMessageSchema.index({ roomId: 1, createdAt: -1 });
collabMessageSchema.index(
  { roomId: 1, senderActorKey: 1, clientMessageId: 1 },
  {
    unique: true,
    partialFilterExpression: { clientMessageId: { $type: "string" } },
  },
);

const CollabMessage =
  mongoose.models.CollabMessage ||
  mongoose.model("CollabMessage", collabMessageSchema);
export default CollabMessage;
