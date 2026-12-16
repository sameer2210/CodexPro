import mongoose from "mongoose";

const smsOtpSendQuotaSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    minuteWindowStart: {
      type: Date,
      required: true,
    },
    minuteCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    hourWindowStart: {
      type: Date,
      required: true,
    },
    hourCount: {
      type: Number,
      default: 0,
      min: 0,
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

smsOtpSendQuotaSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const SmsOtpSendQuota =
  mongoose.models.SmsOtpSendQuota ||
  mongoose.model("SmsOtpSendQuota", smsOtpSendQuotaSchema);

export default SmsOtpSendQuota;
