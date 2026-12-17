import api from "../api/config";

export const studyApi = {
  getCategories: () => api.get("/study/categories").then((r) => r.data),
  getTree: (params) => api.get("/study/tree", { params }).then((r) => r.data),
  createFolder: (payload) =>
    api.post("/study/folders", payload).then((r) => r.data),
  updateFolder: (id, payload) =>
    api.patch(`/study/folders/${id}`, payload).then((r) => r.data),
  deleteFolder: (id, cascade = false) =>
    api
      .delete(`/study/folders/${id}${cascade ? "?cascade=true" : ""}`)
      .then((r) => r.data),
  createFile: (payload) =>
    api.post("/study/files", payload).then((r) => r.data),
  getFile: (id) => api.get(`/study/files/${id}`).then((r) => r.data),
  updateFile: (id, payload) =>
    api.patch(`/study/files/${id}`, payload).then((r) => r.data),
  deleteFile: (id) => api.delete(`/study/files/${id}`).then((r) => r.data),
  updateProgress: (payload) =>
    api.put("/study/progress", payload).then((r) => r.data),
  getRecommendations: (mode = "individual") =>
    api.get("/study/recommendations", { params: { mode } }).then((r) => r.data),
  refreshRecommendations: (mode = "individual") =>
    api.post("/study/recommendations/refresh", { mode }).then((r) => r.data),
  getTeamAssignments: () =>
    api.get("/study/team/assignments").then((r) => r.data),
  createTeamAssignment: (payload) =>
    api.post("/study/team/assignments", payload).then((r) => r.data),
  updateTeamAssignmentStatus: (id, status) =>
    api
      .patch(`/study/team/assignments/${id}/status`, { status })
      .then((r) => r.data),
};

export default studyApi;
