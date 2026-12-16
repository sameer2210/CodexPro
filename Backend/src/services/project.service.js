import projectModel from "../models/project.model.js";
import aiService from "./ai.service.js";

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

export async function getAllProjects(scopeOrTeamName) {
  const projects = await projectModel.find(normalizeScope(scopeOrTeamName));
  return projects;
}

export async function getProjectById(id, scopeOrTeamName) {
  const project = await projectModel.findOne({
    _id: id,
    ...normalizeScope(scopeOrTeamName),
  });
  return project;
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

export async function executeLocalJavaScript(code) {
  void code;
  throw new Error(
    "Project code execution is temporarily unavailable until an isolated runner is configured",
  );
}
