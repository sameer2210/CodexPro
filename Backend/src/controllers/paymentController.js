import crypto from "crypto";
import razorpay from "../config/payGateway.js";
import PaymentOrder from "../models/paymentOrder.model.js";
import User from "../models/user.js";
import logger, { securityLogger } from "../utils/logger.js";

export const PLAN_PRICES = Object.freeze({
  starter: { amountInr: 199, tokens: 100, isPremium: true },
  pro: { amountInr: 499, tokens: 300, isPremium: true },
  ultimate: { amountInr: 799, tokens: 1000, isPremium: true },
  buy_tokens: { amountInr: 99, tokens: 100, isPremium: false },
});

const HEX_64_REGEX = /^[a-f0-9]{64}$/i;

const timingSafeHexEqual = (expectedHex, providedHex) => {
  if (
    typeof expectedHex !== "string" ||
    typeof providedHex !== "string" ||
    !HEX_64_REGEX.test(expectedHex) ||
    !HEX_64_REGEX.test(providedHex)
  ) {
    return false;
  }
  const bufA = Buffer.from(expectedHex.toLowerCase(), "hex");
  const bufB = Buffer.from(providedHex.toLowerCase(), "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

const creditUserForOrder = async (userId, order, paymentId) => {
  const planConfig = PLAN_PRICES[order.plan];
  const updateOps = {
    $inc: { tokensLeft: planConfig.tokens },
    $push: {
      paymentHistory: {
        orderId: order.orderId,
        paymentId,
        amount: order.amountInr,
        plan: order.plan,
      },
    },
  };
  if (planConfig.isPremium) {
    updateOps.$set = {
      isPremium: true,
      premiumExpiry: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      premiumPlan: order.plan,
    };
  }

  return User.findOneAndUpdate(
    {
      _id: userId,
      "paymentHistory.paymentId": { $ne: paymentId },
    },
    updateOps,
    { new: true },
  );
};

export const createOrder = async (req, res) => {
  try {
    const { plan } = req.body || {};
    const authenticatedUserId = req.result?._id || req.user?._id;
    if (!authenticatedUserId) {
      return res
        .status(401)
        .json({ success: false, msg: "Authentication required" });
    }

    const planConfig = PLAN_PRICES[plan];
    if (!planConfig) {
      return res.status(400).json({
        success: false,
        msg: "Invalid plan selected.",
      });
    }

    const amount = planConfig.amountInr * 100;
    const options = {
      amount,
      currency: "INR",
      receipt: `receipt_${Date.now()}`,
      payment_capture: 1,
      notes: {
        plan,
        userId: String(authenticatedUserId),
        created_at: new Date().toISOString(),
      },
    };

    const order = await razorpay.orders.create(options);

    await PaymentOrder.create({
      orderId: order.id,
      userId: authenticatedUserId,
      plan,
      amountInr: planConfig.amountInr,
      currency: order.currency || "INR",
      status: "created",
    });

    return res.status(200).json({
      success: true,
      ...order,
    });
  } catch (err) {
    logger.error({ err, requestId: req?.id }, "Razorpay Order Creation Failed");
    return res.status(500).json({
      success: false,
      msg: "Order creation failed",
    });
  }
};

export const verifyOrder = async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      plan,
      amount,
      currency,
    } = req.body || {};

    const authenticatedUserId = req.result?._id || req.user?._id;
    if (!authenticatedUserId) {
      return res.status(401).json({
        success: false,
        msg: "Authentication required",
      });
    }

    if (
      typeof razorpay_order_id !== "string" ||
      typeof razorpay_payment_id !== "string" ||
      typeof razorpay_signature !== "string" ||
      !razorpay_order_id.trim() ||
      !razorpay_payment_id.trim() ||
      !razorpay_signature.trim()
    ) {
      return res.status(400).json({
        success: false,
        msg: "Missing or invalid required fields for verification",
      });
    }

    const razorpaySecret = process.env.RAZORPAY_SECRET;
    if (!razorpaySecret) {
      return res.status(500).json({
        success: false,
        msg: "Payment configuration error",
      });
    }

    const generatedSignature = crypto
      .createHmac("sha256", razorpaySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (!timingSafeHexEqual(generatedSignature, razorpay_signature)) {
      securityLogger.warn(
        {
          event: "payment_signature_mismatch",
          userId: String(authenticatedUserId),
          requestId: req?.id,
        },
        "Payment signature verification failed",
      );
      return res.status(400).json({
        success: false,
        msg: "Payment signature verification failed",
      });
    }

    const order = await PaymentOrder.findOne({ orderId: razorpay_order_id });
    if (!order) {
      return res.status(404).json({
        success: false,
        msg: "Payment order not found",
      });
    }

    if (String(order.userId) !== String(authenticatedUserId)) {
      securityLogger.warn(
        {
          event: "payment_idor_attempt",
          userId: String(authenticatedUserId),
          orderId: razorpay_order_id,
          requestId: req?.id,
        },
        "Cross-user payment verification blocked",
      );
      return res.status(403).json({
        success: false,
        msg: "Not authorized to verify this payment order",
      });
    }

    // Reject plan, amount, or currency tampering against server-stored order
    if (plan !== undefined && plan !== order.plan) {
      return res.status(400).json({
        success: false,
        msg: "Payment plan mismatch",
      });
    }
    if (amount !== undefined && Number(amount) !== order.amountInr * 100) {
      return res.status(400).json({
        success: false,
        msg: "Payment amount mismatch",
      });
    }
    if (
      currency !== undefined &&
      String(currency).toUpperCase() !== order.currency
    ) {
      return res.status(400).json({
        success: false,
        msg: "Payment currency mismatch",
      });
    }

    if (order.status === "paid") {
      if (order.paymentId === razorpay_payment_id) {
        const existingUser = await User.findById(authenticatedUserId).select(
          "isPremium tokensLeft premiumExpiry premiumPlan",
        );
        return res.status(200).json({
          success: true,
          alreadyProcessed: true,
          msg: "Payment already verified",
          user: existingUser
            ? {
                isPremium: existingUser.isPremium,
                tokensLeft: existingUser.tokensLeft,
                premiumExpiry: existingUser.premiumExpiry,
                premiumPlan: existingUser.premiumPlan,
              }
            : null,
        });
      }
      return res.status(409).json({
        success: false,
        msg: "Payment order already paid with another payment ID",
      });
    }

    if (order.status === "failed" || order.status === "refunded") {
      return res.status(409).json({
        success: false,
        msg: `Cannot verify order in ${order.status} state`,
      });
    }

    // Check if paymentId was already used on another order
    const existingPayment = await PaymentOrder.exists({
      paymentId: razorpay_payment_id,
      orderId: { $ne: razorpay_order_id },
    });
    if (existingPayment) {
      return res.status(409).json({
        success: false,
        msg: "Payment ID has already been processed",
      });
    }

    let claimedOrder;
    try {
      claimedOrder = await PaymentOrder.findOneAndUpdate(
        { _id: order._id, status: "created" },
        {
          $set: {
            status: "paid",
            paymentId: razorpay_payment_id,
            creditedAt: new Date(),
          },
        },
        { new: true },
      );
    } catch (err) {
      if (err?.code === 11000) {
        return res.status(409).json({
          success: false,
          msg: "Payment has already been processed",
        });
      }
      throw err;
    }

    if (!claimedOrder) {
      // Concurrent request won the race; return idempotent 200 if same paymentId
      const latest = await PaymentOrder.findById(order._id).lean();
      if (latest?.status === "paid" && latest.paymentId === razorpay_payment_id) {
        const existingUser = await User.findById(authenticatedUserId).select(
          "isPremium tokensLeft premiumExpiry premiumPlan",
        );
        return res.status(200).json({
          success: true,
          alreadyProcessed: true,
          msg: "Payment already verified",
          user: existingUser
            ? {
                isPremium: existingUser.isPremium,
                tokensLeft: existingUser.tokensLeft,
                premiumExpiry: existingUser.premiumExpiry,
                premiumPlan: existingUser.premiumPlan,
              }
            : null,
        });
      }
      return res.status(409).json({
        success: false,
        msg: "Payment could not be claimed",
      });
    }

    let updatedUser = null;
    try {
      updatedUser = await creditUserForOrder(
        authenticatedUserId,
        claimedOrder,
        razorpay_payment_id,
      );
    } catch (userErr) {
      // Roll back order claim so DB failures do not leave partial state
      await PaymentOrder.updateOne(
        { _id: claimedOrder._id, paymentId: razorpay_payment_id },
        { $set: { status: "created", creditedAt: null }, $unset: { paymentId: 1 } },
      ).catch(() => {});
      throw userErr;
    }

    if (!updatedUser) {
      await PaymentOrder.updateOne(
        { _id: claimedOrder._id, paymentId: razorpay_payment_id },
        { $set: { status: "created", creditedAt: null }, $unset: { paymentId: 1 } },
      ).catch(() => {});
      return res.status(409).json({
        success: false,
        msg: "User not found or payment already credited",
      });
    }

    const planConfig = PLAN_PRICES[claimedOrder.plan];
    return res.status(200).json({
      success: true,
      msg: planConfig.isPremium
        ? "Premium activated successfully"
        : "Tokens added successfully",
      user: {
        isPremium: updatedUser.isPremium,
        tokensLeft: updatedUser.tokensLeft,
        premiumExpiry: updatedUser.premiumExpiry,
        premiumPlan: updatedUser.premiumPlan,
      },
    });
  } catch (err) {
    logger.error({ err, requestId: req?.id }, "Error verifying payment");
    return res.status(500).json({
      success: false,
      msg: "Payment verification failed",
    });
  }
};

