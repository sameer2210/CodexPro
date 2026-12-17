import axios from "axios";

export const isJudge0Configured = () =>
  Boolean(process.env.JUDGE_0_API_KEY && process.env.JUDGE_0_HOST_API);

export const getLanguageById = (lang) => {
  const normalizedLang = String(lang || "").toLowerCase();
  const language = {
    "c++": 54,
    cpp: 54,
    java: 91,
    javascript: 93,
    python: 71,
  };

  return language[normalizedLang];
};

export const SubmitBatch = async (submissions) => {
  if (!isJudge0Configured()) {
    const err = new Error("Code execution provider is not configured");
    err.statusCode = 503;
    throw err;
  }

  const boundedSubmissions = (Array.isArray(submissions) ? submissions : []).map(
    (s) => ({
      cpu_time_limit: 5,
      wall_time_limit: 10,
      memory_limit: 256000,
      ...s,
    }),
  );

  const options = {
    method: "POST",
    url: "https://judge0-ce.p.rapidapi.com/submissions/batch",
    params: {
      base64_encoded: "false",
    },
    headers: {
      "x-rapidapi-key": process.env.JUDGE_0_API_KEY,
      "x-rapidapi-host": process.env.JUDGE_0_HOST_API,
      "Content-Type": "application/json",
    },
    timeout: 15000,
    data: {
      submissions: boundedSubmissions,
    },
  };

  try {
    const response = await axios.request(options);
    return response.data;
  } catch (error) {
    console.error("Judge0 Batch Submit Error:", error.message);
    throw error;
  }
};

const waiting = (timer) => {
  return new Promise((resolve) => setTimeout(resolve, timer));
};

export const submitToken = async (resultToken) => {
  const deadline = Date.now() + 30000;
  const options = {
    method: "GET",
    url: "https://judge0-ce.p.rapidapi.com/submissions/batch",
    params: {
      tokens: resultToken.join(","),
      base64_encoded: "false",
      fields: "*",
    },
    headers: {
      "x-rapidapi-key": process.env.JUDGE_0_API_KEY,
      "x-rapidapi-host": process.env.JUDGE_0_HOST_API,
    },
    timeout: 15000,
  };

  async function fetchData() {
    let retryCount = 0;
    const maxRetries = 5;
    const baseDelay = 1000;

    while (true) {
      try {
        const response = await axios.request(options);
        return response.data;
      } catch (error) {
        if (error.response && error.response.status === 429) {
          if (retryCount >= maxRetries) {
            throw new Error("Exceeded maximum retries due to rate limiting");
          }
          const delay = baseDelay * Math.pow(2, retryCount);
          console.warn(
            `Rate limited by Judge0 API. Retrying after ${delay} ms...`,
          );
          await waiting(delay);
          retryCount++;
        } else {
          console.error(error);
          throw error;
        }
      }
    }
  }

  while (true) {
    if (Date.now() >= deadline) {
      throw new Error("Judge0 polling timed out");
    }
    const result = await fetchData();
    if (!Array.isArray(result?.submissions)) {
      throw new Error("Malformed Judge0 response");
    }
    const isResultObtained = result.submissions.every(
      (r) => (r.status?.id ?? r.status_id) > 2,
    );

    if (isResultObtained) {
      return result.submissions;
    }

    await waiting(Math.min(1000, Math.max(0, deadline - Date.now())));
  }
};

export default { getLanguageById, SubmitBatch, submitToken };
