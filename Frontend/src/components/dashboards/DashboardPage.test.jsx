import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockFns = {
  fetchUserProfile: vi.fn(),
  fetchProblemsSolved: vi.fn(),
  fetchAllProblems: vi.fn(),
  fetchUserStreaks: vi.fn(),
  fetchUserBadges: vi.fn(),
  fetchUserRank: vi.fn(),
  fetchAllUserSubmissions: vi.fn(),
  fetchHeatmapData: vi.fn(),
};

vi.mock("../../utils/apis/dashboardApi", () => ({
  fetchUserProfile: (...a) => mockFns.fetchUserProfile(...a),
  fetchProblemsSolved: (...a) => mockFns.fetchProblemsSolved(...a),
  fetchAllProblems: (...a) => mockFns.fetchAllProblems(...a),
  fetchUserStreaks: (...a) => mockFns.fetchUserStreaks(...a),
  fetchUserBadges: (...a) => mockFns.fetchUserBadges(...a),
  fetchUserRank: (...a) => mockFns.fetchUserRank(...a),
  fetchAllUserSubmissions: (...a) => mockFns.fetchAllUserSubmissions(...a),
  fetchHeatmapData: (...a) => mockFns.fetchHeatmapData(...a),
}));

vi.mock("../layout/Navbar", () => ({ default: () => <nav /> }));
vi.mock("../common/SidebarProfileCard", () => ({
  default: () => <div data-testid="sidebar-profile" />,
}));
vi.mock("../project/StatsOverview", () => ({
  default: () => <div data-testid="stats-overview" />,
}));
vi.mock("../common/HeatmapCalendar", () => ({
  default: () => <div data-testid="heatmap-calendar" />,
}));
vi.mock("../project/SubmissionsTabs", () => ({
  default: () => <div data-testid="submissions-tabs" />,
}));
vi.mock("../contest/ProblemCard", () => ({
  default: () => <div data-testid="problem-card" />,
}));
vi.mock("../ui/LoadingSpinner", () => ({
  default: () => <div data-testid="loading-spinner" />,
}));
vi.mock("../../utils/socket", () => ({ getSocket: () => null }));
vi.mock("react-redux", () => ({
  useSelector: (sel) => sel({ auth: { user: { username: "teamuser" } } }),
  useDispatch: () => vi.fn(),
}));

import DashboardPage from "./DashboardPage";

describe("DashboardPage (/stats)", () => {
  beforeEach(() => {
    localStorage.clear();
    Object.values(mockFns).forEach((fn) => fn.mockReset());
  });

  it("shows Academy Account Required when academy_token is missing without firing API calls", async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/academy account required/i),
    ).toBeInTheDocument();
    expect(mockFns.fetchUserProfile).not.toHaveBeenCalled();
  });

  it("renders all stats widgets when all 8 APIs succeed", async () => {
    localStorage.setItem("academy_token", "valid-academy-jwt");
    mockFns.fetchUserProfile.mockResolvedValue({ firstName: "Alice" });
    mockFns.fetchProblemsSolved.mockResolvedValue([]);
    mockFns.fetchAllProblems.mockResolvedValue([]);
    mockFns.fetchUserStreaks.mockResolvedValue({ currentStreak: 2, maxStreak: 5 });
    mockFns.fetchUserBadges.mockResolvedValue({ badges: [] });
    mockFns.fetchUserRank.mockResolvedValue({ rank: 1, totalUsers: 10 });
    mockFns.fetchAllUserSubmissions.mockResolvedValue([]);
    mockFns.fetchHeatmapData.mockResolvedValue({ submissions: [] });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByTestId("stats-overview")).toBeInTheDocument();
    expect(screen.getByTestId("heatmap-calendar")).toBeInTheDocument();
    expect(screen.getByTestId("submissions-tabs")).toBeInTheDocument();
    expect(screen.queryByText(/some widgets could not load/i)).not.toBeInTheDocument();
  });

  it("renders partial failure banner with working widgets when some APIs fail", async () => {
    localStorage.setItem("academy_token", "valid-academy-jwt");
    mockFns.fetchUserProfile.mockResolvedValue({ firstName: "Alice" });
    mockFns.fetchProblemsSolved.mockResolvedValue([]);
    mockFns.fetchAllProblems.mockResolvedValue([]);
    mockFns.fetchUserStreaks.mockRejectedValue(new Error("Streaks unavailable"));
    mockFns.fetchUserBadges.mockResolvedValue({ badges: [] });
    mockFns.fetchUserRank.mockResolvedValue({ rank: 1 });
    mockFns.fetchAllUserSubmissions.mockResolvedValue([]);
    mockFns.fetchHeatmapData.mockResolvedValue({ submissions: [] });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/some widgets could not load/i),
    ).toBeInTheDocument();
    expect(screen.getByTestId("stats-overview")).toBeInTheDocument();
  });

  it("renders full failure error display and retries on Try Again click", async () => {
    localStorage.setItem("academy_token", "valid-academy-jwt");
    Object.values(mockFns).forEach((fn) =>
      fn.mockRejectedValue(new Error("503 Service Unavailable")),
    );

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/oops! something went wrong/i),
    ).toBeInTheDocument();

    // Now make retry succeed
    mockFns.fetchUserProfile.mockResolvedValue({ firstName: "Alice" });
    mockFns.fetchProblemsSolved.mockResolvedValue([]);
    mockFns.fetchAllProblems.mockResolvedValue([]);
    mockFns.fetchUserStreaks.mockResolvedValue({ currentStreak: 1, maxStreak: 1 });
    mockFns.fetchUserBadges.mockResolvedValue({ badges: [] });
    mockFns.fetchUserRank.mockResolvedValue({ rank: 1 });
    mockFns.fetchAllUserSubmissions.mockResolvedValue([]);
    mockFns.fetchHeatmapData.mockResolvedValue({ submissions: [] });

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    await waitFor(() =>
      expect(screen.getByTestId("stats-overview")).toBeInTheDocument(),
    );
  });
});
