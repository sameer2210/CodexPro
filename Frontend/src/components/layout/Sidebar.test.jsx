import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Sidebar from "./Sidebar";

const dispatch = vi.fn();
const navigate = vi.fn();
const logoutAcademy = vi.fn().mockResolvedValue(undefined);

let mockTeamAuth = false;
let mockAcademyAuth = false;

vi.mock("../../store/hooks", () => ({
  useAppDispatch: () => dispatch,
  useAppSelector: (sel) => sel({ auth: { isAuthenticated: mockTeamAuth } }),
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    logout: logoutAcademy,
    isAuthenticated: mockAcademyAuth,
  }),
}));

vi.mock("../../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: true }),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => navigate,
  };
});

describe("Sidebar Layout, Navigation & Actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockTeamAuth = false;
    mockAcademyAuth = false;
  });

  it("does not render Upgrade Pro CTA, renders grouped sections, and keeps 3 fixed bottom actions", () => {
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Sidebar isCollapsed={false} />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/upgrade pro/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/upgrade now/i)).not.toBeInTheDocument();

    // Grouped sections
    expect(screen.getByText("Main Workspace")).toBeInTheDocument();
    expect(screen.getByText("Learning")).toBeInTheDocument();
    expect(screen.getByText("Competition")).toBeInTheDocument();
    expect(screen.getByText("Study")).toBeInTheDocument();
    expect(screen.getByText("Collab")).toBeInTheDocument();
    expect(screen.queryByText("Practice")).not.toBeInTheDocument();
    expect(screen.getByText("Arena")).toBeInTheDocument();

    // Scrollable middle nav
    const nav = screen.getByRole("navigation");
    expect(nav.className).toContain("flex-1");
    expect(nav.className).toContain("min-h-0");
    expect(nav.className).toContain("overflow-y-auto");

    // 3 fixed bottom actions
    const settingsLink = screen.getByRole("link", { name: /settings/i });
    const helpLink = screen.getByRole("link", { name: /help/i });
    const logoutBtn = screen.getByRole("button", { name: /logout/i });
    expect(settingsLink).toBeInTheDocument();
    expect(helpLink).toBeInTheDocument();
    expect(logoutBtn).toBeInTheDocument();
    expect(logoutBtn.parentElement?.className).toContain("shrink-0");
  });

  it("logs out active academy_token session only and navigates to / with replace", async () => {
    localStorage.setItem("academy_token", "ind-token");
    localStorage.setItem("unrelated_pref", "keep-me");
    mockAcademyAuth = true;
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Sidebar isCollapsed={false} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /logout/i }));
    await waitFor(() => expect(logoutAcademy).toHaveBeenCalledTimes(1));
    expect(dispatch).not.toHaveBeenCalled();
    expect(localStorage.getItem("unrelated_pref")).toBe("keep-me");
    expect(navigate).toHaveBeenCalledWith("/", { replace: true });
  });

  it("logs out active codex_token session only and navigates to / with replace", async () => {
    localStorage.setItem("codex_token", "team-token");
    mockTeamAuth = true;
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Sidebar isCollapsed={false} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /logout/i }));
    await waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1));
    expect(logoutAcademy).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith("/", { replace: true });
  });

  it("when both tokens exist, Team-owned route logs out Team only and preserves academy_token", async () => {
    localStorage.setItem("codex_token", "team-token");
    localStorage.setItem("academy_token", "ind-token");
    mockTeamAuth = true;
    mockAcademyAuth = true;

    render(
      <MemoryRouter initialEntries={["/projects"]}>
        <Sidebar isCollapsed={false} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /logout/i }));
    await waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1));
    expect(logoutAcademy).not.toHaveBeenCalled();
    expect(localStorage.getItem("academy_token")).toBe("ind-token");
    expect(navigate).toHaveBeenCalledWith("/", { replace: true });
  });

  it("when both tokens exist, Academy-owned route logs out Academy only and preserves codex_token", async () => {
    localStorage.setItem("codex_token", "team-token");
    localStorage.setItem("academy_token", "ind-token");
    mockTeamAuth = true;
    mockAcademyAuth = true;

    render(
      <MemoryRouter initialEntries={["/study"]}>
        <Sidebar isCollapsed={false} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /logout/i }));
    await waitFor(() => expect(logoutAcademy).toHaveBeenCalledTimes(1));
    expect(dispatch).not.toHaveBeenCalled();
    expect(localStorage.getItem("codex_token")).toBe("team-token");
    expect(navigate).toHaveBeenCalledWith("/", { replace: true });
  });

  it("when both tokens exist on shared /dashboard, respects explicit active auth context", async () => {
    localStorage.setItem("codex_token", "team-token");
    localStorage.setItem("academy_token", "ind-token");
    localStorage.setItem("codex_active_auth_context", "academy");
    mockTeamAuth = true;
    mockAcademyAuth = true;

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Sidebar isCollapsed={false} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /logout/i }));
    await waitFor(() => expect(logoutAcademy).toHaveBeenCalledTimes(1));
    expect(dispatch).not.toHaveBeenCalled();
    expect(localStorage.getItem("codex_token")).toBe("team-token");
    expect(navigate).toHaveBeenCalledWith("/", { replace: true });
  });
});
