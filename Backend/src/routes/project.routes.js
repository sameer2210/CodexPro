import { Router } from "express";

import {
  createProjectController,
  getAllProjectsController,
  getProjectController,
  reviewProjectController,
  updateProjectController,
  executeProjectCodeController,
} from "../controllers/project.controllers.js";
import { authenticateProjectAccess } from "../middlewares/authMiddleware.js";
import {
  aiReviewRateLimiter,
  executionRateLimiter,
  projectWriteRateLimiter,
} from "../middlewares/rateLimiter.js";

const router = Router();
router.use(authenticateProjectAccess);

router.post("/create", projectWriteRateLimiter, createProjectController);
router.get("/get-all", getAllProjectsController);

router.get("/:id", getProjectController);
router.put("/:id", projectWriteRateLimiter, updateProjectController);
router.post("/:id/execute", executionRateLimiter, executeProjectCodeController);
router.post("/:id/review", aiReviewRateLimiter, reviewProjectController);

export default router;
