import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

let mockAuthState = { isAuthenticated: false };

vi.mock("../store/hooks", () => ({
  useAppSelector: (sel) => sel({ auth: mockAuthState }),
  useAppDispatch: () => vi.fn(),
}));

vi.mock("../views/MainDashboard", () => ({
  default: () => <div data-testid="main-dashboard">MainDashboard</div>,
}));
vi.mock("../views/Study/StudyDashboard", () => ({
  default: () => <div data-testid="study-dashboard">StudyDashboard</div>,
}));
vi.mock("../views/Study/DSAPracticePage", () => ({
  default: () => <div data-testid="dsa-practice-page">DSAPracticePage</div>,
}));
vi.mock("../views/Study/StudyCodingWorkspace", () => ({
  default: () => <div data-testid="study-coding-workspace">StudyCodingWorkspace</div>,
}));
vi.mock("../views/Study/PrepHubPage", () => ({
  default: () => <div data-testid="prep-hub-page">PrepHubPage</div>,
}));
vi.mock("../views/Study/StudyVisualizerPage", () => ({
  default: () => <div data-testid="study-visualizer-page">StudyVisualizerPage</div>,
}));
vi.mock("../views/Study/SystemDesignHub", () => ({
  default: () => <div data-testid="system-design-hub">SystemDesignHub</div>,
}));
vi.mock("../views/Study/PlanlyPage", () => ({
  default: () => <div data-testid="planly-page">PlanlyPage</div>,
}));
vi.mock("../views/Collab/CollabLobby", () => ({
  default: () => <div data-testid="collab-lobby">CollabLobby</div>,
}));
vi.mock("../views/Collab/CollabRoom", () => ({
  default: () => <div data-testid="collab-room">CollabRoom</div>,
}));
vi.mock("../views/Collab/CollabRouteEntry", () => ({
  default: () => <div data-testid="collab-room">CollabRoom</div>,
}));
vi.mock("../views/Collab/CollabInviteAccept", () => ({
  default: () => <div data-testid="collab-invite">CollabInviteAccept</div>,
}));
vi.mock("../components/connections/Meeting", () => ({
  default: () => <div data-testid="meeting-page">Meeting</div>,
}));
vi.mock("../views/Arena/ArenaDashboard", () => ({
  default: () => <div data-testid="arena-dashboard">ArenaDashboard</div>,
}));
vi.mock("../components/academy/DSAVisualizer", () => ({
  default: () => <div data-testid="dsa-visualizer">DSAVisualizer</div>,
}));
vi.mock("../components/project/CreateProject", () => ({
  default: () => <div data-testid="create-project">CreateProject</div>,
}));
vi.mock("../components/project/Project", () => ({
  default: () => <div data-testid="project-view">Project</div>,
}));
vi.mock("../components/page/Settings", () => ({
  default: () => <div data-testid="settings-page">Settings</div>,
}));
vi.mock("../components/page/Help", () => ({
  default: () => <div data-testid="help-page">Help</div>,
}));
vi.mock("../views/Landing", () => ({
  default: () => <div data-testid="landing-page">Landing</div>,
}));
vi.mock("../views/Admin/AdminPage", () => ({
  default: () => <div data-testid="admin-page">AdminPage</div>,
}));
vi.mock("../views/Auth/Login", () => ({
  default: () => <div data-testid="login-page">Login</div>,
}));
vi.mock("../views/Auth/Register", () => ({
  default: () => <div data-testid="register-page">Register</div>,
}));
vi.mock("../components/layout/Layout", async () => {
  const { Outlet } = await import("react-router-dom");
  return {
    default: () => <Outlet />,
  };
});

import AppRoutesComponent from "./Routes";

