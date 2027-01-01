import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../../store/hooks", () => ({
  useAppDispatch: () => vi.fn(),
  useAppSelector: (sel) =>
    sel({
      auth: { isAuthenticated: false, user: { _id: "u1", firstName: "Sam" }, token: null },
      problem: { solvedProblems: [], loading: false, error: null },
      notifications: { unreadCount: 0, items: [] },
      socket: { connected: false },
    }),
}));

vi.mock("react-redux", () => ({
  useDispatch: () => vi.fn(),
  useSelector: (sel) =>
    sel({
      auth: { isAuthenticated: false, user: { _id: "u1", firstName: "Sam" }, token: null },
      problem: { solvedProblems: [], loading: false, error: null },
      notifications: { unreadCount: 0, items: [] },
      socket: { connected: false },
    }),
}));

vi.mock("../../../context/AuthContext", () => ({
  useAuth: () => ({
    user: { _id: "u1", firstName: "Sam" },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}));

vi.mock("../../../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: true, toggleTheme: vi.fn() }),
}));

vi.mock("../../../hooks/useToast", () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock("../../../utils/socket", () => ({
  initializeSocket: () => null,
  getSocket: () => null,
}));

vi.mock("../../../utils/axiosClient", () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { discussions: [], problems: [] } }),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("../../../services/collabApi", () => ({
  default: {
    discoverUsers: vi.fn().mockResolvedValue({ users: [], pagination: { total: 0, hasMore: false } }),
  },
}));

vi.mock("../../../api/config", () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { problems: [], contestHistory: [] } }),
    post: vi.fn(),
  },
  getAcademyToken: () => "tok",
  getTeamToken: () => null,
}));

vi.mock("./ArenaSidebar", () => ({
  default: () => <nav data-testid="arena-sidebar" />,
}));

vi.mock("../../study/layout/StudySidebar", () => ({
  default: () => <nav data-testid="study-sidebar" />,
}));

vi.mock("../../layout/Sidebar", () => ({
  default: () => <nav data-testid="main-sidebar" />,
}));

vi.mock("../../layout/GlobalCommandSearch", () => ({
  default: () => <div data-testid="global-command-search" />,
}));

import DSAPracticePage from "../../../views/Study/DSAPracticePage";
import DiscussPage from "../../connections/DiscussPage";
import Problem from "../../academy/Problem";

describe("Persistent Arena vs Study vs Main Sidebar Navigation Context", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders ArenaSidebar (without StudySidebar) for DSAPracticePage in arena mode, and StudySidebar in study mode", () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={["/arena/dsa"]}>
        <DSAPracticePage layoutMode="arena" />
      </MemoryRouter>,
    );

    expect(screen.getAllByTestId("arena-sidebar")).toHaveLength(1);
    expect(screen.queryByTestId("study-sidebar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("main-sidebar")).not.toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter initialEntries={["/study/dsa"]}>
        <DSAPracticePage />
      </MemoryRouter>,
    );

    expect(screen.getAllByTestId("study-sidebar")).toHaveLength(1);
    expect(screen.queryByTestId("arena-sidebar")).not.toBeInTheDocument();
  });

  it("renders ArenaSidebar (without Main Sidebar) for DiscussPage in arena mode, and Main Sidebar in default mode", () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={["/arena/discuss"]}>
        <DiscussPage layoutMode="arena" />
      </MemoryRouter>,
    );

    expect(screen.getAllByTestId("arena-sidebar")).toHaveLength(1);
    expect(screen.queryByTestId("main-sidebar")).not.toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter initialEntries={["/discuss"]}>
        <DiscussPage />
      </MemoryRouter>,
    );

    expect(screen.getAllByTestId("main-sidebar")).toHaveLength(1);
    expect(screen.queryByTestId("arena-sidebar")).not.toBeInTheDocument();
  });

  it("renders ArenaSidebar (without Main Sidebar) for Problem in arena mode", () => {
    render(
      <MemoryRouter initialEntries={["/arena/problems"]}>
        <Problem layoutMode="arena" />
      </MemoryRouter>,
    );

    expect(screen.getAllByTestId("arena-sidebar")).toHaveLength(1);
    expect(screen.queryByTestId("main-sidebar")).not.toBeInTheDocument();
  });
});
