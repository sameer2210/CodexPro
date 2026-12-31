import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockNavigate = vi.fn();
const mockApiFetch = vi.fn();
const mockGetAcademyToken = vi.fn();
const mockGetTeamToken = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../../api/config", () => ({
  apiFetch: (...args) => mockApiFetch(...args),
}));

vi.mock("../../api/authTokens", () => ({
  getAcademyToken: () => mockGetAcademyToken(),
  getTeamToken: () => mockGetTeamToken(),
}));

import CommandSearchModal from "./CommandSearchModal";
import AskAIChatWidget from "../Ai/AskAIChatWidget";

describe("CommandSearchModal", () => {
  beforeEach(() => {
    mockNavigate.mockReset();
  });

  it("supports keyboard navigation, Enter navigation, Escape close, and slash filtering", () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <CommandSearchModal isOpen onClose={onClose} onAskAi={vi.fn()} />
      </MemoryRouter>,
    );

    const input = screen.getByPlaceholderText(/search pages/i);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(mockNavigate).toHaveBeenCalledWith("/collab");
    expect(onClose).toHaveBeenCalledTimes(1);

    // Slash filter mode
    fireEvent.change(input, { target: { value: "/learn" } });
    expect(screen.getByText("Filter by Learning")).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("shows Ask CodeX AI fallback when no routes match", () => {
    const onClose = vi.fn();
    const onAskAi = vi.fn();
    render(
      <MemoryRouter>
        <CommandSearchModal isOpen onClose={onClose} onAskAi={onAskAi} />
      </MemoryRouter>,
    );

    const input = screen.getByPlaceholderText(/search pages/i);
    fireEvent.change(input, { target: { value: "binary lifting" } });
    const fallbackBtn = screen.getByText(/Ask CodeX AI:/i);
    fireEvent.click(fallbackBtn);
    expect(onClose).toHaveBeenCalled();
    expect(onAskAi).toHaveBeenCalledWith("binary lifting");
  });
});

describe("AskAIChatWidget", () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
    mockGetAcademyToken.mockReset();
    mockGetTeamToken.mockReset();
  });

  it("shows auth error when no token exists and allows Retry once signed in", async () => {
    mockGetAcademyToken.mockReturnValue(null);
    mockGetTeamToken.mockReturnValue(null);

    render(
      <MemoryRouter>
        <AskAIChatWidget isOpen onOpen={vi.fn()} onClose={vi.fn()} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText("Explain two-pointer vs sliding window"));
    expect(await screen.findByText(/please sign in to use codex ai/i)).toBeInTheDocument();
    expect(mockApiFetch).not.toHaveBeenCalled();

    // Sign in and retry with plain-text SSE stream (matching backend /ai/chat)
    mockGetAcademyToken.mockReturnValue("academy-jwt");
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode("data: Two-pointer uses \n\ndata: two indices.\n\n"));
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      },
    });
    mockApiFetch.mockResolvedValueOnce({
      ok: true,
      body: stream,
    });

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Two-pointer uses two indices.")).toBeInTheDocument();

    // New chat clears conversation
    fireEvent.click(screen.getByRole("button", { name: "New chat" }));
    await waitFor(() => {
      expect(screen.getByText("How can CodeX help?")).toBeInTheDocument();
    });
  });

  it("surfaces HTTP error cleanly without duplicating user messages", async () => {
    mockGetTeamToken.mockReturnValue("team-jwt");
    mockApiFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      text: async () => "AI service unavailable",
    });

    render(
      <MemoryRouter>
        <AskAIChatWidget isOpen onOpen={vi.fn()} onClose={vi.fn()} />
      </MemoryRouter>,
    );

    const textarea = screen.getByPlaceholderText("Ask CodeX anything");
    fireEvent.change(textarea, { target: { value: "Hello AI" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    expect(await screen.findByText("AI service unavailable")).toBeInTheDocument();
    expect(screen.getAllByText("Hello AI")).toHaveLength(1);
  });
});
