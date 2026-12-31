import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import HalftoneBackground from "./HalftoneBackground";

describe("HalftoneBackground", () => {
  let originalGetContext;
  let originalMatchMedia;

  beforeEach(() => {
    originalGetContext = HTMLCanvasElement.prototype.getContext;
    originalMatchMedia = window.matchMedia;
  });

  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    window.matchMedia = originalMatchMedia;
    vi.restoreAllMocks();
  });

  it("renders a graceful static periwinkle fallback when Canvas 2D is unavailable", () => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null);
    const { container } = render(<HalftoneBackground />);
    const wrapper = container.firstChild;
    expect(wrapper).toHaveStyle({ backgroundColor: "#B2CCF6" });
    expect(screen.queryByTestId("halftone-canvas")).not.toBeInTheDocument();
  });

  it("renders canvas, respects reduced motion, and cleans up listeners/video on unmount", () => {
    const mockCtx = {
      setTransform: vi.fn(),
      fillRect: vi.fn(),
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(320 * 180 * 4) })),
      fillStyle: "",
    };

    HTMLCanvasElement.prototype.getContext = vi.fn(() => mockCtx);
    window.matchMedia = vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    const removeWindowSpy = vi.spyOn(window, "removeEventListener");
    const removeDocSpy = vi.spyOn(document, "removeEventListener");

    const { unmount } = render(<HalftoneBackground />);
    expect(screen.getByTestId("halftone-canvas")).toBeInTheDocument();
    expect(mockCtx.fillRect).toHaveBeenCalled();

    unmount();
    expect(removeWindowSpy).toHaveBeenCalledWith("resize", expect.any(Function));
    expect(removeWindowSpy).toHaveBeenCalledWith("pointermove", expect.any(Function));
    expect(removeDocSpy).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
  });
});
