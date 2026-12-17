import express from "express";
import { runCode, submitCode } from "../controllers/userSubmission.js";
import { rateLimiter } from "../middlewares/authMiddleware.js";
import { userMiddleware } from "../middlewares/userMiddleware.js";

const submissionRouter = express.Router();

submissionRouter.post("/submit/:id", rateLimiter, userMiddleware, submitCode);
submissionRouter.post("/run/:id", rateLimiter, userMiddleware, runCode);

export default submissionRouter;
