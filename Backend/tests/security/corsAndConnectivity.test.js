import http from "http";
import request from "supertest";

const ALLOWED_ORIGINS = [
  "http://localhost:5173",
  "https://codex-psi-murex.vercel.app",
  "https://codexpro.vercel.app",
];

describe("CORS, Auth/OTP Routing, Production Config & Socket.IO Connectivity Tests", () => {
  const originalEnv = { ...process.env };
  let app;
  let initSocketServer;

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || "codex-auth-test-jwt-secret-32chars-min!!";
    process.env.FRONTEND_URLS = ALLOWED_ORIGINS.join(",");
    ({ default: app } = await import("../../src/app.js"));
    ({ initSocketServer } = await import("../../src/socket/index.js"));
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it.each(ALLOWED_ORIGINS)(
    "allows CORS and credentialed OPTIONS preflight for %s",
    async (origin) => {
      const preflight = await request(app)
        .options("/api/user/requestEmailLoginOTP")
        .set("Origin", origin)
        .set("Access-Control-Request-Method", "POST")
        .set("Access-Control-Request-Headers", "content-type,authorization");

      expect(preflight.status).toBe(204);
      expect(preflight.headers["access-control-allow-origin"]).toBe(origin);
      expect(preflight.headers["access-control-allow-credentials"]).toBe("true");
      expect(preflight.headers["access-control-allow-methods"]).toContain("POST");

      const getHealth = await request(app)
        .get("/health")
        .set("Origin", origin);
      expect(getHealth.status).toBe(200);
      expect(getHealth.headers["access-control-allow-origin"]).toBe(origin);
      expect(getHealth.headers["access-control-allow-credentials"]).toBe("true");
    },
  );

  it("rejects unauthorized origins on CORS requests and preflight", async () => {
    const res = await request(app)
      .options("/api/user/requestEmailLoginOTP")
      .set("Origin", "https://evil.example.com")
      .set("Access-Control-Request-Method", "POST");

    expect(res.status).toBe(403);
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("exposes expected auth, OTP, profile, and refresh routes (no 404s)", async () => {
    const origin = "http://localhost:5173";

    const otpPreflight = await request(app)
      .options("/api/user/requestEmailLoginOTP")
      .set("Origin", origin)
      .set("Access-Control-Request-Method", "POST");
    expect(otpPreflight.status).toBe(204);

    const loginRes = await request(app)
      .post("/api/auth/login")
      .set("Origin", origin)
      .send({});
    expect(loginRes.status).toBe(400);
    expect(loginRes.headers["access-control-allow-origin"]).toBe(origin);

    const googleRes = await request(app)
      .post("/api/user/googleLogin")
      .set("Origin", origin)
      .send({});
    expect(googleRes.status).not.toBe(404);
    expect(googleRes.headers["access-control-allow-origin"]).toBe(origin);

    const refreshRes = await request(app)
      .post("/api/user/refresh")
      .set("Origin", origin);
    expect(refreshRes.status).toBe(401);
    expect(refreshRes.headers["access-control-allow-origin"]).toBe(origin);

    const profileRes = await request(app)
      .get("/api/user/getProfile")
      .set("Origin", origin);
    expect(profileRes.status).toBe(401);
    expect(profileRes.headers["access-control-allow-origin"]).toBe(origin);
  });

  it("allows explicit localhost in production FRONTEND_URLS while rejecting wildcard *", async () => {
    process.env.NODE_ENV = "production";
    process.env.MONGODB_URI = "mongodb://prod-cluster.example.com/codex";
    process.env.JWT_SECRET = "prod-secret-at-least-32-characters-long!!";
    process.env.FRONTEND_URLS =
      "http://localhost:5173,https://codex-psi-murex.vercel.app,https://codexpro.vercel.app";

    const prodConfig = (
      await import(`../../src/config/config.js?t=${Date.now()}`)
    ).default;
    expect(prodConfig.FRONTEND_URLS).toEqual(ALLOWED_ORIGINS);

    process.env.FRONTEND_URLS = "*";
    await expect(
      import(`../../src/config/config.js?wildcard=${Date.now()}`),
    ).rejects.toThrow(/without wildcards/i);
  });

  it("configures Socket.IO CORS with normalized allowed origins and credentials", async () => {
    const server = http.createServer();
    const io = initSocketServer(server, {
      allowedOrigins: ["http://localhost:5173/", "https://codexpro.vercel.app"],
    });

    const corsOriginFn = io.opts.cors.origin;
    await new Promise((resolve) => {
      corsOriginFn("http://localhost:5173", (err, allowed) => {
        expect(err).toBeNull();
        expect(allowed).toBe(true);
        resolve();
      });
    });
    await new Promise((resolve) => {
      corsOriginFn("https://codexpro.vercel.app/", (err, allowed) => {
        expect(err).toBeNull();
        expect(allowed).toBe(true);
        resolve();
      });
    });
    await new Promise((resolve) => {
      corsOriginFn("https://evil.example.com", (err) => {
        expect(err).toBeInstanceOf(Error);
        resolve();
      });
    });

    io.close();
    server.close();
  });
});
