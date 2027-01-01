import mongoose from "mongoose";
import { AppError } from "../common/errors/AppError.js";
import ArenaDailyProblem from "../models/arenaDailyProblem.model.js";
import ArenaRecommendation from "../models/arenaRecommendation.model.js";
import Problem from "../models/problem.js";
import Submission from "../models/submission.js";
import Team from "../models/team.model.js";
import TeamArenaAssignment from "../models/teamArenaAssignment.model.js";
import TeamArenaAssignmentStatus from "../models/teamArenaAssignmentStatus.model.js";
import User from "../models/user.js";
import { publicProblemSelect, toPublicProblem } from "./problemSerializer.js";
import { generateArenaRecommendationsWithAI } from "./aiRecommendation.service.js";
import logger from "../utils/logger.js";

export const ARENA_TIMEZONE = "Asia/Kolkata";

export const getKolkataDateKey = (date = new Date()) => {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ARENA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
};

const validateObjectId = (id, label = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label}`, 400, "VALIDATION_ERROR");
  }
};

export const getDailyProblem = async (userId, now = new Date()) => {
  const dateKey = getKolkataDateKey(now);
  const yesterdayKey = getKolkataDateKey(new Date(now.getTime() - 86400000));

  let daily = await ArenaDailyProblem.findOne({ dateKey }).lean();
  let problemDoc = daily?.problemId
    ? await Problem.findById(daily.problemId).select(publicProblemSelect).lean()
    : null;

  if (!daily || !problemDoc) {
    const problems = await Problem.find({})
      .select("_id")
      .sort({ _id: 1 })
      .lean();

    if (problems.length === 0) {
      logger.warn(
        { dateKey, timezone: ARENA_TIMEZONE },
        "No eligible DSA problems available for Problem of the Day; run npm run seed:dsa",
      );
      return {
        dateKey,
        timezone: ARENA_TIMEZONE,
        problem: null,
        userStatus: { solved: false, attempted: false },
      };
    }

    const yesterdayDaily = await ArenaDailyProblem.findOne({
      dateKey: yesterdayKey,
    })
      .select("problemId")
      .lean();

    const candidates =
      problems.length > 1 && yesterdayDaily?.problemId
        ? problems.filter(
            (p) => String(p._id) !== String(yesterdayDaily.problemId),
          )
        : problems;

    const pool = candidates.length > 0 ? candidates : problems;
    // Deterministic index from dateKey so concurrent nodes pick the same problem
    const numericSeed = Number(dateKey.replace(/-/g, "")) || 0;
    const chosen = pool[numericSeed % pool.length];

    if (!daily) {
      try {
        daily = await ArenaDailyProblem.findOneAndUpdate(
          { dateKey },
          {
            $setOnInsert: {
              dateKey,
              problemId: chosen._id,
              timezonePolicy: ARENA_TIMEZONE,
            },
          },
          { upsert: true, new: true },
        ).lean();
      } catch (err) {
        if (err?.code === 11000) {
          daily = await ArenaDailyProblem.findOne({ dateKey }).lean();
        } else {
          throw err;
        }
      }
    } else if (!problemDoc) {
      // Repair orphaned assignment if the previously assigned problem was deleted
      daily = await ArenaDailyProblem.findOneAndUpdate(
        { dateKey, problemId: daily.problemId },
        { $set: { problemId: chosen._id } },
        { new: true },
      ).lean();
      if (!daily) {
        daily = await ArenaDailyProblem.findOne({ dateKey }).lean();
      }
    }

    problemDoc = daily?.problemId
      ? await Problem.findById(daily.problemId).select(publicProblemSelect).lean()
      : null;
  }

  if (!problemDoc) {
    return {
      dateKey,
      timezone: ARENA_TIMEZONE,
      problem: null,
      userStatus: { solved: false, attempted: false },
    };
  }

  const [userDoc, attemptCount] = await Promise.all([
    User.findById(userId).select("problemSolved").lean(),
    Submission.countDocuments({ userId, problemId: problemDoc._id }),
  ]);

  const solved = (userDoc?.problemSolved || []).some(
    (id) => String(id) === String(problemDoc._id),
  );

  return {
    dateKey,
    timezone: ARENA_TIMEZONE,
    problem: toPublicProblem(problemDoc),
    userStatus: {
      solved,
      attempted: attemptCount > 0,
    },
  };
};

export const listArenaProblems = async ({
  difficulty,
  tag,
  search,
  page = 1,
  limit = 20,
} = {}) => {
  const filter = {};
  if (difficulty && ["easy", "medium", "hard"].includes(difficulty.toLowerCase())) {
    filter.difficulty = difficulty.toLowerCase();
  }
  if (tag) {
    filter.tags = String(tag).trim();
  }
  if (search) {
    filter.title = { $regex: String(search).trim().slice(0, 80), $options: "i" };
  }

  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);

  const [items, total] = await Promise.all([
    Problem.find(filter)
      .select(publicProblemSelect)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    Problem.countDocuments(filter),
  ]);

  return {
    problems: items.map(toPublicProblem),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
};

export const getUserArenaSubmissions = async (
  userId,
  { problemId, page = 1, limit = 20 } = {},
) => {
  const filter = { userId };
  if (problemId) {
    validateObjectId(problemId, "problem ID");
    filter.problemId = problemId;
  }

  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);

  const [submissions, total] = await Promise.all([
    Submission.find(filter)
      .populate({ path: "problemId", select: "title difficulty tags" })
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    Submission.countDocuments(filter),
  ]);

  return {
    submissions,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
};

export const getUserArenaProgress = async (userId) => {
  const [userDoc, submissions, daily] = await Promise.all([
    User.findById(userId).select("problemSolved").lean(),
    Submission.find({ userId })
      .select("problemId status")
      .populate({ path: "problemId", select: "tags difficulty" })
      .lean(),
    getDailyProblem(userId),
  ]);

  const solvedIds = new Set(
    (userDoc?.problemSolved || []).map((id) => String(id)),
  );
  const attemptedIds = new Set(
    submissions.map((s) => String(s.problemId?._id || s.problemId)),
  );

  const totalSubmissions = submissions.length;
  const acceptedSubmissions = submissions.filter(
    (s) => s.status === "Accepted",
  ).length;
  const accuracy =
    totalSubmissions > 0
      ? Math.round((acceptedSubmissions / totalSubmissions) * 100)
      : 0;

  const weakTagCounts = new Map();
  for (const sub of submissions) {
    const pid = String(sub.problemId?._id || sub.problemId);
    if (!solvedIds.has(pid) && Array.isArray(sub.problemId?.tags)) {
      for (const t of sub.problemId.tags) {
        weakTagCounts.set(t, (weakTagCounts.get(t) || 0) + 1);
      }
    }
  }

  const weakTopics = [...weakTagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([t]) => t);

  return {
    solvedCount: solvedIds.size,
    attemptedCount: attemptedIds.size,
    totalSubmissions,
    acceptedSubmissions,
    accuracy,
    dailyCompleted: Boolean(daily.userStatus?.solved),
    dailyDateKey: daily.dateKey,
    weakTopics,
    solvedProblemIds: [...solvedIds],
  };
};

export const getOrGenerateArenaRecommendations = async (
  userId,
  { mode = "individual", teamId = null, forceRefresh = false } = {},
) => {
  const existing = await ArenaRecommendation.findOne({
    ownerId: userId,
    mode,
    teamId,
  })
    .populate({ path: "recommendations.problemId", select: publicProblemSelect })
    .lean();

  if (existing && !forceRefresh) {
    return existing;
  }

  const [progress, unsolvedProblems] = await Promise.all([
    getUserArenaProgress(userId),
    Problem.find({})
      .select(publicProblemSelect)
      .limit(30)
      .lean(),
  ]);

  const solvedSet = new Set(progress.solvedProblemIds);
  const candidates = unsolvedProblems.filter(
    (p) => !solvedSet.has(String(p._id)),
  );

  const solvedProblems = unsolvedProblems.filter((p) =>
    solvedSet.has(String(p._id)),
  );
  const solvedTags = [...new Set(solvedProblems.flatMap((p) => p.tags || []))];

  const aiResult = await generateArenaRecommendationsWithAI({
    solvedTags,
    attemptedUnsolvedTags: progress.weakTopics,
    availableProblems: candidates,
    mode,
  });

  const saved = await ArenaRecommendation.findOneAndUpdate(
    { ownerId: userId, mode, teamId },
    {
      $set: {
        weakTopics: aiResult.weakTopics,
        recommendations: aiResult.recommendations,
        status: aiResult.success ? "ready" : "failed",
        errorReason: aiResult.success ? "" : aiResult.reason || "AI_FAILED",
        generatedAt: new Date(),
      },
    },
    { upsert: true, new: true },
  )
    .populate({ path: "recommendations.problemId", select: publicProblemSelect })
    .lean();

  return saved;
};

const resolveVerifiedTeamAndMember = async (reqUser) => {
  const team = await Team.findOne({
    teamName: String(reqUser?.teamName || "").toLowerCase(),
  });
  if (!team) {
    throw new AppError("Team not found", 404, "NOT_FOUND");
  }
  const member = team.members.find(
    (m) =>
      (reqUser?.memberId && String(m._id) === String(reqUser.memberId)) ||
      m.username === reqUser?.username,
  );
  if (!member || member.isActive === false) {
    throw new AppError("Active team membership required", 403, "FORBIDDEN");
  }
  return { team, member };
};

export const createTeamArenaAssignment = async (
  reqUser,
  { problemId, title = "", scope = "team", targetMemberIds = [], dueDate = null },
) => {
  validateObjectId(problemId, "problem ID");
  const { team, member } = await resolveVerifiedTeamAndMember(reqUser);
  if (!member.isAdmin && member.role !== "admin") {
    throw new AppError("Team Admin access required", 403, "FORBIDDEN");
  }

  const problem = await Problem.findById(problemId).select("title").lean();
  if (!problem) {
    throw new AppError("Problem not found", 404, "NOT_FOUND");
  }

  const activeMembers = team.members.filter((m) => m.isActive !== false);
  let resolvedMemberIds = [];
  if (scope === "team") {
    resolvedMemberIds = activeMembers.map((m) => m._id);
  } else {
    const requested = Array.isArray(targetMemberIds)
      ? targetMemberIds.map(String)
      : [];
    const activeSet = new Set(activeMembers.map((m) => String(m._id)));
    resolvedMemberIds = requested
      .filter((id) => activeSet.has(id))
      .map((id) => new mongoose.Types.ObjectId(id));
    if (resolvedMemberIds.length === 0) {
      throw new AppError(
        "At least one valid team memberId is required",
        400,
        "VALIDATION_ERROR",
      );
    }
  }

  const assignment = await TeamArenaAssignment.create({
    teamId: team._id,
    createdByMemberId: member._id,
    problemId: problem._id,
    title: String(title || problem.title).trim().slice(0, 140),
    scope: scope === "member" ? "member" : "team",
    targetMemberIds: resolvedMemberIds,
    dueDate: dueDate ? new Date(dueDate) : null,
  });

  await TeamArenaAssignmentStatus.insertMany(
    resolvedMemberIds.map((mId) => ({
      assignmentId: assignment._id,
      teamId: team._id,
      memberId: mId,
      problemId: problem._id,
      status: "assigned",
    })),
  );

  return assignment;
};

export const listTeamArenaAssignments = async (reqUser) => {
  const { team, member } = await resolveVerifiedTeamAndMember(reqUser);
  const isAdmin = Boolean(member.isAdmin || member.role === "admin");

  const filter = isAdmin
    ? { teamId: team._id }
    : {
        teamId: team._id,
        $or: [{ scope: "team" }, { targetMemberIds: member._id }],
      };

  const assignments = await TeamArenaAssignment.find(filter)
    .populate({ path: "problemId", select: publicProblemSelect })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  const assignmentIds = assignments.map((a) => a._id);
  const statusFilter = isAdmin
    ? { teamId: team._id, assignmentId: { $in: assignmentIds } }
    : {
        teamId: team._id,
        memberId: member._id,
        assignmentId: { $in: assignmentIds },
      };

  const statuses = await TeamArenaAssignmentStatus.find(statusFilter).lean();
  const memberNameMap = new Map(
    team.members.map((m) => [String(m._id), m.username]),
  );

  return {
    isAdmin,
    teamId: team._id,
    memberId: member._id,
    members: isAdmin
      ? team.members
          .filter((m) => m.isActive !== false)
          .map((m) => ({ memberId: m._id, username: m.username, role: m.role }))
      : [],
    assignments: assignments.map((a) => {
      const aStatuses = statuses.filter(
        (s) => String(s.assignmentId) === String(a._id),
      );
      const myStatus = aStatuses.find(
        (s) => String(s.memberId) === String(member._id),
      );
      return {
        ...a,
        problem: a.problemId ? toPublicProblem(a.problemId) : null,
        myStatus: myStatus?.status || "assigned",
        ...(isAdmin
          ? {
              completionSummary: {
                total: aStatuses.length,
                solved: aStatuses.filter((s) => s.status === "solved").length,
                attempted: aStatuses.filter((s) => s.status === "attempted")
                  .length,
              },
              memberStatuses: aStatuses.map((s) => ({
                memberId: s.memberId,
                username: memberNameMap.get(String(s.memberId)) || "Member",
                status: s.status,
                solvedAt: s.solvedAt,
              })),
            }
          : {}),
      };
    }),
  };
};

export const syncTeamArenaAssignmentProgressForUser = async ({
  teamId,
  memberId,
  problemId,
  accepted,
}) => {
  if (!teamId || !memberId || !problemId) return;
  if (accepted) {
    await TeamArenaAssignmentStatus.updateMany(
      { teamId, memberId, problemId },
      { $set: { status: "solved", solvedAt: new Date() } },
    );
  } else {
    await TeamArenaAssignmentStatus.updateMany(
      { teamId, memberId, problemId, status: "assigned" },
      { $set: { status: "attempted" } },
    );
  }
};
