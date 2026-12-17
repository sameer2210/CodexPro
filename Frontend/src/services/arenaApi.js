import api from "../api/config";

export const arenaApi = {
  getDailyProblem: () => api.get("/arena/daily").then((r) => r.data),
  getProblems: (params) =>
    api.get("/arena/problems", { params }).then((r) => r.data),
  getSubmissions: (params) =>
    api.get("/arena/submissions", { params }).then((r) => r.data),
  getProgress: () => api.get("/arena/progress").then((r) => r.data),
  getRecommendations: (mode = "individual") =>
    api.get("/arena/recommendations", { params: { mode } }).then((r) => r.data),
  refreshRecommendations: (mode = "individual") =>
    api.post("/arena/recommendations/refresh", { mode }).then((r) => r.data),
  runSampleTests: (problemId, payload) =>
    api.post(`/submission/run/${problemId}`, payload).then((r) => r.data),
  submitSolution: (problemId, payload) =>
    api.post(`/submission/submit/${problemId}`, payload).then((r) => r.data),
  getTeamAssignments: () =>
    api.get("/arena/team/assignments").then((r) => r.data),
  createTeamAssignment: (payload) =>
    api.post("/arena/team/assignments", payload).then((r) => r.data),
};

export default arenaApi;
