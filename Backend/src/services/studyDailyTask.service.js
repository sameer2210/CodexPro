import crypto from "crypto";
import { GoogleGenerativeAI } from "@google/generative-ai";
import config from "../config/config.js";
import { AppError } from "../common/errors/AppError.js";
import Problem from "../models/problem.js";
import StudyDailyTask from "../models/studyDailyTask.model.js";
import StudyProgress from "../models/studyProgress.model.js";
import User from "../models/user.js";
import { getDailyProblem, getKolkataDateKey } from "./arena.service.js";
import { STUDY_CATEGORIES } from "./study.service.js";

const GENERATION_LEASE_MS = 45_000;

const buildDeterministicTasks = async (ownerId, existingCompleted = []) => {
  const completedTypes = new Set(existingCompleted.map((t) => t.type));
  const tasks = [...existingCompleted];

  const [daily, userDoc, allProblems, progressDocs] = await Promise.all([
    getDailyProblem(ownerId).catch(() => null),
    User.findById(ownerId).select("problemSolved").lean(),
    Problem.find({}).select("_id title difficulty tags").limit(30).lean(),
    StudyProgress.find({ ownerId, completed: true }).lean(),
  ]);

  if (!completedTypes.has("potd") && daily?.problem?._id) {
    tasks.push({
      taskId: crypto.randomUUID(),
      type: "potd",
      title: `Solve POTD: ${daily.problem.title}`,
      description: `Difficulty: ${daily.problem.difficulty || "easy"}`,
      targetId: String(daily.problem._id),
      targetRoute: `/study/dsa/${daily.problem._id}`,
      durationMinutes: 30,
      priority: "high",
      completed: Boolean(daily.userStatus?.solved),
      completedAt: daily.userStatus?.solved ? new Date() : null,
    });
  }

  const solvedSet = new Set((userDoc?.problemSolved || []).map(String));
  const nextUnsolved = allProblems.find(
    (p) => !solvedSet.has(String(p._id)) && String(p._id) !== String(daily?.problem?._id),
  );
  if (!completedTypes.has("dsa_practice") && nextUnsolved) {
    tasks.push({
      taskId: crypto.randomUUID(),
      type: "dsa_practice",
      title: `Practice: ${nextUnsolved.title}`,
      description: `Topic: ${(nextUnsolved.tags || [])[0] || "DSA"}`,
      targetId: String(nextUnsolved._id),
      targetRoute: `/study/dsa/${nextUnsolved._id}`,
      durationMinutes: 25,
      priority: "medium",
      completed: false,
      completedAt: null,
    });
  }

  const completedSdKeys = new Set(
    progressDocs.filter((p) => p.category === "system-design").map((p) => p.topicKey),
  );
  const sdTopics =
    STUDY_CATEGORIES.find((c) => c.key === "system-design")?.topics || [];
  const nextSd = sdTopics.find((t) => !completedSdKeys.has(t.key)) || sdTopics[0];
  if (!completedTypes.has("system_design") && nextSd) {
    tasks.push({
      taskId: crypto.randomUUID(),
      type: "system_design",
      title: `System Design: ${nextSd.label}`,
      description: "Read architecture notes & complete concept quiz",
      targetId: nextSd.key,
      targetRoute: "/study/system-design",
      durationMinutes: 20,
      priority: "medium",
      completed: false,
      completedAt: null,
    });
  }

  if (!completedTypes.has("dsa_visualizer")) {
    tasks.push({
      taskId: crypto.randomUUID(),
      type: "dsa_visualizer",
      title: "Visualize a Core Algorithm",
      description: "Step through sorting, trees, or graph traversal",
      targetId: "bubble-sort",
      targetRoute: "/study/visualizer",
      durationMinutes: 15,
      priority: "low",
      completed: false,
      completedAt: null,
    });
  }

  return tasks;
};

