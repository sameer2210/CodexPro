import mongoose from "mongoose";
import CollabRoom from "../models/collabRoom.model.js";
import projectModel from "../models/project.model.js";
import aiService from "./ai.service.js";
import executionService from "./execution/execution.service.js";

const normalizeScope = (scopeOrTeamName) => {
  if (typeof scopeOrTeamName === "string") {
    return { teamName: scopeOrTeamName.toLowerCase() };
  }
  return scopeOrTeamName;
};

export async function createProject(projectData) {
  const project = await projectModel.create(projectData);
  return project;
}

export async function getAllProjects(scopeOrTeamName, { limit = 100 } = {}) {
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 100));
  const projects = await projectModel
    .find(normalizeScope(scopeOrTeamName))
    .sort({ updatedAt: -1 })
    .limit(safeLimit);
  return projects;
}

export async function getProjectById(id, scopeOrTeamName) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }
  const project = await projectModel.findOne({
    _id: id,
    ...normalizeScope(scopeOrTeamName),
  });
  return project;
}

export async function getProjectWithAccess(id, user) {
  if (!mongoose.Types.ObjectId.isValid(id) || !user) {
    return { project: null, accessRole: null, canEditProject: false };
  }

  if (user.authType === "individual" && user._id) {
    const owned = await projectModel.findOne({
      _id: id,
      ownerId: user._id,
      ownerType: "individual",
    });
    if (owned) {
      return { project: owned, accessRole: "owner", canEditProject: true };
    }

    const collabProject = await projectModel.findOne({
      _id: id,
      ownerType: "individual",
      "collaborators.userId": user._id,
    });
    if (!collabProject) {
      return { project: null, accessRole: null, canEditProject: false };
    }

    // Verify active membership in a linked CollabRoom so removed/closed/revoked users cannot retain access
    const activeLinkedRoom = await CollabRoom.exists({
      linkedProjectId: collabProject._id,
      status: "active",
      participants: {
        $elemMatch: {
          actorKey: `user:${user._id}`,
          status: "active",
        },
      },
    });
    if (!activeLinkedRoom) {
      return { project: null, accessRole: null, canEditProject: false };
    }

    return {
      project: collabProject,
      accessRole: "collaborator",
      canEditProject: false,
    };
  }

  const teamName = String(user.teamName || "").toLowerCase();
  const teamProject = await getProjectById(id, teamName);
  if (!teamProject) {
    return { project: null, accessRole: null, canEditProject: false };
  }
  return { project: teamProject, accessRole: "team", canEditProject: true };
}

export async function updateProject(id, updateData, scopeOrTeamName) {
  const project = await projectModel.findOneAndUpdate(
    { _id: id, ...normalizeScope(scopeOrTeamName) },
    updateData,
    { new: true },
  );
  return project;
}

export async function reviewProject(id, scopeOrTeamName) {
  const project = await getProjectById(id, scopeOrTeamName);
  if (!project) throw new Error("Project not found");
  const review = await aiService.reviewCode(project.code);
  project.review = review;
  await project.save();
  return { project, review };
}

export async function executeProjectCode({ code, language = "javascript", stdin = "" } = {}) {
  return executionService.executeSingle({
    code,
    language,
    stdin,
  });
}
