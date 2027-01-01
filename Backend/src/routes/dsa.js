import express from "express";
import { generateCodeStream } from "../controllers/geminiController.js";
import { userMiddleware } from "../middlewares/userMiddleware.js";
import { aiStudyRateLimiter } from "../middlewares/rateLimiter.js";

const dsaRouter = express.Router();

dsaRouter.post("/generate-code", userMiddleware, aiStudyRateLimiter, generateCodeStream);

export default dsaRouter;