const tryEnrichWithAI = async (fallbackTasks) => {
  const apiKey = config.GOOGLE_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey || fallbackTasks.length === 0) {
    return { tasks: fallbackTasks, source: "deterministic_fallback", status: "FALLBACK_READY" };
  }

  try {
    const ai = new GoogleGenerativeAI(apiKey);
    const model = ai.getGenerativeModel({ model: "gemini-2.5-flash" });
    const prompt = [
      "Reorder and write concise 1-sentence study motivation descriptions for these verified tasks.",
      "Do NOT invent new targetId or targetRoute values.",
      JSON.stringify(
        fallbackTasks.map((t) => ({
          taskId: t.taskId,
          type: t.type,
          title: t.title,
          priority: t.priority,
          durationMinutes: t.durationMinutes,
        })),
      ),
      'Return ONLY JSON array: [{"taskId": string, "priority": "high"|"medium"|"low", "description": string}]',
    ].join("\n");

    const res = await model.generateContent(prompt);
    const raw = String(res?.response?.text() || "").trim();
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const parsed = JSON.parse(fenced ? fenced[1].trim() : raw);
    if (!Array.isArray(parsed)) throw new Error("Invalid AI array");

    const byId = new Map(parsed.map((item) => [String(item?.taskId), item]));
    const merged = fallbackTasks.map((t) => {
      if (t.completed) return t;
      const aiItem = byId.get(t.taskId);
      if (!aiItem) return t;
      return {
        ...t,
        priority: ["high", "medium", "low"].includes(aiItem.priority)
          ? aiItem.priority
          : t.priority,
        description: String(aiItem.description || t.description).slice(0, 240),
      };
    });
    return { tasks: merged, source: "ai_generated", status: "READY" };
  } catch {
    return { tasks: fallbackTasks, source: "deterministic_fallback", status: "FALLBACK_READY" };
  }
};

export const getOrGenerateTodayTasks = async (
  ownerId,
  { mode = "individual", regenerate = false } = {},
) => {
  const dateKey = getKolkataDateKey();
  const now = new Date();
  const safeMode = mode === "team" ? "team" : "individual";

  if (!regenerate) {
    const existing = await StudyDailyTask.findOne({
      ownerId,
      dateKey,
      mode: safeMode,
    }).lean();

    if (
      existing &&
      (existing.status === "READY" || existing.status === "FALLBACK_READY")
    ) {
      return existing;
    }
    if (
      existing &&
      existing.status === "GENERATING" &&
      existing.leaseExpiresAt &&
      new Date(existing.leaseExpiresAt) > now
    ) {
      return existing;
    }
  }

  const leaseUntil = new Date(now.getTime() + GENERATION_LEASE_MS);
  const query = regenerate
    ? {
        ownerId,
        dateKey,
        mode: safeMode,
        $or: [
          { status: { $ne: "GENERATING" } },
          { leaseExpiresAt: { $lte: now } },
        ],
      }
    : {
        ownerId,
        dateKey,
        mode: safeMode,
        $or: [
          { status: { $in: ["PENDING", "FAILED"] } },
          { status: "GENERATING", leaseExpiresAt: { $lte: now } },
        ],
      };

  let reserved;
  try {
    reserved = await StudyDailyTask.findOneAndUpdate(
      query,
      {
        $set: { status: "GENERATING", leaseExpiresAt: leaseUntil },
        $setOnInsert: { ownerId, dateKey, mode: safeMode },
      },
      { upsert: true, new: true },
    );
  } catch (err) {
    if (err?.code === 11000) {
      return StudyDailyTask.findOne({ ownerId, dateKey, mode: safeMode }).lean();
    }
    throw err;
  }

  const completedToPreserve = regenerate
    ? (reserved.tasks || []).filter((t) => t.completed)
    : [];
  const baseTasks = await buildDeterministicTasks(ownerId, completedToPreserve);
  const { tasks, source, status } = await tryEnrichWithAI(baseTasks);

  const finalized = await StudyDailyTask.findOneAndUpdate(
    { _id: reserved._id, ownerId },
    {
      $set: {
        tasks,
        source,
        status,
        leaseExpiresAt: null,
      },
      ...(regenerate ? { $inc: { regeneratedCount: 1 } } : {}),
    },
    { new: true },
  ).lean();

  return finalized;
};

export const toggleTodayTaskCompletion = async (
  ownerId,
  taskId,
  { completed, mode = "individual" } = {},
) => {
  const dateKey = getKolkataDateKey();
  const safeMode = mode === "team" ? "team" : "individual";
  const doc = await StudyDailyTask.findOne({
    ownerId,
    dateKey,
    mode: safeMode,
  });
  if (!doc) {
    throw new AppError("Today task record not found", 404, "NOT_FOUND");
  }

  const idx = doc.tasks.findIndex((t) => t.taskId === String(taskId));
  if (idx === -1) {
    throw new AppError("Task item not found", 404, "NOT_FOUND");
  }

  const nextCompleted =
    typeof completed === "boolean" ? completed : !doc.tasks[idx].completed;

  const updated = await StudyDailyTask.findOneAndUpdate(
    { _id: doc._id, ownerId, "tasks.taskId": String(taskId) },
    {
      $set: {
        "tasks.$.completed": nextCompleted,
        "tasks.$.completedAt": nextCompleted ? new Date() : null,
      },
    },
    { new: true },
  ).lean();

  return updated;
};
