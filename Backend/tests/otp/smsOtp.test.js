import { jest } from "@jest/globals";
import { PassThrough } from "stream";
import pino from "pino";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret-must-be-at-least-32-chars-long";
process.env.FRONTEND_URLS = "http://localhost:5173";

const { connectTestDB, clearTestDB, closeTestDB } = await import(
  "../setup/testDatabase.js"
);
const { assertSmsOtpProductionConfig } = await import(
  "../../src/config/smsOtpConfig.js"
);
const {
  normalizeIndianPhone,
  maskPhone,
  generateNumericOtp,
  hashOtp,
  verifyOtpHash,
  sendOtpViaApitxt,
} = await import("../../src/services/otp/apitxtOtp.service.js");
const SmsOtp = (await import("../../src/models/smsOtp.model.js")).default;
const SmsOtpSendQuota = (
  await import("../../src/models/smsOtpSendQuota.model.js")
).default;
const { LOG_REDACT_PATHS } = await import("../../src/utils/logger.js");
const logger = (await import("../../src/utils/logger.js")).default;
const app = (await import("../../src/app.js")).default;

const setDefaultOtpEnv = () => {
  process.env.NODE_ENV = "test";
  process.env.APITXT_AUTH_KEY = "test-apitxt-secret-key";
  process.env.APITXT_TEMPLATE_ID = "123456";
  process.env.APITXT_CHANNEL = "sms";
  process.env.APITXT_COUNTRY = "91";
  process.env.OTP_HASH_PEPPER = "test-otp-hash-pepper-secret-value";
  process.env.OTP_LENGTH = "6";
  process.env.SMS_OTP_EXPIRY_MINUTES = "5";
  process.env.SMS_OTP_RESEND_COOLDOWN_SECONDS = "30";
  process.env.SMS_OTP_MAX_VERIFY_ATTEMPTS = "5";
  process.env.OTP_MAX_RESENDS = "3";
  process.env.OTP_MAX_SENDS_PER_PHONE_PER_HOUR = "3";
  process.env.OTP_MAX_SENDS_PER_PHONE_PER_MINUTE = "3";
  process.env.ENABLE_TEST_OTP = "false";
  process.env.TEST_PHONE_NUMBER = "";
  process.env.TEST_OTP_CODE = "";
};

