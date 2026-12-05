import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import TeamInvitationsModal from "./TeamInvitationsModal";

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockDelete = vi.fn();

vi.mock("../../api/config", () => ({
  default: {
    get: (...a) => mockGet(...a),
    post: (...a) => mockPost(...a),
    delete: (...a) => mockDelete(...a),
  },
}));

vi.mock("../../lib/notify", () => ({
  notify: vi.fn(),
}));

describe("TeamInvitationsModal", () => {
  beforeEach(() => {
    mockGet.mockReset().mockResolvedValue({ data: { invitations: [] } });
    mockPost.mockReset();
    mockDelete.mockReset();
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
      share: vi.fn().mockResolvedValue(undefined),
    });
  });

  it("generates a shareable invite link, copies it, and invokes navigator.share", async () => {
    mockPost.mockResolvedValue({
      data: {
        inviteUrl: "http://localhost:5173/invite/abc123",
        invitation: { _id: "i1", status: "pending", role: "member" },
      },
    });

    render(
      <TeamInvitationsModal
        teamName="alpha"
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /generate shareable invite link/i }),
    );

    expect(
      await screen.findByDisplayValue("http://localhost:5173/invite/abc123"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^copy$/i }));
    await waitFor(() =>
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        "http://localhost:5173/invite/abc123",
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: /^share$/i }));
    await waitFor(() =>
      expect(navigator.share).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "http://localhost:5173/invite/abc123",
        }),
      ),
    );

    expect(screen.getByRole("link", { name: /whatsapp/i })).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/"),
    );
  });
});
