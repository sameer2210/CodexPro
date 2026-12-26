import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import CollabRouteEntry from "../../views/Collab/CollabRouteEntry";
import Project from "./Project";
import collabApi from "../../services/collabApi";
import api from "../../api/config";

vi.mock("../../services/collabApi", () => ({
  default: {
    getRoom: vi.fn(),
    ensureProjectRoom: vi.fn(),
    listPendingInvitations: vi.fn(),
    acceptInvitationById: vi.fn(),
    rejectInvitationById: vi.fn(),
  },
}));

vi.mock("../../api/config", () => ({
  default: {
    get: vi.fn(),
  },
}));

vi.mock("../../views/Collab/CollabRoom", () => ({
  default: ({ roomId, embedded }) => (
    <div data-testid="collab-room-view">
      CollabRoom:{roomId}:{String(Boolean(embedded))}
    </div>
  ),
}));

vi.mock("../../components/layout/Sidebar", () => ({
  default: () => <nav data-testid="sidebar" />,
}));

vi.mock("./CodeEditor", () => ({
  default: ({ projectId }) => (
    <div data-testid="project-code-editor">Editor:{projectId}</div>
  ),
}));

vi.mock("./OutputPanel", () => ({
  default: () => <div data-testid="project-output-panel" />,
}));

vi.mock("./ReviewPanel", () => ({
  default: () => <div data-testid="project-review-panel" />,
}));

vi.mock("../connections/ChatSection", () => ({
  default: () => <div data-testid="project-chat-section" />,
}));

vi.mock("../connections/CallingPage", () => ({
  AudioCallPage: () => null,
  VideoCallPage: () => null,
}));

vi.mock("../../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: true }),
}));

vi.mock("../../lib/notify", () => ({
  notify: vi.fn(),
}));

vi.mock("../../lib/sounds", () => ({
  createRingtoneLoop: () => ({ stop: vi.fn() }),
  playHorn: vi.fn(),
}));

const mockDispatch = vi.fn(() => ({
  unwrap: () =>
    Promise.resolve({
      _id: "proj-1",
      name: "Unified Alpha",
      code: "console.log(1);",
    }),
}));

vi.mock("../../store/hooks", () => ({
  useAppDispatch: () => mockDispatch,
  useAppSelector: (sel) =>
    sel({
      projects: {
        currentProject: { _id: "proj-1", name: "Unified Alpha" },
        projectData: { "proj-1": { messages: [] } },
        messages: [],
        isLoading: false,
      },
      auth: { user: { username: "alice" } },
      socket: { connected: true },
      call: { status: "IDLE" },
    }),
}));

