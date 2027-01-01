import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockNavigate = vi.fn();
const mockGet = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../../components/layout/AppShell", () => ({
  default: ({ title, subtitle, actions, children }) => (
    <div>
      <h1>{title}</h1>
      <p>{subtitle}</p>
      <div>{actions}</div>
      <main>{children}</main>
    </div>
  ),
}));

vi.mock("../../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: false, toggleTheme: vi.fn() }),
}));

vi.mock("../../utils/axiosClient", () => ({
  default: {
    get: (...args) => mockGet(...args),
  },
}));

import AdminPage from "./AdminPage";

describe("AdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders real platform metrics, management sections, and registered users directory", async () => {
    mockGet.mockImplementation((url) => {
      if (url === "/user/platform-stats") {
        return Promise.resolve({
          data: {
            stats: {
              totalUsers: 42,
              totalSubmissions: 315,
              totalContests: 6,
              totalProblems: 88,
            },
          },
        });
      }
      if (url === "/user/activeuser") {
        return Promise.resolve({ data: { count: 42 } });
      }
      if (url === "/user/users") {
        return Promise.resolve({
          data: {
            users: [
              {
                _id: "u1",
                firstName: "Aarav",
                emailId: "aarav@example.com",
                role: "admin",
                emailVerified: true,
              },
              {
                _id: "u2",
                firstName: "Meera",
                emailId: "meera@example.com",
                role: "user",
                emailVerified: false,
              },
            ],
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Admin Console")).toBeInTheDocument();
    expect(await screen.findByText("42")).toBeInTheDocument();
    expect(screen.getByText("88")).toBeInTheDocument();
    expect(screen.getByText("315")).toBeInTheDocument();
    expect(screen.getByText("6")).toBeInTheDocument();

    expect(screen.getByText("Aarav")).toBeInTheDocument();
    expect(screen.getByText("Meera")).toBeInTheDocument();
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(screen.getByText("Unverified")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Create Problem/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/admin/create");

    fireEvent.click(screen.getByRole("button", { name: /Contest Management/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/admin/contest");
  });

  it("renders empty directory state when no users exist", async () => {
    mockGet.mockImplementation((url) => {
      if (url === "/user/platform-stats") {
        return Promise.resolve({
          data: {
            stats: {
              totalUsers: 0,
              totalSubmissions: 0,
              totalContests: 0,
              totalProblems: 0,
            },
          },
        });
      }
      if (url === "/user/activeuser") {
        return Promise.resolve({ data: { count: 0 } });
      }
      if (url === "/user/users") {
        return Promise.resolve({ data: { users: [] } });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/No registered users found/i),
    ).toBeInTheDocument();
  });

  it("handles 403 authorization failures and retries cleanly", async () => {
    mockGet.mockRejectedValue({
      response: { status: 403, data: { message: "Admin access required" } },
    });

    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Admin authorization required/i);

    mockGet.mockResolvedValue({
      data: {
        stats: { totalUsers: 5, totalSubmissions: 10, totalContests: 1, totalProblems: 12 },
        count: 5,
        users: [],
      },
    });

    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });
});
