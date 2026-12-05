import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const dispatch = vi.fn();
const navigate = vi.fn();
const login = vi.fn();
const verifyEmailOtp = vi.fn();
const resendVerificationOtp = vi.fn();
const loginWithGoogle = vi.fn();

vi.mock("../../store/hooks", () => ({
  useAppDispatch: () => dispatch,
  useAppSelector: (sel) =>
    sel({
      auth: { isLoading: false, error: null, isAuthenticated: false },
    }),
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    login,
    verifyEmailOtp,
    resendVerificationOtp,
    loginWithGoogle,
    isLoading: false,
  }),
}));

vi.mock("../../components/auth/GoogleSignInButton", () => ({
  default: ({ onCredential }) => (
    <button type="button" onClick={() => onCredential("mock-google-token")}>
      Mock Google Sign-In
    </button>
  ),
}));

vi.mock("../../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: true }),
}));

vi.mock("../../lib/notify", () => ({
  notify: vi.fn(),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => navigate,
    useLocation: () => ({ pathname: "/login" }),
  };
});

vi.mock("../../components/background/HUD", () => ({
  HUDLabel: () => null,
  LEDIndicator: () => null,
}));

vi.mock("../../store/slices/authSlice", () => ({
  loginUser: Object.assign(
    (payload) => ({ type: "auth/loginUser", payload }),
    {
      fulfilled: { match: () => false },
      rejected: { match: () => false },
      pending: { match: () => false },
    },
  ),
  clearError: () => ({ type: "auth/clearError" }),
}));

import Login from "./Login";

describe("Unified Login", () => {
  beforeEach(() => {
    localStorage.clear();
    dispatch.mockReset();
    navigate.mockReset();
    login.mockReset();
    verifyEmailOtp.mockReset();
    resendVerificationOtp.mockReset();
    loginWithGoogle.mockReset();
  });

  it("renders unified login with Individual Account and Team Workspace tabs", () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );
    expect(screen.getByRole("tab", { name: /individual account/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /team workspace/i })).toBeInTheDocument();
  });

  it("handles individual email/password login and navigates to /dashboard", async () => {
    login.mockResolvedValue({ success: true });
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), {
      target: { value: "learner@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));
    await waitFor(() =>
      expect(login).toHaveBeenCalledWith("learner@example.com", "secret123"),
    );
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/dashboard"));
  });

  it("handles unverified account OTP flow and resend", async () => {
    login.mockResolvedValue({
      success: false,
      needsVerification: true,
      email: "unverified@example.com",
      message: "Email not verified",
    });
    resendVerificationOtp.mockResolvedValue({
      success: true,
      message: "OTP generated",
    });
    verifyEmailOtp.mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), {
      target: { value: "unverified@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));
    expect(await screen.findByText(/email not verified/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /resend verification code/i }));
    await waitFor(() =>
      expect(resendVerificationOtp).toHaveBeenCalledWith("unverified@example.com"),
    );

    fireEvent.change(screen.getByPlaceholderText("123456"), {
      target: { value: "654321" },
    });
    fireEvent.click(screen.getByRole("button", { name: /verify & sign in/i }));
    await waitFor(() =>
      expect(verifyEmailOtp).toHaveBeenCalledWith("unverified@example.com", "654321"),
    );
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/dashboard"));
  });

  it("validates required team fields in Team Workspace mode", async () => {
    const { container } = render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("tab", { name: /team workspace/i }));
    fireEvent.submit(container.querySelector("form"));
    expect(
      await screen.findByText(/please complete all required fields/i),
    ).toBeInTheDocument();
    expect(dispatch).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "auth/loginUser" }),
    );
  });

  it("renders Google Sign-In and routes to /dashboard on success", async () => {
    loginWithGoogle.mockResolvedValue({ success: true });
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: /mock google sign-in/i }));
    await waitFor(() =>
      expect(loginWithGoogle).toHaveBeenCalledWith("mock-google-token"),
    );
    expect(navigate).toHaveBeenCalledWith("/dashboard");
  });
});
