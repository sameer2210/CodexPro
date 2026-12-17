import mongoose from "mongoose";
import Contest from "../models/contest.js";
import ContestSubmission from "../models/contestSubmission.js";
import Problem from "../models/problem.js";
import User from "../models/user.js";
import {
  publicProblemSelect,
  toPublicContest,
  toPublicProblem,
} from "../services/problemSerializer.js";

export const resolveContestStatus = (contest, now = new Date()) => {
  if (contest?.status === "draft") return "draft";
  if (contest?.status === "cancelled") return "cancelled";
  if (contest?.status === "paused") return "paused";

  const start = new Date(contest.startTime).getTime();
  const end = new Date(contest.endTime).getTime();
  const t = now.getTime();

  if (t > end) return "completed";
  if (t >= start) return "live";

  const regClose = contest.registrationCloseAt
    ? new Date(contest.registrationCloseAt).getTime()
    : null;
  const regOpen = contest.registrationOpenAt
    ? new Date(contest.registrationOpenAt).getTime()
    : null;

  if (regClose !== null && t >= regClose) return "registration_closed";
  if (regOpen === null || t >= regOpen) return "registration_open";
  return "scheduled";
};

export const isUserRegistered = (contest, userId, teamCtx) => {
  const inParticipants = (contest.participants || []).some(
    (id) => String(id) === String(userId),
  );
  if (teamCtx?.teamId) {
    const inTeam = (contest.teamRegistrations || []).some(
      (tr) =>
        String(tr.teamId) === String(teamCtx.teamId) &&
        (String(tr.memberId) === String(teamCtx.memberId) ||
          String(tr.userId) === String(userId)),
    );
    return inParticipants || inTeam;
  }
  return inParticipants;
};

