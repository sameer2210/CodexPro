import express from "express";
import {
  createTeamAssignment,
  getDailyProblem,
  getProblems,
  getProgress,
  getRecommendations,
  getSubmissions,
  getTeamAssignments,
  refreshRecommendations,
} from "../controllers/arena.controller.js";
import {
  rateLimiter,
  requireAdmin,
  verifyToken,
} from "../middlewares/authMiddleware.js";
import { userMiddleware } from "../middlewares/userMiddleware.js";

const arenaRouter = express.Router();

arenaRouter.get("/daily", userMiddleware, getDailyProblem);
arenaRouter.get("/problems", userMiddleware, getProblems);
arenaRouter.get("/submissions", userMiddleware, getSubmissions);
arenaRouter.get("/progress", userMiddleware, getProgress);

arenaRouter.get("/recommendations", userMiddleware, getRecommendations);
arenaRouter.post(
  "/recommendations/refresh",
  rateLimiter,
  userMiddleware,
  refreshRecommendations,
);

arenaRouter.get("/team/assignments", verifyToken, getTeamAssignments);
arenaRouter.post(
  "/team/assignments",
  verifyToken,
  requireAdmin,
  createTeamAssignment,
);

export default arenaRouter;
