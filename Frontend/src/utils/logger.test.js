import { describe, expect, test, vi } from "vitest";
import { createBrowserLogger, sanitizeMeta } from "./logger.js";

describe("Frontend Centralized Logger", () => {
  test("respects enabled=false and suppresses all logs", () => {
    const mockConsole = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };

    const log = createBrowserLogger({ enabled: false, consoleImpl: mockConsole });
    log.debug("auth", "debug message");
    log.info("auth", "info message");
    log.warn("auth", "warn message");
    log.error("auth", "error message");

    expect(mockConsole.debug).not.toHaveBeenCalled();
    expect(mockConsole.info).not.toHaveBeenCalled();
    expect(mockConsole.warn).not.toHaveBeenCalled();
    expect(mockConsole.error).not.toHaveBeenCalled();
  });

  test("defaults to disabled in production unless explicitly enabled", () => {
    vi.stubEnv("VITE_ENABLE_LOGS", "");
    const mockConsole = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };

    const prodLog = createBrowserLogger({ isProd: true, consoleImpl: mockConsole });
    prodLog.error("api", "prod error");
    expect(mockConsole.error).not.toHaveBeenCalled();

    const enabledProdLog = createBrowserLogger({
      isProd: true,
      enabled: true,
      level: "error",
      consoleImpl: mockConsole,
    });
    enabledProdLog.info("api", "filtered info");
    enabledProdLog.error("api", "allowed error");
    expect(mockConsole.info).not.toHaveBeenCalled();
    expect(mockConsole.error).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
  });

  test("filters messages below configured log level", () => {
    const mockConsole = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };

    const log = createBrowserLogger({
      enabled: true,
      level: "warn",
      consoleImpl: mockConsole,
    });

    log.debug("socket", "d");
    log.info("socket", "i");
    log.warn("socket", "w");
    log.error("socket", "e");

    expect(mockConsole.debug).not.toHaveBeenCalled();
    expect(mockConsole.info).not.toHaveBeenCalled();
    expect(mockConsole.warn).toHaveBeenCalledWith("[CodeX][WARN][socket]", "w");
    expect(mockConsole.error).toHaveBeenCalledWith("[CodeX][ERROR][socket]", "e");
  });

  test("sanitizeMeta redacts sensitive fields, user objects, and circular references", () => {
    const circular = { status: 401 };
    circular.self = circular;

    const sanitized = sanitizeMeta({
      password: "my-password",
      token: "jwt-123",
      accessToken: "acc-123",
      authorization: "Bearer xyz",
      otp: "123456",
      secret: "top-secret",
      cookie: "session=abc",
      pepper: "pep",
      apiKey: "key-123",
      localStorage: { codex_token: "abc" },
      sessionStorage: { academy_token: "def" },
      credential: "cred",
      user: { _id: "u-1", email: "user@example.com", name: "Test" },
      err: new Error("Request failed"),
      circular,
      safeField: "ok",
    });

    expect(sanitized.password).toBe("[REDACTED]");
    expect(sanitized.token).toBe("[REDACTED]");
    expect(sanitized.accessToken).toBe("[REDACTED]");
    expect(sanitized.authorization).toBe("[REDACTED]");
    expect(sanitized.otp).toBe("[REDACTED]");
    expect(sanitized.secret).toBe("[REDACTED]");
    expect(sanitized.cookie).toBe("[REDACTED]");
    expect(sanitized.pepper).toBe("[REDACTED]");
    expect(sanitized.apiKey).toBe("[REDACTED]");
    expect(sanitized.localStorage).toBe("[REDACTED]");
    expect(sanitized.sessionStorage).toBe("[REDACTED]");
    expect(sanitized.credential).toBe("[REDACTED]");
    expect(sanitized.user).toEqual({ id: "u-1" });
    expect(sanitized.err).toEqual({ name: "Error", message: "Request failed" });
    expect(sanitized.circular.self).toBe("[Circular]");
    expect(sanitized.safeField).toBe("ok");
  });

  test("logs sanitized metadata alongside formatted prefix", () => {
    const mockConsole = {
      error: vi.fn(),
    };

    const log = createBrowserLogger({
      enabled: true,
      level: "debug",
      consoleImpl: mockConsole,
    });

    log.error("api", "API response error", {
      status: 500,
      token: "secret-jwt",
    });

    expect(mockConsole.error).toHaveBeenCalledWith(
      "[CodeX][ERROR][api]",
      "API response error",
      { status: 500, token: "[REDACTED]" },
    );
  });

  test("redacts nested credentials and headers in metadata", () => {
    const sanitized = sanitizeMeta({
      headers: {
        authorization: "Bearer secret-token",
        cookie: "refreshToken=abc",
      },
      nested: {
        refreshToken: "ref-secret",
        otp: "999999",
        password: "pw",
      },
    });

    expect(sanitized.headers.authorization).toBe("[REDACTED]");
    expect(sanitized.headers.cookie).toBe("[REDACTED]");
    expect(sanitized.nested.refreshToken).toBe("[REDACTED]");
    expect(sanitized.nested.otp).toBe("[REDACTED]");
    expect(sanitized.nested.password).toBe("[REDACTED]");
  });

  test("API request and response interceptors log method/path/status without headers or bodies", async () => {
    const debugSpy = vi.spyOn(console, "debug").mockImplementation(() => {});
    const { default: api } = await import("../api/config.jsx");

    api.defaults.adapter = async (config) => ({
      data: { secretBody: "should-not-log", token: "secret-jwt" },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    });

    await api.post("/user/test-ping?foo=bar", {
      password: "secret-password",
      otp: "123456",
    });

    const apiCalls = debugSpy.mock.calls.filter(
      (args) => args[0] === "[CodeX][DEBUG][API]",
    );
    expect(apiCalls.length).toBeGreaterThanOrEqual(2);
    expect(apiCalls[0][1]).toBe("Request");
    expect(apiCalls[0][2]).toEqual({ method: "POST", path: "/user/test-ping" });
    expect(apiCalls[1][1]).toBe("Response");
    expect(apiCalls[1][2]).toEqual({
      method: "POST",
      path: "/user/test-ping",
      status: 200,
    });

    const serializedCalls = JSON.stringify(apiCalls);
    expect(serializedCalls).not.toContain("secret-password");
    expect(serializedCalls).not.toContain("123456");
    expect(serializedCalls).not.toContain("should-not-log");
    expect(serializedCalls).not.toContain("secret-jwt");

    debugSpy.mockRestore();
  });
});
