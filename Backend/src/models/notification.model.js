import mongoose from "mongoose";

export const NOTIFICATION_TYPES = [
  "collab_invitation",
  "team_invitation",
  "friend_request",
  "friend_response",
  "chat_message",
  "project_update",
  "meeting_update",
  "system",
];

export const NOTIFICATION_ACTION_STATUSES = [
  "none",
  "pending",
  "accepted",
  "rejected",
  "expired",
];

const notificationSchema = new mongoose.Schema(
  {
    recipientActorKey: {
      type: String,
      required: true,
      index: true,
    },
    actorKey: {
      type: String,
      default: null,
    },
    actorName: {
      type: String,
      default: "CodeX",
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    message: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    entityType: {
      type: String,
      default: null,
    },
    entityId: {
      type: String,
      default: null,
    },
    route: {
      type: String,
      default: "/notifications",
    },
    actionStatus: {
      type: String,
      enum: NOTIFICATION_ACTION_STATUSES,
      default: "none",
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    read: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    idempotencyKey: {
      type: String,
      default: null,
    },
  },
  { timestamps: true },
);

notificationSchema.index({ recipientActorKey: 1, createdAt: -1 });
notificationSchema.index({ recipientActorKey: 1, read: 1, createdAt: -1 });
notificationSchema.index(
  { recipientActorKey: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  },
);

const Notification =
  mongoose.models.Notification ||
  mongoose.model("Notification", notificationSchema);

export default Notification;
