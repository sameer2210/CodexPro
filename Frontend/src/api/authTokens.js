const TEAM_ONLY_PREFIXES = [
  "/auth",
  "/projects",
  "/messages",
  "/webrtc",
  "/study/team",
  "/arena/team",
];
const PROJECT_PREFIX = "/projects";
const ACADEMY_PREFIXES = [
  "/user",
  "/problem",
  "/submission",
  "/contest",
  "/playlists",
  "/discussions",
  "/ai",
  "/payments",
  "/dsa",
  "/video",
  "/study",
  "/arena",
  "/arena/dsa",
  "/arena/problems",
  "/arena/discuss",
];

export const normalizeApiPath = (url = "") => {
  try {
    if (url.startsWith("http")) {
      return new URL(url).pathname.replace(/^\/api/, "") || url;
    }
  } catch {
    /* ignore */
  }
  return url.startsWith("/api") ? url.slice(4) : url;
};

export const isProjectApiPath = (url = "") => {
  const path = normalizeApiPath(url);
  return path === PROJECT_PREFIX || path.startsWith(`${PROJECT_PREFIX}/`);
};

export const isTeamApiPath = (url = "") => {
  const path = normalizeApiPath(url);
  return TEAM_ONLY_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
};

export const isAcademyApiPath = (url = "") => {
  const path = normalizeApiPath(url);
  return ACADEMY_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
};

export const ACTIVE_AUTH_CONTEXT_KEY = "codex_active_auth_context";
export const AUTH_SESSION_EVENT = "codex:auth-session-changed";

export const emitAuthSessionChange = (detail = {}) => {
  try {
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent(AUTH_SESSION_EVENT, { detail }));
    }
  } catch {
    /* ignore in non-browser test environments */
  }
};

const TEAM_OWNED_ROUTES = [
  "/projects",
  "/create-project",
  "/project/",
  "/team",
  "/activity",
  "/meeting",
  "/active-members",
];

const ACADEMY_OWNED_ROUTES = [
  "/study",
  "/stats",
  "/dsa-progress",
  "/problems",
  "/problem/",
  "/playlists",
  "/playlist/",
  "/visualizer",
  "/explore",
  "/interview",
  "/doubt-ai",
  "/arena",
  "/arena/dsa",
  "/arena/problems",
  "/arena/discuss",
  "/contests",
  "/contest/",
  "/discuss",
  "/discussion/",
  "/homepage",
  "/profile",
  "/premium",
  "/admin",
];

export const isTokenValid = (token) => {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 3) {
    // Non-JWT opaque/test tokens are treated as present unless empty
    return token.trim().length > 0;
  }
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded));
    if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
};

export const getTeamToken = () => localStorage.getItem("codex_token");

export const getAcademyToken = () => localStorage.getItem("academy_token");

export const getValidTeamToken = () => {
  const token = getTeamToken();
  return isTokenValid(token) ? token : null;
};

export const getValidAcademyToken = () => {
  const token = getAcademyToken();
  return isTokenValid(token) ? token : null;
};

export const setActiveAuthContext = (context) => {
  if (context === "team" || context === "academy") {
    localStorage.setItem(ACTIVE_AUTH_CONTEXT_KEY, context);
    emitAuthSessionChange({ type: "context", context });
  }
};

export const getActiveAuthContext = () => {
  const ctx = localStorage.getItem(ACTIVE_AUTH_CONTEXT_KEY);
  return ctx === "team" || ctx === "academy" ? ctx : null;
};

export const clearActiveAuthContext = (context) => {
  if (!context || getActiveAuthContext() === context) {
    localStorage.removeItem(ACTIVE_AUTH_CONTEXT_KEY);
  }
};

export const resolveActiveAuthContext = (
  pathname = "",
  { teamAuthenticated = false, academyAuthenticated = false } = {},
) => {
  const hasTeam = !!getValidTeamToken() || !!teamAuthenticated;
  const hasAcademy = !!getValidAcademyToken() || !!academyAuthenticated;

  if (hasTeam && !hasAcademy) return "team";
  if (hasAcademy && !hasTeam) return "academy";
  if (!hasTeam && !hasAcademy) return null;

  const isTeamRoute = TEAM_OWNED_ROUTES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix),
  );
  if (isTeamRoute) return "team";

  const isAcademyRoute = ACADEMY_OWNED_ROUTES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix),
  );
  if (isAcademyRoute) return "academy";

  const stored = getActiveAuthContext();
  if (stored) return stored;
  return teamAuthenticated ? "team" : "academy";
};

export const getAuthTokenForUrl = (url = "") => {
  if (isProjectApiPath(url)) return getTeamToken() || getAcademyToken();
  if (isTeamApiPath(url)) return getTeamToken();
  if (isAcademyApiPath(url)) return getAcademyToken() || getTeamToken();
  return getAcademyToken() || getTeamToken();
};

export const getAuthToken = () => getAcademyToken() || getTeamToken();

export const getValidAuthToken = () => {
  const ctx = getActiveAuthContext();
  if (ctx === "team") {
    return getValidTeamToken() || getValidAcademyToken();
  }
  return getValidAcademyToken() || getValidTeamToken();
};

export const clearContestDrafts = () => {
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (
        key &&
        (key.startsWith("codex_contest_draft_") ||
          key.startsWith("codex_study_draft_"))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore storage errors */
  }
};

export const clearTeamSession = () => {
  localStorage.removeItem("codex_token");
  localStorage.removeItem("codex_team");
  localStorage.removeItem("codex_username");
  clearContestDrafts();
  clearActiveAuthContext("team");
  emitAuthSessionChange({ type: "cleared", context: "team" });
};

export const clearAcademySession = () => {
  localStorage.removeItem("academy_token");
  localStorage.removeItem("academy_user");
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  clearContestDrafts();
  clearActiveAuthContext("academy");
  emitAuthSessionChange({ type: "cleared", context: "academy" });
};

/**
 * Resolve whether the currently active authenticated session belongs to an admin.
 * Uses existing Team (Redux) or Academy (AuthContext) user objects without duplicating auth state.
 */
export const resolveIsAdmin = ({
  pathname = "",
  teamUser = null,
  teamAuthenticated = false,
  academyUser = null,
  academyAuthenticated = false,
} = {}) => {
  const hasTeam = Boolean(teamAuthenticated || getValidTeamToken());
  const hasAcademy = Boolean(academyAuthenticated || getValidAcademyToken());
  if (!hasTeam && !hasAcademy) return false;

  const activeContext = resolveActiveAuthContext(pathname, {
    teamAuthenticated: hasTeam,
    academyAuthenticated: hasAcademy,
  });

  if (activeContext === "team") {
    return Boolean(
      teamUser &&
        typeof teamUser === "object" &&
        (teamUser.isAdmin === true || teamUser.role === "admin"),
    );
  }

  if (activeContext === "academy") {
    return Boolean(
      academyUser &&
        typeof academyUser === "object" &&
        (academyUser.isAdmin === true || academyUser.role === "admin"),
    );
  }

  return false;
};
