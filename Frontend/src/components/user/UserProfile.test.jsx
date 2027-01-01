import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockGet, mockPut, mockNavigate } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPut: vi.fn(),
  mockNavigate: vi.fn(),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock("../../utils/axiosClient", () => ({
  default: {
    get: (...args) => mockGet(...args),
    put: (...args) => mockPut(...args),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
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

import UserProfile from "./UserProfile";

describe("UserProfile (/profile)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockImplementation((url) => {
      if (url === "/user/getProfile") {
        return Promise.resolve({
          data: {
            user: {
              _id: "u1",
              firstName: "Sam",
              lastName: "Khan",
              username: "sam_dev",
              bio: "Systems & DSA learner",
              skills: ["TypeScript", "Graphs"],
              emailId: "sam@codex.dev",
              role: "user",
              emailVerified: true,
              problemStats: { total: 4, easy: 2, medium: 2, hard: 0 },
              socialLinks: { github: "https://github.com/sam" },
              createdAt: "2026-01-01T00:00:00Z",
            },
          },
        });
      }
      if (url === "/user/streaks") {
        return Promise.resolve({ data: { currentStreak: 3, maxStreak: 7 } });
      }
      if (url === "/user/badges") {
        return Promise.resolve({ data: { badges: ["First Problem Solved"] } });
      }
      if (url === "/user/rank") {
        return Promise.resolve({ data: { rank: 5, totalUsers: 40 } });
      }
      if (url === "/user/submissions") {
        return Promise.resolve({
          data: {
            submissions: [
              {
                _id: "sub1",
                problemId: "p1",
                title: "Two Sum",
                difficulty: "easy",
                language: "javascript",
                status: "Accepted",
                createdAt: "2026-12-01T00:00:00Z",
              },
            ],
          },
        });
      }
      if (url === "/contest/user/history") {
        return Promise.resolve({ data: { contestHistory: [] } });
      }
      return Promise.resolve({ data: {} });
    });

    mockPut.mockResolvedValue({
      data: {
        user: {
          _id: "u1",
          firstName: "Sam",
          lastName: "Khan",
          username: "sam_dev",
          bio: "Updated bio",
          skills: ["TypeScript", "Graphs"],
        },
      },
    });
  });

  it("renders developer profile header, stats, skills, badges, and recent activity", async () => {
    render(
      <MemoryRouter>
        <UserProfile />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Sam Khan")).toBeInTheDocument();
    expect(screen.getByText("@sam_dev")).toBeInTheDocument();
    expect(screen.getByText("Systems & DSA learner")).toBeInTheDocument();
    expect(screen.getByText("TypeScript")).toBeInTheDocument();
    expect(screen.getByText("First Problem Solved")).toBeInTheDocument();
    expect(screen.getByText("Two Sum")).toBeInTheDocument();
    expect(screen.getByText("#5")).toBeInTheDocument();
  });

  it("allows editing profile and saving via /user/updateProfile", async () => {
    render(
      <MemoryRouter>
        <UserProfile />
      </MemoryRouter>,
    );

    await screen.findByText("Sam Khan");
    fireEvent.click(screen.getByRole("button", { name: /edit profile/i }));

    const bioInput = screen.getByLabelText(/developer bio/i);
    fireEvent.change(bioInput, { target: { value: "Updated bio" } });

    fireEvent.click(screen.getByRole("button", { name: /save profile/i }));

    await waitFor(() => {
      expect(mockPut).toHaveBeenCalledWith(
        "/user/updateProfile",
        expect.any(FormData),
        expect.objectContaining({
          headers: { "Content-Type": "multipart/form-data" },
        }),
      );
    });
  });
});