export const createContest = async (req, res) => {
  try {
    let problems = req.body.problems;
    if (typeof problems === "string") {
      try {
        problems = JSON.parse(problems);
      } catch (e) {
        // Keep as is
      }
    }
    if (!Array.isArray(problems)) {
      return res
        .status(400)
        .json({ success: false, message: "Problems must be an array" });
    }

    problems = problems.map((id) => new mongoose.Types.ObjectId(id));

    const contest = new Contest({
      name: req.body.name,
      description: req.body.description || "",
      problems: problems,
      startTime: req.body.startTime,
      endTime: req.body.endTime,
      createdBy: req.result._id,
      isPublic: req.body.isPublic,
      date: new Date(req.body.startTime).toISOString().split("T")[0],
    });

    await contest.save();
    res.status(201).json({ success: true, contest });
  } catch (error) {
    console.error("❌ Error creating contest:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const registerForContest = async (req, res) => {
  try {
    const contestId = req.params.contestId;
    const userId = req.result._id;

    if (!mongoose.Types.ObjectId.isValid(contestId)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid contest ID" });
    }

    const contest = await Contest.findById(contestId);
    if (!contest) {
      return res
        .status(404)
        .json({ success: false, message: "Contest not found" });
    }

    if (!contest.isPublic) {
      return res
        .status(403)
        .json({ success: false, message: "No access to this contest" });
    }

    const now = new Date();
    const status = resolveContestStatus(contest, now);
    if (status === "completed") {
      return res.status(400).json({
        success: false,
        message: "Contest has already ended",
      });
    }
    if (status === "cancelled") {
      return res.status(410).json({
        success: false,
        message: "Contest has been cancelled",
      });
    }
    if (
      status === "draft" ||
      status === "scheduled" ||
      status === "registration_closed" ||
      status === "paused"
    ) {
      return res.status(403).json({
        success: false,
        message: `Registration is not open (contest status: ${status})`,
      });
    }

    const alreadyInParticipants = (contest.participants || []).some(
      (id) => String(id) === String(userId),
    );
    const teamCtx = req.teamContext;
    const alreadyInTeamRegs =
      teamCtx?.teamId &&
      (contest.teamRegistrations || []).some(
        (tr) =>
          String(tr.teamId) === String(teamCtx.teamId) &&
          String(tr.memberId) === String(teamCtx.memberId),
      );

    if (alreadyInParticipants && (!teamCtx?.teamId || alreadyInTeamRegs)) {
      return res
        .status(200)
        .json({ success: true, message: "Already registered" });
    }

    const user = await User.findById(userId);
    if (user?.contestsCompleted?.some((c) => c.toString() === contestId)) {
      return res
        .status(400)
        .json({
          success: false,
          message: "You have already completed this contest",
        });
    }

    const filter = {
      _id: contestId,
      isPublic: true,
    };
    const updateOps = { $addToSet: { participants: userId } };
    if (teamCtx?.teamId && !alreadyInTeamRegs) {
      filter["teamRegistrations.memberId"] = { $ne: teamCtx.memberId };
      updateOps.$push = {
        teamRegistrations: {
          teamId: teamCtx.teamId,
          memberId: teamCtx.memberId,
          userId,
          username: user?.firstName || "Member",
          registeredAt: new Date(),
        },
      };
    }

    let registeredContest = await Contest.findOneAndUpdate(filter, updateOps, {
      new: true,
    });
    if (!registeredContest && teamCtx?.teamId) {
      // Concurrent registration already inserted teamRegistrations for this memberId
      return res
        .status(200)
        .json({ success: true, message: "Already registered" });
    }

    res.status(200).json({
      success: true,
      message: "Registered successfully",
      contest: {
        id: registeredContest._id,
        name: registeredContest.name,
        startTime: registeredContest.startTime,
        endTime: registeredContest.endTime,
      },
    });
  } catch (error) {
    console.error("Registration error:", error);
    res.status(500).json({ success: false, message: "Registration failed" });
  }
};

export const validateContestAccess = async (req, res, next) => {
  try {
    const contestId = req.params.contestId;
    const contest = await Contest.findById(contestId);

    if (!contest) {
      return res
        .status(404)
        .json({ success: false, message: "Contest not found" });
    }

    req.contest = contest;
    next();
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Error validating contest access" });
  }
};

export const getActiveContests = async (req, res) => {
  try {
    const now = new Date();
    const contests = await Contest.find({
      startTime: { $lte: now },
      endTime: { $gte: now },
      isPublic: true,
      status: { $nin: ["draft", "cancelled", "paused"] },
    }).populate("problems", publicProblemSelect);

    res.json({ success: true, contests: contests.map(toPublicContest) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getAllContests = async (req, res) => {
  try {
    const contests = await Contest.find({
      isPublic: true,
      status: { $ne: "draft" },
    }).populate("problems", publicProblemSelect);
    res.json(contests.map(toPublicContest));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getContestById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid contest ID" });
    }
    const contest = await Contest.findById(req.params.id).populate(
      "problems",
      publicProblemSelect,
    );
    if (!contest) return res.status(404).json({ message: "Contest not found" });

    const isAdmin = req.result?.role === "admin";
    if ((!contest.isPublic || contest.status === "draft") && !isAdmin) {
      return res.status(403).json({ message: "No access to this contest" });
    }

    let userStatus = null;
    if (req.result && req.result._id) {
      const user = await User.findById(req.result._id);
      if (user) {
        const isRegistered = contest.participants.includes(user._id);
        const isCompleted = user.contestsCompleted.some(
          (cId) => cId.toString() === contest._id.toString(),
        );
        userStatus = {
          isRegistered,
          isCompleted,
        };
      }
    }

    res.json({ contest: toPublicContest(contest), userStatus });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const updateContest = async (req, res) => {
  try {
    const updateData = { ...req.body };
    if (req.body.startTime) {
      updateData.date = new Date(req.body.startTime)
        .toISOString()
        .split("T")[0];
    }

    const updated = await Contest.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
    });
    if (!updated) return res.status(404).json({ message: "Contest not found" });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const deleteContest = async (req, res) => {
  try {
    const deleted = await Contest.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: "Contest not found" });
    res.json({ message: "Contest deleted successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getContestStatus = async (req, res) => {
  try {
    const { contestId } = req.params;
    const userId = req.result._id;
    if (!mongoose.Types.ObjectId.isValid(contestId)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid contest ID" });
    }

    const contest = await Contest.findById(contestId);
    if (!contest) {
      return res
        .status(404)
        .json({ success: false, message: "Contest not found" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const isRegistered = isUserRegistered(contest, user._id, req.teamContext);
    const isCompleted = user.contestsCompleted.some(
      (cId) => cId.toString() === contest._id.toString(),
    );

    res.json({
      success: true,
      status: {
        isRegistered,
        isCompleted,
        contestStatus: resolveContestStatus(contest),
      },
    });
  } catch (error) {
    console.error("Error fetching contest status:", error);
    res
      .status(500)
      .json({ success: false, message: "Error fetching contest status" });
  }
};

export const getProblemOfTheDay = async (req, res) => {
  try {
    const problems = await Problem.find();
    const randomIndex = Math.floor(Math.random() * problems.length);
    res.json(problems[randomIndex]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getTodayContest = async (req, res) => {
  try {
    const today = new Date().toISOString().split("T")[0];

    const contest = await Contest.findOne({ date: today });

    if (!contest) {
      return res.status(404).json({ error: "No contest found for today" });
    }

    res.json(contest);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
};

export const getContestProblems = async (req, res) => {
  try {
    const contestId = req.params.contestId;
    if (!mongoose.Types.ObjectId.isValid(contestId)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid contest ID" });
    }
    const contest = await Contest.findById(contestId).populate(
      "problems",
      publicProblemSelect,
    );
    if (!contest) {
      return res
        .status(404)
        .json({ success: false, message: "Contest not found" });
    }
    const isAdmin = req.result?.role === "admin";
    if (!contest.isPublic && !isAdmin) {
      return res
        .status(403)
        .json({ success: false, message: "No access to this contest" });
    }
    const status = resolveContestStatus(contest);
    if (
      !isAdmin &&
      ["draft", "scheduled", "registration_open", "registration_closed", "cancelled"].includes(status)
    ) {
      return res.status(403).json({
        success: false,
        message: "Contest problems are not available yet",
      });
    }
    if (!isAdmin && !isUserRegistered(contest, req.result._id, req.teamContext)) {
      return res.status(403).json({
        success: false,
        message: "You must register for this contest to view problems",
      });
    }
    res.status(200).json({
      success: true,
      serverTime: new Date().toISOString(),
      contestStatus: status,
      problems: (contest.problems || []).map(toPublicProblem),
    });
  } catch (error) {
    console.error("❌ Error fetching contest problems:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getContestProblem = async (req, res) => {
  try {
    const { contestId, problemId } = req.params;
    if (
      !mongoose.Types.ObjectId.isValid(contestId) ||
      !mongoose.Types.ObjectId.isValid(problemId)
    ) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid contest or problem ID" });
    }

    const contest = await Contest.findById(contestId);
    if (!contest) {
      return res.status(404).json({ message: "Contest not found" });
    }

    const isAdmin = req.result?.role === "admin";
    if (!contest.isPublic && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "No access to this contest",
      });
    }

    const status = resolveContestStatus(contest);
    if (
      !isAdmin &&
      ["draft", "scheduled", "registration_open", "registration_closed", "cancelled"].includes(status)
    ) {
      return res.status(403).json({
        success: false,
        message: "Contest has not started yet",
      });
    }

    if (!isAdmin && !isUserRegistered(contest, req.result._id, req.teamContext)) {
      return res.status(403).json({
        success: false,
        message: "You must register for this contest to view this problem",
      });
    }

    if (!contest.problems.some((id) => String(id) === String(problemId))) {
      return res
        .status(404)
        .json({ message: "Problem not found in this contest" });
    }

    const problem = await Problem.findById(problemId)
      .select(publicProblemSelect)
      .lean();
    if (!problem) {
      return res.status(404).json({ message: "Problem not found" });
    }

    res.json({
      problem: toPublicProblem(problem),
      contestStatus: status,
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Error in getContestProblem:", err);
    res.status(500).json({ error: err.message });
  }
};

export const pauseContest = async (req, res) => {
  try {
    const { contestId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(contestId)) {
      return res.status(400).json({ success: false, message: "Invalid contest ID" });
    }
    const contest = await Contest.findById(contestId);
    if (!contest) {
      return res.status(404).json({ success: false, message: "Contest not found" });
    }
    const currentStatus = resolveContestStatus(contest);
    if (currentStatus !== "live") {
      return res.status(400).json({
        success: false,
        message: `Cannot pause contest in status '${currentStatus}'`,
      });
    }
    contest.status = "paused";
    contest.pausedAt = new Date();
    await contest.save();
    return res.json({ success: true, status: "paused", contest: toPublicContest(contest) });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const resumeContest = async (req, res) => {
  try {
    const { contestId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(contestId)) {
      return res.status(400).json({ success: false, message: "Invalid contest ID" });
    }
    const contest = await Contest.findById(contestId);
    if (!contest) {
      return res.status(404).json({ success: false, message: "Contest not found" });
    }
    if (contest.status !== "paused") {
      return res.status(400).json({
        success: false,
        message: "Contest is not paused",
      });
    }
    const now = new Date();
    const pausedMs = contest.pausedAt
      ? Math.max(0, now.getTime() - new Date(contest.pausedAt).getTime())
      : 0;
    contest.pausedDurationMs = (contest.pausedDurationMs || 0) + pausedMs;
    contest.endTime = new Date(new Date(contest.endTime).getTime() + pausedMs);
    contest.pausedAt = undefined;
    contest.status = undefined;
    await contest.save();
    return res.json({
      success: true,
      status: resolveContestStatus(contest, now),
      contest: toPublicContest(contest),
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const cancelContest = async (req, res) => {
  try {
    const { contestId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(contestId)) {
      return res.status(400).json({ success: false, message: "Invalid contest ID" });
    }
    const contest = await Contest.findById(contestId);
    if (!contest) {
      return res.status(404).json({ success: false, message: "Contest not found" });
    }
    contest.status = "cancelled";
    contest.cancelledAt = new Date();
    await contest.save();
    return res.json({
      success: true,
      status: "cancelled",
      contest: toPublicContest(contest),
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getArenaContestOverview = async (req, res) => {
  try {
    const userId = req.result._id;
    const teamCtx = req.teamContext;
    const now = new Date();

    const contests = await Contest.find({ isPublic: true })
      .populate("problems", publicProblemSelect)
      .sort({ startTime: -1 })
      .limit(50)
      .lean();

    const mapped = contests
      .map((c) => {
        const status = resolveContestStatus(c, now);
        if (status === "draft" && req.result?.role !== "admin") {
          return null;
        }
        const isRegistered = isUserRegistered(c, userId, teamCtx);
        const participantCount = teamCtx?.teamId
          ? (c.teamRegistrations || []).filter(
              (tr) => String(tr.teamId) === String(teamCtx.teamId),
            ).length
          : (c.participants || []).length;

        const canSeeProblems =
          (status === "live" || status === "completed") &&
          (isRegistered || req.result?.role === "admin");

        const sanitized = toPublicContest(c);
        return {
          ...sanitized,
          problems: canSeeProblems ? sanitized.problems : [],
          status,
          participantCount,
          isRegistered,
        };
      })
      .filter(Boolean);

    return res.json({
      success: true,
      serverTime: now.toISOString(),
      mode: teamCtx?.teamId ? "team" : "individual",
      contests: mapped,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getContestParticipants = async (req, res) => {
  try {
    const { contestId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(contestId)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid contest ID" });
    }

    const contest = await Contest.findById(contestId)
      .populate({ path: "participants", select: "firstName lastName avatar" })
      .lean();
    if (!contest) {
      return res
        .status(404)
        .json({ success: false, message: "Contest not found" });
    }
    if (
      (!contest.isPublic || contest.status === "draft") &&
      req.result?.role !== "admin"
    ) {
      return res
        .status(403)
        .json({ success: false, message: "No access to this contest" });
    }

    const submittedIds = new Set(
      (
        await ContestSubmission.distinct("userId", { contestId })
      ).map(String),
    );

    const teamCtx = req.teamContext;
    if (teamCtx?.teamId) {
      const teamParticipants = (contest.teamRegistrations || [])
        .filter((tr) => String(tr.teamId) === String(teamCtx.teamId))
        .map((tr) => ({
          userId: tr.userId,
          memberId: tr.memberId,
          username: tr.username || "Team Member",
          status: submittedIds.has(String(tr.userId))
            ? "Submitted"
            : "Registered",
          registeredAt: tr.registeredAt,
        }));

      return res.json({
        success: true,
        mode: "team",
        participants: teamParticipants,
      });
    }

    const globalParticipants = (contest.participants || []).map((p) => ({
      userId: p._id,
      username:
        [p.firstName, p.lastName].filter(Boolean).join(" ").trim() ||
        "Participant",
      avatar: p.avatar || null,
      status: submittedIds.has(String(p._id)) ? "Submitted" : "Registered",
    }));

    return res.json({
      success: true,
      mode: "individual",
      participants: globalParticipants,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getAllProblems = async (req, res) => {
  try {
    const problems = await Problem.find({}, "_id title");
    res.json({ success: true, problems });
  } catch (error) {
    console.error("Error fetching all problems:", error);
    res
      .status(500)
      .json({ success: false, message: "Error fetching all problems" });
  }
};

export default {
  createContest,
  registerForContest,
  validateContestAccess,
  getActiveContests,
  getAllContests,
  getContestById,
  updateContest,
  deleteContest,
  getContestStatus,
  getProblemOfTheDay,
  getTodayContest,
  getContestProblems,
  getContestProblem,
  getArenaContestOverview,
  getContestParticipants,
  getAllProblems,
  pauseContest,
  resumeContest,
  cancelContest,
};