export const handleWebhook = async (req, res) => {
  try {
    const webhookSecret =
      process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_SECRET;
    if (!webhookSecret) {
      return res
        .status(500)
        .json({ success: false, msg: "Webhook configuration error" });
    }

    const signature = req.headers["x-razorpay-signature"];
    const rawBody =
      typeof req.rawBody === "string"
        ? req.rawBody
        : JSON.stringify(req.body || {});

    const expected = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    if (!timingSafeHexEqual(expected, signature)) {
      securityLogger.warn(
        { event: "payment_webhook_signature_mismatch", requestId: req?.id },
        "Invalid Razorpay webhook signature",
      );
      return res
        .status(400)
        .json({ success: false, msg: "Invalid webhook signature" });
    }

    const event = req.body?.event;
    const paymentEntity = req.body?.payload?.payment?.entity;
    const refundEntity = req.body?.payload?.refund?.entity;

    if (event === "payment.captured" && paymentEntity) {
      const order = await PaymentOrder.findOne({
        orderId: paymentEntity.order_id,
      });
      if (!order) {
        return res.status(200).json({ success: true, ignored: true });
      }
      if (
        Number(paymentEntity.amount) !== order.amountInr * 100 ||
        String(paymentEntity.currency || "").toUpperCase() !== order.currency
      ) {
        return res.status(400).json({ success: false, msg: "Order mismatch" });
      }
      if (order.status === "created") {
        const claimed = await PaymentOrder.findOneAndUpdate(
          { _id: order._id, status: "created" },
          {
            $set: {
              status: "paid",
              paymentId: paymentEntity.id,
              creditedAt: new Date(),
            },
          },
          { new: true },
        );
        if (claimed) {
          await creditUserForOrder(order.userId, claimed, paymentEntity.id);
        }
      }
      return res.status(200).json({ success: true });
    }

    if (event === "payment.failed" && paymentEntity) {
      await PaymentOrder.updateOne(
        { orderId: paymentEntity.order_id, status: "created" },
        { $set: { status: "failed" } },
      );
      return res.status(200).json({ success: true });
    }

    if (event === "refund.processed" && refundEntity) {
      const order = await PaymentOrder.findOne({
        paymentId: refundEntity.payment_id,
        status: "paid",
      });
      if (order) {
        const planConfig = PLAN_PRICES[order.plan];
        await PaymentOrder.updateOne(
          { _id: order._id, status: "paid" },
          { $set: { status: "refunded", refundedAt: new Date() } },
        );
        await User.updateOne(
          { _id: order.userId },
          {
            $inc: { tokensLeft: -planConfig.tokens },
            ...(planConfig.isPremium ? { $set: { isPremium: false } } : {}),
          },
        );
      }
      return res.status(200).json({ success: true });
    }

    return res.status(200).json({ success: true });
  } catch (err) {
    logger.error({ err, requestId: req?.id }, "Payment webhook error");
    return res
      .status(500)
      .json({ success: false, msg: "Webhook processing failed" });
  }
};

export default { createOrder, verifyOrder, handleWebhook };
