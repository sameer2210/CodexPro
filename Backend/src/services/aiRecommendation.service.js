import { GoogleGenerativeAI } from "@google/generative-ai";
import config from "../config/config.js";
import logger from "../utils/logger.js";

const getModel = () => {
  const apiKey = config.GOOGLE_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) return null;
  const ai = new GoogleGenerativeAI(apiKey);
  return ai.getGenerativeModel({ model: "gemini-2.5-flash" });
};

const extractJson = (rawText) => {
  const trimmed = String(rawText || "").trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
};

export const generateStudyRoadmapWithAI = async ({
  completedTopics = [],
  totalFiles = 0,
  mode = "individual",
}) => {
  const model = getModel();
  if (!model) {
    return {
      success: false,
      reason: "AI_NOT_CONFIGURED",
      summary: "AI recommendations are currently unavailable (API key not configured).",
      roadmap: [],
    };
  }

  const prompt = [
    "You are a technical mentor generating a concise, personalized software engineering study roadmap.",
    `Mode: ${mode}`,
    `Completed topics: ${completedTopics.length ? completedTopics.join(", ") : "none yet"}`,
    `Existing study notes count: ${totalFiles}`,
    "Categories allowed: languages, dsa, system-design.",
    'Return ONLY valid JSON: {"summary": string, "roadmap": [{"category": "languages"|"dsa"|"system-design", "topicKey": string, "title": string, "priority": "high"|"medium"|"low", "reason": string}]} with 3 to 5 items.',
  ].join("\n");

  try {
    const result = await model.generateContent(prompt);
    const parsed = extractJson(result?.response?.text());
    const roadmap = Array.isArray(parsed?.roadmap)
      ? parsed.roadmap.slice(0, 5).map((item) => ({
          category: ["languages", "dsa", "system-design"].includes(item?.category)
            ? item.category
            : "dsa",
          topicKey: String(item?.topicKey || "arrays").toLowerCase().slice(0, 80),
          title: String(item?.title || "Recommended Topic").slice(0, 120),
          priority: ["high", "medium", "low"].includes(item?.priority)
            ? item.priority
            : "medium",
          reason: String(item?.reason || "").slice(0, 240),
        }))
      : [];

    return {
      success: true,
      summary: String(parsed?.summary || "Personalized roadmap ready.").slice(0, 1000),
      roadmap,
    };
  } catch (err) {
    logger.warn({ reason: err?.message, mode }, "Study AI recommendation failed");
    return {
      success: false,
      reason: "AI_FAILED",
      summary: "AI recommendations are temporarily unavailable. Your study materials remain accessible.",
      roadmap: [],
    };
  }
};

export const generateArenaRecommendationsWithAI = async ({
  solvedTags = [],
  attemptedUnsolvedTags = [],
  availableProblems = [],
  mode = "individual",
}) => {
  const model = getModel();
  if (!model || availableProblems.length === 0) {
    return {
      success: false,
      reason: !model ? "AI_NOT_CONFIGURED" : "NO_CANDIDATE_PROBLEMS",
      weakTopics: attemptedUnsolvedTags.slice(0, 4),
      recommendations: [],
    };
  }

  const catalog = availableProblems.slice(0, 25).map((p) => ({
    id: String(p._id),
    title: p.title,
    difficulty: p.difficulty,
    tags: p.tags,
  }));

  const prompt = [
    "You are a DSA coach recommending problems based on user performance.",
    `Mode: ${mode}`,
    `Solved tags: ${solvedTags.join(", ") || "none"}`,
    `Attempted but unsolved tags: ${attemptedUnsolvedTags.join(", ") || "none"}`,
    `Candidate problems JSON: ${JSON.stringify(catalog)}`,
    'Return ONLY valid JSON: {"weakTopics": string[], "recommendations": [{"problemId": string, "reason": string}]} using ONLY problemIds from the candidate list (max 4).',
  ].join("\n");

  try {
    const result = await model.generateContent(prompt);
    const parsed = extractJson(result?.response?.text());
    const validIds = new Set(catalog.map((c) => c.id));
    const recommendations = Array.isArray(parsed?.recommendations)
      ? parsed.recommendations
          .filter((r) => validIds.has(String(r?.problemId)))
          .slice(0, 4)
          .map((r) => ({
            problemId: String(r.problemId),
            reason: String(r.reason || "Recommended for practice").slice(0, 240),
          }))
      : [];

    const weakTopics = Array.isArray(parsed?.weakTopics)
      ? parsed.weakTopics.map((t) => String(t).slice(0, 60)).slice(0, 5)
      : attemptedUnsolvedTags.slice(0, 4);

    return {
      success: true,
      weakTopics,
      recommendations,
    };
  } catch (err) {
    logger.warn({ reason: err?.message, mode }, "Arena AI recommendation failed");
    return {
      success: false,
      reason: "AI_FAILED",
      weakTopics: attemptedUnsolvedTags.slice(0, 4),
      recommendations: [],
    };
  }
};
