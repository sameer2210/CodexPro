import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mockApiGet = vi.fn();
const mockApiPost = vi.fn();

vi.mock("../../api/config", () => ({
  default: {
    get: (...args) => mockApiGet(...args),
    post: (...args) => mockApiPost(...args),
  },
}));

vi.mock("../../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: true }),
}));

vi.mock("../arena/layout/ArenaSidebar", () => ({
  default: () => <div data-testid="arena-sidebar" />,
}));

vi.mock("../project/CodeEditor", () => ({
  default: ({ contestMode, hideActionButtons, value, onRun, onSubmit, disabled }) => (
    <div data-testid="reused-code-editor" data-contest-mode={String(contestMode)}>
      <textarea
        aria-label="Reused Editor Input"
        value={value}
        readOnly={disabled}
        onChange={() => {}}
      />
      {!hideActionButtons && (
        <>
          <button type="button" disabled={disabled} onClick={() => onRun?.(value)}>
            Run
          </button>
          <button type="button" disabled={disabled} onClick={() => onSubmit?.(value)}>
            Submit
          </button>
        </>
      )}
    </div>
  ),
}));

import ContestWorkspace from "./ContestWorkspace";

describe("ContestWorkspace & Shared CodeEditor Reuse", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders server-synced timer, problem, and reused CodeEditor for active registered contest", async () => {
    const now = Date.now();
    mockApiGet.mockImplementation((url) => {
      if (url === "/contest/overview") {
        return Promise.resolve({
          data: {
            serverTime: new Date(now).toISOString(),
            contests: [
              {
                _id: "c1",
                name: "Weekly #1",
                startTime: new Date(now - 60_000).toISOString(),
                endTime: new Date(now + 600_000).toISOString(),
                isRegistered: true,
              },
            ],
          },
        });
      }
      if (url === "/contest/c1/status") {
        return Promise.resolve({ data: { status: { isRegistered: true } } });
      }
      if (url === "/contest/c1/problems") {
        return Promise.resolve({
          data: {
            problems: [
              {
                _id: "p1",
                title: "Two Sum",
                difficulty: "easy",
                description: "Find pair",
                visibleTestCases: [{ input: "1 2", output: "3" }],
              },
            ],
          },
        });
      }
      if (url === "/contest/c1/leaderboard") {
        return Promise.resolve({ data: { leaderboard: { rankings: [] } } });
      }
      return Promise.resolve({ data: { submissions: [] } });
    });

    mockApiPost.mockResolvedValue({ data: { success: true, message: "Passed" } });

    render(
      <MemoryRouter initialEntries={["/contest/c1"]}>
        <Routes>
          <Route path="/contest/:contestId" element={<ContestWorkspace />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Weekly #1")).toBeInTheDocument();
    expect(screen.getByTestId("reused-code-editor")).toHaveAttribute(
      "data-contest-mode",
      "true",
    );
    expect(screen.getByTestId("contest-timer").textContent).not.toBe("ENDED");

    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(mockApiPost).toHaveBeenCalledWith(
      "/contest/c1/problem/p1/run",
      expect.any(Object),
    );
  });

  it("disables Run and Submit when server contest endTime has passed", async () => {
    const now = Date.now();
    mockApiGet.mockImplementation((url) => {
      if (url === "/contest/overview") {
        return Promise.resolve({
          data: {
            serverTime: new Date(now).toISOString(),
            contests: [
              {
                _id: "c1",
                name: "Ended Contest",
                startTime: new Date(now - 600_000).toISOString(),
                endTime: new Date(now - 10_000).toISOString(),
                isRegistered: true,
              },
            ],
          },
        });
      }
      if (url === "/contest/c1/status") {
        return Promise.resolve({ data: { status: { isRegistered: true } } });
      }
      if (url === "/contest/c1/problems") {
        return Promise.resolve({
          data: {
            problems: [{ _id: "p1", title: "Two Sum", difficulty: "easy", description: "Desc" }],
          },
        });
      }
      return Promise.resolve({ data: { leaderboard: { rankings: [] }, submissions: [] } });
    });

    render(
      <MemoryRouter initialEntries={["/contest/c1"]}>
        <Routes>
          <Route path="/contest/:contestId" element={<ContestWorkspace />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Ended Contest")).toBeInTheDocument();
    expect(screen.getByTestId("contest-timer").textContent).toBe("ENDED");
    expect(screen.getByRole("button", { name: "Run" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
  });
});
