import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../layout/Navbar", () => ({
  default: () => <div data-testid="navbar" />,
}));

import DefaultDSAVisualizer, { DSAVisualizer } from "./DSAVisualizer";

describe("DSAVisualizer Component & Playback", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("exports both default and named DSAVisualizer for React.lazy compatibility", () => {
    expect(DefaultDSAVisualizer).toBe(DSAVisualizer);
  });

  it("supports Play/Pause, Next/Previous Step, Reset, and category/algorithm switching", () => {
    render(
      <MemoryRouter>
        <DefaultDSAVisualizer />
      </MemoryRouter>,
    );

    expect(screen.getByText("Searching & Sorting")).toBeInTheDocument();
    expect(screen.getByText("Dynamic Programming")).toBeInTheDocument();

    const counter = screen.getByTestId("step-counter");
    expect(counter.textContent).toMatch(/^Step 1 \/ /);

    // Next & Prev
    fireEvent.click(screen.getByLabelText("Next Step"));
    expect(counter.textContent).toMatch(/^Step 2 \/ /);

    fireEvent.click(screen.getByLabelText("Previous Step"));
    expect(counter.textContent).toMatch(/^Step 1 \/ /);

    // Play advances steps
    fireEvent.click(screen.getByLabelText("Play"));
    act(() => {
      vi.advanceTimersByTime(650);
    });
    expect(counter.textContent).toMatch(/^Step 2 \/ /);

    // Reset restores step 1
    fireEvent.click(screen.getByLabelText("Reset"));
    expect(counter.textContent).toMatch(/^Step 1 \/ /);

    // Switch category and validate invalid input handling
    fireEvent.click(screen.getByText("Searching & Sorting"));
    fireEvent.click(screen.getByText("Bubble Sort"));
    fireEvent.change(screen.getByLabelText("Array input"), {
      target: { value: "10, bad, 5" },
    });
    fireEvent.click(screen.getByText("Apply Input"));
    expect(screen.getByRole("alert")).toHaveTextContent(/valid numbers/i);
  });
});
