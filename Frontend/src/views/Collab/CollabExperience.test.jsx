import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mockNavigate = vi.fn();
let mockReduxState = {
  auth: { isAuthenticated: false, user: null },
};

const { mockCollabApi, mockSocket } = vi.hoisted(() => ({
  mockCollabApi: {
    listRooms: vi.fn().mockResolvedValue({
      rooms: [
        {
          _id: "room-1",
          name: "DP Pairing",
          status: "active",
          language: "javascript",
          roomType: "individual",
          participants: [],
        },
      ],
      actor: { actorKey: "user:1", actorType: "individual", isAdmin: false },
    }),
    createRoom: vi.fn().mockResolvedValue({ room: { _id: "room-2", name: "New Room" } }),
    joinRoom: vi.fn().mockResolvedValue({
      room: {
        _id: "room-1",
        name: "DP Pairing",
        status: "active",
        language: "javascript",
        roomType: "individual",
        code: "console.log('hi');",
        docVersion: 0,
        participants: [
          { actorKey: "user:1", displayName: "Alice", role: "owner", status: "active" },
          { actorKey: "user:2", displayName: "Bob", role: "editor", status: "active" },
        ],
      },
      permissions: { isOwnerOrAdmin: true, canEdit: true, canInvite: true, canClose: true },
    }),
    getMessages: vi.fn().mockResolvedValue({
      messages: [
        { _id: "m1", senderName: "Alice", message: "Ready to pair!", createdAt: "2026-12-18T00:00:00Z" },
      ],
    }),
    executeCode: vi.fn().mockResolvedValue({ data: { stdout: "hi\n", stderr: "", exitCode: 0 } }),
    listFriends: vi.fn().mockResolvedValue({
      accepted: [{ friendshipId: "f1", peer: { _id: "u2", firstName: "Bob", emailId: "bob@example.com" } }],
      incomingPending: [],
      outgoingPending: [],
    }),
    listInvitations: vi.fn().mockResolvedValue({ invitations: [] }),
    createInvitation: vi.fn().mockResolvedValue({
      invitation: { _id: "inv1", status: "pending", useCount: 0, maxUses: 1 },
      invitePath: "/collab/invite/abc123",
    }),
    previewInvitation: vi.fn().mockResolvedValue({
      invitation: {
        _id: "inv1",
        roomType: "individual",
        invitedByName: "Alice",
        roomId: { _id: "room-1", name: "DP Pairing" },
      },
    }),
    acceptInvitation: vi.fn().mockResolvedValue({
      room: { _id: "room-1" },
    }),
    removeParticipant: vi.fn().mockResolvedValue({ removed: true }),
    searchUsers: vi.fn().mockResolvedValue({ users: [] }),
  },
  mockSocket: {
    connected: true,
    on: vi.fn(),
    emit: vi.fn((event, payload, ack) => {
      if (event === "collab:join" && typeof ack === "function") {
        ack({ ok: true, code: "console.log('hi');", docVersion: 0, language: "javascript", presence: [] });
      }
    }),
    disconnect: vi.fn(),
  },
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../../store/hooks", () => ({
  useAppSelector: (sel) => sel(mockReduxState),
  useAppDispatch: () => vi.fn(),
}));

vi.mock("../../components/layout/Sidebar", () => ({
  default: () => <div data-testid="sidebar" />,
}));

vi.mock("../../components/project/CodeEditor", () => ({
  default: ({ contestMode, showMinimap, value }) => (
    <div
      data-testid="collab-reused-editor"
      data-contest-mode={String(Boolean(contestMode))}
      data-show-minimap={String(showMinimap)}
    >
      {value}
    </div>
  ),
}));

vi.mock("../../services/collabApi", () => ({
  default: mockCollabApi,
}));

vi.mock("../../utils/collabSocket", () => ({
  default: () => mockSocket,
}));

vi.mock("../../api/config", () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { projects: [] } }),
  },
  getTeamToken: () => localStorage.getItem("codex_token"),
  getAcademyToken: () => localStorage.getItem("academy_token"),
}));

import CollabLobby from "./CollabLobby";
import CollabRoom from "./CollabRoom";
import CollabInviteAccept from "./CollabInviteAccept";

describe("Collab Lobby, Room & Invite Flows", () => {
  beforeEach(() => {
    localStorage.clear();
    mockNavigate.mockReset();
    mockReduxState = { auth: { isAuthenticated: false, user: null } };
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: true,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }));
  });

  it("CollabLobby renders rooms & friends for Individual user, and hides Create Room for non-admin Team Member", async () => {
    localStorage.setItem("academy_token", "ind-jwt");
    const r1 = render(
      <MemoryRouter>
        <CollabLobby />
      </MemoryRouter>,
    );
    expect(await screen.findByText("DP Pairing")).toBeInTheDocument();
    expect(screen.getByText(/New Collab Room/i)).toBeInTheDocument();
    expect(screen.getByText(/Accepted Friends/i)).toBeInTheDocument();
    r1.unmount();

    localStorage.clear();
    localStorage.setItem("codex_token", "team-member-jwt");
    mockReduxState = {
      auth: { isAuthenticated: true, user: { username: "dev1", teamName: "alpha", isAdmin: false } },
    };
    mockCollabApi.listRooms.mockResolvedValueOnce({
      rooms: [],
      actor: { actorType: "team", isAdmin: false },
    });

    render(
      <MemoryRouter>
        <CollabLobby />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Team Admin required to create Team Rooms/i)).toBeInTheDocument();
    expect(screen.queryByText(/New Collab Room/i)).not.toBeInTheDocument();
  });

  it("CollabRoom reuses CodeEditor safely (contestMode=true, showMinimap=false), shows participants, chat, and owner controls", async () => {
    localStorage.setItem("academy_token", "ind-jwt");
    render(
      <MemoryRouter initialEntries={["/collab/room-1"]}>
        <Routes>
          <Route path="/collab/:roomId" element={<CollabRoom />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("DP Pairing")).toBeInTheDocument();
    const editor = screen.getByTestId("collab-reused-editor");
    expect(editor).toHaveAttribute("data-contest-mode", "true");
    expect(editor).toHaveAttribute("data-show-minimap", "false");

    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();

    const chatButtons = screen.getAllByRole("button", { name: /^Chat$/i });
    fireEvent.click(chatButtons[chatButtons.length - 1]);
    expect(screen.getByText("Ready to pair!")).toBeInTheDocument();
  });

  it("CollabInviteAccept previews and accepts valid room invitation", async () => {
    localStorage.setItem("academy_token", "ind-jwt");
    render(
      <MemoryRouter initialEntries={["/collab/invite/abc123"]}>
        <Routes>
          <Route path="/collab/invite/:token" element={<CollabInviteAccept />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("DP Pairing")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Accept & Join Room/i }));
    await screen.findByText("DP Pairing");
    expect(mockCollabApi.acceptInvitation).toHaveBeenCalledWith("abc123");
  });
});
