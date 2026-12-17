import crypto from "crypto";
import mongoose from "mongoose";
import { AppError } from "../common/errors/AppError.js";
import StudyPlan from "../models/studyPlan.model.js";
import { getKolkataDateKey } from "./arena.service.js";

export const getUserPlans = async (ownerId) =>
  StudyPlan.find({ ownerId }).sort({ updatedAt: -1 }).lean();

export const createPlan = async (ownerId, payload = {}) => {
  const title = String(payload.title || "").trim();
  if (!title) {
    throw new AppError("Plan title is required", 400, "VALIDATION_ERROR");
  }

  const items = Array.isArray(payload.items)
    ? payload.items.slice(0, 30).map((it) => ({
        itemId: crypto.randomUUID(),
        dateKey: String(it.dateKey || getKolkataDateKey()),
        title: String(it.title || "Study Item").trim().slice(0, 140),
        type: ["dsa", "system_design", "visualizer", "custom"].includes(it.type)
          ? it.type
          : "dsa",
        targetRoute: String(it.targetRoute || "/study/dsa").slice(0, 120),
        durationMinutes: Math.min(180, Math.max(5, Number(it.durationMinutes) || 30)),
        priority: ["high", "medium", "low"].includes(it.priority)
          ? it.priority
          : "medium",
        completed: false,
        completedAt: null,
      }))
    : [];

  return StudyPlan.create({
    ownerId,
    title: title.slice(0, 120),
    goal: String(payload.goal || "").slice(0, 400),
    targetDate: String(payload.targetDate || ""),
    items,
  });
};

export const updatePlanItem = async (ownerId, planId, itemId, updates = {}) => {
  if (!mongoose.Types.ObjectId.isValid(planId)) {
    throw new AppError("Invalid plan ID", 400, "VALIDATION_ERROR");
  }

  const setObj = {};
  if (typeof updates.completed === "boolean") {
    setObj["items.$.completed"] = updates.completed;
    setObj["items.$.completedAt"] = updates.completed ? new Date() : null;
  }
  if (updates.dateKey) {
    setObj["items.$.dateKey"] = String(updates.dateKey).slice(0, 20);
  }
  if (updates.priority && ["high", "medium", "low"].includes(updates.priority)) {
    setObj["items.$.priority"] = updates.priority;
  }

  const updated = await StudyPlan.findOneAndUpdate(
    { _id: planId, ownerId, "items.itemId": String(itemId) },
    { $set: setObj },
    { new: true },
  ).lean();

  if (!updated) {
    throw new AppError("Plan or item not found", 404, "NOT_FOUND");
  }
  return updated;
};

export const deletePlan = async (ownerId, planId) => {
  if (!mongoose.Types.ObjectId.isValid(planId)) {
    throw new AppError("Invalid plan ID", 400, "VALIDATION_ERROR");
  }
  const deleted = await StudyPlan.findOneAndDelete({ _id: planId, ownerId });
  if (!deleted) {
    throw new AppError("Plan not found", 404, "NOT_FOUND");
  }
  return { deleted: true };
};
