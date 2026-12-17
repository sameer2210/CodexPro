import * as studyService from "../services/study.service.js";
import * as dailyTaskService from "../services/studyDailyTask.service.js";
import * as studyPlanService from "../services/studyPlan.service.js";
import * as systemDesignService from "../services/systemDesign.service.js";

export const getCategories = async (req, res, next) => {
  try {
    const categories = await studyService.getCategoriesWithProgress(
      req.result._id,
    );
    return res.json({ success: true, categories });
  } catch (err) {
    return next(err);
  }
};

export const getTree = async (req, res, next) => {
  try {
    const tree = await studyService.getStudyTree(req.result._id, {
      category: req.query.category,
      topicKey: req.query.topicKey,
      limit: req.query.limit,
    });
    return res.json({ success: true, ...tree });
  } catch (err) {
    return next(err);
  }
};

export const createFolder = async (req, res, next) => {
  try {
    const folder = await studyService.createFolder(req.result._id, req.body);
    return res.status(201).json({ success: true, folder });
  } catch (err) {
    return next(err);
  }
};

export const updateFolder = async (req, res, next) => {
  try {
    const folder = await studyService.updateFolder(
      req.result._id,
      req.params.id,
      req.body,
    );
    return res.json({ success: true, folder });
  } catch (err) {
    return next(err);
  }
};

export const deleteFolder = async (req, res, next) => {
  try {
    const cascade = String(req.query.cascade || "").toLowerCase() === "true";
    const result = await studyService.deleteFolder(
      req.result._id,
      req.params.id,
      { cascade },
    );
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
};

export const createFile = async (req, res, next) => {
  try {
    const file = await studyService.createFile(req.result._id, req.body);
    return res.status(201).json({ success: true, file });
  } catch (err) {
    return next(err);
  }
};

export const getFile = async (req, res, next) => {
  try {
    const file = await studyService.getFileById(req.result._id, req.params.id);
    return res.json({ success: true, file });
  } catch (err) {
    return next(err);
  }
};

export const updateFile = async (req, res, next) => {
  try {
    const file = await studyService.updateFile(
      req.result._id,
      req.params.id,
      req.body,
    );
    return res.json({ success: true, file });
  } catch (err) {
    return next(err);
  }
};

export const deleteFile = async (req, res, next) => {
  try {
    await studyService.deleteFile(req.result._id, req.params.id);
    return res.json({ success: true, message: "File deleted" });
  } catch (err) {
    return next(err);
  }
};

export const updateProgress = async (req, res, next) => {
  try {
    const progress = await studyService.toggleTopicProgress(
      req.result._id,
      req.body,
    );
    return res.json({ success: true, progress });
  } catch (err) {
    return next(err);
  }
};

export const getRecommendations = async (req, res, next) => {
  try {
    const mode = req.query.mode === "team" ? "team" : "individual";
    const recommendation =
      await studyService.getOrGenerateStudyRecommendations(req.result._id, {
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
      await studyService.getOrGenerateStudyRecommendations(req.result._id, {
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
    const data = await studyService.listTeamStudyAssignments(req.user);
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
};

export const createTeamAssignment = async (req, res, next) => {
  try {
    const assignment = await studyService.createTeamStudyAssignment(
      req.user,
      req.body,
    );
    return res.status(201).json({ success: true, assignment });
  } catch (err) {
    return next(err);
  }
};

export const updateTeamAssignmentStatus = async (req, res, next) => {
  try {
    const status = await studyService.updateTeamStudyAssignmentStatus(
      req.user,
      req.params.id,
      req.body?.status,
    );
    return res.json({ success: true, assignmentStatus: status });
  } catch (err) {
    return next(err);
  }
};

export const getTodayTasks = async (req, res, next) => {
  try {
    const mode = req.query.mode === "team" ? "team" : "individual";
    const dailyTask = await dailyTaskService.getOrGenerateTodayTasks(
      req.result._id,
      { mode, regenerate: false },
    );
    return res.json({ success: true, dailyTask });
  } catch (err) {
    return next(err);
  }
};

export const regenerateTodayTasks = async (req, res, next) => {
  try {
    const mode = req.body?.mode === "team" ? "team" : "individual";
    const dailyTask = await dailyTaskService.getOrGenerateTodayTasks(
      req.result._id,
      { mode, regenerate: true },
    );
    return res.json({ success: true, dailyTask });
  } catch (err) {
    return next(err);
  }
};

export const toggleTodayTask = async (req, res, next) => {
  try {
    const mode = req.body?.mode === "team" ? "team" : "individual";
    const dailyTask = await dailyTaskService.toggleTodayTaskCompletion(
      req.result._id,
      req.params.taskId,
      { completed: req.body?.completed, mode },
    );
    return res.json({ success: true, dailyTask });
  } catch (err) {
    return next(err);
  }
};

export const getPlans = async (req, res, next) => {
  try {
    const plans = await studyPlanService.getUserPlans(req.result._id);
    return res.json({ success: true, plans });
  } catch (err) {
    return next(err);
  }
};

export const createStudyPlan = async (req, res, next) => {
  try {
    const plan = await studyPlanService.createPlan(req.result._id, req.body);
    return res.status(201).json({ success: true, plan });
  } catch (err) {
    return next(err);
  }
};

export const updateStudyPlanItem = async (req, res, next) => {
  try {
    const plan = await studyPlanService.updatePlanItem(
      req.result._id,
      req.params.planId,
      req.params.itemId,
      req.body,
    );
    return res.json({ success: true, plan });
  } catch (err) {
    return next(err);
  }
};

export const deleteStudyPlan = async (req, res, next) => {
  try {
    const result = await studyPlanService.deletePlan(
      req.result._id,
      req.params.planId,
    );
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
};

export const listSystemDesign = async (req, res, next) => {
  try {
    const modules = await systemDesignService.listSystemDesignModules(
      req.result._id,
    );
    return res.json({ success: true, modules });
  } catch (err) {
    return next(err);
  }
};

export const getSystemDesignBySlug = async (req, res, next) => {
  try {
    const module = await systemDesignService.getSystemDesignModule(
      req.result._id,
      req.params.slug,
    );
    return res.json({ success: true, module });
  } catch (err) {
    return next(err);
  }
};

export const submitSystemDesignQuiz = async (req, res, next) => {
  try {
    const result = await systemDesignService.submitSystemDesignQuiz(
      req.result._id,
      req.params.slug,
      req.body?.answers,
    );
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
};

export const toggleSystemDesignBookmark = async (req, res, next) => {
  try {
    const progress = await systemDesignService.toggleSystemDesignBookmark(
      req.result._id,
      req.params.slug,
    );
    return res.json({ success: true, progress });
  } catch (err) {
    return next(err);
  }
};
