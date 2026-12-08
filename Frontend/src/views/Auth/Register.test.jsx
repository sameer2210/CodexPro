import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const dispatch = vi.fn();
const navigate = vi.fn();
const register = vi.fn();
const verifyEmailOtp = vi.fn();
const resendVerificationOtp = vi.fn();
const loginWithGoogle = vi.fn();

vi.mock("../../store/hooks", () => ({
  useAppDispatch: () => dispatch,
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    register,
    verifyEmailOtp,
    resendVerificationOtp,
    loginWithGoogle,
    isLoading: false,
  }),
}));

vi.mock("../../components/auth/GoogleSignInButton", () => ({
  default: ({ onCredential }) => (
    <button type="button" onClick={() => onCredential("mock-google-token")}>
      Mock Google Sign-Up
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
  };
});

vi.mock("../../components/background/HUD", () => ({
  HUDLabel: () => null,
  LEDIndicator: () => null,
}));

vi.mock("../../store/slices/authSlice", () => ({
  registerUser: Object.assign(
    (payload) => ({ type: "auth/registerUser", payload }),
    {
      fulfilled: { match: () => false },
    },
  ),
  clearError: () => ({ type: "auth/clearError" }),
}));

import Register from "./Register";

describe("Unified Register", () => {
  beforeEach(() => {
    dispatch.mockReset();
    navigate.mockReset();
    register.mockReset();
    verifyEmailOtp.mockReset();
    resendVerificationOtp.mockReset();
    loginWithGoogle.mockReset();
  });

  it("requires matching passwords in Individual Account mode", async () => {
    render(
      <MemoryRouter>
        <Register />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByPlaceholderText("Your name"), {
      target: { value: "Alice" },
    });
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), {
      target: { value: "alice@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("At least 6 characters"), {
      target: { value: "secret123" },
    });
    fireEvent.change(screen.getByPlaceholderText("Re-enter password"), {
      target: { value: "different" },
    });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect(
      await screen.findByText(/passwords do not match/i),
    ).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();
  });

  it("registers individual user and completes OTP verification", async () => {
    register.mockResolvedValue({
      success: true,
      needsVerification: true,
      email: "alice@example.com",
      message: "Verification required",
    });
    verifyEmailOtp.mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <Register />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByPlaceholderText("Your name"), {
      target: { value: "Alice" },
    });
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), {
      target: { value: "alice@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("At least 6 characters"), {
      target: { value: "secret123" },
    });
    fireEvent.change(screen.getByPlaceholderText("Re-enter password"), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByPlaceholderText("123456")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("123456"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: /verify email/i }));
    await waitFor(() =>
      expect(verifyEmailOtp).toHaveBeenCalledWith("alice@example.com", "123456"),
    );
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/dashboard", { replace: true }));
  });

  it("renders Google Sign-In button and routes to /dashboard on success", async () => {
    loginWithGoogle.mockResolvedValue({ success: true });
    render(
      <MemoryRouter>
        <Register />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: /mock google sign-up/i }));
    await waitFor(() =>
      expect(loginWithGoogle).toHaveBeenCalledWith("mock-google-token"),
    );
    expect(navigate).toHaveBeenCalledWith("/dashboard", { replace: true });
  });
});
