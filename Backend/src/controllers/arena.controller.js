import * as arenaService from "../services/arena.service.js";

export const getDailyProblem = async (req, res, next) => {
  try {
    const data = await arenaService.getDailyProblem(req.result._id);
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
};

export const getProblems = async (req, res, next) => {
  try {
    const data = await arenaService.listArenaProblems({
      difficulty: req.query.difficulty,
      tag: req.query.tag,
      search: req.query.search,
      page: req.query.page,
      limit: req.query.limit,
    });
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
};

export const getSubmissions = async (req, res, next) => {
  try {
    const data = await arenaService.getUserArenaSubmissions(req.result._id, {
      problemId: req.query.problemId,
      page: req.query.page,
      limit: req.query.limit,
    });
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
};

export const getProgress = async (req, res, next) => {
  try {
    const progress = await arenaService.getUserArenaProgress(req.result._id);
    return res.json({ success: true, progress });
  } catch (err) {
    return next(err);
  }
};

export const getRecommendations = async (req, res, next) => {
  try {
    const mode = req.query.mode === "team" ? "team" : "individual";
    const recommendation =
      await arenaService.getOrGenerateArenaRecommendations(req.result._id, {
        mode,
        forceRefresh: false,
      });
    return res.json({ success: true, recommendation });
  } catch (err) {
    return next(err);
  }
};

export const refreshRecommendations = async (req, res, next) => {
  try {
    const mode = req.body?.mode === "team" ? "team" : "individual";
    const recommendation =
      await arenaService.getOrGenerateArenaRecommendations(req.result._id, {
        mode,
        forceRefresh: true,
      });
    return res.json({ success: true, recommendation });
  } catch (err) {
    return next(err);
  }
};

export const getTeamAssignments = async (req, res, next) => {
  try {
    const data = await arenaService.listTeamArenaAssignments(req.user);
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
};

export const createTeamAssignment = async (req, res, next) => {
  try {
    const assignment = await arenaService.createTeamArenaAssignment(
      req.user,
      req.body,
    );
    return res.status(201).json({ success: true, assignment });
  } catch (err) {
    return next(err);
  }
};
