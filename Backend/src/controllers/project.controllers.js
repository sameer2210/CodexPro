import {
  createProject,
  executeLocalJavaScript,
  getAllProjects,
  getProjectWithAccess,
  reviewProject,
  updateProject,
} from "../services/project.service.js";

const buildProjectScope = (user) => {
  if (user?.authType === "individual" && user?._id) {
    return { ownerId: user._id, ownerType: "individual" };
  }
  return { teamName: String(user?.teamName || "").toLowerCase() };
};

export async function createProjectController(req, res) {
  try {
    const { projectName } = req.body;
    if (!projectName || projectName.trim() === "") {
      return res.status(400).json({
        success: false,
        message: "Project name is required",
      });
    }
    const scope = buildProjectScope(req.user);
    const newProject = await createProject({
      name: projectName.trim(),
      ...scope,
    });
    return res.status(201).json({
      success: true,
      message: "Project created successfully",
      data: newProject,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Internal Server Error",
    });
  }
}

export async function getAllProjectsController(req, res) {
  try {
    const projects = await getAllProjects(buildProjectScope(req.user));
    return res.status(200).json({
      success: true,
      message: "Projects fetched successfully",
      data: projects,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Internal Server Error",
    });
  }
}

// Get project by ID
export async function getProjectController(req, res) {
  try {
    const { id } = req.params;
    const { project, accessRole, canEditProject } = await getProjectWithAccess(
      id,
      req.user,
    );
    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }
    const projectObj = project.toObject ? project.toObject() : { ...project };
    return res.status(200).json({
      success: true,
      data: {
        ...projectObj,
        accessRole,
        permissions: {
          canEditProject,
          canReviewProject: canEditProject,
          canCollaborate: true,
        },
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
}

//  Update project (e.g., code)
export async function updateProjectController(req, res) {
  try {
    const { id } = req.params;
    const { code } = req.body; // Assume updating code
    const { project: existing, canEditProject } = await getProjectWithAccess(
      id,
      req.user,
    );
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }
    if (!canEditProject) {
      return res.status(403).json({
        success: false,
        message: "Only the project owner can update this project",
      });
    }
    const project = await updateProject(id, { code }, buildProjectScope(req.user));
    return res.status(200).json({
      success: true,
      message: "Project updated successfully",
      data: project,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
}

// AI Review
export async function reviewProjectController(req, res) {
  try {
    const { id } = req.params;
    const { project: existing, canEditProject } = await getProjectWithAccess(
      id,
      req.user,
    );
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }
    if (!canEditProject) {
      return res.status(403).json({
        success: false,
        message: "Only the project owner can review this project",
      });
    }
    const { review } = await reviewProject(id, buildProjectScope(req.user));
    return res.status(200).json({
      success: true,
      message: "Review completed",
      data: { review },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
}

export async function executeProjectCodeController(req, res) {
  try {
    const { id } = req.params;
    const { code, language } = req.body;

    const { project } = await getProjectWithAccess(id, req.user);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    if (language !== "javascript") {
      return res.status(400).json({
        success: false,
        message: "Only JavaScript execution is supported currently",
      });
    }

    const result = await executeLocalJavaScript(code);

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    if (error.message?.includes("isolated runner")) {
      return res.status(503).json({
        success: false,
        code: "EXECUTION_UNAVAILABLE",
        message: "Code execution is temporarily unavailable",
      });
    }
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
}
