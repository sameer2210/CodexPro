import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockNavigate, mockDispatch, mockLogoutAcademy } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockDispatch: vi.fn(),
  mockLogoutAcademy: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock("../../../store/hooks", () => ({
  useAppDispatch: () => mockDispatch,
  useAppSelector: (sel) =>
    sel({
      auth: { isAuthenticated: false, user: null },
      notifications: { unreadCount: 0, items: [] },
      socket: { connected: false },
    }),
}));

vi.mock("../../../context/AuthContext", () => ({
  useAuth: () => ({
    logout: mockLogoutAcademy,
    isAuthenticated: true,
    user: { _id: "u1", firstName: "Sam" },
  }),
}));

vi.mock("../../../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: true, toggleTheme: vi.fn() }),
}));

import ArenaSidebar from "./ArenaSidebar";

describe("ArenaSidebar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders Main Dashboard first, Study Dashboard second, and Arena Home in Arena section", () => {
    render(
      <MemoryRouter initialEntries={["/arena"]}>
        <ArenaSidebar collapsed={false} />
      </MemoryRouter>,
    );

    const nav = screen.getByRole("navigation", { name: /arena navigation/i });
    const buttons = Array.from(nav.querySelectorAll("button"));
    const labels = buttons.map((b) => b.textContent?.trim());

    expect(labels[0]).toBe("Main Dashboard");
    expect(labels[1]).toBe("Study Dashboard");
    expect(labels[2]).toBe("Arena Home");
    expect(labels).not.toContain("Arena Dashboard");
    expect(labels).toContain("Contests");
    expect(labels).toContain("Problems");
    expect(labels).toContain("Discuss");
    expect(labels).toContain("DSA Practice");
  });

  it("navigates to /dashboard, /study, /arena, /contests, /arena/problems, /arena/discuss, and /arena/dsa", () => {
    render(
      <MemoryRouter initialEntries={["/arena"]}>
        <ArenaSidebar collapsed={false} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /^main dashboard$/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/dashboard");

    fireEvent.click(screen.getByRole("button", { name: /^study dashboard$/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/study");

    fireEvent.click(screen.getByRole("button", { name: /^arena home$/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/arena");

    fireEvent.click(screen.getByRole("button", { name: /^contests$/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/contests");

    fireEvent.click(screen.getByRole("button", { name: /^problems$/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/arena/problems");

    fireEvent.click(screen.getByRole("button", { name: /^discuss$/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/arena/discuss");

    fireEvent.click(screen.getByRole("button", { name: /^dsa practice$/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/arena/dsa");
  });
});