describe("Dashboard Routing & Architecture Separation", () => {
  beforeEach(() => {
    localStorage.clear();
    mockAuthState = { isAuthenticated: false };
    window.history.pushState({}, "", "/");
  });

  it("blocks unauthenticated access to /dashboard, /study, /practice, and /arena by redirecting to /login", async () => {
    for (const path of ["/dashboard", "/study", "/practice", "/arena", "/projects"]) {
      window.history.pushState({}, "", path);
      const { unmount } = render(<AppRoutesComponent />);
      expect(await screen.findByTestId("login-page")).toBeInTheDocument();
      unmount();
    }
  });

  it("redirects unknown unauthenticated routes to public landing page /", async () => {
    window.history.pushState({}, "", "/unknown-public-route");
    render(<AppRoutesComponent />);
    expect(await screen.findByTestId("landing-page")).toBeInTheDocument();
  });

  it("renders MainDashboard (not StudyDashboard) at /dashboard for Individual academy_token users", async () => {
    localStorage.setItem("academy_token", "ind-jwt-token");
    window.history.pushState({}, "", "/dashboard");
    render(<AppRoutesComponent />);
    expect(await screen.findByTestId("main-dashboard")).toBeInTheDocument();
    expect(screen.queryByTestId("study-dashboard")).not.toBeInTheDocument();
    expect(localStorage.getItem("codex_token")).toBeNull();
  });

  it("renders MainDashboard at /dashboard for Team codex_token users", async () => {
    localStorage.setItem("codex_token", "team-jwt-token");
    mockAuthState = { isAuthenticated: true };
    window.history.pushState({}, "", "/dashboard");
    render(<AppRoutesComponent />);
    expect(await screen.findByTestId("main-dashboard")).toBeInTheDocument();
    expect(localStorage.getItem("academy_token")).toBeNull();
  });

  it("renders StudyDashboard at /study, DSAPracticePage at /study/dsa, StudyVisualizerPage at /study/visualizer, and ArenaDashboard at /arena", async () => {
    localStorage.setItem("academy_token", "ind-jwt-token");

    window.history.pushState({}, "", "/study");
    const studyRender = render(<AppRoutesComponent />);
    expect(await screen.findByTestId("study-dashboard")).toBeInTheDocument();
    studyRender.unmount();

    window.history.pushState({}, "", "/study/dsa");
    const dsaRender = render(<AppRoutesComponent />);
    expect(await screen.findByTestId("dsa-practice-page")).toBeInTheDocument();
    dsaRender.unmount();

    window.history.pushState({}, "", "/study/dsa/prob-1");
    const workspaceRender = render(<AppRoutesComponent />);
    expect(await screen.findByTestId("study-coding-workspace")).toBeInTheDocument();
    workspaceRender.unmount();

    window.history.pushState({}, "", "/study/prep-hub");
    const prepRender = render(<AppRoutesComponent />);
    expect(await screen.findByTestId("prep-hub-page")).toBeInTheDocument();
    prepRender.unmount();

    window.history.pushState({}, "", "/study/visualizer");
    const visRender = render(<AppRoutesComponent />);
    expect(await screen.findByTestId("study-visualizer-page")).toBeInTheDocument();
    visRender.unmount();

    window.history.pushState({}, "", "/study/system-design");
    const sdRender = render(<AppRoutesComponent />);
    expect(await screen.findByTestId("system-design-hub")).toBeInTheDocument();
    sdRender.unmount();

    window.history.pushState({}, "", "/study/planly");
    const planlyRender = render(<AppRoutesComponent />);
    expect(await screen.findByTestId("planly-page")).toBeInTheDocument();
    planlyRender.unmount();

    window.history.pushState({}, "", "/visualizer");
    const legacyVisRender = render(<AppRoutesComponent />);
    expect(await screen.findByTestId("dsa-visualizer")).toBeInTheDocument();
    legacyVisRender.unmount();

    window.history.pushState({}, "", "/arena");
    render(<AppRoutesComponent />);
    expect(await screen.findByTestId("arena-dashboard")).toBeInTheDocument();
  });

  it("redirects /practice and /projects to /dashboard, while keeping /create-project, /project/:id, /meeting/:id, /collab, /settings, /team, /activity, and /help accessible", async () => {
    localStorage.setItem("codex_token", "team-jwt-token");
    mockAuthState = { isAuthenticated: true };

    const checks = [
      ["/practice", "main-dashboard"],
      ["/projects", "main-dashboard"],
      ["/create-project", "create-project"],
      ["/project/proj-123", "project-view"],
      ["/meeting/proj-123", "meeting-page"],
      ["/collab", "collab-lobby"],
      ["/collab/room-1", "collab-room"],
      ["/collab/invite/tok-1", "collab-invite"],
      ["/settings", "settings-page"],
      ["/team", "main-dashboard"],
      ["/activity", "main-dashboard"],
      ["/help", "help-page"],
    ];

    for (const [path, testId] of checks) {
      window.history.pushState({}, "", path);
      const { unmount } = render(<AppRoutesComponent />);
      expect(await screen.findByTestId(testId)).toBeInTheDocument();
      unmount();
    }
  });

  it("redirects authenticated users on /, /login, /register, /academy/login, /academy/register, or unknown routes to /dashboard", async () => {
    for (const setup of [
      () => localStorage.setItem("academy_token", "ind-jwt-token"),
      () => {
        localStorage.setItem("codex_token", "team-jwt-token");
        mockAuthState = { isAuthenticated: true };
      },
      () => {
        localStorage.setItem("academy_token", "ind-jwt-token");
        localStorage.setItem("codex_token", "team-jwt-token");
        mockAuthState = { isAuthenticated: true };
      },
    ]) {
      localStorage.clear();
      mockAuthState = { isAuthenticated: false };
      setup();

      for (const path of [
        "/",
        "/login",
        "/register",
        "/academy/login",
        "/academy/register",
        "/some-unknown-route",
      ]) {
        window.history.pushState({}, "", path);
        const { unmount } = render(<AppRoutesComponent />);
        expect(await screen.findByTestId("main-dashboard")).toBeInTheDocument();
        expect(screen.queryByTestId("landing-page")).not.toBeInTheDocument();
        unmount();
      }
    }
  });

  it("treats expired or malformed JWT tokens as unauthenticated on public and private routes", async () => {
    const expiredPayload = btoa(
      JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 3600 }),
    );
    const expiredJwt = `header.${expiredPayload}.sig`;

    localStorage.setItem("academy_token", expiredJwt);
    window.history.pushState({}, "", "/login");
    const loginRender = render(<AppRoutesComponent />);
    expect(await screen.findByTestId("login-page")).toBeInTheDocument();
    loginRender.unmount();

    localStorage.clear();
    localStorage.setItem("codex_token", "bad.jwt.token");
    mockAuthState = { isAuthenticated: true };
    window.history.pushState({}, "", "/dashboard");
    render(<AppRoutesComponent />);
    expect(await screen.findByTestId("login-page")).toBeInTheDocument();
  });

  it("renders public Landing page at / when unauthenticated", async () => {
    window.history.pushState({}, "", "/");
    render(<AppRoutesComponent />);
    expect(await screen.findByTestId("landing-page")).toBeInTheDocument();
  });

  it("blocks non-admin users from /admin and allows authenticated admins", async () => {
    localStorage.setItem("codex_token", "team-jwt-token");
    mockAuthState = {
      isAuthenticated: true,
      user: { username: "member", teamName: "alpha", isAdmin: false },
    };

    window.history.pushState({}, "", "/admin");
    const nonAdminRender = render(<AppRoutesComponent />);
    expect(await screen.findByTestId("main-dashboard")).toBeInTheDocument();
    expect(screen.queryByTestId("admin-page")).not.toBeInTheDocument();
    nonAdminRender.unmount();

    mockAuthState = {
      isAuthenticated: true,
      user: { username: "lead", teamName: "alpha", isAdmin: true },
    };
    window.history.pushState({}, "", "/admin");
    render(<AppRoutesComponent />);
    expect(await screen.findByTestId("admin-page")).toBeInTheDocument();
  });
});
