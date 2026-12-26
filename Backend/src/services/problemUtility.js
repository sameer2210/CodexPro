import {
  isJudge0Configured,
  pollJudge0Tokens,
  submitJudge0Batch,
} from "./execution/judge0.provider.js";
import { getLanguageById } from "./execution/languageRegistry.js";

export { isJudge0Configured, getLanguageById };

export const SubmitBatch = async (submissions) => {
  try {
    return await submitJudge0Batch(submissions);
  } catch (error) {
    console.error("Judge0 Batch Submit Error:", error.message);
    throw error;
  }
};

export const submitToken = async (resultToken) => {
  return pollJudge0Tokens(resultToken);
};

export default { getLanguageById, SubmitBatch, submitToken, isJudge0Configured };
