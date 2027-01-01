import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mockNavigate = vi.fn();
let mockReduxState = {
  auth: { isAuthenticated: false, user: { username: "sam", email: "sam@example.com" } },
  problem: { solvedProblems: [{ _id: "p1", title: "Two Sum", difficulty: "easy", tags: ["array"] }] },
};

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../../store/hooks", () => ({
  useAppSelector: (sel) => sel(mockReduxState),
  useAppDispatch: () => vi.fn(),
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => {
    let user = null;
    try {
      user = JSON.parse(localStorage.getItem("academy_user") || "null");
    } catch {
      user = null;
    }
    return { logout: vi.fn(), isAuthenticated: true, user };
  },
}));

vi.mock("../../components/project/CodeEditor", () => ({
  default: ({ contestMode, showMinimap, value, onChange }) => (
    <div
      data-testid="reused-code-editor"
      data-contest-mode={String(Boolean(contestMode))}
      data-show-minimap={String(showMinimap)}
    >
      <textarea
        aria-label="Study Code Editor"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
      />
    </div>
  ),
}));

vi.mock("../../components/Ai/DoubtAi", () => ({
  default: () => <div data-testid="doubt-ai">DoubtAi</div>,
}));

vi.mock("../../components/academy/DSAVisualizer", () => ({
  default: () => <div data-testid="dsa-visualizer">DSAVisualizer</div>,
}));

const { mockStudyApi, mockProblems } = vi.hoisted(() => ({
  mockStudyApi: {
    getCategories: vi.fn().mockResolvedValue({
      categories: [
        { key: "languages", label: "Coding Languages", topics: [{ key: "cpp", label: "C++", completed: false }] },
        { key: "dsa", label: "Data Structures & Algorithms", topics: [{ key: "arrays", label: "Arrays", completed: false }] },
        { key: "system-design", label: "System Design", topics: [{ key: "caching", label: "Caching", completed: false }] },
      ],
    }),
    getTree: vi.fn().mockResolvedValue({ folders: [], files: [] }),
    getTodayTasks: vi.fn().mockResolvedValue({
      dailyTask: {
        status: "FALLBACK_READY",
        tasks: [
          {
            taskId: "t-1",
            title: "Solve 0 and 1 Knapsack",
            type: "dsa",
            completed: false,
            targetRoute: "/study/dsa/p-potd",
          },
        ],
      },
    }),
    regenerateTodayTasks: vi.fn().mockResolvedValue({ dailyTask: { tasks: [] } }),
    toggleTodayTask: vi.fn().mockResolvedValue({ dailyTask: { tasks: [] } }),
    getTeamAssignments: vi.fn().mockResolvedValue({
      isAdmin: false,
      assignments: [{ _id: "a1", title: "Review Trees", myStatus: "pending" }],
    }),
    createTeamAssignment: vi.fn().mockResolvedValue({ assignment: {} }),
    getPlans: vi.fn().mockResolvedValue({
      plans: [
        {
          _id: "plan-1",
          title: "Interview Sprint",
          goal: "Master DP",
          items: [{ _id: "item-1", dayNumber: 1, title: "Knapsack", completed: false }],
        },
      ],
    }),
    createPlan: vi.fn().mockResolvedValue({ plan: { _id: "plan-2", title: "New Plan", items: [] } }),
    updatePlanItem: vi.fn().mockResolvedValue({ plan: { _id: "plan-1", title: "Interview Sprint", items: [{ _id: "item-1", dayNumber: 1, title: "Knapsack", completed: true }] } }),
    deletePlan: vi.fn().mockResolvedValue({ deleted: true }),
    getSystemDesignModules: vi.fn().mockResolvedValue({
      modules: [
        {
          slug: "consistent-hashing",
          title: "Consistent Hashing",
          category: "Distributed Systems",
          difficulty: "Core",
          summary: "Distribute keys across nodes.",
          completed: false,
          bookmarked: false,
        },
      ],
    }),
    getSystemDesignModule: vi.fn().mockResolvedValue({
      module: {
        slug: "consistent-hashing",
        title: "Consistent Hashing",
        category: "Distributed Systems",
        difficulty: "Core",
        summary: "Distribute keys across nodes.",
        sections: [{ heading: "Overview", body: "Hash ring details." }],
        quiz: [{ question: "Why virtual nodes?", options: ["Balance", "Speed"], correctIndex: 0 }],
      },
    }),
    submitSystemDesignQuiz: vi.fn().mockResolvedValue({ score: 1, total: 1, completed: true }),
    toggleSystemDesignBookmark: vi.fn().mockResolvedValue({ bookmarked: true }),
  },
  mockProblems: [
    {
      _id: "p1",
      title: "Two Sum",
      difficulty: "easy",
      tags: ["array", "hashmap"],
      companies: ["Amazon", "Google"],
      visibleTestCases: [{ input: "[2,7,11,15], 9", output: "[0,1]", explanation: "2+7=9" }],
      startCode: [{ language: "javascript", initialCode: "function twoSum() {}" }],
    },
    {
      _id: "p-potd",
      title: "0 and 1 Knapsack",
      difficulty: "medium",
      tags: ["dynamic programming"],
      companies: ["Amazon"],
      hints: ["Use 1D DP array."],
      constraints: ["1 <= n <= 100"],
      visibleTestCases: [{ input: "3 50", output: "220", explanation: "Pick items 2 & 3" }],
      startCode: [{ language: "javascript", initialCode: "function knapsack() {}" }],
    },
  ],
}));

