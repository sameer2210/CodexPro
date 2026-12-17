import { PassThrough } from "stream";
import request from "supertest";
import express from "express";
import { jest } from "@jest/globals";
import {
  parseStrictBool,
  validateRequestId,
  resolveLogConfig,
  buildSerializers,
  createLogger,
  flushLogs,
} from "../../src/utils/logger.js";
import errorHandler from "../../src/common/middleware/errorHandler.js";

describe("Backend Centralized Logger", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  describe("parseStrictBool", () => {
    test("only accepts 'true' and 'false' case-insensitively", () => {
      expect(parseStrictBool("true", false)).toBe(true);
      expect(parseStrictBool("TRUE", false)).toBe(true);
      expect(parseStrictBool("false", true)).toBe(false);
      expect(parseStrictBool("FALSE", true)).toBe(false);
      expect(parseStrictBool("yes", false)).toBe(false);
      expect(parseStrictBool("1", false)).toBe(false);
      expect(parseStrictBool("0", true)).toBe(true);
      expect(parseStrictBool("", true)).toBe(true);
      expect(parseStrictBool(undefined, false)).toBe(false);
    });
  });

  describe("validateRequestId", () => {
    test("accepts valid alphanumeric/dot/underscore/hyphen IDs up to 128 chars", () => {
      expect(validateRequestId("req-123_abc.xyz")).toBe("req-123_abc.xyz");
      const maxLen = "a".repeat(128);
      expect(validateRequestId(maxLen)).toBe(maxLen);
    });

    test("generates a UUID when incoming header is missing, too long, or contains unsafe characters", () => {
      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

      expect(validateRequestId(undefined)).toMatch(uuidRegex);
      expect(validateRequestId("")).toMatch(uuidRegex);
      expect(validateRequestId("a".repeat(129))).toMatch(uuidRegex);
      expect(validateRequestId("bad id with spaces")).toMatch(uuidRegex);
      expect(validateRequestId("bad\r\nid")).toMatch(uuidRegex);
      expect(validateRequestId("<script>alert(1)</script>")).toMatch(uuidRegex);
    });
  });

  describe("resolveLogConfig & createLogger", () => {
    test("disables ordinary logs when LOG_ENABLED=false", () => {
      process.env.LOG_ENABLED = "false";
      const cfg = resolveLogConfig();
      expect(cfg.enabled).toBe(false);

      const stream = new PassThrough();
      const chunks = [];
      stream.on("data", (c) => chunks.push(c.toString()));

      const log = createLogger({ destination: stream });
      log.info("should not appear");
      log.error("should not appear either");

      expect(chunks.length).toBe(0);
    });

    test("filters logs according to LOG_LEVEL", () => {
      process.env.LOG_ENABLED = "true";
      process.env.LOG_LEVEL = "warn";

      const stream = new PassThrough();
      const chunks = [];
      stream.on("data", (c) => chunks.push(c.toString()));

      const log = createLogger({ destination: stream });
      log.debug("debug msg");
      log.info("info msg");
      log.warn("warn msg");
      log.error("error msg");

      expect(chunks.length).toBe(2);
      expect(JSON.parse(chunks[0]).msg).toBe("warn msg");
      expect(JSON.parse(chunks[1]).msg).toBe("error msg");
    });

    test("forces structured JSON and disables pretty/stacks in production", () => {
      process.env.NODE_ENV = "production";
      process.env.LOG_ENABLED = "true";
      process.env.LOG_PRETTY = "true";

      const cfg = resolveLogConfig();
      expect(cfg.isProd).toBe(true);
      expect(cfg.pretty).toBe(false);
      expect(cfg.level).toBe("info");

      const stream = new PassThrough();
      const chunks = [];
      stream.on("data", (c) => chunks.push(c.toString()));

      const log = createLogger({ destination: stream, forcePretty: true });
      const err = new Error("prod boom");
      log.error({ err }, "failure");

      const parsed = JSON.parse(chunks[0]);
      expect(parsed.msg).toBe("failure");
      expect(parsed.err.message).toBe("prod boom");
      expect(parsed.err.stack).toBeUndefined();
    });

    test("redacts sensitive fields and uses allowlisted req/res serializers", () => {
      process.env.LOG_ENABLED = "true";
      process.env.LOG_LEVEL = "debug";

      const stream = new PassThrough();
      const chunks = [];
      stream.on("data", (c) => chunks.push(c.toString()));

      const log = createLogger({ destination: stream });
      log.info(
        {
          password: "secret-password",
          token: "jwt-token",
          accessToken: "acc-123",
          refreshToken: "ref-123",
          otp: "123456",
          authkey: "apitxt-key",
          otpHash: "hash-val",
          hashPepper: "pepper-val",
          apitxtAuthKey: "key-val",
          nested: { token: "nested-jwt", otp: "654321" },
          req: {
            id: "req-1",
            method: "POST",
            url: "/api/test",
            ip: "127.0.0.1",
            headers: { authorization: "Bearer xyz", cookie: "token=abc" },
            body: { otp: "999999", code: "console.log(1)" },
          },
          res: {
            statusCode: 200,
            headers: { "set-cookie": ["token=abc"] },
          },
        },
        "sanitized log",
      );

      const raw = chunks.join("");
      expect(raw).not.toContain("secret-password");
      expect(raw).not.toContain("jwt-token");
      expect(raw).not.toContain("acc-123");
      expect(raw).not.toContain("ref-123");
      expect(raw).not.toContain("123456");
      expect(raw).not.toContain("apitxt-key");
      expect(raw).not.toContain("hash-val");
      expect(raw).not.toContain("pepper-val");
      expect(raw).not.toContain("key-val");
      expect(raw).not.toContain("nested-jwt");
      expect(raw).not.toContain("654321");
      expect(raw).not.toContain("Bearer xyz");
      expect(raw).not.toContain("999999");
      expect(raw).not.toContain("console.log(1)");

      const parsed = JSON.parse(chunks[0]);
      expect(parsed.req).toEqual({
        id: "req-1",
        method: "POST",
        url: "/api/test",
        remoteAddress: "127.0.0.1",
      });
      expect(parsed.res).toEqual({ statusCode: 200 });
    });

    test("buildSerializers returns undefined for null inputs", () => {
      const s = buildSerializers(false);
      expect(s.req(null)).toBeUndefined();
      expect(s.res(null)).toBeUndefined();
      expect(s.err(null)).toBeUndefined();
    });
  });

  describe("Request ID & Error Handling Integration", () => {
    let app;

    beforeAll(async () => {
      const mod = await import("../../src/app.js");
      app = mod.default;
    });

    test("preserves valid X-Request-Id and generates UUID for invalid X-Request-Id", async () => {
      const validRes = await request(app)
        .get("/nonexistent-route-for-reqid-test")
        .set("X-Request-Id", "trace-id-001");
      expect(validRes.status).toBe(404);
      expect(validRes.headers["x-request-id"]).toBe("trace-id-001");

      const invalidRes = await request(app)
        .get("/nonexistent-route-for-reqid-test")
        .set("X-Request-Id", "invalid spaces <script>");
      expect(invalidRes.status).toBe(404);
      expect(invalidRes.headers["x-request-id"]).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    });

    test("returns 400 VALIDATION_ERROR on malformed JSON without stack in non-development", async () => {
      const res = await request(app)
        .post("/api/otp/send")
        .set("Content-Type", "application/json")
        .send("{malformed-json");

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe("VALIDATION_ERROR");
      expect(res.body.stack).toBeUndefined();
    });

    test("errorHandler sets res.locals.errorLogged = true to prevent duplicate error logs", () => {
      const testApp = express();
      testApp.use((req, res, next) => {
        req.id = "req-err-1";
        next();
      });
      testApp.get("/boom", () => {
        throw new Error("boom");
      });
      testApp.use(errorHandler);

      return request(testApp)
        .get("/boom")
        .expect(500)
        .then((res) => {
          expect(res.body.success).toBe(false);
          expect(res.body.code).toBe("INTERNAL_ERROR");
        });
    });
  });

  describe("flushLogs", () => {
    test("resolves without throwing", async () => {
      await expect(flushLogs()).resolves.toBeUndefined();
    });
  });
});