describe("Project & Collab Workspace Consolidation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.matchMedia = vi.fn().mockImplementation(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  });

  it("switches /project/:id between Workspace and Live Collaboration modes using ensureProjectRoom", async () => {
    collabApi.ensureProjectRoom.mockResolvedValueOnce({
      room: { _id: "room-linked-1", linkedProjectId: "proj-1" },
    });

    render(
      <MemoryRouter initialEntries={["/project/proj-1"]}>
        <Routes>
          <Route path="/project/:id" element={<Project />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByTestId("project-code-editor")).toBeInTheDocument();
    const liveTab = screen.getByRole("tab", { name: /Live Collaboration/i });
    fireEvent.click(liveTab);

    await waitFor(() => {
      expect(collabApi.ensureProjectRoom).toHaveBeenCalledWith("proj-1");
    });
    expect(await screen.findByTestId("collab-room-view")).toHaveTextContent(
      "CollabRoom:room-linked-1:true",
    );
  });

  it("redirects /collab/:roomId with linkedProjectId to /project/:projectId?mode=collab", async () => {
    collabApi.getRoom.mockResolvedValueOnce({
      room: { _id: "room-linked-1", linkedProjectId: "proj-1" },
    });

    render(
      <MemoryRouter initialEntries={["/collab/room-linked-1"]}>
        <Routes>
          <Route path="/collab/:roomId" element={<CollabRouteEntry />} />
          <Route
            path="/project/:id"
            element={<div data-testid="redirected-project">Redirected</div>}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByTestId("redirected-project")).toBeInTheDocument();
  });

  it("redirects /collab/:projectId (when room 404s and project exists) to /project/:projectId?mode=collab", async () => {
    collabApi.getRoom.mockRejectedValueOnce({ response: { status: 404 } });
    api.get.mockResolvedValueOnce({ data: { project: { _id: "proj-99" } } });

    render(
      <MemoryRouter initialEntries={["/collab/proj-99"]}>
        <Routes>
          <Route path="/collab/:roomId" element={<CollabRouteEntry />} />
          <Route
            path="/project/:id"
            element={<div data-testid="redirected-project">Redirected</div>}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByTestId("redirected-project")).toBeInTheDocument();
  });

  it("renders standalone CollabRoom directly when room has no linkedProjectId", async () => {
    collabApi.getRoom.mockResolvedValueOnce({
      room: { _id: "room-standalone", linkedProjectId: null },
    });

    render(
      <MemoryRouter initialEntries={["/collab/room-standalone"]}>
        <Routes>
          <Route path="/collab/:roomId" element={<CollabRouteEntry />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByTestId("collab-room-view")).toHaveTextContent(
      "CollabRoom:room-standalone:false",
    );
  });

  it("prompts Accept & Join Room when /collab/:roomId returns 403 and user has a pending invitation", async () => {
    collabApi.getRoom.mockRejectedValueOnce({
      response: { status: 403, data: { message: "Access denied to this Collab room" } },
    });
    collabApi.listPendingInvitations.mockResolvedValueOnce({
      invitations: [
        {
          _id: "inv-pending-1",
          roomId: { _id: "room-403", name: "Pair Session" },
          invitedByName: "Alice",
        },
      ],
    });
    collabApi.acceptInvitationById.mockResolvedValueOnce({
      room: { _id: "room-403", linkedProjectId: null },
    });

    render(
      <MemoryRouter initialEntries={["/collab/room-403"]}>
        <Routes>
          <Route path="/collab/:roomId" element={<CollabRouteEntry />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByText("Pending Collab Invitation"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Accept & Join Room/i }));

    await waitFor(() => {
      expect(collabApi.acceptInvitationById).toHaveBeenCalledWith("inv-pending-1");
    });
    expect(await screen.findByTestId("collab-room-view")).toHaveTextContent(
      "CollabRoom:room-403:false",
    );
  });

  it("redirects to /project/:projectId?mode=collab&roomId=:roomId after accepting a project-linked invite", async () => {
    collabApi.getRoom.mockRejectedValueOnce({
      response: { status: 403, data: { message: "Access denied to this Collab room" } },
    });
    collabApi.listPendingInvitations.mockResolvedValueOnce({
      invitations: [
        {
          _id: "inv-proj-1",
          roomId: { _id: "room-proj-1", name: "Project Room" },
          invitedByName: "Alice",
        },
      ],
    });
    collabApi.acceptInvitationById.mockResolvedValueOnce({
      room: { _id: "room-proj-1", linkedProjectId: "proj-42" },
    });

    render(
      <MemoryRouter initialEntries={["/collab/room-proj-1"]}>
        <Routes>
          <Route path="/collab/:roomId" element={<CollabRouteEntry />} />
          <Route
            path="/project/:id"
            element={<div data-testid="accepted-project-collab">Opened Project Collab</div>}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByText("Pending Collab Invitation"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Accept & Join Room/i }));

    expect(await screen.findByTestId("accepted-project-collab")).toBeInTheDocument();
  });

  it("keeps CollabRoom UI mounted when fetchProject rejects while mode=collab&roomId is active", async () => {
    mockDispatch.mockImplementationOnce(() => ({
      unwrap: () => Promise.reject("Project not found"),
    }));

    render(
      <MemoryRouter initialEntries={["/project/proj-404?mode=collab&roomId=room-live-1"]}>
        <Routes>
          <Route path="/project/:id" element={<Project />} />
          <Route path="/" element={<div data-testid="home-redirect">Home</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByTestId("collab-room-view")).toHaveTextContent(
      "CollabRoom:room-live-1:true",
    );
    expect(screen.queryByTestId("home-redirect")).not.toBeInTheDocument();
  });
});