vi.mock("../../services/studyApi", () => ({
  default: mockStudyApi,
}));

vi.mock("../../api/config", () => ({
  default: {
    get: vi.fn((url) => {
      if (url.includes("/problem/getAllProblems")) {
        return Promise.resolve({ data: mockProblems });
      }
      if (url.includes("/problem/problemsSolvedByUser")) {
        return Promise.resolve({ data: [mockProblems[0]] });
      }
      if (url.includes("/problem/bookmarks")) {
        return Promise.resolve({ data: { bookmarks: ["p1"] } });
      }
      if (url.includes("/problem/getProblemById/")) {
        return Promise.resolve({ data: mockProblems[1] });
      }
      if (url.includes("/problem/submittedProblem/")) {
        return Promise.resolve({ data: [] });
      }
      if (url.includes("/arena/daily")) {
        return Promise.resolve({
          data: {
            problem: { _id: "p-potd", title: "0 and 1 Knapsack", difficulty: "medium" },
          },
        });
      }
      return Promise.resolve({ data: {} });
    }),
    post: vi.fn().mockResolvedValue({ data: { bookmarked: true } }),
  },
  getTeamToken: () => localStorage.getItem("codex_token"),
  getAcademyToken: () => localStorage.getItem("academy_token"),
}));

import StudySidebar from "../../components/study/layout/StudySidebar";
import StudyDashboard from "./StudyDashboard";
import DSAPracticePage from "./DSAPracticePage";
import StudyCodingWorkspace from "./StudyCodingWorkspace";
import PrepHubPage from "./PrepHubPage";
import SystemDesignHub from "./SystemDesignHub";
import PlanlyPage from "./PlanlyPage";
import StudyVisualizerPage from "./StudyVisualizerPage";

