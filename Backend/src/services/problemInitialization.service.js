import mongoose from "mongoose";
import { INITIAL_DSA_PROBLEMS } from "../../scripts/seed-dsa-problems.js";
import ArenaDailyProblem from "../models/arenaDailyProblem.model.js";
import Problem from "../models/problem.js";
import User from "../models/user.js";
import logger from "../utils/logger.js";
import { getDailyProblem } from "./arena.service.js";

const DEFAULT_SEED_CREATOR_ID = new mongoose.Types.ObjectId(
  "000000000000000000000001",
);

/**
 * Idempotent startup initialization for DSA problems, Arena eligibility, and Problem of the Day.
 * Uses atomic $setOnInsert upserts so concurrent server instances never duplicate or overwrite
 * existing customized/admin problems.
 */
export async function initializePlatformProblems({
  ProblemModel = Problem,
  UserModel = User,
  DailyModel = ArenaDailyProblem,
  problems = INITIAL_DSA_PROBLEMS,
  now = new Date(),
  skipConnectionCheck = false,
} = {}) {
  let stage = "connection_check";
  try {
    if (!skipConnectionCheck && mongoose.connection.readyState !== 1) {
      throw new Error("MongoDB must be connected before initializing problems");
    }

    stage = "indexes";
    if (typeof ProblemModel.init === "function") {
      await ProblemModel.init();
    }
    if (typeof DailyModel.init === "function") {
      await DailyModel.init();
    }

    stage = "resolve_creator";
    const adminUser =
      (await UserModel.findOne({ role: "admin" }).select("_id").lean()) ||
      (await UserModel.findOne({}).select("_id").lean());
    const creatorId = adminUser?._id || DEFAULT_SEED_CREATOR_ID;

    stage = "seed_problems";
    const inserted = [];
    const skipped = [];

    for (const item of problems) {
      // Validate against Mongoose schema before atomic upsert
      const candidateDoc = new ProblemModel({
        ...item,
        problemCreator: creatorId,
      });
      await candidateDoc.validate();

      const res = await ProblemModel.findOneAndUpdate(
        { title: item.title },
        {
          $setOnInsert: {
            ...item,
            problemCreator: creatorId,
          },
        },
        {
          upsert: true,
          new: true,
          includeResultMetadata: true,
          setDefaultsOnInsert: true,
        },
      );

      const wasExisting = Boolean(res?.lastErrorObject?.updatedExisting);
      if (wasExisting) {
        skipped.push(item.title);
      } else {
        inserted.push(item.title);
      }
    }

    stage = "verify_problems_and_arena";
    const totalProblems = await ProblemModel.countDocuments({});
    if (totalProblems === 0) {
      throw new Error(
        "Problem verification failed: 0 eligible problems available after initialization",
      );
    }

    stage = "init_daily_problem";
    const dailyResult = await getDailyProblem(creatorId, now);
    if (!dailyResult?.problem) {
      throw new Error(
        "Problem of the Day verification failed: no eligible problem assigned",
      );
    }

    logger.info(
      {
        insertedCount: inserted.length,
        skippedCount: skipped.length,
        totalProblems,
        dailyDateKey: dailyResult.dateKey,
        dailyProblemTitle: dailyResult.problem.title,
      },
      "Platform DSA & Arena problem initialization complete",
    );

    return {
      inserted,
      skipped,
      totalProblems,
      dailyDateKey: dailyResult.dateKey,
      dailyProblemId: dailyResult.problem._id,
      dailyProblemTitle: dailyResult.problem.title,
    };
  } catch (err) {
    logger.error(
      { stage, err: err?.message || err },
      "Platform problem initialization failed",
    );
    const wrapped = new Error(
      `Problem initialization failed at stage [${stage}]: ${err?.message || err}`,
    );
    wrapped.stage = stage;
    wrapped.cause = err;
    throw wrapped;
  }
}

export default {
  initializePlatformProblems,
};
