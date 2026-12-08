import mongoose from "mongoose";

const { Schema } = mongoose;

const otpVerificationSchema = new Schema(
  {
    channel: {
      type: String,
      enum: ["email", "mobile"],
      required: true,
      index: true,
    },
    identifier: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    purpose: {
      type: String,
      enum: ["verify", "login", "link"],
      default: "verify",
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },
    otpHash: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
      max: 10,
    },
    usedAt: {
      type: Date,
      default: null,
    },
    deliveryFailed: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

otpVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
otpVerificationSchema.index({ channel: 1, identifier: 1, usedAt: 1 });

const OtpVerification =
  mongoose.models.OtpVerification ||
  mongoose.model("OtpVerification", otpVerificationSchema);

export default OtpVerification;
