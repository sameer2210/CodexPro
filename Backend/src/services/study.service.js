import mongoose from "mongoose";
import { AppError } from "../common/errors/AppError.js";
import StudyFolder from "../models/studyFolder.model.js";
import StudyFile, { MAX_STUDY_FILE_BYTES } from "../models/studyFile.model.js";
import StudyProgress from "../models/studyProgress.model.js";
import StudyRecommendation from "../models/studyRecommendation.model.js";
import Team from "../models/team.model.js";
import TeamStudyAssignment from "../models/teamStudyAssignment.model.js";
import TeamStudyAssignmentStatus from "../models/teamStudyAssignmentStatus.model.js";
import { generateStudyRoadmapWithAI } from "./aiRecommendation.service.js";

export const STUDY_CATEGORIES = [
  {
    key: "languages",
    label: "Coding Languages",
    description: "Language fundamentals, idioms, and runtime patterns.",
    topics: [
      { key: "javascript", label: "JavaScript" },
      { key: "typescript", label: "TypeScript" },
      { key: "python", label: "Python" },
      { key: "java", label: "Java" },
      { key: "cpp", label: "C++" },
    ],
  },
  {
    key: "dsa",
    label: "Data Structures & Algorithms",
    description: "Core algorithmic patterns, complexity, and data structures.",
    topics: [
      { key: "arrays", label: "Arrays" },
      { key: "strings", label: "Strings" },
      { key: "linked-lists", label: "Linked Lists" },
      { key: "stacks-and-queues", label: "Stacks & Queues" },
      { key: "trees", label: "Trees" },
      { key: "graphs", label: "Graphs" },
      { key: "recursion", label: "Recursion" },
      { key: "dynamic-programming", label: "Dynamic Programming" },
      { key: "sorting-and-searching", label: "Sorting & Searching" },
    ],
  },
  {
    key: "system-design",
    label: "System Design",
    description: "Distributed architecture, reliability, and scale.",
    topics: [
      { key: "scalability", label: "Scalability" },
      { key: "load-balancing", label: "Load Balancing" },
      { key: "caching", label: "Caching" },
      { key: "database-design", label: "Database Design" },
      { key: "message-queues", label: "Message Queues" },
      { key: "distributed-systems", label: "Distributed Systems" },
      { key: "microservices", label: "Microservices" },
    ],
  },
];

const VALID_CATEGORIES = new Set(STUDY_CATEGORIES.map((c) => c.key));

