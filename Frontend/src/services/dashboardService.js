import api from "../api/config";

export const dashboardService = {
  /**
   * Fetch team members for the given team name.
   * Backend endpoint: GET /api/auth/team/:teamName/members
   */
  async getTeamMembers(teamName) {
    if (!teamName) return [];
    try {
      const res = await api.get(`/auth/team/${encodeURIComponent(teamName)}/members`);
      const members = res.data?.members ?? res.data?.data ?? res.data;
      return Array.isArray(members) ? members : [];
    } catch {
      return [];
    }
  },
};
