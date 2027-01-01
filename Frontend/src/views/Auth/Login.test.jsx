import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const dispatch = vi.fn();
const navigate = vi.fn();
const login = vi.fn();
const verifyEmailOtp = vi.fn();
const resendVerificationOtp = vi.fn();
const requestEmailLoginOtp = vi.fn();
const verifyEmailLoginOtp = vi.fn();
const requestMobileOtp = vi.fn();
const verifyMobileOtp = vi.fn();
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
    requestEmailLoginOtp,
    verifyEmailLoginOtp,
    requestMobileOtp,
    verifyMobileOtp,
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
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/dashboard", { replace: true }));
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
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/dashboard", { replace: true }));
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
    expect(navigate).toHaveBeenCalledWith("/dashboard", { replace: true });
  });

  it("supports Email + OTP sign-in and navigates to /dashboard", async () => {
    requestEmailLoginOtp.mockResolvedValue({
      success: true,
      emailDelivered: true,
      cooldownSeconds: 60,
      message: "OTP sent",
    });
    verifyEmailLoginOtp.mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("tab", { name: /email otp/i }));
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), {
      target: { value: "otp@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send email otp/i }));

    await waitFor(() =>
      expect(requestEmailLoginOtp).toHaveBeenCalledWith("otp@example.com"),
    );

    fireEvent.change(screen.getByPlaceholderText("123456"), {
      target: { value: "654321" },
    });
    fireEvent.click(screen.getByRole("button", { name: /verify & sign in/i }));

    await waitFor(() =>
      expect(verifyEmailLoginOtp).toHaveBeenCalledWith("otp@example.com", "654321"),
    );
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/dashboard", { replace: true }));
  });

  it("supports Mobile + OTP sign-in with country code and navigates to /dashboard", async () => {
    requestMobileOtp.mockResolvedValue({
      success: true,
      smsDelivered: true,
      phoneNumber: "+919876543210",
      cooldownSeconds: 60,
      message: "SMS OTP sent",
    });
    verifyMobileOtp.mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("tab", { name: /mobile otp/i }));
    fireEvent.change(screen.getByPlaceholderText("9876543210"), {
      target: { value: "9876543210" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send mobile otp/i }));

    await waitFor(() =>
      expect(requestMobileOtp).toHaveBeenCalledWith("9876543210", "+91"),
    );

    fireEvent.change(screen.getByPlaceholderText("123456"), {
      target: { value: "112233" },
    });
    fireEvent.click(screen.getByRole("button", { name: /verify & sign in/i }));

    await waitFor(() =>
      expect(verifyMobileOtp).toHaveBeenCalledWith("+919876543210", "+91", "112233"),
    );
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/dashboard", { replace: true }));
  });

  it("clears OTP on failed verification, preserves email, and handles 503 / 429 cooldown", async () => {
    requestEmailLoginOtp
      .mockResolvedValueOnce({
        success: false,
        message: "Failed to deliver verification email.",
      })
      .mockResolvedValueOnce({
        success: true,
        emailDelivered: true,
        cooldownSeconds: 60,
        message: "OTP sent",
      });
    verifyEmailLoginOtp.mockResolvedValue({
      success: false,
      message: "Invalid OTP (4 attempts remaining)",
    });

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("tab", { name: /email otp/i }));
    const emailInput = screen.getByPlaceholderText("you@example.com");
    fireEvent.change(emailInput, { target: { value: "otp@example.com" } });

    // 503 failure keeps user on send step without starting cooldown
    fireEvent.click(screen.getByRole("button", { name: /send email otp/i }));
    expect(
      await screen.findByText(/failed to deliver verification email/i),
    ).toBeInTheDocument();
    expect(emailInput.value).toBe("otp@example.com");

    // Second attempt succeeds
    fireEvent.click(screen.getByRole("button", { name: /send email otp/i }));
    const otpInput = await screen.findByPlaceholderText("123456");
    expect(
      screen.getByRole("button", { name: /resend code \(60s\)/i }),
    ).toBeDisabled();

    // Failed OTP verification clears OTP input and preserves email
    fireEvent.change(otpInput, { target: { value: "000000" } });
    fireEvent.click(screen.getByRole("button", { name: /verify & sign in/i }));
    expect(
      await screen.findByText(/invalid otp \(4 attempts remaining\)/i),
    ).toBeInTheDocument();
    expect(otpInput.value).toBe("");
    expect(emailInput.value).toBe("otp@example.com");
  });

  it("validates mobile digit length before requesting SMS OTP", async () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("tab", { name: /mobile otp/i }));
    fireEvent.change(screen.getByPlaceholderText("9876543210"), {
      target: { value: "12345" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send mobile otp/i }));

    expect(
      await screen.findByText(/valid mobile number \(7–15 digits\)/i),
    ).toBeInTheDocument();
    expect(requestMobileOtp).not.toHaveBeenCalled();
  });

  it("renders a Back to Home link pointing to the landing page (/)", () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );

    const backLink = screen.getByRole("link", { name: /back to landing page/i });
    expect(backLink).toHaveAttribute("href", "/");
  });
});
