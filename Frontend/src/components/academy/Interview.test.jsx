import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockGet, mockNavigate } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockNavigate: vi.fn(),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock("../../utils/axiosClient", () => ({
  default: {
    get: (...args) => mockGet(...args),
    post: vi.fn(),
  },
}));

vi.mock("../../utils/Ai/speakText", () => ({
  speakText: vi.fn(),
  stopSpeaking: vi.fn(),
}));

vi.mock("../../store/hooks", () => ({
  useAppSelector: (sel) =>
    sel({
      auth: { isAuthenticated: true, user: { _id: "u1", firstName: "Sam" } },
      notifications: { unreadCount: 0, items: [] },
      socket: { connected: true },
    }),
  useAppDispatch: () => vi.fn(),
}));

vi.mock("../../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: true, toggleTheme: vi.fn() }),
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({ user: { _id: "u1" }, isAuthenticated: true, logout: vi.fn() }),
}));

vi.mock("../layout/Sidebar", () => ({
  default: () => <div data-testid="sidebar" />,
}));

vi.mock("../layout/GlobalCommandSearch", () => ({
  default: () => <div data-testid="global-command-search" />,
}));

import Interview from "./Interview";

describe("Interview (/interview)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockImplementation((url) => {
      if (url === "/problem/profile/allProblems") {
        return Promise.resolve({
          data: {
            problems: [
              {
                _id: "p1",
                title: "Two Sum",
                difficulty: "easy",
                tags: ["Arrays"],
                isSolved: true,
                isAttempting: false,
              },
              {
                _id: "p2",
                title: "Binary Search",
                difficulty: "easy",
                tags: ["Binary Search"],
                isSolved: false,
                isAttempting: false,
              },
            ],
          },
        });
      }
      if (url === "/user/submissions") {
        return Promise.resolve({
          data: {
            submissions: [
              {
                _id: "s1",
                problemId: "p1",
                title: "Two Sum",
                difficulty: "easy",
                status: "Accepted",
                createdAt: "2026-12-01T00:00:00Z",
              },
            ],
          },
        });
      }
      if (url === "/user/streaks") {
        return Promise.resolve({ data: { currentStreak: 2, maxStreak: 4 } });
      }
      return Promise.resolve({ data: {} });
    });
  });

  it("renders interview preparation overview, topic progress, and recommended problems", async () => {
    render(
      <MemoryRouter>
        <Interview />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Interview Workspace")).toBeInTheDocument();
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.getAllByText("Binary Search").length).toBeGreaterThanOrEqual(
      1,
    );
  });

  it("switches to AI Mock Interview and DSA Readiness tabs", async () => {
    render(
      <MemoryRouter>
        <Interview />
      </MemoryRouter>,
    );

    await screen.findByText("Interview Workspace");

    fireEvent.click(screen.getByRole("tab", { name: /ai mock interview/i }));
    expect(
      screen.getByText(/resume-based ai mock interview/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /dsa readiness/i }));
    expect(
      screen.getByText(/difficulty readiness breakdown/i),
    ).toBeInTheDocument();
  });
});
