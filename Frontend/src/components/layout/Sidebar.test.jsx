import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Sidebar from "./Sidebar";

const dispatch = vi.fn();
const navigate = vi.fn();
const logoutAcademy = vi.fn().mockResolvedValue(undefined);

vi.mock("../../store/hooks", () => ({
  useAppDispatch: () => dispatch,
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    logout: logoutAcademy,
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
    expect(screen.getByText("Study Dashboard")).toBeInTheDocument();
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

  it("logs out active academy_token session and navigates to public landing /", async () => {
    localStorage.setItem("academy_token", "ind-token");
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Sidebar isCollapsed={false} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /logout/i }));
    await waitFor(() => expect(logoutAcademy).toHaveBeenCalled());
    expect(dispatch).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith("/", { replace: true });
  });
});
