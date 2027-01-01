import { jest } from "@jest/globals";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app.js";
import config from "../../src/config/config.js";
import User from "../../src/models/user.js";
import PaymentOrder from "../../src/models/paymentOrder.model.js";
import { validateStrongPassword } from "../../src/middlewares/validate.js";
import { clearEmergencyRateLimitStore } from "../../src/middlewares/rateLimiter.js";
import {
  clearTestDB,
  closeTestDB,
  connectTestDB,
} from "../setup/testDatabase.js";

describe("Authentication, Authorization, Payment & NoSQL Security Tests", () => {
  beforeAll(async () => {
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || "codex-auth-test-jwt-secret-32chars-min!!";
    process.env.RAZORPAY_SECRET = "test-razorpay-secret-key";
    await connectTestDB();
  });

  afterEach(async () => {
    clearEmergencyRateLimitStore();
    jest.restoreAllMocks();
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  describe("Authentication & Token Security", () => {
    it("rejects missing, invalid, expired, and query-string tokens", async () => {
      const missing = await request(app).get("/api/user/getProfile");
      expect(missing.status).toBe(401);

      const invalid = await request(app)
        .get("/api/user/getProfile")
        .set("Authorization", "Bearer invalid.jwt.token");
      expect(invalid.status).toBe(401);

      const user = await User.create({
        firstName: "Alice",
        emailId: "alice@example.com",
        emailVerified: true,
        isPasswordless: true,
      });

      const expiredToken = jwt.sign(
        { _id: user._id, role: "user" },
        config.JWT_SECRET,
        { expiresIn: "-10s" },
      );
      const expired = await request(app)
        .get("/api/user/getProfile")
        .set("Authorization", `Bearer ${expiredToken}`);
      expect(expired.status).toBe(401);

      const validToken = jwt.sign(
        { _id: user._id, role: "user" },
        config.JWT_SECRET,
        { expiresIn: "15m" },
      );
      // Query-string token must NOT be accepted
      const queryToken = await request(app).get(
        `/api/user/getProfile?token=${validToken}`,
      );
      expect(queryToken.status).toBe(401);
    });

    it("revokes Team JWT on logout so it cannot be reused", async () => {
      await request(app).post("/api/auth/register").send({
        teamName: "sec-team",
        username: "admin1",
        password: "Password123!",
      });

      const login = await request(app).post("/api/auth/login").send({
        teamName: "sec-team",
        username: "admin1",
        password: "Password123!",
      });
      expect(login.status).toBe(200);
      const token = login.body.token;

      const beforeLogout = await request(app)
        .get("/api/auth/verify")
        .set("Authorization", `Bearer ${token}`);
      expect(beforeLogout.status).toBe(200);

      const logout = await request(app)
        .post("/api/auth/logout")
        .set("Authorization", `Bearer ${token}`);
      expect(logout.status).toBe(200);

      const afterLogout = await request(app)
        .get("/api/auth/verify")
        .set("Authorization", `Bearer ${token}`);
      expect(afterLogout.status).toBe(401);
    });

    it("enforces strong password policy on registration", async () => {
      const weakTeam = await request(app).post("/api/auth/register").send({
        teamName: "weak-team",
        username: "alice",
        password: "password123",
      });
      expect(weakTeam.status).toBe(400);

      const weakUser = await request(app).post("/api/user/register").send({
        firstName: "Alice",
        emailId: "weak@example.com",
        password: "password123",
        confirmPassword: "password123",
      });
      expect(weakUser.status).toBe(400);
    });

    it("prevents privilege escalation via registration body", async () => {
      const reg = await request(app).post("/api/user/register").send({
        firstName: "Mallory",
        emailId: "mallory@example.com",
        password: "Password123!",
        confirmPassword: "Password123!",
        role: "admin",
        isPremium: true,
        tokensLeft: 99999,
      });
      expect(reg.status).toBe(201);

      const dbUser = await User.findOne({ emailId: "mallory@example.com" });
      expect(dbUser.role).toBe("user");
      expect(dbUser.isPremium).toBe(false);
      expect(dbUser.tokensLeft).toBe(10);
    });
  });

  describe("Authorization, IDOR, Payment Replay & NoSQL Injection", () => {
    it("blocks cross-team project access and unauthorized updates", async () => {
      await request(app).post("/api/auth/register").send({
        teamName: "alpha-team",
        username: "alice",
        password: "Password123!",
      });
      const loginA = await request(app).post("/api/auth/login").send({
        teamName: "alpha-team",
        username: "alice",
        password: "Password123!",
      });
      const tokenA = loginA.body.token;

      await request(app).post("/api/auth/register").send({
        teamName: "beta-team",
        username: "bob",
        password: "Password123!",
      });
      const loginB = await request(app).post("/api/auth/login").send({
        teamName: "beta-team",
        username: "bob",
        password: "Password123!",
      });
      const tokenB = loginB.body.token;

      const createProj = await request(app)
        .post("/api/projects/create")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ projectName: "Alpha Secret Project" });
      expect(createProj.status).toBe(201);
      const projectId = createProj.body.data._id;

      const crossGet = await request(app)
        .get(`/api/projects/${projectId}`)
        .set("Authorization", `Bearer ${tokenB}`);
      expect(crossGet.status).toBe(404);

      const crossPut = await request(app)
        .put(`/api/projects/${projectId}`)
        .set("Authorization", `Bearer ${tokenB}`)
        .send({ code: "hacked" });
      expect(crossPut.status).toBe(404);
    });

    it("prevents Payment IDOR and replay attacks", async () => {
      const attacker = await User.create({
        firstName: "Attacker",
        emailId: "attacker@example.com",
        emailVerified: true,
        isPasswordless: true,
        tokensLeft: 10,
      });
      const victim = await User.create({
        firstName: "Victim",
        emailId: "victim@example.com",
        emailVerified: true,
        isPasswordless: true,
        tokensLeft: 10,
      });

      const attackerToken = jwt.sign(
        { _id: attacker._id, role: "user" },
        config.JWT_SECRET,
        { expiresIn: "15m" },
      );

      const orderId = "order_test_123";
      const paymentId = "pay_test_123";
      await PaymentOrder.create({
        orderId,
        userId: attacker._id,
        plan: "pro",
        amountInr: 499,
        currency: "INR",
        status: "created",
      });
      const sig = crypto
        .createHmac("sha256", process.env.RAZORPAY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      // Attacker tries to credit victim's userId via body IDOR
      const firstVerify = await request(app)
        .post("/api/payments/verify")
        .set("Authorization", `Bearer ${attackerToken}`)
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: sig,
          userId: String(victim._id),
          plan: "pro",
        });

      expect(firstVerify.status).toBe(200);

      // Victim must NOT be credited; only authenticated attacker was credited
      const victimAfter = await User.findById(victim._id);
      const attackerAfter = await User.findById(attacker._id);
      expect(victimAfter.tokensLeft).toBe(10);
      expect(victimAfter.isPremium).toBe(false);
      expect(attackerAfter.tokensLeft).toBe(310);

      // Same-order replay is idempotent (does not double-credit), cross-order replay is 409
      await PaymentOrder.create({
        orderId: "order_test_456",
        userId: attacker._id,
        plan: "pro",
        amountInr: 499,
        currency: "INR",
        status: "created",
      });
      const sig2 = crypto
        .createHmac("sha256", process.env.RAZORPAY_SECRET)
        .update(`order_test_456|${paymentId}`)
        .digest("hex");
      const replay = await request(app)
        .post("/api/payments/verify")
        .set("Authorization", `Bearer ${attackerToken}`)
        .send({
          razorpay_order_id: "order_test_456",
          razorpay_payment_id: paymentId,
          razorpay_signature: sig2,
          plan: "pro",
        });
      expect(replay.status).toBe(409);
    });

    it("strips NoSQL injection operators from request payloads", async () => {
      const res = await request(app)
        .post("/api/user/login")
        .send({
          emailId: { $ne: null },
          password: { $gt: "" },
        });
      expect([400, 401, 403]).toContain(res.status);
      expect(res.body.success).toBe(false);
    });

    it("enforces bcrypt 72-byte UTF-8 limit and supports logout-all", async () => {
      expect(validateStrongPassword("Aa1!" + "a".repeat(69))).toContain("72 bytes");
      expect(validateStrongPassword("Aa1!🔑" + "b".repeat(66))).toContain("72 bytes");
      expect(validateStrongPassword("Aa1!ValidPass")).toBeNull();

      const user = await User.create({
        firstName: "MultiSess",
        emailId: "multisess@example.com",
        emailVerified: true,
        isPasswordless: true,
      });
      const token = jwt.sign(
        { _id: user._id, role: "user" },
        config.JWT_SECRET,
        { algorithm: "HS256", expiresIn: "15m" },
      );

      const logoutAll = await request(app)
        .post("/api/user/logout-all")
        .set("Authorization", `Bearer ${token}`);
      expect(logoutAll.status).toBe(200);

      const after = await request(app)
        .get("/api/user/getProfile")
        .set("Authorization", `Bearer ${token}`);
      expect(after.status).toBe(401);
    });
  });
});
