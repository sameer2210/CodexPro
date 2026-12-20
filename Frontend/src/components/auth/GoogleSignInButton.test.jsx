import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
import GoogleSignInButton, {
  resetGisInitializationForTests,
} from "./GoogleSignInButton";

describe("GoogleSignInButton single GIS initialization", () => {
  let initializeMock;
  let renderButtonMock;

  beforeEach(() => {
    resetGisInitializationForTests();
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "test-google-client-id.apps.googleusercontent.com");

    initializeMock = vi.fn();
    renderButtonMock = vi.fn();
    window.google = {
      accounts: {
        id: {
          initialize: initializeMock,
          renderButton: renderButtonMock,
        },
      },
    };
  });

  it("initializes google.accounts.id only once across StrictMode, rerenders, and remounts while using latest callback", async () => {
    const firstHandler = vi.fn();
    const secondHandler = vi.fn();

    const { rerender, unmount } = render(
      <React.StrictMode>
        <GoogleSignInButton onCredential={firstHandler} onError={vi.fn()} />
      </React.StrictMode>,
    );

    await waitFor(() => expect(renderButtonMock).toHaveBeenCalled());
    expect(initializeMock).toHaveBeenCalledTimes(1);

    // Rerender with new callback reference (simulates state update like googleSubmitting)
    rerender(
      <React.StrictMode>
        <GoogleSignInButton onCredential={secondHandler} onError={vi.fn()} />
      </React.StrictMode>,
    );
    expect(initializeMock).toHaveBeenCalledTimes(1);

    // Unmount and remount (simulates navigating between /login and /register)
    unmount();
    render(<GoogleSignInButton onCredential={secondHandler} onError={vi.fn()} />);
    await waitFor(() => expect(renderButtonMock.mock.calls.length).toBeGreaterThanOrEqual(2));
    expect(initializeMock).toHaveBeenCalledTimes(1);

    // Invoke registered GIS callback and verify it calls the latest handler
    const { callback } = initializeMock.mock.calls[0][0];
    callback({ credential: "google-id-token-123" });
    expect(firstHandler).not.toHaveBeenCalled();
    expect(secondHandler).toHaveBeenCalledWith("google-id-token-123");
  });
});
