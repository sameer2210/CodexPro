import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const { mockPost, mockShowToast } = vi.hoisted(() => ({
  mockPost: vi.fn(),
  mockShowToast: vi.fn(),
}));

vi.mock("../../utils/axiosClient", () => ({
  default: {
    post: (...args) => mockPost(...args),
  },
}));

vi.mock("../../hooks/useToast", () => ({
  useToast: () => ({ showToast: mockShowToast }),
}));

import CreateDiscussionModal from "./CreateDiscussionModal";

describe("CreateDiscussionModal", () => {
  const onClose = vi.fn();
  const onDiscussionCreated = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("disables submit when required fields are empty and submits valid discussion payload", async () => {
    mockPost.mockResolvedValue({
      data: {
        discussion: {
          _id: "d1",
          title: "Tree DP Optimization",
          content: "Use rerooting technique.",
          community: "dsa",
          tags: ["trees", "dp"],
        },
      },
    });

    render(
      <CreateDiscussionModal
        isOpen
        onClose={onClose}
        onDiscussionCreated={onDiscussionCreated}
      />,
    );

    const dialog = screen.getByRole("dialog", {
      name: /create new discussion/i,
    });
    expect(dialog).toBeInTheDocument();

    const submitBtn = screen.getByRole("button", {
      name: /create discussion/i,
    });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/title/i), {
      target: { value: "Tree DP Optimization" },
    });
    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: "Use rerooting technique." },
    });
    fireEvent.change(screen.getByLabelText(/community/i), {
      target: { value: "dsa" },
    });
    fireEvent.change(screen.getByLabelText(/tags/i), {
      target: { value: "trees, dp" },
    });

    expect(submitBtn).not.toBeDisabled();
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith("/discussions", {
        title: "Tree DP Optimization",
        content: "Use rerooting technique.",
        community: "dsa",
        tags: ["trees", "dp"],
      });
      expect(onDiscussionCreated).toHaveBeenCalledWith(
        expect.objectContaining({ _id: "d1" }),
      );
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("shows inline error alert on API failure without closing modal", async () => {
    mockPost.mockRejectedValue({
      response: { data: { message: "Discussion title already exists" } },
    });

    render(
      <CreateDiscussionModal
        isOpen
        onClose={onClose}
        onDiscussionCreated={onDiscussionCreated}
      />,
    );

    fireEvent.change(screen.getByLabelText(/title/i), {
      target: { value: "Duplicate Topic" },
    });
    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: "Testing error handling" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: /create discussion/i }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("Discussion title already exists");
    expect(onClose).not.toHaveBeenCalled();
    expect(onDiscussionCreated).not.toHaveBeenCalled();
  });

  it("closes on Escape key press", () => {
    render(
      <CreateDiscussionModal
        isOpen
        onClose={onClose}
        onDiscussionCreated={onDiscussionCreated}
      />,
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
