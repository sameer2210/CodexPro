import axios from "axios";
import logger from "../../utils/logger.js";
import { decodeSubmissionFields } from "./resultSerializer.js";
import {
  isLanguageCacheFresh,
  updateDiscoveredLanguages,
} from "./languageRegistry.js";

const DEFAULT_HTTP_TIMEOUT_MS = 15000;
const DEFAULT_POLL_TIMEOUT_MS = 30000;
const DEFAULT_POLL_INTERVAL_MS = 1000;

const waiting = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const encodeBase64 = (value) => {
  if (value == null) return undefined;
  return Buffer.from(String(value), "utf8").toString("base64");
};

const isLoopbackUrl = (url) =>
  /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:\/|$)/i.test(
    String(url || ""),
  );

export const resolveJudge0Config = () => {
  const providerPref = String(process.env.EXECUTION_PROVIDER || "auto")
    .trim()
    .toLowerCase();
  const selfHostedUrl = String(process.env.JUDGE0_URL || "")
    .trim()
    .replace(/\/+$/, "");
  const authHeader = String(process.env.JUDGE0_AUTH_HEADER || "X-Auth-Token").trim();
  const authToken = String(process.env.JUDGE0_AUTH_TOKEN || "").trim();

  const rapidApiKey = String(process.env.JUDGE_0_API_KEY || "").trim();
  const rapidApiHost = String(process.env.JUDGE_0_HOST_API || "").trim();

  const hasSelfHosted = Boolean(selfHostedUrl);
  const hasRapidApi = Boolean(rapidApiKey && rapidApiHost);

  if (providerPref === "self_hosted" || (providerPref === "auto" && hasSelfHosted)) {
    if (!hasSelfHosted) return null;
    if (
      process.env.NODE_ENV === "production" &&
      selfHostedUrl.startsWith("http://") &&
      !isLoopbackUrl(selfHostedUrl)
    ) {
      logger.warn(
        { judge0Url: selfHostedUrl },
        "Rejected plaintext non-loopback JUDGE0_URL in production; use https://",
      );
      return null;
    }
    const headers = { "Content-Type": "application/json" };
    if (authToken) {
      headers[authHeader] = authToken;
    }
    return {
      mode: "self_hosted",
      baseUrl: selfHostedUrl,
      headers,
      disableProxy: isLoopbackUrl(selfHostedUrl),
    };
  }

  if (providerPref === "rapidapi" || (providerPref === "auto" && hasRapidApi)) {
    if (!hasRapidApi) return null;
    return {
      mode: "rapidapi",
      baseUrl: "https://judge0-ce.p.rapidapi.com",
      headers: {
        "x-rapidapi-key": rapidApiKey,
        "x-rapidapi-host": rapidApiHost,
        "Content-Type": "application/json",
      },
    };
  }

  return null;
};

export const isJudge0Configured = () => Boolean(resolveJudge0Config());

export const fetchJudge0Languages = async () => {
  const cfg = resolveJudge0Config();
  if (!cfg) return null;
  if (isLanguageCacheFresh()) return null;

  const response = await axios.request({
    method: "GET",
    url: `${cfg.baseUrl}/languages`,
    headers: cfg.headers,
    timeout: DEFAULT_HTTP_TIMEOUT_MS,
    ...(cfg.disableProxy ? { proxy: false } : {}),
  });
  if (Array.isArray(response?.data)) {
    updateDiscoveredLanguages(response.data);
    return response.data;
  }
  return null;
};

export const checkJudge0Health = async () => {
  const cfg = resolveJudge0Config();
  if (!cfg) {
    return { configured: false, healthy: false, mode: null };
  }
  try {
    const response = await axios.request({
      method: "GET",
      url: `${cfg.baseUrl}/system_info`,
      headers: cfg.headers,
      timeout: 5000,
      ...(cfg.disableProxy ? { proxy: false } : {}),
    });
    return {
      configured: true,
      healthy: response.status >= 200 && response.status < 300,
      mode: cfg.mode,
    };
  } catch (err) {
    return {
      configured: true,
      healthy: false,
      mode: cfg.mode,
      error: err?.message || "Health check failed",
    };
  }
};

