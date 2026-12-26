import AppError from "../../common/errors/AppError.js";
import logger from "../../utils/logger.js";
import {
  getDiscoveredLanguageSummary,
  getLanguageById,
  normalizeLanguageKey,
} from "./languageRegistry.js";
import {
  checkJudge0Health,
  fetchJudge0Languages,
  isJudge0Configured,
  pollJudge0Tokens,
  submitJudge0Batch,
} from "./judge0.provider.js";
import { serializeExecutionResult } from "./resultSerializer.js";

const MAX_CODE_BYTES = 64 * 1024;
const MAX_STDIN_BYTES = 64 * 1024;
const MAX_BATCH_SIZE = 25;

export const validateExecutionPayload = ({ code, language, stdin } = {}) => {
  const canonical = normalizeLanguageKey(language);
  const languageId = getLanguageById(language);
  if (!canonical || !languageId) {
    throw new AppError(
      `Language '${String(language || "")}' is not supported by the execution sandbox`,
      400,
      "UNSUPPORTED_LANGUAGE",
    );
  }

  const source = typeof code === "string" ? code : "";
  if (!source.trim()) {
    throw new AppError("Code cannot be empty", 400, "VALIDATION_ERROR");
  }
  if (Buffer.byteLength(source, "utf8") > MAX_CODE_BYTES) {
    throw new AppError(
      "Source code exceeds 64 KB limit",
      413,
      "PAYLOAD_TOO_LARGE",
    );
  }

  const input = typeof stdin === "string" ? stdin : "";
  if (Buffer.byteLength(input, "utf8") > MAX_STDIN_BYTES) {
    throw new AppError(
      "Standard input exceeds 64 KB limit",
      413,
      "PAYLOAD_TOO_LARGE",
    );
  }

  return { canonical, languageId, source, input };
};

export const executeSingle = async ({
  code,
  language = "javascript",
  stdin = "",
  cpuTimeLimit,
  wallTimeLimit,
  memoryLimit,
} = {}) => {
  const { languageId, source, input } = validateExecutionPayload({
    code,
    language,
    stdin,
  });

  if (!isJudge0Configured()) {
    throw new AppError(
      "Code execution is temporarily unavailable until an isolated runner is configured",
      503,
      "EXECUTION_UNAVAILABLE",
    );
  }

  const payload = {
    language_id: languageId,
    source_code: source,
    ...(input ? { stdin: input } : {}),
    ...(cpuTimeLimit ? { cpu_time_limit: cpuTimeLimit } : {}),
    ...(wallTimeLimit ? { wall_time_limit: wallTimeLimit } : {}),
    ...(memoryLimit ? { memory_limit: memoryLimit } : {}),
  };

  let batchRes;
  try {
    batchRes = await submitJudge0Batch([payload]);
  } catch (err) {
    if (err instanceof AppError) throw err;
    logger.error(
      {
        provider: "judge0",
        upstreamStatus: err?.response?.status ?? null,
        errCode: err?.code ?? null,
        message: err?.message || "Submission failed",
      },
      "Judge0 batch submission failed",
    );
    throw new AppError(
      "Code execution provider is temporarily unavailable",
      err?.statusCode || 503,
      err?.code || "EXECUTION_UNAVAILABLE",
    );
  }

  const tokens = Array.isArray(batchRes)
    ? batchRes.map((b) => b?.token).filter(Boolean)
    : [];
  if (tokens.length === 0) {
    throw new AppError(
      "Execution provider did not return a submission token",
      502,
      "EXECUTION_FAILED",
    );
  }

  try {
    const [result] = await pollJudge0Tokens(tokens);
    return serializeExecutionResult(result, { provider: "judge0" });
  } catch (err) {
    if (err instanceof AppError) throw err;
    logger.error(
      {
        provider: "judge0",
        upstreamStatus: err?.response?.status ?? null,
        errCode: err?.code ?? null,
        message: err?.message || "Polling failed",
      },
      "Judge0 polling failed",
    );
    throw new AppError(
      err?.message || "Execution polling failed",
      err?.statusCode || 502,
      err?.code || "EXECUTION_FAILED",
    );
  }
};

export const executeBatch = async (submissions) => {
  if (!isJudge0Configured()) {
    throw new AppError(
      "Code execution provider is not configured",
      503,
      "EXECUTION_UNAVAILABLE",
    );
  }
  const items = Array.isArray(submissions) ? submissions : [];
  if (items.length === 0 || items.length > MAX_BATCH_SIZE) {
    throw new AppError(
      `Batch size must be between 1 and ${MAX_BATCH_SIZE}`,
      400,
      "VALIDATION_ERROR",
    );
  }

  const submitResult = await submitJudge0Batch(items);
  if (!Array.isArray(submitResult) || submitResult.length === 0) {
    throw new AppError(
      "Judge0 batch submission returned no tokens",
      502,
      "EXECUTION_FAILED",
    );
  }
  const tokens = submitResult.map((v) => v?.token).filter(Boolean);
  if (tokens.length === 0) {
    throw new AppError(
      "Judge0 batch submission returned invalid tokens",
      502,
      "EXECUTION_FAILED",
    );
  }
  return pollJudge0Tokens(tokens);
};

export const getSupportedLanguages = async () => {
  if (isJudge0Configured()) {
    await fetchJudge0Languages().catch(() => null);
  }
  return getDiscoveredLanguageSummary();
};

export const getExecutionHealth = () => checkJudge0Health();

export default {
  executeSingle,
  executeBatch,
  getSupportedLanguages,
  getExecutionHealth,
  validateExecutionPayload,
  isJudge0Configured,
  getLanguageById,
};