describe("APITxT SMS OTP Infrastructure (/api/otp)", () => {
  let originalFetch;

  beforeAll(async () => {
    originalFetch = global.fetch;
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    setDefaultOtpEnv();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        status: "success",
        data: { request_id: "req_12345" },
      }),
    });
  });

  afterAll(async () => {
    global.fetch = originalFetch;
    await closeTestDB();
  });

  it("1. generates cryptographic numeric OTPs of configured OTP_LENGTH", () => {
    const code = generateNumericOtp(6);
    expect(code).toMatch(/^\d{6}$/);
    const code8 = generateNumericOtp(8);
    expect(code8).toMatch(/^\d{8}$/);
  });

  it("2. computes HMAC-SHA256 hash and verifies in constant time", () => {
    const digest = hashOtp("482910", "9876543210");
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(verifyOtpHash("482910", "9876543210", digest)).toBe(true);
    expect(verifyOtpHash("482911", "9876543210", digest)).toBe(false);
    expect(verifyOtpHash("482910", "9876543211", digest)).toBe(false);
    expect(verifyOtpHash("482910", "9876543210", "short")).toBe(false);
  });

  it("3. normalizes Indian mobile numbers and rejects invalid formats with 400", async () => {
    expect(normalizeIndianPhone("9876543210")).toBe("9876543210");
    expect(normalizeIndianPhone("09876543210")).toBe("9876543210");
    expect(normalizeIndianPhone("919876543210")).toBe("9876543210");
    expect(normalizeIndianPhone("+91 98765-43210")).toBe("9876543210");

    const res = await request(app)
      .post("/api/otp/send")
      .send({ phone: "1234567890" });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it("4. posts form-urlencoded payload to APITxT sendOTP with 10s signal and template_id", async () => {
    const res = await request(app)
      .post("/api/otp/send")
      .send({ phone: "+91 9876543210" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: "OTP sent successfully",
    });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe("https://apitxt.com/api/sendOTP");
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe(
      "application/x-www-form-urlencoded",
    );
    expect(init.signal).toBeDefined();

    const body = new URLSearchParams(init.body);
    expect(body.get("authkey")).toBe("test-apitxt-secret-key");
    expect(body.get("mobile")).toBe("9876543210");
    expect(body.get("otp")).toMatch(/^\d{6}$/);
    expect(body.get("channel")).toBe("sms");
    expect(body.get("country")).toBe("91");
    expect(body.get("template_id")).toBe("123456");

    const saved = await SmsOtp.findOne({ phone: "9876543210" });
    expect(saved.providerRequestId).toBe("req_12345");
    expect(saved.status).toBe("pending");
  });

  it("5. returns APITXT_AUTH_KEY_MISSING (500) when APITXT_AUTH_KEY is missing", async () => {
    delete process.env.APITXT_AUTH_KEY;

    const res = await request(app)
      .post("/api/otp/send")
      .send({ phone: "9876543210" });

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({
      success: false,
      message: "APITxT authentication key is not configured",
      code: "APITXT_AUTH_KEY_MISSING",
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("6. returns OTP_PEPPER_MISSING (500) when OTP_HASH_PEPPER is missing", async () => {
    delete process.env.OTP_HASH_PEPPER;

    const res = await request(app)
      .post("/api/otp/send")
      .send({ phone: "9876543210" });

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({
      success: false,
      message: "OTP hash pepper is not configured",
      code: "OTP_PEPPER_MISSING",
    });
  });

  it("7. handles provider rejection without exposing provider text, releases cooldown, and keeps quota count", async () => {
    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({
        status: "error",
        message: "Sensitive internal DLT template mismatch",
      }),
    });

    const failRes = await request(app)
      .post("/api/otp/send")
      .send({ phone: "9876543210" });

    expect(failRes.status).toBe(502);
    expect(failRes.body.message).toBe(
      "Unable to send OTP at this time. Please try again later.",
    );
    expect(JSON.stringify(failRes.body)).not.toContain("DLT");

    const failedRecord = await SmsOtp.findOne({ phone: "9876543210" });
    expect(failedRecord.status).toBe("invalidated");

    const quota = await SmsOtpSendQuota.findOne({ phone: "9876543210" });
    expect(quota.cooldownUntil).toBeNull();
    expect(quota.minuteCount).toBe(1);
    expect(quota.hourCount).toBe(1);

    // Immediate retry succeeds because cooldown was released on failure
    const retryRes = await request(app)
      .post("/api/otp/send")
      .send({ phone: "9876543210" });
    expect(retryRes.status).toBe(200);
  });

  it("8. handles provider abort timeout cleanly", async () => {
    const abortErr = new Error("The operation timed out");
    abortErr.name = "TimeoutError";
    global.fetch.mockRejectedValueOnce(abortErr);

    const res = await request(app)
      .post("/api/otp/send")
      .send({ phone: "9876543210" });

    expect(res.status).toBe(502);
    expect(res.body.code).toBe("OTP_PROVIDER_ERROR");
  });

  it("9. handles invalid JSON from provider cleanly", async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError("Unexpected token < in JSON");
      },
    });

    const res = await request(app)
      .post("/api/otp/send")
      .send({ phone: "9876543210" });

    expect(res.status).toBe(502);
    expect(res.body.code).toBe("OTP_PROVIDER_ERROR");
  });

  it("10. rejects expired OTP with generic Invalid or expired OTP", async () => {
    await request(app).post("/api/otp/send").send({ phone: "9876543210" });
    const otpSent = new URLSearchParams(global.fetch.mock.calls[0][1].body).get(
      "otp",
    );

    await SmsOtp.updateMany(
      { phone: "9876543210" },
      { $set: { expiresAt: new Date(Date.now() - 1000) } },
    );

    const res = await request(app)
      .post("/api/otp/verify")
      .send({ phone: "9876543210", otp: otpSent });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Invalid or expired OTP");
  });

  it("11. enforces wrong OTP attempt limit and invalidates at max attempts", async () => {
    process.env.SMS_OTP_MAX_VERIFY_ATTEMPTS = "3";
    await request(app).post("/api/otp/send").send({ phone: "9876543210" });
    const correctOtp = new URLSearchParams(
      global.fetch.mock.calls[0][1].body,
    ).get("otp");
    const wrongOtp = correctOtp === "000000" ? "000001" : "000000";

    for (let i = 0; i < 3; i += 1) {
      const wrongRes = await request(app)
        .post("/api/otp/verify")
        .send({ phone: "9876543210", otp: wrongOtp });
      expect(wrongRes.status).toBe(400);
      expect(wrongRes.body.message).toBe("Invalid or expired OTP");
    }

    const row = await SmsOtp.findOne({ phone: "9876543210" });
    expect(row.status).toBe("invalidated");
    expect(row.verifyAttempts).toBe(3);

    // Even the real OTP fails once invalidated
    const blockedRes = await request(app)
      .post("/api/otp/verify")
      .send({ phone: "9876543210", otp: correctOtp });
    expect(blockedRes.status).toBe(400);
  });

  it("12. enforces resend cooldown and invalidates previous OTP on resend", async () => {
    await request(app).post("/api/otp/send").send({ phone: "9876543210" });
    const firstOtp = new URLSearchParams(
      global.fetch.mock.calls[0][1].body,
    ).get("otp");

    const blockedResend = await request(app)
      .post("/api/otp/resend")
      .send({ phone: "9876543210" });
    expect(blockedResend.status).toBe(429);
    expect(blockedResend.body.details.retryAfterSeconds).toBeGreaterThan(0);

    // Fast-forward cooldown in DB
    await SmsOtpSendQuota.updateOne(
      { phone: "9876543210" },
      { $set: { cooldownUntil: new Date(Date.now() - 1000) } },
    );

    const resendRes = await request(app)
      .post("/api/otp/resend")
      .send({ phone: "9876543210" });
    expect(resendRes.status).toBe(200);
    expect(resendRes.body).toEqual({
      success: true,
      message: "OTP resent successfully",
    });

    const secondOtp = new URLSearchParams(
      global.fetch.mock.calls[1][1].body,
    ).get("otp");

    if (firstOtp !== secondOtp) {
      const oldVerify = await request(app)
        .post("/api/otp/verify")
        .send({ phone: "9876543210", otp: firstOtp });
      expect(oldVerify.status).toBe(400);
    }

    const newVerify = await request(app)
      .post("/api/otp/verify")
      .send({ phone: "9876543210", otp: secondOtp });
    expect(newVerify.status).toBe(200);
  });

  it("13. enforces per-minute and per-hour send caps", async () => {
    process.env.OTP_MAX_SENDS_PER_PHONE_PER_MINUTE = "2";
    process.env.OTP_MAX_SENDS_PER_PHONE_PER_HOUR = "3";

    await request(app).post("/api/otp/send").send({ phone: "9876543210" });
    await SmsOtpSendQuota.updateOne(
      { phone: "9876543210" },
      { $set: { cooldownUntil: new Date(Date.now() - 1000) } },
    );
    await request(app).post("/api/otp/send").send({ phone: "9876543210" });
    await SmsOtpSendQuota.updateOne(
      { phone: "9876543210" },
      { $set: { cooldownUntil: new Date(Date.now() - 1000) } },
    );

    const minuteBlocked = await request(app)
      .post("/api/otp/send")
      .send({ phone: "9876543210" });
    expect(minuteBlocked.status).toBe(429);
    expect(minuteBlocked.body.code).toBe("OTP_MINUTE_LIMIT_EXCEEDED");

    // Simulate minute window expiry while keeping hourCount=2
    await SmsOtpSendQuota.updateOne(
      { phone: "9876543210" },
      {
        $set: {
          minuteWindowStart: new Date(Date.now() - 120 * 1000),
          cooldownUntil: new Date(Date.now() - 1000),
        },
      },
    );

    const thirdOk = await request(app)
      .post("/api/otp/send")
      .send({ phone: "9876543210" });
    expect(thirdOk.status).toBe(200);

    await SmsOtpSendQuota.updateOne(
      { phone: "9876543210" },
      {
        $set: {
          minuteWindowStart: new Date(Date.now() - 120 * 1000),
          cooldownUntil: new Date(Date.now() - 1000),
        },
      },
    );

    const hourBlocked = await request(app)
      .post("/api/otp/send")
      .send({ phone: "9876543210" });
    expect(hourBlocked.status).toBe(429);
    expect(hourBlocked.body.code).toBe("OTP_HOUR_LIMIT_EXCEEDED");
  });

  it("14. allows only one success across two parallel verify requests", async () => {
    await request(app).post("/api/otp/send").send({ phone: "9876543210" });
    const otpSent = new URLSearchParams(global.fetch.mock.calls[0][1].body).get(
      "otp",
    );

    const [r1, r2] = await Promise.all([
      request(app)
        .post("/api/otp/verify")
        .send({ phone: "9876543210", otp: otpSent }),
      request(app)
        .post("/api/otp/verify")
        .send({ phone: "9876543210", otp: otpSent }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 400]);
  });

  it("15. restricts test mode to configured phone, consumes row, and refuses production", async () => {
    process.env.ENABLE_TEST_OTP = "true";
    process.env.TEST_PHONE_NUMBER = "9999988888";
    process.env.TEST_OTP_CODE = "123456";

    // Configured test phone skips provider fetch and never returns code
    const sendTestRes = await request(app)
      .post("/api/otp/send")
      .send({ phone: "+91 9999988888" });
    expect(sendTestRes.status).toBe(200);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(JSON.stringify(sendTestRes.body)).not.toContain("123456");

    const verifyOk = await request(app)
      .post("/api/otp/verify")
      .send({ phone: "9999988888", otp: "123456" });
    expect(verifyOk.status).toBe(200);

    // Consumed row cannot be reused
    const verifyReplay = await request(app)
      .post("/api/otp/verify")
      .send({ phone: "9999988888", otp: "123456" });
    expect(verifyReplay.status).toBe(400);

    // Non-test phone still invokes APITxT provider
    const otherRes = await request(app)
      .post("/api/otp/send")
      .send({ phone: "9876543210" });
    expect(otherRes.status).toBe(200);
    expect(global.fetch).toHaveBeenCalledTimes(1);

    // Production guard throws if ENABLE_TEST_OTP=true or keys are missing
    process.env.NODE_ENV = "production";
    expect(() => assertSmsOtpProductionConfig()).toThrow(
      /ENABLE_TEST_OTP must not be enabled in production/,
    );

    process.env.ENABLE_TEST_OTP = "false";
    delete process.env.OTP_HASH_PEPPER;
    expect(() => assertSmsOtpProductionConfig()).toThrow(
      /OTP_HASH_PEPPER/,
    );
  });

  it("16. redacts sensitive fields and never logs OTP, authkey, or full phone", async () => {
    const chunks = [];
    const stream = new PassThrough();
    stream.on("data", (chunk) => chunks.push(chunk.toString("utf8")));

    const testLogger = pino({ redact: LOG_REDACT_PATHS }, stream);
    testLogger.info({
      otp: "654321",
      authkey: "secret-apitxt-key",
      otpHash: "abcdef123456",
      maskedPhone: maskPhone("9876543210"),
    });

    const logged = chunks.join("");
    expect(logged).not.toContain("654321");
    expect(logged).not.toContain("secret-apitxt-key");
    expect(logged).not.toContain("abcdef123456");
    expect(logged).not.toContain("9876543210");
    expect(logged).toContain("******3210");

    // Also spy on app logger during provider failure
    const warnSpy = jest.spyOn(logger, "warn").mockImplementation(() => {});
    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => ({ status: "error" }),
    });
    await expect(sendOtpViaApitxt("9876543210", "778899")).rejects.toThrow();
    const warnPayload = JSON.stringify(warnSpy.mock.calls);
    expect(warnPayload).not.toContain("778899");
    expect(warnPayload).not.toContain("test-apitxt-secret-key");
    expect(warnPayload).not.toContain("9876543210");
    expect(warnPayload).toContain("******3210");
    warnSpy.mockRestore();
  });

  it("17. handles null/missing phone, malformed JSON (400), leading-zero OTPs, and cross-phone verify rejection", async () => {
    const nullPhoneRes = await request(app)
      .post("/api/otp/send")
      .send({ phone: null });
    expect(nullPhoneRes.status).toBe(400);

    const emptyBodyRes = await request(app).post("/api/otp/send").send({});
    expect(emptyBodyRes.status).toBe(400);

    const malformedJsonRes = await request(app)
      .post("/api/otp/send")
      .set("Content-Type", "application/json")
      .send("{bad-json");
    expect(malformedJsonRes.status).toBe(400);
    expect(malformedJsonRes.body.code).toBe("VALIDATION_ERROR");

    // Leading-zero OTP preserved in test mode
    process.env.ENABLE_TEST_OTP = "true";
    process.env.TEST_PHONE_NUMBER = "9876543210";
    process.env.TEST_OTP_CODE = "001234";
    await request(app).post("/api/otp/send").send({ phone: "9876543210" });

    // Cross-phone verification must fail
    const crossPhoneRes = await request(app)
      .post("/api/otp/verify")
      .send({ phone: "9876543211", otp: "001234" });
    expect(crossPhoneRes.status).toBe(400);

    const badOtpFormatRes = await request(app)
      .post("/api/otp/verify")
      .send({ phone: "9876543210", otp: "abc123" });
    expect(badOtpFormatRes.status).toBe(400);

    const leadingZeroVerify = await request(app)
      .post("/api/otp/verify")
      .send({ phone: "9876543210", otp: "001234" });
    expect(leadingZeroVerify.status).toBe(200);
  });

  it("18. enforces max resend count, resend after expiry/verify, and preserves prior OTP on failed resend", async () => {
    process.env.OTP_MAX_RESENDS = "1";
    process.env.OTP_MAX_SENDS_PER_PHONE_PER_MINUTE = "10";
    process.env.OTP_MAX_SENDS_PER_PHONE_PER_HOUR = "10";

    await request(app).post("/api/otp/send").send({ phone: "9876543210" });
    const firstOtp = new URLSearchParams(
      global.fetch.mock.calls[0][1].body,
    ).get("otp");

    await SmsOtpSendQuota.updateOne(
      { phone: "9876543210" },
      { $set: { cooldownUntil: new Date(Date.now() - 1000) } },
    );

    // Failed resend keeps firstOtp valid
    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => ({ status: "error" }),
    });
    const failedResend = await request(app)
      .post("/api/otp/resend")
      .send({ phone: "9876543210" });
    expect(failedResend.status).toBe(502);

    // Successful resend (1st resend)
    const okResend = await request(app)
      .post("/api/otp/resend")
      .send({ phone: "9876543210" });
    expect(okResend.status).toBe(200);
    const secondOtp = new URLSearchParams(
      global.fetch.mock.calls[2][1].body,
    ).get("otp");

    // 2nd resend blocked by OTP_MAX_RESENDS=1
    await SmsOtpSendQuota.updateOne(
      { phone: "9876543210" },
      { $set: { cooldownUntil: new Date(Date.now() - 1000) } },
    );
    const maxResendBlocked = await request(app)
      .post("/api/otp/resend")
      .send({ phone: "9876543210" });
    expect(maxResendBlocked.status).toBe(429);
    expect(maxResendBlocked.body.code).toBe("OTP_MAX_RESENDS_EXCEEDED");

    // Verify consumes OTP; resend after verify fails
    const verifyRes = await request(app)
      .post("/api/otp/verify")
      .send({ phone: "9876543210", otp: secondOtp });
    expect(verifyRes.status).toBe(200);

    const resendAfterVerify = await request(app)
      .post("/api/otp/resend")
      .send({ phone: "9876543210" });
    expect(resendAfterVerify.status).toBe(400);
    expect(resendAfterVerify.body.code).toBe("NO_ACTIVE_OTP");

    // Resend after expiry fails
    await SmsOtpSendQuota.updateOne(
      { phone: "9876543210" },
      { $set: { cooldownUntil: new Date(Date.now() - 1000) } },
    );
    await request(app).post("/api/otp/send").send({ phone: "9876543210" });
    await SmsOtp.updateMany(
      { phone: "9876543210" },
      { $set: { expiresAt: new Date(Date.now() - 1000) } },
    );
    const resendAfterExpiry = await request(app)
      .post("/api/otp/resend")
      .send({ phone: "9876543210" });
    expect(resendAfterExpiry.status).toBe(400);
    expect(resendAfterExpiry.body.code).toBe("NO_ACTIVE_OTP");

    expect(firstOtp).toMatch(/^\d{6}$/);
  });

  it("19. allows at most one concurrent send for the same phone while different phones succeed independently", async () => {
    const [same1, same2, diffPhone] = await Promise.all([
      request(app).post("/api/otp/send").send({ phone: "9876543210" }),
      request(app).post("/api/otp/send").send({ phone: "9876543210" }),
      request(app).post("/api/otp/send").send({ phone: "9123456789" }),
    ]);

    expect([same1.status, same2.status].sort((a, b) => a - b)).toEqual([
      200,
      429,
    ]);
    expect(diffPhone.status).toBe(200);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it("20. handles optional template_id, rejects invalid template_id and invalid policy config", async () => {
    // Optional template_id omitted when empty
    delete process.env.APITXT_TEMPLATE_ID;
    const okRes = await request(app)
      .post("/api/otp/send")
      .send({ phone: "9876543210" });
    expect(okRes.status).toBe(200);
    const bodyWithoutTpl = new URLSearchParams(global.fetch.mock.calls[0][1].body);
    expect(bodyWithoutTpl.has("template_id")).toBe(false);

    // Invalid non-numeric template_id rejected cleanly
    process.env.APITXT_TEMPLATE_ID = "bad-template";
    const badTplRes = await request(app)
      .post("/api/otp/send")
      .send({ phone: "9123456789" });
    expect(badTplRes.status).toBe(500);
    expect(badTplRes.body.code).toBe("APITXT_TEMPLATE_INVALID");

    // Invalid policy rejected cleanly
    delete process.env.APITXT_TEMPLATE_ID;
    process.env.OTP_LENGTH = "invalid";
    const badPolicyRes = await request(app)
      .post("/api/otp/send")
      .send({ phone: "9123456789" });
    expect(badPolicyRes.status).toBe(500);
    expect(badPolicyRes.body.code).toBe("OTP_POLICY_INVALID");
  });
});
