import { jest } from "@jest/globals";
import axios from "axios";
import request from "supertest";
import app from "../../src/app.js";
import {
  connectTestDB,
  clearTestDB,
  closeTestDB,
} from "../setup/testDatabase.js";
import executionService from "../../src/services/execution/execution.service.js";
import {
  clearLanguageCache,
  getLanguageById,
  normalizeLanguageKey,
  updateDiscoveredLanguages,
} from "../../src/services/execution/languageRegistry.js";
import {
  safeDecodeBase64,
  serializeExecutionResult,
} from "../../src/services/execution/resultSerializer.js";
import { resolveJudge0Config } from "../../src/services/execution/judge0.provider.js";

describe("Execution Service, Provider, Language Registry & Serializer", () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    jest.restoreAllMocks();
    clearLanguageCache();
    process.env = { ...origEnv };
  });

  test("resolveJudge0Config supports self-hosted JUDGE0_URL with optional auth headers and RapidAPI", () => {
    delete process.env.JUDGE0_URL;
    delete process.env.JUDGE_0_API_KEY;
    delete process.env.JUDGE_0_HOST_API;
    process.env.EXECUTION_PROVIDER = "auto";
    expect(resolveJudge0Config()).toBeNull();

    process.env.JUDGE0_URL = "http://127.0.0.1:2358/";
    process.env.JUDGE0_AUTH_HEADER = "X-Auth-Token";
    process.env.JUDGE0_AUTH_TOKEN = "secret-token";
    const selfCfg = resolveJudge0Config();
    expect(selfCfg).toEqual({
      mode: "self_hosted",
      baseUrl: "http://127.0.0.1:2358",
      headers: {
        "Content-Type": "application/json",
        "X-Auth-Token": "secret-token",
      },
      disableProxy: true,
    });

    delete process.env.JUDGE0_URL;
    process.env.JUDGE_0_API_KEY = "rk";
    process.env.JUDGE_0_HOST_API = "rh";
    const rapidCfg = resolveJudge0Config();
    expect(rapidCfg.mode).toBe("rapidapi");
    expect(rapidCfg.headers["x-rapidapi-key"]).toBe("rk");
  });

  test("languageRegistry normalizes aliases, uses verified fallback IDs, and supports /languages discovery", () => {
    expect(normalizeLanguageKey("C++")).toBe("cpp");
    expect(normalizeLanguageKey("js")).toBe("javascript");
    expect(normalizeLanguageKey("c#")).toBe("csharp");
    expect(getLanguageById("javascript")).toBe(63);
    expect(getLanguageById("java")).toBe(62);
    expect(getLanguageById("python")).toBe(71);
    expect(getLanguageById("cobol")).toBeUndefined();

    updateDiscoveredLanguages([
      { id: 93, name: "JavaScript (Node.js 18.15.0)" },
      { id: 91, name: "Java (JDK 17.0.6)" },
    ]);
    expect(getLanguageById("javascript")).toBe(93);
    expect(getLanguageById("java")).toBe(91);
  });

  test("resultSerializer safely decodes base64 UTF-8 and preserves plain mocked strings", () => {
    const encoded = Buffer.from("hello ‘world’\n", "utf8").toString("base64");
    expect(safeDecodeBase64(encoded)).toBe("hello ‘world’\n");
    expect(safeDecodeBase64("WRONG_STDOUT_123")).toBe("WRONG_STDOUT_123");

    const serialized = serializeExecutionResult({
      stdout: encoded,
      stderr: null,
      compile_output: null,
      status: { id: 3, description: "Accepted" },
      exit_code: 0,
      time: "0.05",
      memory: 1024,
    });
    expect(serialized).toMatchObject({
      stdout: "hello ‘world’\n",
      stderr: "",
      compileOutput: "",
      statusId: 3,
      status: "Accepted",
      exitCode: 0,
      time: "0.05",
      memory: 1024,
      provider: "judge0",
    });
  });

  test("executeSingle validates payloads and never retries POST on polling failure", async () => {
    await expect(
      executionService.executeSingle({ code: "  ", language: "javascript" }),
    ).rejects.toMatchObject({ statusCode: 400, code: "VALIDATION_ERROR" });

    await expect(
      executionService.executeSingle({ code: "puts 1", language: "cobol" }),
    ).rejects.toMatchObject({ statusCode: 400, code: "UNSUPPORTED_LANGUAGE" });

    await expect(
      executionService.executeSingle({
        code: "a".repeat(65 * 1024),
        language: "javascript",
      }),
    ).rejects.toMatchObject({ statusCode: 413, code: "PAYLOAD_TOO_LARGE" });

    process.env.JUDGE0_URL = "http://127.0.0.1:2358";
    process.env.EXECUTION_POLL_TIMEOUT_MS = "100";
    process.env.EXECUTION_POLL_INTERVAL_MS = "20";

    const spy = jest.spyOn(axios, "request").mockImplementation((opts) => {
      if (opts.method === "POST") {
        return Promise.resolve({ data: [{ token: "tok-timeout" }] });
      }
      return Promise.resolve({
        data: {
          submissions: [{ token: "tok-timeout", status: { id: 2, description: "Processing" } }],
        },
      });
    });

    await expect(
      executionService.executeSingle({
        code: "console.log(1)",
        language: "javascript",
      }),
    ).rejects.toMatchObject({ statusCode: 504, code: "EXECUTION_TIMEOUT" });

    const postCalls = spy.mock.calls.filter(([o]) => o.method === "POST");
    expect(postCalls).toHaveLength(1);
  });
});

