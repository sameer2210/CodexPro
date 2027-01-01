import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockGet, mockDispatch } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockDispatch: vi.fn(),
}));

vi.mock("../../utils/axiosClient", () => ({
  default: {
    get: (...args) => mockGet(...args),
    post: vi.fn(),
  },
}));

vi.mock("react-redux", () => ({
  useDispatch: () => mockDispatch,
  useSelector: (sel) =>
    sel({
      auth: { user: { _id: "u1", username: "alice" } },
      problem: { solvedProblems: [], loading: false, error: null },
    }),
}));

vi.mock("../../store/hooks", () => ({
  useAppSelector: (sel) =>
    sel({
      auth: { isAuthenticated: true, user: { _id: "u1", firstName: "Alice" } },
      notifications: { unreadCount: 0, items: [] },
      socket: { connected: true },
    }),
  useAppDispatch: () => mockDispatch,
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

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

import Problem from "./Problem";

describe("DSA Progress (/dsa-progress)", () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockDispatch.mockReset();
    mockDispatch.mockReturnValue({ unwrap: () => Promise.resolve([]) });
  });

  it("renders problems list and DSA Progress analytics without TypeError", async () => {
    mockGet.mockImplementation((url) => {
      if (url === "/problem/getAllProblems") {
        return Promise.resolve({
          data: [
            {
              _id: "p1",
              title: "Two Sum",
              difficulty: "easy",
              tags: ["Arrays"],
              description: "Find two numbers",
            },
            {
              _id: "p2",
              title: "Valid Parentheses",
              difficulty: "easy",
              tags: ["Stacks"],
              description: "Match brackets",
            },
          ],
        });
      }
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
                title: "Valid Parentheses",
                difficulty: "easy",
                tags: ["Stacks"],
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
                createdAt: new Date().toISOString(),
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { data: [] } });
    });

    render(
      <MemoryRouter>
        <Problem />
      </MemoryRouter>,
    );

    expect(await screen.findAllByText("Two Sum")).toHaveLength(2);
    expect(screen.getByText("DSA Progress")).toBeInTheDocument();
    expect(screen.getByText("Topic-wise Learning Analysis")).toBeInTheDocument();

    // Filter by search
    fireEvent.change(screen.getByLabelText(/search problems/i), {
      target: { value: "Valid" },
    });
    expect(screen.getByText("Valid Parentheses")).toBeInTheDocument();
  });

  it("renders safely on API failure without crashing", async () => {
    mockGet.mockRejectedValue(new Error("Network error"));

    render(
      <MemoryRouter>
        <Problem />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText(/error loading problems/i)).toBeInTheDocument(),
    );
  });
});
