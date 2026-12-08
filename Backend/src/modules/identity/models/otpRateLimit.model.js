import mongoose from "mongoose";

const { Schema } = mongoose;

const otpRateLimitSchema = new Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
    },
    windowStart: {
      type: Date,
      required: true,
    },
    attemptCount: {
      type: Number,
      required: true,
      default: 0,
    },
    cooldownUntil: {
      type: Date,
      default: null,
    },
    inFlightUntil: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true },
);

otpRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const OtpRateLimit =
  mongoose.models.OtpRateLimit ||
  mongoose.model("OtpRateLimit", otpRateLimitSchema);

export default OtpRateLimit;