export const submitJudge0Batch = async (submissions) => {
  const cfg = resolveJudge0Config();
  if (!cfg) {
    const err = new Error("Code execution provider is not configured");
    err.statusCode = 503;
    err.code = "EXECUTION_UNAVAILABLE";
    throw err;
  }

  const useBase64 = cfg.mode === "self_hosted";

  const boundedSubmissions = (Array.isArray(submissions) ? submissions : []).map(
    (s) => {
      const base = {
        cpu_time_limit: 5,
        wall_time_limit: 10,
        memory_limit: 256000,
        ...s,
      };
      if (!useBase64) return base;
      return {
        ...base,
        source_code: encodeBase64(base.source_code),
        stdin: base.stdin != null ? encodeBase64(base.stdin) : undefined,
        expected_output:
          base.expected_output != null
            ? encodeBase64(base.expected_output)
            : undefined,
      };
    },
  );

  // Never blindly retry POST /submissions/batch to prevent duplicate execution.
  const response = await axios.request({
    method: "POST",
    url: `${cfg.baseUrl}/submissions/batch`,
    params: {
      base64_encoded: useBase64 ? "true" : "false",
    },
    headers: cfg.headers,
    timeout: Number(process.env.EXECUTION_HTTP_TIMEOUT_MS || DEFAULT_HTTP_TIMEOUT_MS),
    ...(cfg.disableProxy ? { proxy: false } : {}),
    data: {
      submissions: boundedSubmissions,
    },
  });

  return response.data;
};

export const pollJudge0Tokens = async (tokens) => {
  const cfg = resolveJudge0Config();
  if (!cfg) {
    const err = new Error("Code execution provider is not configured");
    err.statusCode = 503;
    err.code = "EXECUTION_UNAVAILABLE";
    throw err;
  }

  const useBase64 = cfg.mode === "self_hosted";
  const pollTimeoutMs = Number(
    process.env.EXECUTION_POLL_TIMEOUT_MS || DEFAULT_POLL_TIMEOUT_MS,
  );
  const pollIntervalMs = Number(
    process.env.EXECUTION_POLL_INTERVAL_MS || DEFAULT_POLL_INTERVAL_MS,
  );
  const deadline = Date.now() + pollTimeoutMs;

  const options = {
    method: "GET",
    url: `${cfg.baseUrl}/submissions/batch`,
    params: {
      tokens: (Array.isArray(tokens) ? tokens : []).join(","),
      base64_encoded: useBase64 ? "true" : "false",
      fields: "*",
    },
    headers: cfg.headers,
    timeout: Number(process.env.EXECUTION_HTTP_TIMEOUT_MS || DEFAULT_HTTP_TIMEOUT_MS),
    ...(cfg.disableProxy ? { proxy: false } : {}),
  };

  async function fetchBatch() {
    let retryCount = 0;
    const maxRetries = 5;
    const baseDelay = 1000;

    while (true) {
      try {
        const response = await axios.request(options);
        return response.data;
      } catch (error) {
        if (error?.response?.status === 429) {
          if (retryCount >= maxRetries) {
            throw new Error("Exceeded maximum retries due to rate limiting");
          }
          const delay = baseDelay * Math.pow(2, retryCount);
          await waiting(delay);
          retryCount++;
        } else {
          throw error;
        }
      }
    }
  }

  while (true) {
    if (Date.now() >= deadline) {
      const err = new Error("Judge0 polling timed out");
      err.statusCode = 504;
      err.code = "EXECUTION_TIMEOUT";
      throw err;
    }

    const result = await fetchBatch();
    if (!Array.isArray(result?.submissions)) {
      const err = new Error("Malformed Judge0 response");
      err.statusCode = 502;
      err.code = "EXECUTION_FAILED";
      throw err;
    }

    const isDone = result.submissions.every(
      (r) => (r.status?.id ?? r.status_id) > 2,
    );

    if (isDone) {
      return result.submissions.map((s) =>
        useBase64 ? decodeSubmissionFields(s) : s,
      );
    }

    await waiting(Math.min(pollIntervalMs, Math.max(0, deadline - Date.now())));
  }
};
