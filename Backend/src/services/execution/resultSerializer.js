/**
 * Standardizes Judge0 execution results and safely decodes base64 fields.
 */

const MAX_OUTPUT_CHARS = 64 * 1024;

const truncateOutput = (val) => {
  if (val == null) return "";
  const str = String(val);
  if (str.length <= MAX_OUTPUT_CHARS) return str;
  return `${str.slice(0, MAX_OUTPUT_CHARS)}\n...[output truncated]`;
};

export const safeDecodeBase64 = (value) => {
  if (value == null) return null;
  const str = String(value);
  if (!str) return "";
  const compact = str.replace(/\s+/g, "");
  if (compact.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(compact)) {
    return str;
  }
  try {
    const decoded = Buffer.from(compact, "base64").toString("utf8");
    const reencoded = Buffer.from(decoded, "utf8").toString("base64");
    if (reencoded === compact) {
      return decoded;
    }
    return decoded;
  } catch {
    return str;
  }
};

export const decodeSubmissionFields = (sub) => {
  if (!sub || typeof sub !== "object") return sub;
  return {
    ...sub,
    stdout: sub.stdout != null ? safeDecodeBase64(sub.stdout) : sub.stdout,
    stderr: sub.stderr != null ? safeDecodeBase64(sub.stderr) : sub.stderr,
    compile_output:
      sub.compile_output != null
        ? safeDecodeBase64(sub.compile_output)
        : sub.compile_output,
    message: sub.message != null ? safeDecodeBase64(sub.message) : sub.message,
  };
};

export const serializeExecutionResult = (raw, { provider = "judge0" } = {}) => {
  const decoded = decodeSubmissionFields(raw) || {};
  const statusId = decoded.status?.id ?? decoded.status_id ?? null;
  const statusDescription =
    decoded.status?.description ||
    (statusId === 3 ? "Accepted" : "Execution Error");

  const stdout = truncateOutput(decoded.stdout);
  const stderr = truncateOutput(decoded.stderr);
  const compileOutput = truncateOutput(decoded.compile_output);
  const message = truncateOutput(decoded.message);

  let exitCode = typeof decoded.exit_code === "number" ? decoded.exit_code : null;
  if (exitCode === null) {
    exitCode = statusId === 3 ? 0 : 1;
  }

  return {
    stdout,
    stderr,
    compileOutput,
    message,
    statusId,
    status: statusDescription,
    exitCode,
    time: decoded.time ?? null,
    memory: decoded.memory ?? null,
    provider,
  };
};