const validateObjectId = (id, label = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label}`, 400, "VALIDATION_ERROR");
  }
};

const normalizeCategoryAndTopic = (category, topicKey) => {
  const normCat = String(category || "").trim().toLowerCase();
  const normTopic = String(topicKey || "").trim().toLowerCase();
  if (!VALID_CATEGORIES.has(normCat)) {
    throw new AppError("Invalid study category", 400, "VALIDATION_ERROR");
  }
  if (!normTopic || normTopic.length > 80) {
    throw new AppError("Invalid topic key", 400, "VALIDATION_ERROR");
  }
  return { category: normCat, topicKey: normTopic };
};

const assertNoCircularParent = async (ownerId, folderId, candidateParentId) => {
  let cursor = candidateParentId;
  const visited = new Set([String(folderId)]);
  let depth = 0;

  while (cursor) {
    if (visited.has(String(cursor))) {
      throw new AppError(
        "Circular folder hierarchy is not allowed",
        400,
        "CIRCULAR_HIERARCHY",
      );
    }
    if (depth++ > 50) {
      throw new AppError("Folder nesting depth exceeded", 400, "VALIDATION_ERROR");
    }
    visited.add(String(cursor));
    const parent = await StudyFolder.findOne({ _id: cursor, ownerId })
      .select("parentId")
      .lean();
    if (!parent) break;
    cursor = parent.parentId;
  }
};

export const getCategoriesWithProgress = async (ownerId) => {
  const progressRows = await StudyProgress.find({ ownerId }).lean();
  const completedSet = new Set(
    progressRows
      .filter((r) => r.completed)
      .map((r) => `${r.category}:${r.topicKey}`),
  );

  const fileCounts = await StudyFile.aggregate([
    { $match: { ownerId: new mongoose.Types.ObjectId(ownerId) } },
    {
      $group: {
        _id: { category: "$category", topicKey: "$topicKey" },
        count: { $sum: 1 },
      },
    },
  ]);

  const countMap = new Map(
    fileCounts.map((c) => [`${c._id.category}:${c._id.topicKey}`, c.count]),
  );

  return STUDY_CATEGORIES.map((cat) => ({
    ...cat,
    topics: cat.topics.map((t) => ({
      ...t,
      completed: completedSet.has(`${cat.key}:${t.key}`),
      fileCount: countMap.get(`${cat.key}:${t.key}`) || 0,
    })),
  }));
};

export const getStudyTree = async (ownerId, { category, topicKey, limit = 200 }) => {
  const filter = { ownerId };
  if (category) {
    const normCat = String(category).trim().toLowerCase();
    if (!VALID_CATEGORIES.has(normCat)) {
      throw new AppError("Invalid study category", 400, "VALIDATION_ERROR");
    }
    filter.category = normCat;
  }
  if (topicKey) {
    filter.topicKey = String(topicKey).trim().toLowerCase();
  }

  const boundedLimit = Math.min(Math.max(Number(limit) || 200, 1), 500);

  const [folders, files] = await Promise.all([
    StudyFolder.find(filter).sort({ nameLower: 1 }).limit(boundedLimit).lean(),
    StudyFile.find(filter)
      .select("-content")
      .sort({ nameLower: 1 })
      .limit(boundedLimit)
      .lean(),
  ]);

  return { folders, files };
};

export const createFolder = async (
  ownerId,
  { category, topicKey, name, parentId = null },
) => {
  const norm = normalizeCategoryAndTopic(category, topicKey);
  const trimmedName = String(name || "").trim();
  if (!trimmedName || trimmedName.length > 100) {
    throw new AppError("Folder name is required (max 100 chars)", 400, "VALIDATION_ERROR");
  }

  let resolvedParentId = null;
  if (parentId) {
    validateObjectId(parentId, "parent folder ID");
    const parent = await StudyFolder.findOne({ _id: parentId, ownerId }).lean();
    if (!parent) {
      throw new AppError("Parent folder not found", 404, "NOT_FOUND");
    }
    if (parent.category !== norm.category || parent.topicKey !== norm.topicKey) {
      throw new AppError(
        "Parent folder belongs to a different category or topic",
        400,
        "VALIDATION_ERROR",
      );
    }
    resolvedParentId = parent._id;
  }

  const nameLower = trimmedName.toLowerCase();
  const existingSibling = await StudyFolder.findOne({
    ownerId,
    category: norm.category,
    topicKey: norm.topicKey,
    parentId: resolvedParentId,
    nameLower,
  })
    .select("_id")
    .lean();
  if (existingSibling) {
    throw new AppError(
      "A folder with this name already exists here",
      409,
      "DUPLICATE_KEY_ERROR",
    );
  }

  try {
    return await StudyFolder.create({
      ownerId,
      category: norm.category,
      topicKey: norm.topicKey,
      name: trimmedName,
      nameLower,
      parentId: resolvedParentId,
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        "A folder with this name already exists here",
        409,
        "DUPLICATE_KEY_ERROR",
      );
    }
    throw err;
  }
};

export const updateFolder = async (ownerId, folderId, { name, parentId }) => {
  validateObjectId(folderId, "folder ID");
  const folder = await StudyFolder.findOne({ _id: folderId, ownerId });
  if (!folder) {
    throw new AppError("Folder not found", 404, "NOT_FOUND");
  }

  if (name !== undefined) {
    const trimmed = String(name).trim();
    if (!trimmed || trimmed.length > 100) {
      throw new AppError("Invalid folder name", 400, "VALIDATION_ERROR");
    }
    folder.name = trimmed;
    folder.nameLower = trimmed.toLowerCase();
  }

  if (parentId !== undefined) {
    if (parentId === null || parentId === "") {
      folder.parentId = null;
    } else {
      validateObjectId(parentId, "parent folder ID");
      const parent = await StudyFolder.findOne({ _id: parentId, ownerId }).lean();
      if (!parent) {
        throw new AppError("Parent folder not found", 404, "NOT_FOUND");
      }
      if (
        parent.category !== folder.category ||
        parent.topicKey !== folder.topicKey
      ) {
        throw new AppError(
          "Cannot move folder across categories or topics",
          400,
          "VALIDATION_ERROR",
        );
      }
      await assertNoCircularParent(ownerId, folder._id, parent._id);
      folder.parentId = parent._id;
    }
  }

  try {
    return await folder.save();
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        "A folder with this name already exists here",
        409,
        "DUPLICATE_KEY_ERROR",
      );
    }
    throw err;
  }
};

export const deleteFolder = async (ownerId, folderId, { cascade = false } = {}) => {
  validateObjectId(folderId, "folder ID");
  const folder = await StudyFolder.findOne({ _id: folderId, ownerId }).lean();
  if (!folder) {
    throw new AppError("Folder not found", 404, "NOT_FOUND");
  }

  const [childFolderCount, childFileCount] = await Promise.all([
    StudyFolder.countDocuments({ ownerId, parentId: folder._id }),
    StudyFile.countDocuments({ ownerId, folderId: folder._id }),
  ]);

  if ((childFolderCount > 0 || childFileCount > 0) && !cascade) {
    throw new AppError(
      "Folder is not empty. Pass cascade=true to delete contents.",
      409,
      "FOLDER_NOT_EMPTY",
    );
  }

  if (!cascade) {
    await StudyFolder.deleteOne({ _id: folder._id, ownerId });
    return { deletedFolders: 1, deletedFiles: 0 };
  }

  const queue = [folder._id];
  const folderIds = [];
  while (queue.length > 0) {
    const current = queue.shift();
    folderIds.push(current);
    const children = await StudyFolder.find({ ownerId, parentId: current })
      .select("_id")
      .lean();
    for (const child of children) {
      queue.push(child._id);
    }
  }

  const [fileRes, folderRes] = await Promise.all([
    StudyFile.deleteMany({ ownerId, folderId: { $in: folderIds } }),
    StudyFolder.deleteMany({ ownerId, _id: { $in: folderIds } }),
  ]);

  return {
    deletedFolders: folderRes.deletedCount || 0,
    deletedFiles: fileRes.deletedCount || 0,
  };
};

export const createFile = async (
  ownerId,
  { category, topicKey, folderId = null, name, content = "", language = "markdown" },
) => {
  const norm = normalizeCategoryAndTopic(category, topicKey);
  const trimmedName = String(name || "").trim();
  if (!trimmedName || trimmedName.length > 120) {
    throw new AppError("File name is required (max 120 chars)", 400, "VALIDATION_ERROR");
  }
  const textContent = String(content ?? "");
  if (Buffer.byteLength(textContent, "utf8") > MAX_STUDY_FILE_BYTES) {
    throw new AppError("Study file content exceeds 256 KB limit", 413, "PAYLOAD_TOO_LARGE");
  }

  let resolvedFolderId = null;
  if (folderId) {
    validateObjectId(folderId, "folder ID");
    const parent = await StudyFolder.findOne({ _id: folderId, ownerId }).lean();
    if (!parent) {
      throw new AppError("Parent folder not found", 404, "NOT_FOUND");
    }
    if (parent.category !== norm.category || parent.topicKey !== norm.topicKey) {
      throw new AppError(
        "Parent folder belongs to a different category or topic",
        400,
        "VALIDATION_ERROR",
      );
    }
    resolvedFolderId = parent._id;
  }

  const nameLower = trimmedName.toLowerCase();
  const existingSibling = await StudyFile.findOne({
    ownerId,
    category: norm.category,
    topicKey: norm.topicKey,
    folderId: resolvedFolderId,
    nameLower,
  })
    .select("_id")
    .lean();
  if (existingSibling) {
    throw new AppError(
      "A file with this name already exists in this folder",
      409,
      "DUPLICATE_KEY_ERROR",
    );
  }

  try {
    return await StudyFile.create({
      ownerId,
      category: norm.category,
      topicKey: norm.topicKey,
      folderId: resolvedFolderId,
      name: trimmedName,
      nameLower,
      content: textContent,
      language: String(language || "markdown").trim().toLowerCase().slice(0, 32),
      version: 1,
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        "A file with this name already exists in this folder",
        409,
        "DUPLICATE_KEY_ERROR",
      );
    }
    throw err;
  }
};

export const getFileById = async (ownerId, fileId) => {
  validateObjectId(fileId, "file ID");
  const file = await StudyFile.findOne({ _id: fileId, ownerId }).lean();
  if (!file) {
    throw new AppError("Study file not found", 404, "NOT_FOUND");
  }
  return file;
};

export const updateFile = async (
  ownerId,
  fileId,
  { name, content, language, folderId, expectedVersion },
) => {
  validateObjectId(fileId, "file ID");
  const existing = await StudyFile.findOne({ _id: fileId, ownerId });
  if (!existing) {
    throw new AppError("Study file not found", 404, "NOT_FOUND");
  }

  const updateFields = {};
  if (name !== undefined) {
    const trimmed = String(name).trim();
    if (!trimmed || trimmed.length > 120) {
      throw new AppError("Invalid file name", 400, "VALIDATION_ERROR");
    }
    updateFields.name = trimmed;
    updateFields.nameLower = trimmed.toLowerCase();
  }

  if (content !== undefined) {
    const textContent = String(content);
    if (Buffer.byteLength(textContent, "utf8") > MAX_STUDY_FILE_BYTES) {
      throw new AppError("Study file content exceeds 256 KB limit", 413, "PAYLOAD_TOO_LARGE");
    }
    updateFields.content = textContent;
  }

  if (language !== undefined) {
    updateFields.language = String(language || "markdown")
      .trim()
      .toLowerCase()
      .slice(0, 32);
  }

  if (folderId !== undefined) {
    if (folderId === null || folderId === "") {
      updateFields.folderId = null;
    } else {
      validateObjectId(folderId, "folder ID");
      const targetFolder = await StudyFolder.findOne({
        _id: folderId,
        ownerId,
      }).lean();
      if (!targetFolder) {
        throw new AppError("Target folder not found", 404, "NOT_FOUND");
      }
      if (
        targetFolder.category !== existing.category ||
        targetFolder.topicKey !== existing.topicKey
      ) {
        throw new AppError(
          "Cannot move file across categories or topics",
          400,
          "VALIDATION_ERROR",
        );
      }
      updateFields.folderId = targetFolder._id;
    }
  }

  const matchFilter = { _id: fileId, ownerId };
  if (expectedVersion !== undefined) {
    matchFilter.version = Number(expectedVersion);
  }

  try {
    const updated = await StudyFile.findOneAndUpdate(
      matchFilter,
      { $set: updateFields, $inc: { version: 1 } },
      { new: true, runValidators: true },
    ).lean();

    if (!updated) {
      throw new AppError(
        "File was modified concurrently. Reload before saving.",
        409,
        "VERSION_CONFLICT",
      );
    }
    return updated;
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        "A file with this name already exists in this folder",
        409,
        "DUPLICATE_KEY_ERROR",
      );
    }
    throw err;
  }
};

export const deleteFile = async (ownerId, fileId) => {
  validateObjectId(fileId, "file ID");
  const deleted = await StudyFile.findOneAndDelete({
    _id: fileId,
    ownerId,
  }).lean();
  if (!deleted) {
    throw new AppError("Study file not found", 404, "NOT_FOUND");
  }
  return deleted;
};

export const toggleTopicProgress = async (
  ownerId,
  { category, topicKey, completed },
) => {
  const norm = normalizeCategoryAndTopic(category, topicKey);
  const isCompleted = Boolean(completed);
  return await StudyProgress.findOneAndUpdate(
    { ownerId, category: norm.category, topicKey: norm.topicKey },
    {
      $set: {
        completed: isCompleted,
        completedAt: isCompleted ? new Date() : null,
      },
    },
    { upsert: true, new: true },
  ).lean();
};

export const getOrGenerateStudyRecommendations = async (
  ownerId,
  { mode = "individual", teamId = null, forceRefresh = false } = {},
) => {
  const existing = await StudyRecommendation.findOne({
    ownerId,
    mode,
    teamId,
  }).lean();

  if (existing && !forceRefresh) {
    return existing;
  }

  const [completedRows, totalFiles] = await Promise.all([
    StudyProgress.find({ ownerId, completed: true }).lean(),
    StudyFile.countDocuments({ ownerId }),
  ]);

  const aiResult = await generateStudyRoadmapWithAI({
    completedTopics: completedRows.map((r) => `${r.category}:${r.topicKey}`),
    totalFiles,
    mode,
  });

  return await StudyRecommendation.findOneAndUpdate(
    { ownerId, mode, teamId },
    {
      $set: {
        roadmap: aiResult.roadmap,
        summary: aiResult.summary,
        status: aiResult.success ? "ready" : "failed",
        errorReason: aiResult.success ? "" : aiResult.reason || "AI_FAILED",
        generatedAt: new Date(),
      },
    },
    { upsert: true, new: true },
  ).lean();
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

export const createTeamStudyAssignment = async (
  reqUser,
  { title, description = "", category, topicKey, resourceUrl = "", scope = "team", targetMemberIds = [], dueDate = null },
) => {
  const { team, member } = await resolveVerifiedTeamAndMember(reqUser);
  if (!member.isAdmin && member.role !== "admin") {
    throw new AppError("Team Admin access required", 403, "FORBIDDEN");
  }

  const norm = normalizeCategoryAndTopic(category, topicKey);
  const trimmedTitle = String(title || "").trim();
  if (!trimmedTitle || trimmedTitle.length > 140) {
    throw new AppError("Assignment title is required", 400, "VALIDATION_ERROR");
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
        "At least one valid team memberId is required for member-scoped assignment",
        400,
        "VALIDATION_ERROR",
      );
    }
  }

  const assignment = await TeamStudyAssignment.create({
    teamId: team._id,
    createdByMemberId: member._id,
    title: trimmedTitle,
    description: String(description || "").slice(0, 2000),
    category: norm.category,
    topicKey: norm.topicKey,
    resourceUrl: String(resourceUrl || "").slice(0, 500),
    scope: scope === "member" ? "member" : "team",
    targetMemberIds: resolvedMemberIds,
    dueDate: dueDate ? new Date(dueDate) : null,
  });

  await TeamStudyAssignmentStatus.insertMany(
    resolvedMemberIds.map((mId) => ({
      assignmentId: assignment._id,
      teamId: team._id,
      memberId: mId,
      status: "assigned",
    })),
  );

  return assignment;
};

export const listTeamStudyAssignments = async (reqUser) => {
  const { team, member } = await resolveVerifiedTeamAndMember(reqUser);
  const isAdmin = Boolean(member.isAdmin || member.role === "admin");

  const filter = isAdmin
    ? { teamId: team._id }
    : {
        teamId: team._id,
        $or: [{ scope: "team" }, { targetMemberIds: member._id }],
      };

  const assignments = await TeamStudyAssignment.find(filter)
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

  const statuses = await TeamStudyAssignmentStatus.find(statusFilter).lean();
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
        myStatus: myStatus?.status || "assigned",
        ...(isAdmin
          ? {
              completionSummary: {
                total: aStatuses.length,
                completed: aStatuses.filter((s) => s.status === "completed")
                  .length,
                inProgress: aStatuses.filter((s) => s.status === "in_progress")
                  .length,
              },
              memberStatuses: aStatuses.map((s) => ({
                memberId: s.memberId,
                username: memberNameMap.get(String(s.memberId)) || "Member",
                status: s.status,
                completedAt: s.completedAt,
              })),
            }
          : {}),
      };
    }),
  };
};

export const updateTeamStudyAssignmentStatus = async (
  reqUser,
  assignmentId,
  status,
) => {
  validateObjectId(assignmentId, "assignment ID");
  if (!["assigned", "in_progress", "completed"].includes(status)) {
    throw new AppError("Invalid assignment status", 400, "VALIDATION_ERROR");
  }
  const { team, member } = await resolveVerifiedTeamAndMember(reqUser);

  const assignment = await TeamStudyAssignment.findOne({
    _id: assignmentId,
    teamId: team._id,
  }).lean();
  if (!assignment) {
    throw new AppError("Team assignment not found", 404, "NOT_FOUND");
  }

  const isTarget =
    assignment.scope === "team" ||
    assignment.targetMemberIds.some((id) => String(id) === String(member._id));
  if (!isTarget) {
    throw new AppError("Assignment is not assigned to this member", 403, "FORBIDDEN");
  }

  return await TeamStudyAssignmentStatus.findOneAndUpdate(
    { assignmentId: assignment._id, teamId: team._id, memberId: member._id },
    {
      $set: {
        status,
        completedAt: status === "completed" ? new Date() : null,
      },
    },
    { upsert: true, new: true },
  ).lean();
};
