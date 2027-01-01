import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockNavigate = vi.fn();
const mockDispatch = vi.fn();

let mockReduxState = {
  auth: { isAuthenticated: false, user: null },
  problem: { solvedProblems: [] },
  projects: {
    stats: { totalProjects: 1, endedProjects: 0, pendingProjects: 1 },
    projects: [{ _id: "p1", name: "Demo Project", createdAt: "2026-12-17T00:00:00Z" }],
    teamMembers: [],
    isLoading: false,
    error: null,
  },
  socket: { connected: false },
};

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../store/hooks", () => ({
  useAppSelector: (sel) => sel(mockReduxState),
  useAppDispatch: () => mockDispatch,
}));

vi.mock("../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: true, toggleTheme: vi.fn() }),
}));

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ logout: vi.fn(), isAuthenticated: true }),
}));

vi.mock("../components/layout/Sidebar", () => ({
  default: () => <div data-testid="sidebar" />,
}));

vi.mock("../components/user/ActiveMember", () => ({
  default: () => <div data-testid="active-member" />,
}));

vi.mock("../components/project/TeamInvitationsModal", () => ({
  default: () => null,
}));

vi.mock("@monaco-editor/react", () => ({
  default: ({ value, onChange }) => (
    <textarea
      aria-label="Code Editor"
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
    />
  ),
}));

vi.mock("../services/collabApi", () => ({
  default: {
    listRooms: vi.fn().mockResolvedValue({
      rooms: [{ _id: "r1", name: "System Pairing", status: "active", language: "javascript", participants: [] }],
      actor: { actorType: "individual", isAdmin: false },
    }),
    listPendingInvitations: vi.fn().mockResolvedValue({ invitations: [] }),
    listFriends: vi.fn().mockResolvedValue({ accepted: [], incomingPending: [] }),
  },
}));

vi.mock("../services/studyApi", () => ({
  default: {
    getCategories: vi.fn().mockResolvedValue({
      categories: [
        {
          key: "languages",
          label: "Coding Languages",
          topics: [{ key: "javascript", label: "JavaScript", completed: false }],
        },
        {
          key: "dsa",
          label: "Data Structures & Algorithms",
          topics: [{ key: "arrays", label: "Arrays", completed: false }],
        },
        {
          key: "system-design",
          label: "System Design",
          topics: [{ key: "caching", label: "Caching", completed: false }],
        },
      ],
    }),
    getTree: vi.fn().mockResolvedValue({ folders: [], files: [] }),
    getRecommendations: vi.fn().mockResolvedValue({
      recommendation: { summary: "Start with Arrays", roadmap: [] },
    }),
    getTeamAssignments: vi.fn().mockResolvedValue({
      isAdmin: false,
      assignments: [],
    }),
    getTodayTasks: vi.fn().mockResolvedValue({
      dailyTask: {
        tasks: [
          {
            taskId: "t1",
            title: "Solve 0 and 1 Knapsack",
            type: "dsa",
            completed: false,
            targetRoute: "/study/dsa/p-potd",
          },
        ],
        source: "fallback",
      },
    }),
  },
}));

vi.mock("../api/config", () => ({
  default: {
    get: vi.fn().mockResolvedValue({
      data: {
        serverTime: "2026-12-17T10:00:00.000Z",
        contests: [
          {
            _id: "c1",
            name: "CodeX Weekly",
            description: "Weekly contest",
            startTime: "2026-12-17T09:00:00.000Z",
            endTime: "2026-12-17T12:00:00.000Z",
            status: "live",
            participantCount: 5,
            isRegistered: false,
          },
        ],
        participants: [],
        leaderboard: { rankings: [] },
      },
    }),
    post: vi.fn().mockResolvedValue({ data: { success: true } }),
  },
  getTeamToken: () => localStorage.getItem("codex_token"),
  getAcademyToken: () => localStorage.getItem("academy_token"),
}));

