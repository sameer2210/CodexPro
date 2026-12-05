import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockGet = vi.fn();

vi.mock("../../utils/axiosClient", () => ({
  default: {
    get: (...args) => mockGet(...args),
  },
}));

vi.mock("../../components/ui/LoadingSpinner", () => ({
  default: () => <div data-testid="loading-spinner" />,
}));

import ContestPage from "./ContestPage";

describe("ContestPage (/contests)", () => {
  beforeEach(() => {
    mockGet.mockReset();
  });

  it("renders active contest without ReferenceError: motion is not defined", async () => {
    mockGet.mockResolvedValue({
      data: {
        _id: "c1",
        name: "Weekly Contest 1",
        createdAt: "2026-12-06T00:00:00.000Z",
        endTime: new Date(Date.now() + 3600000).toISOString(),
        problems: [],
      },
    });

    render(
      <MemoryRouter>
        <ContestPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Weekly Contest 1")).toBeInTheDocument();
  });

  it("renders No Active Contest when 404 is returned", async () => {
    mockGet.mockRejectedValue({
      name: "AxiosError",
      response: { status: 404 },
    });

    render(
      <MemoryRouter>
        <ContestPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/no active contest/i)).toBeInTheDocument();
  });

  it("renders error state cleanly when contest API fails", async () => {
    mockGet.mockRejectedValue(new Error("Server unavailable"));

    render(
      <MemoryRouter>
        <ContestPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/unable to load contest/i),
    ).toBeInTheDocument();
  });
});
