import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";

const mockNavigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: true, toggleTheme: vi.fn() }),
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({ logout: vi.fn(), isAuthenticated: true }),
}));

vi.mock("../../components/layout/Sidebar", () => ({
  default: () => <div data-testid="sidebar" />,
}));

vi.mock("../../components/project/TeamInvitationsModal", () => ({
  default: ({ isOpen }) =>
    isOpen ? <div data-testid="invitations-modal">Invites</div> : null,
}));

const mockApiGet = vi.fn();

vi.mock("../../api/config", () => ({
  default: {
    get: (...args) => mockApiGet(...args),
    post: vi.fn(),
  },
  getTeamToken: () => localStorage.getItem("codex_token"),
  getAcademyToken: () => localStorage.getItem("academy_token"),
}));

import projectReducer from "../../store/slices/projectSlice";
import PracticeDashboard from "./PracticeDashboard";
import { dashboardService } from "../../services/dashboardService";

const makeStore = (authOverride = {}) =>
  configureStore({
    reducer: {
      auth: (
        state = {
          isAuthenticated: false,
          user: null,
          ...authOverride,
        },
      ) => state,
      projects: projectReducer,
      socket: (state = { connected: false }) => state,
    },
  });

describe("PracticeDashboard Runtime & Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    window.matchMedia = vi.fn().mockImplementation((q) => ({
      matches: true,
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  });

  it("dashboardService.getTeamMembers extracts members array from backend object response", async () => {
    mockApiGet.mockResolvedValueOnce({
      data: {
        success: true,
        teamName: "alpha",
        members: [{ _id: "m1", username: "lead", isActive: true }],
      },
    });
    const result = await dashboardService.getTeamMembers("alpha");
    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(1);
    expect(result[0].username).toBe("lead");
  });

  it("loads projects and team members without crashing after Team login", async () => {
    localStorage.setItem("codex_token", "team-jwt");
    mockApiGet.mockImplementation((url) => {
      if (url === "/projects/get-all") {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              { _id: "p1", name: "Alpha API", createdAt: "2026-12-17T00:00:00Z" },
              { _id: "p2", name: "Beta UI", createdAt: "2026-12-17T00:00:00Z" },
            ],
          },
        });
      }
      if (url.includes("/members")) {
        return Promise.resolve({
          data: {
            success: true,
            teamName: "alpha",
            members: [{ _id: "m1", username: "lead", isActive: true }],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    const store = makeStore({
      isAuthenticated: true,
      user: { username: "lead", teamName: "alpha" },
    });

    render(
      <Provider store={store}>
        <MemoryRouter>
          <PracticeDashboard />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText("Alpha API")).toBeInTheDocument();
    expect(screen.getByText("Beta UI")).toBeInTheDocument();
    expect(screen.getAllByText("lead").length).toBeGreaterThanOrEqual(2);

    // Search filter
    fireEvent.change(screen.getByPlaceholderText("Search projects..."), {
      target: { value: "Alpha" },
    });
    expect(screen.getByText("Alpha API")).toBeInTheDocument();
    expect(screen.queryByText("Beta UI")).not.toBeInTheDocument();

    // Navigate to project
    fireEvent.click(screen.getByText("Alpha API"));
    expect(mockNavigate).toHaveBeenCalledWith("/project/p1");

    // Initialize project
    fireEvent.click(screen.getByRole("button", { name: /initialize project/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/create-project");
  });

  it("loads projects for Individual academy_token session and handles empty state", async () => {
    localStorage.setItem("academy_token", "ind-jwt");
    mockApiGet.mockResolvedValue({
      data: { success: true, data: [] },
    });

    const store = makeStore({ isAuthenticated: false, user: null });

    render(
      <Provider store={store}>
        <MemoryRouter>
          <PracticeDashboard />
        </MemoryRouter>
      </Provider>,
    );

    expect(
      await screen.findByText(/No projects yet/i),
    ).toBeInTheDocument();
  });

  it("renders error banner and Retry button on API / 401 failure without crashing", async () => {
    localStorage.setItem("codex_token", "team-jwt");
    mockApiGet.mockRejectedValue({
      response: { status: 401, data: { message: "Unauthorized" } },
    });

    const store = makeStore({
      isAuthenticated: true,
      user: { username: "lead", teamName: "alpha" },
    });

    render(
      <Provider store={store}>
        <MemoryRouter>
          <PracticeDashboard />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText("Unauthorized")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });
});
