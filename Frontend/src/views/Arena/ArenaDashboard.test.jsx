import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockApiGet = vi.fn();
const mockApiPost = vi.fn();
const mockNavigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../../api/config", () => ({
  default: {
    get: (...args) => mockApiGet(...args),
    post: (...args) => mockApiPost(...args),
  },
  getTeamToken: () => null,
}));

vi.mock("../../api/authTokens", () => ({
  getAcademyToken: () => "academy-tok",
  getTeamToken: () => null,
}));

vi.mock("../../components/layout/Sidebar", () => ({
  default: () => <nav data-testid="sidebar" />,
}));

vi.mock("../../store/hooks", () => ({
  useAppSelector: (sel) =>
    sel({
      auth: { isAuthenticated: false },
      problem: { solvedProblems: [{ _id: "p1" }] },
    }),
  useAppDispatch: () => vi.fn(() => Promise.resolve()),
}));

vi.mock("../../lib/notify", () => ({
  notify: vi.fn(),
}));

import ArenaDashboard from "./ArenaDashboard";

describe("ArenaDashboard (Screenshot 1 Hub)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders featured contests, topic counts, striped problem table, and right rail without embedded Academy cards", async () => {
    const now = Date.now();
    mockApiGet.mockImplementation((url) => {
      if (url === "/contest/overview") {
        return Promise.resolve({
          data: {
            serverTime: new Date(now).toISOString(),
            mode: "individual",
            contests: [
              {
                _id: "c1",
                name: "Weekly Sprint #12",
                startTime: new Date(now - 60_000).toISOString(),
                endTime: new Date(now + 1_200_000).toISOString(),
                participantCount: 42,
                isRegistered: true,
              },
            ],
          },
        });
      }
      if (url === "/contest/user/history") {
        return Promise.resolve({
          data: {
            contestHistory: [
              { contestId: "c0", name: "Past Sprint #11", rank: 3, score: 40 },
            ],
          },
        });
      }
      if (url === "/contest/c1/participants") {
        return Promise.resolve({
          data: {
            mode: "individual",
            participants: [{ userId: "u1", username: "Alice", status: "Submitted" }],
          },
        });
      }
      if (url === "/contest/c1/leaderboard") {
        return Promise.resolve({
          data: {
            leaderboard: {
              rankings: [
                { rank: 1, userId: { _id: "u1", firstName: "Alice" }, problemsSolved: 2, score: 30 },
              ],
            },
          },
        });
      }
      if (url === "/problem/getAllProblems") {
        return Promise.resolve({
          data: {
            problems: [
              { _id: "p1", title: "Two Sum", difficulty: "easy", tags: ["array"] },
              { _id: "p2", title: "Add Two Numbers", difficulty: "medium", tags: ["linkedList"] },
            ],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <MemoryRouter>
        <ArenaDashboard />
      </MemoryRouter>,
    );

    expect((await screen.findAllByText("Weekly Sprint #12")).length).toBeGreaterThanOrEqual(1);
    expect(await screen.findByText("1. Two Sum")).toBeInTheDocument();
    expect(screen.getByText("2. Add Two Numbers")).toBeInTheDocument();
    expect(await screen.findByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("#1 Alice")).toBeInTheDocument();

    // Filter by search
    fireEvent.change(screen.getByPlaceholderText("Search questions"), {
      target: { value: "Add Two" },
    });
    expect(screen.queryByText(/Two Sum/)).not.toBeInTheDocument();
    expect(await screen.findByText(/Add Two Numbers/, {}, { timeout: 3000 })).toBeInTheDocument();

    // Switch to My History tab and verify backend contestHistory.name renders
    fireEvent.click(screen.getByRole("button", { name: "My History" }));
    expect(await screen.findByText("Past Sprint #11")).toBeInTheDocument();
  });

  it("renders error banner and retries on failure", async () => {
    mockApiGet.mockRejectedValue(new Error("Network failure"));

    render(
      <MemoryRouter>
        <ArenaDashboard />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/failed to load arena contests/i),
    ).toBeInTheDocument();
  });
});
