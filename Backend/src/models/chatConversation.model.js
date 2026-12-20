import mongoose from "mongoose";

const { Schema } = mongoose;

const chatParticipantSchema = new Schema(
  {
    actorKey: {
      type: String,
      required: true,
      trim: true,
    },
    actorType: {
      type: String,
      enum: ["individual", "team"],
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },
    memberId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    teamName: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
    },
    role: {
      type: String,
      enum: ["admin", "member"],
      default: "member",
    },
    status: {
      type: String,
      enum: ["active", "removed", "left"],
      default: "active",
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    leftAt: {
      type: Date,
      default: null,
    },
    lastDeliveredSeq: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastReadSeq: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastReadAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false },
);

const lastMessageSchema = new Schema(
  {
    messageId: { type: Schema.Types.ObjectId, ref: "ChatMessage" },
    seq: { type: Number, required: true },
    senderActorKey: { type: String, required: true },
    senderName: { type: String, required: true },
    preview: { type: String, default: "" },
    type: { type: String, enum: ["user", "system"], default: "user" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const chatConversationSchema = new Schema(
  {
    type: {
      type: String,
      enum: ["direct", "group"],
      required: true,
      index: true,
    },
    scope: {
      type: String,
      enum: ["individual", "team"],
      required: true,
      index: true,
    },
    dmPairKey: {
      type: String,
      default: undefined,
    },
    name: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "",
    },
    description: {
      type: String,
      trim: true,
      maxlength: 400,
      default: "",
    },
    teamId: {
      type: Schema.Types.ObjectId,
      ref: "Team",
      default: null,
      index: true,
    },
    teamName: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },
    createdByActorKey: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["active", "archived"],
      default: "active",
      index: true,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    lastSeq: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastMessage: {
      type: lastMessageSchema,
      default: null,
    },
    participants: [chatParticipantSchema],
  },
  { timestamps: true },
);

chatConversationSchema.index(
  { dmPairKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      type: "direct",
      dmPairKey: { $type: "string" },
    },
  },
);
chatConversationSchema.index({ "participants.actorKey": 1, updatedAt: -1 });
chatConversationSchema.index({ teamId: 1, status: 1, updatedAt: -1 });

const ChatConversation =
  mongoose.models.ChatConversation ||
  mongoose.model("ChatConversation", chatConversationSchema);
export default ChatConversation;
