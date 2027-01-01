import { jest } from "@jest/globals";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app.js";
import config from "../../src/config/config.js";
import PaymentOrder from "../../src/models/paymentOrder.model.js";
import User from "../../src/models/user.js";
import {
  clearTestDB,
  closeTestDB,
  connectTestDB,
} from "../setup/testDatabase.js";

const signRazorpay = (orderId, paymentId, secret) =>
  crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

describe("Payment Security & Financial Integrity Tests", () => {
  beforeAll(async () => {
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || "codex-auth-test-jwt-secret-32chars-min!!";
    process.env.RAZORPAY_SECRET = "test-razorpay-secret-key";
    process.env.RAZORPAY_WEBHOOK_SECRET = "test-razorpay-webhook-secret";
    await connectTestDB();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  const makeUserAndToken = async (email = "payuser@example.com") => {
    const user = await User.create({
      firstName: "PayUser",
      emailId: email,
      emailVerified: true,
      isPasswordless: true,
      tokensLeft: 10,
    });
    const token = jwt.sign(
      { _id: user._id, role: "user" },
      config.JWT_SECRET,
      { algorithm: "HS256", expiresIn: "15m" },
    );
    return { user, token };
  };

  it("1. verifies a valid payment and credits user atomically", async () => {
    const { user, token } = await makeUserAndToken();
    await PaymentOrder.create({
      orderId: "order_valid_1",
      userId: user._id,
      plan: "pro",
      amountInr: 499,
      currency: "INR",
      status: "created",
    });

    const sig = signRazorpay("order_valid_1", "pay_valid_1", process.env.RAZORPAY_SECRET);
    const res = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({
        razorpay_order_id: "order_valid_1",
        razorpay_payment_id: "pay_valid_1",
        razorpay_signature: sig,
      });

    expect(res.status).toBe(200);
    expect(res.body.user.tokensLeft).toBe(310);
    expect(res.body.user.isPremium).toBe(true);
  });

  it("2-4. rejects invalid, length-mismatched, and missing signatures", async () => {
    const { user, token } = await makeUserAndToken();
    await PaymentOrder.create({
      orderId: "order_sig_1",
      userId: user._id,
      plan: "starter",
      amountInr: 199,
      currency: "INR",
      status: "created",
    });

    const invalid = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({
        razorpay_order_id: "order_sig_1",
        razorpay_payment_id: "pay_sig_1",
        razorpay_signature: "a".repeat(64),
      });
    expect(invalid.status).toBe(400);

    const shortSig = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({
        razorpay_order_id: "order_sig_1",
        razorpay_payment_id: "pay_sig_1",
        razorpay_signature: "short",
      });
    expect(shortSig.status).toBe(400);

    const missing = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({
        razorpay_order_id: "order_sig_1",
        razorpay_payment_id: "pay_sig_1",
      });
    expect(missing.status).toBe(400);
  });

  it("5-7. rejects modified orderId, plan/amount substitution, and currency mismatch", async () => {
    const { user, token } = await makeUserAndToken();
    await PaymentOrder.create({
      orderId: "order_99",
      userId: user._id,
      plan: "buy_tokens",
      amountInr: 99,
      currency: "INR",
      status: "created",
    });

    const badOrder = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({
        razorpay_order_id: "order_unknown",
        razorpay_payment_id: "pay_1",
        razorpay_signature: signRazorpay("order_unknown", "pay_1", process.env.RAZORPAY_SECRET),
      });
    expect(badOrder.status).toBe(404);

    const planSwap = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({
        razorpay_order_id: "order_99",
        razorpay_payment_id: "pay_99",
        razorpay_signature: signRazorpay("order_99", "pay_99", process.env.RAZORPAY_SECRET),
        plan: "ultimate",
      });
    expect(planSwap.status).toBe(400);

    const badAmount = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({
        razorpay_order_id: "order_99",
        razorpay_payment_id: "pay_99",
        razorpay_signature: signRazorpay("order_99", "pay_99", process.env.RAZORPAY_SECRET),
        amount: 100,
      });
    expect(badAmount.status).toBe(400);

    const badCurrency = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({
        razorpay_order_id: "order_99",
        razorpay_payment_id: "pay_99",
        razorpay_signature: signRazorpay("order_99", "pay_99", process.env.RAZORPAY_SECRET),
        currency: "USD",
      });
    expect(badCurrency.status).toBe(400);
  });

  it("8-10. blocks cross-user order verification, replayed paymentId, and concurrent duplicates", async () => {
    const { user: owner, token: ownerToken } = await makeUserAndToken("owner@example.com");
    const { token: otherToken } = await makeUserAndToken("other@example.com");

    await PaymentOrder.create({
      orderId: "order_race_1",
      userId: owner._id,
      plan: "pro",
      amountInr: 499,
      currency: "INR",
      status: "created",
    });
    await PaymentOrder.create({
      orderId: "order_race_2",
      userId: owner._id,
      plan: "pro",
      amountInr: 499,
      currency: "INR",
      status: "created",
    });

    const sig1 = signRazorpay("order_race_1", "pay_shared_1", process.env.RAZORPAY_SECRET);

    // Other user cannot verify owner's order
    const crossUser = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${otherToken}`)
      .send({
        razorpay_order_id: "order_race_1",
        razorpay_payment_id: "pay_shared_1",
        razorpay_signature: sig1,
      });
    expect(crossUser.status).toBe(403);

    // Concurrent duplicate requests for same order only credit ONCE
    const [r1, r2] = await Promise.all([
      request(app)
        .post("/api/payments/verify")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          razorpay_order_id: "order_race_1",
          razorpay_payment_id: "pay_shared_1",
          razorpay_signature: sig1,
        }),
      request(app)
        .post("/api/payments/verify")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          razorpay_order_id: "order_race_1",
          razorpay_payment_id: "pay_shared_1",
          razorpay_signature: sig1,
        }),
    ]);
    expect([200]).toContain(r1.status);
    expect([200]).toContain(r2.status);

    const ownerAfter = await User.findById(owner._id);
    expect(ownerAfter.tokensLeft).toBe(310);

    // Replaying same paymentId on a second order is rejected with 409
    const sig2 = signRazorpay("order_race_2", "pay_shared_1", process.env.RAZORPAY_SECRET);
    const replay = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        razorpay_order_id: "order_race_2",
        razorpay_payment_id: "pay_shared_1",
        razorpay_signature: sig2,
      });
    expect(replay.status).toBe(409);
  });

  it("11-14. handles webhook deduplication, DB rollback on failure, invalid state transitions, and refunds", async () => {
    const { user, token } = await makeUserAndToken("hook@example.com");
    await PaymentOrder.create({
      orderId: "order_hook_1",
      userId: user._id,
      plan: "starter",
      amountInr: 199,
      currency: "INR",
      status: "created",
    });

    // Simulate DB failure on User.findOneAndUpdate -> PaymentOrder rolls back to created
    const findSpy = jest
      .spyOn(User, "findOneAndUpdate")
      .mockRejectedValueOnce(new Error("Simulated DB failure"));

    const sig = signRazorpay("order_hook_1", "pay_hook_1", process.env.RAZORPAY_SECRET);
    const dbFail = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({
        razorpay_order_id: "order_hook_1",
        razorpay_payment_id: "pay_hook_1",
        razorpay_signature: sig,
      });
    expect(dbFail.status).toBe(500);
    findSpy.mockRestore();

    const rolledBack = await PaymentOrder.findOne({ orderId: "order_hook_1" });
    expect(rolledBack.status).toBe("created");

    // Duplicate webhook delivery credits only once
    const webhookBody = {
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_hook_1",
            order_id: "order_hook_1",
            amount: 19900,
            currency: "INR",
          },
        },
      },
    };
    const raw = JSON.stringify(webhookBody);
    const hookSig = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(raw)
      .digest("hex");

    const wh1 = await request(app)
      .post("/api/payments/webhook")
      .set("x-razorpay-signature", hookSig)
      .set("Content-Type", "application/json")
      .send(raw);
    expect(wh1.status).toBe(200);

    const wh2 = await request(app)
      .post("/api/payments/webhook")
      .set("x-razorpay-signature", hookSig)
      .set("Content-Type", "application/json")
      .send(raw);
    expect(wh2.status).toBe(200);

    const userAfterHook = await User.findById(user._id);
    expect(userAfterHook.tokensLeft).toBe(110);

    // Paid-to-failed transition must be ignored
    const failBody = {
      event: "payment.failed",
      payload: { payment: { entity: { id: "pay_hook_1", order_id: "order_hook_1" } } },
    };
    const failRaw = JSON.stringify(failBody);
    const failSig = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(failRaw)
      .digest("hex");
    await request(app)
      .post("/api/payments/webhook")
      .set("x-razorpay-signature", failSig)
      .set("Content-Type", "application/json")
      .send(failRaw);

    const stillPaid = await PaymentOrder.findOne({ orderId: "order_hook_1" });
    expect(stillPaid.status).toBe("paid");

    // Refund transitions paid -> refunded and revokes tokens/premium
    const refundBody = {
      event: "refund.processed",
      payload: { refund: { entity: { id: "rfnd_1", payment_id: "pay_hook_1" } } },
    };
    const refundRaw = JSON.stringify(refundBody);
    const refundSig = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(refundRaw)
      .digest("hex");
    const rfRes = await request(app)
      .post("/api/payments/webhook")
      .set("x-razorpay-signature", refundSig)
      .set("Content-Type", "application/json")
      .send(refundRaw);
    expect(rfRes.status).toBe(200);

    const refundedOrder = await PaymentOrder.findOne({ orderId: "order_hook_1" });
    expect(refundedOrder.status).toBe("refunded");
    const refundedUser = await User.findById(user._id);
    expect(refundedUser.tokensLeft).toBe(10);
    expect(refundedUser.isPremium).toBe(false);

    // Failed/refunded order cannot be re-verified
    const retryVerify = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({
        razorpay_order_id: "order_hook_1",
        razorpay_payment_id: "pay_hook_1",
        razorpay_signature: sig,
      });
    expect(retryVerify.status).toBe(409);
  });
});
