import { jest } from "@jest/globals";
import request from "supertest";
import app from "../../src/app.js";
import redisWrapper from "../../src/config/redis.js";
import {
  clearEmergencyRateLimitStore,
  createRateLimiter,
} from "../../src/middlewares/rateLimiter.js";

describe("Distributed Rate Limiting Security Tests", () => {
  const originalEnv = process.env.NODE_ENV;
  const originalRedisString = process.env.REDIS_STRING;

  beforeEach(() => {
    clearEmergencyRateLimitStore();
    jest.restoreAllMocks();
  });

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    if (originalRedisString === undefined) {
      delete process.env.REDIS_STRING;
    } else {
      process.env.REDIS_STRING = originalRedisString;
    }
  });

  it("enforces login rate limit with 429 and Retry-After header", async () => {
    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post("/api/auth/login")
        .set("x-enable-test-ratelimit", "true")
        .send({
          teamName: "nonexistent",
          username: "alice",
          password: "Password123!",
        });
      expect(res.status).toBe(401);
    }

    // 6th request hits login burstMax (5/min)
    const blocked = await request(app)
      .post("/api/auth/login")
      .set("x-enable-test-ratelimit", "true")
      .send({
        teamName: "nonexistent",
        username: "alice",
        password: "Password123!",
      });

    expect(blocked.status).toBe(429);
    expect(blocked.headers["retry-after"]).toBeDefined();
    expect(blocked.body.code).toBe("RATE_LIMIT_EXCEEDED");
  });

  it("uses Redis atomic incrWindow when Redis is available and resets on window expiry", async () => {
    let counter = 0;
    const incrSpy = jest
      .spyOn(redisWrapper, "incrWindow")
      .mockImplementation(async () => {
        counter += 1;
        return { count: counter, ttlMs: 15000 };
      });

    const limiter = createRateLimiter({
      name: "testPolicy",
      windowMs: 15000,
      max: 2,
      burstWindowMs: null,
      burstMax: null,
      keyScope: "ip",
      onRedisUnavailable: "fail_closed",
    });

    const makeReq = () => ({
      ip: "10.0.0.5",
      headers: { "x-enable-test-ratelimit": "true" },
      body: {},
    });
    const makeRes = () => {
      const headers = {};
      return {
        headers,
        statusCode: 200,
        body: null,
        setHeader: (k, v) => {
          headers[k.toLowerCase()] = v;
        },
        status: function (code) {
          this.statusCode = code;
          return this;
        },
        json: function (payload) {
          this.body = payload;
          return this;
        },
        on: jest.fn(),
      };
    };

    const next1 = jest.fn();
    await limiter(makeReq(), makeRes(), next1);
    expect(next1).toHaveBeenCalledTimes(1);

    const next2 = jest.fn();
    await limiter(makeReq(), makeRes(), next2);
    expect(next2).toHaveBeenCalledTimes(1);

    const res3 = makeRes();
    const next3 = jest.fn();
    await limiter(makeReq(), res3, next3);
    expect(next3).not.toHaveBeenCalled();
    expect(res3.statusCode).toBe(429);
    expect(res3.headers["retry-after"]).toBe("15");

    // Simulate window expiration in Redis
    counter = 0;
    const next4 = jest.fn();
    await limiter(makeReq(), makeRes(), next4);
    expect(next4).toHaveBeenCalledTimes(1);
    expect(incrSpy).toHaveBeenCalledTimes(4);
  });

  it("fails closed (503) in production when Redis is unavailable for fail_closed policies", async () => {
    process.env.NODE_ENV = "production";
    process.env.REDIS_STRING = "redis://127.0.0.1:6379";

    jest.spyOn(redisWrapper, "incrWindow").mockResolvedValue(null);

    const limiter = createRateLimiter("aiChat");
    const req = {
      ip: "10.0.0.9",
      headers: { "x-enable-test-ratelimit": "true" },
      body: {},
    };
    const res = {
      headers: {},
      statusCode: 200,
      body: null,
      setHeader: function (k, v) {
        this.headers[k.toLowerCase()] = v;
      },
      status: function (code) {
        this.statusCode = code;
        return this;
      },
      json: function (payload) {
        this.body = payload;
        return this;
      },
      on: jest.fn(),
    };
    const next = jest.fn();

    await limiter(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(503);
    expect(res.body.code).toBe("RATE_LIMIT_SERVICE_UNAVAILABLE");
  });
});
