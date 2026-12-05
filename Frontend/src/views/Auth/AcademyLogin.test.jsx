import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const login = vi.fn();
const verifyEmailOtp = vi.fn();
const resendVerificationOtp = vi.fn();
const loginWithGoogle = vi.fn();
const navigate = vi.fn();

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    login,
    verifyEmailOtp,
    resendVerificationOtp,
    loginWithGoogle,
    isLoading: false,
  }),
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

vi.mock("../../components/auth/GoogleSignInButton", () => ({
  default: ({ onCredential }) => (
    <button type="button" onClick={() => onCredential("mock-google-id-token")}>
      Mock Google
    </button>
  ),
}));

vi.mock("../../components/background/HUD", () => ({
  HUDLabel: () => null,
  LEDIndicator: () => null,
}));

import AcademyLogin from "./AcademyLogin";

describe("AcademyLogin", () => {
  beforeEach(() => {
    login.mockReset();
    verifyEmailOtp.mockReset();
    resendVerificationOtp.mockReset();
    loginWithGoogle.mockReset();
    navigate.mockReset();
  });

  it("requires email and password", async () => {
    render(
      <MemoryRouter>
        <AcademyLogin />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByText(/email and password are required/i)).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it("submits emailId/password and navigates on success", async () => {
    login.mockResolvedValue({ success: true });
    render(
      <MemoryRouter>
        <AcademyLogin />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "learner@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() =>
      expect(login).toHaveBeenCalledWith("learner@example.com", "secret123"),
    );
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/homepage"));
  });

  it("shows needsVerification OTP flow and verifies + resends code", async () => {
    login.mockResolvedValue({
      success: false,
      needsVerification: true,
      email: "unverified@example.com",
      message: "Email not verified",
    });
    resendVerificationOtp.mockResolvedValue({
      success: true,
      message: "Verification OTP generated",
    });
    verifyEmailOtp.mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <AcademyLogin />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "unverified@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByText(/email not verified/i)).toBeInTheDocument();

    // Resend verification code
    fireEvent.click(screen.getByRole("button", { name: /resend verification code/i }));
    await waitFor(() =>
      expect(resendVerificationOtp).toHaveBeenCalledWith("unverified@example.com"),
    );

    // Enter OTP and verify
    fireEvent.change(screen.getByPlaceholderText("123456"), {
      target: { value: "654321" },
    });
    fireEvent.click(screen.getByRole("button", { name: /verify & sign in/i }));
    await waitFor(() =>
      expect(verifyEmailOtp).toHaveBeenCalledWith("unverified@example.com", "654321"),
    );
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/homepage"));
  });

  it("handles mocked Google credential success", async () => {
    loginWithGoogle.mockResolvedValue({ success: true });
    render(
      <MemoryRouter>
        <AcademyLogin />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: /mock google/i }));
    await waitFor(() =>
      expect(loginWithGoogle).toHaveBeenCalledWith("mock-google-id-token"),
    );
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/homepage"));
  });
});
