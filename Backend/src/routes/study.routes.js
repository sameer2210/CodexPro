import express from "express";
import {
  createFile,
  createFolder,
  createStudyPlan,
  createTeamAssignment,
  deleteFile,
  deleteFolder,
  deleteStudyPlan,
  getCategories,
  getFile,
  getPlans,
  getRecommendations,
  getSystemDesignBySlug,
  getTeamAssignments,
  getTodayTasks,
  getTree,
  listSystemDesign,
  refreshRecommendations,
  regenerateTodayTasks,
  submitSystemDesignQuiz,
  toggleSystemDesignBookmark,
  toggleTodayTask,
  updateFile,
  updateFolder,
  updateProgress,
  updateStudyPlanItem,
  updateTeamAssignmentStatus,
} from "../controllers/study.controller.js";
import {
  rateLimiter,
  requireAdmin,
  verifyToken,
} from "../middlewares/authMiddleware.js";
import { userMiddleware } from "../middlewares/userMiddleware.js";

const studyRouter = express.Router();

// Personal Study Workspace (strictly private to req.result._id)
studyRouter.get("/categories", userMiddleware, getCategories);
studyRouter.get("/tree", userMiddleware, getTree);
studyRouter.post("/folders", userMiddleware, createFolder);
studyRouter.patch("/folders/:id", userMiddleware, updateFolder);
studyRouter.delete("/folders/:id", userMiddleware, deleteFolder);

studyRouter.post("/files", userMiddleware, createFile);
studyRouter.get("/files/:id", userMiddleware, getFile);
studyRouter.patch("/files/:id", userMiddleware, updateFile);
studyRouter.delete("/files/:id", userMiddleware, deleteFile);

studyRouter.put("/progress", userMiddleware, updateProgress);

// AI-Powered Today Tasks (atomic reservation + deterministic fallback)
studyRouter.get("/today-tasks", userMiddleware, getTodayTasks);
studyRouter.post(
  "/today-tasks/regenerate",
  rateLimiter,
  userMiddleware,
  regenerateTodayTasks,
);
studyRouter.patch("/today-tasks/:taskId", userMiddleware, toggleTodayTask);

// Planly Multi-Day Planner
studyRouter.get("/plans", userMiddleware, getPlans);
studyRouter.post("/plans", userMiddleware, createStudyPlan);
studyRouter.patch("/plans/:planId/items/:itemId", userMiddleware, updateStudyPlanItem);
studyRouter.delete("/plans/:planId", userMiddleware, deleteStudyPlan);

// System Design Curated Modules & Progress
studyRouter.get("/system-design", userMiddleware, listSystemDesign);
studyRouter.get("/system-design/:slug", userMiddleware, getSystemDesignBySlug);
studyRouter.post("/system-design/:slug/quiz", userMiddleware, submitSystemDesignQuiz);
studyRouter.post("/system-design/:slug/bookmark", userMiddleware, toggleSystemDesignBookmark);

// AI Recommendations (private per user, decoupled from team assignments)
studyRouter.get("/recommendations", userMiddleware, getRecommendations);
studyRouter.post(
  "/recommendations/refresh",
  rateLimiter,
  userMiddleware,
  refreshRecommendations,
);

// Team Study Assignments (Team Workspace JWT + verified Team Admin/Member)
studyRouter.get("/team/assignments", verifyToken, getTeamAssignments);
studyRouter.post(
  "/team/assignments",
  verifyToken,
  requireAdmin,
  createTeamAssignment,
);
studyRouter.patch(
  "/team/assignments/:id/status",
  verifyToken,
  updateTeamAssignmentStatus,
);

export default studyRouter;
