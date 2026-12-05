import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockGet = vi.fn();
const dispatch = vi.fn();

vi.mock("../../utils/axiosClient", () => ({
  default: {
    get: (...args) => mockGet(...args),
    post: vi.fn(),
  },
}));

vi.mock("react-redux", () => ({
  useDispatch: () => dispatch,
  useSelector: (sel) =>
    sel({
      auth: { user: { _id: "u1", username: "alice" } },
      problem: { solvedProblems: [], loading: false, error: null },
    }),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

import Problem from "./Problem";

describe("Problem (/problems)", () => {
  beforeEach(() => {
    mockGet.mockReset();
    dispatch.mockReset();
    dispatch.mockReturnValue({ unwrap: () => Promise.resolve([]) });
  });

  it("renders problems list without TypeError on state.problem", async () => {
    mockGet.mockImplementation((url) => {
      if (url === "/problem/getAllProblems") {
        return Promise.resolve({
          data: [
            {
              _id: "p1",
              title: "Two Sum",
              difficulty: "easy",
              tags: ["array"],
              description: "Find two numbers",
            },
          ],
        });
      }
      return Promise.resolve({ data: { data: [] } });
    });

    render(
      <MemoryRouter>
        <Problem />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Two Sum")).toBeInTheDocument();
  });

  it("renders safely on API failure without crashing", async () => {
    mockGet.mockRejectedValue(new Error("Network error"));

    render(
      <MemoryRouter>
        <Problem />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText(/error loading problems/i)).toBeInTheDocument(),
    );
  });
});
