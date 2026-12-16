import mongoose from "mongoose";

const smsOtpSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    otpHash: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "verified", "expired", "invalidated"],
      default: "pending",
    },
    resendCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    verifyAttempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    lastSentAt: {
      type: Date,
      default: Date.now,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    providerRequestId: {
      type: String,
      default: null,
    },
  },
  { timestamps: true },
);

smsOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
smsOtpSchema.index({ phone: 1, status: 1 });
smsOtpSchema.index({ phone: 1, createdAt: -1 });

const SmsOtp =
  mongoose.models.SmsOtp || mongoose.model("SmsOtp", smsOtpSchema);

export default SmsOtp;
