import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Login from "./Login";

const mockNavigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../../store/hooks", () => ({
  useAppDispatch: () => vi.fn(),
  useAppSelector: (sel) =>
    sel({
      auth: { isAuthenticated: true, isLoading: false, error: null },
    }),
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    login: vi.fn(),
    verifyEmailOtp: vi.fn(),
    resendVerificationOtp: vi.fn(),
    requestEmailLoginOtp: vi.fn(),
    verifyEmailLoginOtp: vi.fn(),
    requestMobileOtp: vi.fn(),
    resendMobileOtp: vi.fn(),
    verifyMobileOtp: vi.fn(),
    loginWithGoogle: vi.fn(),
    isLoading: false,
  }),
}));

vi.mock("../../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: true }),
}));

vi.mock("../../components/auth/GoogleSignInButton", () => ({
  default: () => <div data-testid="google-btn" />,
}));

describe("Login loop prevention", () => {
  beforeEach(() => {
    localStorage.clear();
    mockNavigate.mockClear();
  });

  it("does not loop-redirect to /dashboard when redux isAuthenticated is true with an expired or missing token", () => {
    const expiredHeader = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const expiredPayload = btoa(
      JSON.stringify({ teamName: "alpha", exp: Math.floor(Date.now() / 1000) - 120 }),
    );
    localStorage.setItem("codex_token", `${expiredHeader}.${expiredPayload}.sig`);

    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Login />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("google-btn")).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
