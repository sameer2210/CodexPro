import express from "express";
import {
  createFile,
  createFolder,
  createTeamAssignment,
  deleteFile,
  deleteFolder,
  getCategories,
  getFile,
  getRecommendations,
  getTeamAssignments,
  getTree,
  refreshRecommendations,
  updateFile,
  updateFolder,
  updateProgress,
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
