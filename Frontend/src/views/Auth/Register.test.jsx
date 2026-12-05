import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const dispatch = vi.fn();
const navigate = vi.fn();
const loginWithGoogle = vi.fn();

vi.mock("../../store/hooks", () => ({
  useAppDispatch: () => dispatch,
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    loginWithGoogle,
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

describe("Team Register", () => {
  beforeEach(() => {
    dispatch.mockReset();
    navigate.mockReset();
    loginWithGoogle.mockReset();
  });

  it("renders Google Sign-In button and routes to /homepage on success", async () => {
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
    expect(navigate).toHaveBeenCalledWith("/homepage");
  });
});
