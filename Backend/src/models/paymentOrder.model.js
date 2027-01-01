import mongoose from "mongoose";

const { Schema } = mongoose;

const paymentOrderSchema = new Schema(
  {
    orderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    paymentId: {
      type: String,
      unique: true,
      sparse: true,
      default: undefined,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    plan: {
      type: String,
      enum: ["starter", "pro", "ultimate", "buy_tokens"],
      required: true,
    },
    amountInr: {
      type: Number,
      required: true,
      min: 1,
    },
    currency: {
      type: String,
      default: "INR",
      uppercase: true,
    },
    status: {
      type: String,
      enum: ["created", "paid", "failed", "refunded"],
      default: "created",
      index: true,
    },
    creditedAt: {
      type: Date,
      default: null,
    },
    refundedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

const PaymentOrder =
  mongoose.models.paymentOrder ||
  mongoose.model("paymentOrder", paymentOrderSchema);

export default PaymentOrder;
