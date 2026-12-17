import express from "express";
import contestController from "../controllers/contestController.js";
import contestSubmissionController from "../controllers/contestSubmissionController.js";
import leaderboardController from "../controllers/leaderboardController.js";
import adminMiddleware from "../middlewares/adminMiddleware.js";
import { rateLimiter } from "../middlewares/authMiddleware.js";
import { userMiddleware } from "../middlewares/userMiddleware.js";

const contestRouter = express.Router();

// Static paths must be registered before dynamic :id / :contestId segments
contestRouter.get("/today", contestController.getTodayContest);
contestRouter.get("/overview", userMiddleware, contestController.getArenaContestOverview);
contestRouter.post("/create", adminMiddleware, contestController.createContest);
contestRouter.get(
  "/problems",
  adminMiddleware,
  contestController.getAllProblems,
);
contestRouter.get("/", contestController.getAllContests);
contestRouter.get(
  "/user/history",
  userMiddleware,
  leaderboardController.getUserContestHistory,
);

contestRouter.get("/:id", contestController.getContestById);
contestRouter.put(
  "/update/:id",
  adminMiddleware,
  contestController.updateContest,
);
contestRouter.delete(
  "/delete/:id",
  adminMiddleware,
  contestController.deleteContest,
);

contestRouter.get(
  "/:contestId/problems",
  userMiddleware,
  contestController.getContestProblems,
);
contestRouter.get(
  "/:contestId/problem/:problemId",
  userMiddleware,
  contestController.getContestProblem,
);
contestRouter.get(
  "/:contestId/participants",
  userMiddleware,
  contestController.getContestParticipants,
);
contestRouter.post(
  "/:contestId/register",
  userMiddleware,
  contestController.registerForContest,
);
contestRouter.get(
  "/:contestId/status",
  userMiddleware,
  contestController.getContestStatus,
);

contestRouter.get(
  "/:contestId/leaderboard",
  userMiddleware,
  leaderboardController.getContestLeaderboard,
);
contestRouter.post(
  "/:contestId/finalize",
  adminMiddleware,
  leaderboardController.finalizeContestRankings,
);
contestRouter.post(
  "/:contestId/pause",
  adminMiddleware,
  contestController.pauseContest,
);
contestRouter.post(
  "/:contestId/resume",
  adminMiddleware,
  contestController.resumeContest,
);
contestRouter.post(
  "/:contestId/cancel",
  adminMiddleware,
  contestController.cancelContest,
);

contestRouter.post(
  "/:contestId/problem/:problemId/submit",
  rateLimiter,
  userMiddleware,
  contestSubmissionController.submitContestCode,
);
contestRouter.post(
  "/:contestId/problem/:problemId/run",
  rateLimiter,
  userMiddleware,
  contestSubmissionController.runContestCode,
);
contestRouter.get(
  "/:contestId/problem/:problemId/submissions",
  userMiddleware,
  contestSubmissionController.getUserContestSubmissions,
);

export default contestRouter;