describe("Project Execution API Integration (/api/projects/:id/execute)", () => {
  let teamAToken;
  let teamBToken;
  let projectAId;
  const origEnv = { ...process.env };

  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    process.env = { ...origEnv };
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  beforeEach(async () => {
    await request(app).post("/api/auth/register").send({
      teamName: "exec-alpha",
      username: "alice",
      password: "Password123!",
    });
    const loginA = await request(app).post("/api/auth/login").send({
      teamName: "exec-alpha",
      username: "alice",
      password: "Password123!",
    });
    teamAToken = loginA.body.token;

    await request(app).post("/api/auth/register").send({
      teamName: "exec-beta",
      username: "bob",
      password: "Password123!",
    });
    const loginB = await request(app).post("/api/auth/login").send({
      teamName: "exec-beta",
      username: "bob",
      password: "Password123!",
    });
    teamBToken = loginB.body.token;

    const projRes = await request(app)
      .post("/api/projects/create")
      .set("Authorization", `Bearer ${teamAToken}`)
      .send({ projectName: "Judge0Proj" });
    projectAId = projRes.body.data._id;
  });

  test("executes multi-language project code via Judge0, blocks cross-team access, and returns 503 when unconfigured", async () => {
    delete process.env.JUDGE0_URL;
    delete process.env.JUDGE_0_API_KEY;
    delete process.env.JUDGE_0_HOST_API;

    const unconf = await request(app)
      .post(`/api/projects/${projectAId}/execute`)
      .set("Authorization", `Bearer ${teamAToken}`)
      .send({ code: "print(1)", language: "python" });
    expect(unconf.status).toBe(503);
    expect(unconf.body.code).toBe("EXECUTION_UNAVAILABLE");

    const crossTeam = await request(app)
      .post(`/api/projects/${projectAId}/execute`)
      .set("Authorization", `Bearer ${teamBToken}`)
      .send({ code: "print(1)", language: "python" });
    expect(crossTeam.status).toBe(404);

    process.env.JUDGE0_URL = "http://127.0.0.1:2358";
    jest.spyOn(axios, "request").mockImplementation((opts) => {
      if (opts.method === "POST") {
        return Promise.resolve({ data: [{ token: "proj-tok-1" }] });
      }
      return Promise.resolve({
        data: {
          submissions: [
            {
              token: "proj-tok-1",
              status: { id: 3, description: "Accepted" },
              stdout: Buffer.from("42\n", "utf8").toString("base64"),
              stderr: null,
              compile_output: null,
              exit_code: 0,
              time: "0.02",
              memory: 4096,
            },
          ],
        },
      });
    });

    const ok = await request(app)
      .post(`/api/projects/${projectAId}/execute`)
      .set("Authorization", `Bearer ${teamAToken}`)
      .send({ code: "print(42)", language: "python" });
    expect(ok.status).toBe(200);
    expect(ok.body.success).toBe(true);
    expect(ok.body.data.stdout).toBe("42\n");
    expect(ok.body.data.exitCode).toBe(0);
    expect(ok.body.data.provider).toBe("judge0");
  });

  test("rejects plaintext non-loopback JUDGE0_URL in production and handles compile/runtime/TLE errors", async () => {
    process.env.NODE_ENV = "production";
    process.env.EXECUTION_PROVIDER = "self_hosted";
    process.env.JUDGE0_URL = "http://judge.internal.example.com:2358";
    expect(resolveJudge0Config()).toBeNull();

    process.env.JUDGE0_URL = "https://judge.example.com";
    expect(resolveJudge0Config()?.mode).toBe("self_hosted");
    process.env.NODE_ENV = "test";

    // Compilation error (status 6)
    jest.spyOn(axios, "request").mockImplementation((opts) => {
      if (opts.method === "POST") {
        return Promise.resolve({ data: [{ token: "comp-err-1" }] });
      }
      return Promise.resolve({
        data: {
          submissions: [
            {
              token: "comp-err-1",
              status: { id: 6, description: "Compilation Error" },
              stdout: null,
              stderr: null,
              compile_output: Buffer.from("SyntaxError: expected ';'", "utf8").toString("base64"),
              exit_code: 1,
            },
          ],
        },
      });
    });
    const compRes = await executionService.executeSingle({
      code: "int main() { return 0 ",
      language: "cpp",
    });
    expect(compRes.statusId).toBe(6);
    expect(compRes.compileOutput).toContain("SyntaxError");

    // Time Limit Exceeded / Infinite loop (status 5)
    jest.restoreAllMocks();
    jest.spyOn(axios, "request").mockImplementation((opts) => {
      if (opts.method === "POST") {
        return Promise.resolve({ data: [{ token: "tle-1" }] });
      }
      return Promise.resolve({
        data: {
          submissions: [
            {
              token: "tle-1",
              status: { id: 5, description: "Time Limit Exceeded" },
              stdout: null,
              stderr: Buffer.from("Time limit exceeded", "utf8").toString("base64"),
              compile_output: null,
              exit_code: 124,
            },
          ],
        },
      });
    });
    const tleRes = await executionService.executeSingle({
      code: "while True: pass",
      language: "python",
    });
    expect(tleRes.statusId).toBe(5);
    expect(tleRes.status).toBe("Time Limit Exceeded");
  });
});