vi.mock("../components/academy/Problem", () => ({
  default: ({ embedded }) => (
    <div data-testid="shared-problems-ui" data-embedded={String(Boolean(embedded))}>
      Shared Problems Component
    </div>
  ),
}));

import MainDashboard from "./MainDashboard";
import StudyDashboard from "./Study/StudyDashboard";
import ArenaDashboard from "./Arena/ArenaDashboard";

describe("Three Dashboard Architecture Views", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: true,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  it("MainDashboard renders redesigned workspace sections (Collab Rooms, Recent Projects, Friends/Team, Shortcuts)", async () => {
    localStorage.setItem("academy_token", "ind-jwt-token");
    render(
      <MemoryRouter>
        <MainDashboard />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Collab Rooms")).toBeInTheDocument();
    expect(screen.getByText("Recent Projects")).toBeInTheDocument();
    expect(screen.getByText("Friends & Connections")).toBeInTheDocument();
    expect(screen.getByText("Pending Invitations")).toBeInTheDocument();

    // Main Dashboard top-right Notification & Theme icons are removed
    expect(screen.queryByRole("button", { name: /^Notifications$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Switch to (light|dark) mode/i })).not.toBeInTheDocument();

    // Study and Arena are in their own dedicated 2-column section without Meetings
    const studyArenaSection = screen.getByRole("region", {
      name: /Study and Arena Workspaces/i,
    });
    expect(within(studyArenaSection).getByText("Study Dashboard")).toBeInTheDocument();
    expect(within(studyArenaSection).getByText("Arena Dashboard")).toBeInTheDocument();
    expect(within(studyArenaSection).queryByText("Meetings")).not.toBeInTheDocument();

    // Meetings, Interview, and Chat with Friends are in their own secondary section
    const secondarySection = screen.getByRole("region", {
      name: /Collaboration and Practice/i,
    });
    expect(within(secondarySection).getByText("Meetings")).toBeInTheDocument();
    expect(within(secondarySection).getByText("Interview")).toBeInTheDocument();
    expect(within(secondarySection).getByText("Chat with Friends")).toBeInTheDocument();
    expect(within(secondarySection).queryByText("Study Dashboard")).not.toBeInTheDocument();
    expect(within(secondarySection).queryByText("Arena Dashboard")).not.toBeInTheDocument();

    expect(screen.queryByText("Practice Dashboard")).not.toBeInTheDocument();
    expect(screen.queryByText("Projects · IDE")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Open Practice/i })).not.toBeInTheDocument();

    fireEvent.click(within(secondarySection).getByRole("button", { name: /Open Meetings/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/meeting");
    fireEvent.click(within(secondarySection).getByRole("button", { name: /Start Interview/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/interview");
    fireEvent.click(within(secondarySection).getByRole("button", { name: /Open Chat/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/chat");
    fireEvent.click(within(studyArenaSection).getByRole("button", { name: /Open Study/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/study");
    fireEvent.click(within(studyArenaSection).getByRole("button", { name: /Enter Arena/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/arena");
  });

  it("StudyDashboard renders Pinned Subjects, DSA Progress, Today's Learning Tasks, and Problem Of The Day", async () => {
    render(
      <MemoryRouter>
        <StudyDashboard />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Pinned Subjects")).toBeInTheDocument();
    expect(screen.getByText("DSA Practice Set")).toBeInTheDocument();
    expect(screen.getAllByText("System Design").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("DSA Progress")).toBeInTheDocument();
    expect(screen.getByText("Today's Learning Tasks")).toBeInTheDocument();
    expect(screen.getByText("Problem Of The Day")).toBeInTheDocument();
  });

  it("ArenaDashboard renders Contest Overview and reuses shared Problems UI", async () => {
    render(
      <MemoryRouter>
        <ArenaDashboard />
      </MemoryRouter>,
    );

    expect((await screen.findAllByText("CodeX Weekly")).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByLabelText("Problem Discovery")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search questions")).toBeInTheDocument();
  });
});