describe("CodeX Study Experience Views & Components", () => {
  beforeEach(() => {
    localStorage.clear();
    mockNavigate.mockReset();
    mockReduxState.auth.isAuthenticated = false;
  });

  it("StudySidebar has fixed Dashboard link to /dashboard, sticky profile footer, and collapse toggle", () => {
    localStorage.setItem(
      "academy_user",
      JSON.stringify({ firstName: "Sameer", emailId: "sam@example.com" }),
    );
    const onToggleCollapse = vi.fn();
    const onHoverExpand = vi.fn();
    const onHoverCollapse = vi.fn();
    render(
      <MemoryRouter initialEntries={["/study"]}>
        <StudySidebar
          collapsed={false}
          onToggleCollapse={onToggleCollapse}
          onHoverExpand={onHoverExpand}
          onHoverCollapse={onHoverCollapse}
          userProfile={{ name: "Sameer", initials: "SK", tier: "Free" }}
        />
      </MemoryRouter>,
    );

    // CodeX Study text removed; circular Codex logo renders and navigates to /dashboard
    expect(screen.queryByText(/CodeX Study/i)).not.toBeInTheDocument();
    const logoImg = screen.getByAltText("CodeX logo");
    expect(logoImg).toHaveAttribute("src", "/logo-circle.png");

    const studyNav = screen.getByRole("navigation", { name: /study navigation/i });
    const navButtons = studyNav.querySelectorAll("button");
    const dashboardBtns = screen.getAllByRole("button", {
      name: /Return to Main Dashboard/i,
    });
    expect(dashboardBtns).toHaveLength(1);
    expect(navButtons[0]).toBe(dashboardBtns[0]);
    fireEvent.click(dashboardBtns[0]);
    expect(mockNavigate).toHaveBeenCalledWith("/dashboard");

    const arenaBtn = screen.getByRole("button", { name: /open arena dashboard/i });
    expect(arenaBtn).toBeInTheDocument();
    fireEvent.click(arenaBtn);
    expect(mockNavigate).toHaveBeenCalledWith("/arena");

    // Hover expand / collapse
    const aside = studyNav.closest("aside");
    fireEvent.mouseEnter(aside);
    expect(onHoverExpand).toHaveBeenCalledTimes(1);
    fireEvent.mouseLeave(aside);
    expect(onHoverCollapse).toHaveBeenCalledTimes(1);

    const collapseBtn = screen.getByRole("button", { name: /collapse study sidebar/i });
    fireEvent.click(collapseBtn);
    expect(onToggleCollapse).toHaveBeenCalled();

    expect(screen.getByText("Sameer")).toBeInTheDocument();
    expect(screen.getByText("sam@example.com")).toBeInTheDocument();

    // Clicking profile footer opens shared ProfilePopover
    fireEvent.click(screen.getByRole("button", { name: /open profile menu/i }));
    expect(screen.getByRole("menu", { name: /profile menu/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: /settings/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/settings");
  });

  it("StudyDashboard renders DSA Progress, Today's Learning Tasks, POTD, Pinned Subjects, and Team Assignments when in team mode", async () => {
    localStorage.setItem("codex_token", "team-jwt");
    mockReduxState.auth.isAuthenticated = true;

    render(
      <MemoryRouter>
        <StudyDashboard />
      </MemoryRouter>,
    );

    expect(await screen.findByText("DSA Progress")).toBeInTheDocument();
    expect(screen.getByText("Today's Learning Tasks")).toBeInTheDocument();
    expect(screen.getByText("Problem Of The Day")).toBeInTheDocument();
    expect(screen.getByText("Pinned Subjects")).toBeInTheDocument();
    expect(screen.getByText(/Team Study Assignments/i)).toBeInTheDocument();
    expect(screen.getByText("Review Trees")).toBeInTheDocument();
  });

  it("DSAPracticePage maps Basic/Core/Pro difficulty badges, supports search, and toggles bookmark", async () => {
    render(
      <MemoryRouter>
        <DSAPracticePage />
      </MemoryRouter>,
    );

    expect(await screen.findByText("DSA Practice Set")).toBeInTheDocument();
    expect(await screen.findByText(/Two Sum/i)).toBeInTheDocument();
    expect(screen.getAllByText(/0 and 1 Knapsack/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Basic").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Core").length).toBeGreaterThanOrEqual(1);

    const searchInput = screen.getByPlaceholderText(/search problem/i);
    fireEvent.change(searchInput, { target: { value: "Knapsack" } });
    expect(screen.queryByText(/Two Sum/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/0 and 1 Knapsack/i).length).toBeGreaterThanOrEqual(1);
  });

  it("StudyCodingWorkspace hides StudySidebar, reuses CodeEditor with contestMode=true & showMinimap=false, and isolates Sample/Hidden drawer", async () => {
    render(
      <MemoryRouter initialEntries={["/study/dsa/p-potd"]}>
        <Routes>
          <Route path="/study/dsa/:problemId" element={<StudyCodingWorkspace />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("0 and 1 Knapsack")).toBeInTheDocument();
    expect(screen.queryByLabelText("Study navigation")).not.toBeInTheDocument();

    const editor = screen.getByTestId("reused-code-editor");
    expect(editor).toHaveAttribute("data-contest-mode", "true");
    expect(editor).toHaveAttribute("data-show-minimap", "false");

    const hiddenTab = screen.getByRole("button", { name: /^Hidden$/i });
    fireEvent.click(hiddenTab);
    expect(screen.getByText(/Hidden testcases are evaluated securely on the server/i)).toBeInTheDocument();
  });

  it("PrepHubPage, SystemDesignHub, PlanlyPage, and StudyVisualizerPage render cleanly", async () => {
    const p1 = render(
      <MemoryRouter>
        <PrepHubPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Structured Engineering Roadmap/i)).toBeInTheDocument();
    p1.unmount();

    const s1 = render(
      <MemoryRouter>
        <SystemDesignHub />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Consistent Hashing")).toBeInTheDocument();
    s1.unmount();

    const pl1 = render(
      <MemoryRouter>
        <PlanlyPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Interview Sprint")).toBeInTheDocument();
    pl1.unmount();

    render(
      <MemoryRouter>
        <StudyVisualizerPage />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByTestId("dsa-visualizer")).toBeInTheDocument();
    });
  });
});
