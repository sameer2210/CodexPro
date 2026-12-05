import { describe, expect, it, vi, beforeAll } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

beforeAll(() => {
  globalThis.IntersectionObserver = class IntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

vi.mock("../components/layout/Navbar", () => ({
  default: () => <nav data-testid="navbar" />,
}));

vi.mock("../components/Ai/AiAssistant", () => ({
  default: () => <div data-testid="ai-assistant" />,
}));

import Homepage from "./Homepage";

describe("Homepage", () => {
  it("renders without ReferenceError (FaCode regression)", () => {
    render(
      <MemoryRouter>
        <Homepage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/the codeway/i)).toBeInTheDocument();
  });
});
