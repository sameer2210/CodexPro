import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Sidebar from "./Sidebar";

const dispatch = vi.fn();
const navigate = vi.fn();
const logoutAcademy = vi.fn().mockResolvedValue(undefined);
const toggleTheme = vi.fn();

let mockTeamAuth = false;
let mockTeamUser = null;
let mockAcademyAuth = false;
let mockAcademyUser = null;
let mockDarkMode = true;

vi.mock("../../store/hooks", () => ({
  useAppDispatch: () => dispatch,
  useAppSelector: (sel) =>
    sel({ auth: { isAuthenticated: mockTeamAuth, user: mockTeamUser } }),
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    logout: logoutAcademy,
    isAuthenticated: mockAcademyAuth,
    user: mockAcademyUser,
  }),
}));

vi.mock("../../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: mockDarkMode, toggleTheme }),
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
    mockTeamUser = null;
    mockAcademyAuth = false;
    mockAcademyUser = null;
  });

  it("removes requested nav items, renders grouped sections, and keeps 3 fixed bottom actions", () => {
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Sidebar isCollapsed={false} />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/upgrade pro/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/upgrade now/i)).not.toBeInTheDocument();

    // Grouped sections & retained items
    expect(screen.getByText("Main Workspace")).toBeInTheDocument();
    expect(screen.getByText("Learning")).toBeInTheDocument();
    expect(screen.getByText("Competition")).toBeInTheDocument();
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Study")).toBeInTheDocument();
    expect(screen.getByText("Arena")).toBeInTheDocument();

    // Removed sidebar navigation items
    for (const removed of [
      "Collab",
      "Meetings",
      "Chat",
      "Create Project",
      "Team",
      "Activity",
      "DSA",
      "Problems",
      "Profile",
      "Notifications",
      "Practice",
    ]) {
      expect(screen.queryByText(removed)).not.toBeInTheDocument();
    }

    // Admin tab hidden by default when unauthenticated
    expect(screen.queryByText("Admin")).not.toBeInTheDocument();

    // Scrollable middle nav
    const nav = screen.getByRole("navigation");
    expect(nav.className).toContain("flex-1");
    expect(nav.className).toContain("min-h-0");
    expect(nav.className).toContain("overflow-y-auto");

    // Anchored footer triggers (Profile & Notifications)
    const profileTrigger = screen.getByRole("button", {
      name: /open profile menu/i,
    });
    const notificationsTrigger = screen.getByRole("button", {
      name: /open notifications/i,
    });
    expect(profileTrigger).toBeInTheDocument();
    expect(notificationsTrigger).toBeInTheDocument();
    expect(profileTrigger).toHaveAttribute("aria-expanded", "false");
    expect(notificationsTrigger).toHaveAttribute("aria-expanded", "false");
  });

  it("manages mutually exclusive popovers, outside click, Escape dismissal, and route changes", async () => {
    localStorage.setItem("academy_token", "ind-token");
    mockAcademyAuth = true;
    mockAcademyUser = { firstName: "Sam", emailId: "sam@example.com", role: "user" };

    const { rerender } = render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Sidebar isCollapsed={false} />
      </MemoryRouter>,
    );

    const profileTrigger = screen.getByRole("button", { name: /open profile menu/i });
    const notificationsTrigger = screen.getByRole("button", { name: /open notifications/i });

    // Open Profile popover
    fireEvent.click(profileTrigger);
    expect(screen.getByRole("menu", { name: /profile menu/i })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: /notifications/i })).not.toBeInTheDocument();

    // Switch directly to Notifications popover
    fireEvent.click(notificationsTrigger);
    expect(screen.getByRole("dialog", { name: /notifications/i })).toBeInTheDocument();
    expect(screen.getByText("No notifications yet")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: /profile menu/i })).not.toBeInTheDocument(),
    );

    // Clicking active trigger closes it
    fireEvent.click(notificationsTrigger);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: /notifications/i })).not.toBeInTheDocument(),
    );

    // Reopen and dismiss via Escape
    fireEvent.click(profileTrigger);
    expect(screen.getByRole("menu", { name: /profile menu/i })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: /profile menu/i })).not.toBeInTheDocument(),
    );

    // Reopen and dismiss via outside click
    fireEvent.click(notificationsTrigger);
    expect(screen.getByRole("dialog", { name: /notifications/i })).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: /notifications/i })).not.toBeInTheDocument(),
    );

    // Route change closes open popover
    fireEvent.click(profileTrigger);
    expect(screen.getByRole("menu", { name: /profile menu/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: /settings/i }));
    expect(navigate).toHaveBeenCalledWith("/settings");
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: /profile menu/i })).not.toBeInTheDocument(),
    );

    // Theme submenu toggles theme without closing Profile popover
    fireEvent.click(profileTrigger);
    fireEvent.click(screen.getByRole("menuitem", { name: /theme/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /light/i }));
    expect(toggleTheme).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("menu", { name: /profile menu/i })).toBeInTheDocument();

    // Windows app Beta badge & Report a bug handoff
    expect(screen.getByText("Beta")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: /report a bug/i }));
    expect(navigate).toHaveBeenCalledWith("/help");
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: /profile menu/i })).not.toBeInTheDocument(),
    );

    rerender(
      <MemoryRouter initialEntries={["/study"]}>
        <Sidebar isCollapsed={false} />
      </MemoryRouter>,
    );
  });

  it("supports notification list read states, mark all as read, and View all handoff", async () => {
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Sidebar
          isCollapsed={false}
          initialNotifications={[
            {
              id: "n1",
              title: "Team Invite Accepted",
              description: "Alex joined alpha workspace.",
              read: false,
              route: "/dashboard",
            },
          ]}
        />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /open notifications/i }));
    expect(screen.getByText("Team Invite Accepted")).toBeInTheDocument();

    const markAllBtn = screen.getByRole("button", { name: /mark all as read/i });
    expect(markAllBtn).not.toBeDisabled();
    fireEvent.click(markAllBtn);
    expect(markAllBtn).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /view all/i }));
    expect(navigate).toHaveBeenCalledWith("/notifications");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: /notifications/i })).not.toBeInTheDocument(),
    );
  });

  it("shows Admin tab only for authenticated admins and hides it for regular members", () => {
    localStorage.setItem("codex_token", "team-token");
    mockTeamAuth = true;
    mockTeamUser = { username: "member1", teamName: "alpha", isAdmin: false };

    const { rerender } = render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Sidebar isCollapsed={false} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("link", { name: /admin/i })).not.toBeInTheDocument();

    mockTeamUser = { username: "lead1", teamName: "alpha", isAdmin: true };
    rerender(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Sidebar isCollapsed={false} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /admin/i })).toBeInTheDocument();

    // Switch to Academy regular user -> hidden
    localStorage.clear();
    localStorage.setItem("academy_token", "ind-token");
    mockTeamAuth = false;
    mockTeamUser = null;
    mockAcademyAuth = true;
    mockAcademyUser = { firstName: "Sam", role: "user" };
    rerender(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Sidebar isCollapsed={false} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("link", { name: /admin/i })).not.toBeInTheDocument();

    // Academy admin -> visible
    mockAcademyUser = { firstName: "Sam", role: "admin" };
    rerender(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Sidebar isCollapsed={false} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /admin/i })).toBeInTheDocument();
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

    fireEvent.click(screen.getByRole("button", { name: /open profile menu/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /log out/i }));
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

    fireEvent.click(screen.getByRole("button", { name: /open profile menu/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /log out/i }));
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

    fireEvent.click(screen.getByRole("button", { name: /open profile menu/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /log out/i }));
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

    fireEvent.click(screen.getByRole("button", { name: /open profile menu/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /log out/i }));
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

    fireEvent.click(screen.getByRole("button", { name: /open profile menu/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /log out/i }));
    await waitFor(() => expect(logoutAcademy).toHaveBeenCalledTimes(1));
    expect(dispatch).not.toHaveBeenCalled();
    expect(localStorage.getItem("codex_token")).toBe("team-token");
    expect(navigate).toHaveBeenCalledWith("/", { replace: true });
  });
});
