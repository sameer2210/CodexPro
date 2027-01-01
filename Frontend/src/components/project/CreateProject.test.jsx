import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockNavigate, mockDispatch, mockToast, mockCollabApi } = vi.hoisted(
  () => ({
    mockNavigate: vi.fn(),
    mockDispatch: vi.fn(),
    mockToast: {
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      warning: vi.fn(),
    },
    mockCollabApi: {
      listFriends: vi.fn(),
      searchUsers: vi.fn(),
      ensureProjectRoom: vi.fn(),
      createInvitation: vi.fn(),
    },
  }),
);

let mockReduxState = {
  auth: {
    isAuthenticated: true,
    user: { _id: "u1", firstName: "Sam", emailId: "sam@codex.dev" },
  },
  notifications: { unreadCount: 2, items: [] },
  socket: { connected: true },
};

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../../store/hooks", () => ({
  useAppSelector: (sel) => sel(mockReduxState),
  useAppDispatch: () => mockDispatch,
}));

vi.mock("../../store/slices/projectSlice", () => ({
  createProject: (payload) => ({ type: "projects/create", payload }),
}));

vi.mock("../../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: true, toggleTheme: vi.fn() }),
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    user: { _id: "u1", firstName: "Sam", emailId: "sam@codex.dev" },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}));

vi.mock("../../lib/notify", () => ({
  notify: mockToast,
}));

vi.mock("../../services/collabApi", () => ({
  default: mockCollabApi,
}));

vi.mock("../layout/Sidebar", () => ({
  default: () => <div data-testid="sidebar" />,
}));

vi.mock("../layout/GlobalCommandSearch", () => ({
  default: () => <div data-testid="global-command-search" />,
}));

import CreateProject from "./CreateProject";

const renderCreateProject = () =>
  render(
    <MemoryRouter>
      <CreateProject />
    </MemoryRouter>,
  );

describe("CreateProject (Create Collaboration Space)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCollabApi.listFriends.mockResolvedValue({
      accepted: [
        {
          friendshipId: "f1",
          status: "accepted",
          peer: {
            _id: "u2",
            firstName: "Ava",
            lastName: "Chen",
            emailId: "ava@codex.dev",
          },
        },
      ],
    });
    mockCollabApi.searchUsers.mockResolvedValue({ users: [] });
    mockDispatch.mockImplementation(() => ({
      unwrap: async () => ({ _id: "proj-1", name: "Graph Pod" }),
    }));
    mockCollabApi.ensureProjectRoom.mockResolvedValue({
      room: { _id: "room-1", name: "Graph Pod · Live Collab" },
    });
    mockCollabApi.createInvitation.mockResolvedValue({
      invitation: { _id: "inv-1", status: "pending" },
    });
  });

  it("renders centered modal, hides top-right header icons, and removes Stack Preset", async () => {
    renderCreateProject();

    const dialog = screen.getByRole("dialog", {
      name: /create collaboration space/i,
    });
    expect(dialog).toBeInTheDocument();

    // Header Notification & Theme icons are removed on this screen
    expect(
      screen.queryByRole("button", { name: /notifications/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /switch to light mode|switch to dark mode/i }),
    ).not.toBeInTheDocument();

    // Stack Preset and stack options are completely removed
    expect(screen.queryByText(/stack preset/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^React$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Next\.js$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Node\.js$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Python$/i)).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Ava Chen")).toBeInTheDocument();
    });
  });

  it("supports user search, multi-select, participant removal, and email invite", async () => {
    mockCollabApi.searchUsers.mockResolvedValue({
      users: [
        {
          _id: "u3",
          firstName: "Liam",
          lastName: "Patel",
          emailId: "liam@codex.dev",
          relation: null,
        },
      ],
    });

    renderCreateProject();

    await waitFor(() => {
      expect(screen.getByText("Ava Chen")).toBeInTheDocument();
    });

    // Select friend Ava Chen
    fireEvent.click(screen.getByRole("button", { name: /select ava chen/i }));

    // Search for Liam
    const searchInput = screen.getByLabelText(/search codex users by name or email/i);
    fireEvent.change(searchInput, { target: { value: "Liam" } });

    await waitFor(() => {
      expect(mockCollabApi.searchUsers).toHaveBeenCalledWith("Liam");
      expect(screen.getByText("Liam Patel")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /select liam patel/i }));

    // Add an external email invite
    fireEvent.change(searchInput, { target: { value: "guest@codex.dev" } });
    fireEvent.click(screen.getByRole("button", { name: /add email/i }));

    const selectedGroup = screen.getByLabelText(/selected participants/i);
    expect(within(selectedGroup).getByText("Ava Chen")).toBeInTheDocument();
    expect(within(selectedGroup).getByText("Liam Patel")).toBeInTheDocument();
    expect(within(selectedGroup).getByText("guest@codex.dev")).toBeInTheDocument();

    // Remove Liam Patel
    fireEvent.click(
      within(selectedGroup).getByRole("button", { name: /remove liam patel/i }),
    );
    expect(
      within(selectedGroup).queryByText("Liam Patel"),
    ).not.toBeInTheDocument();
  });

  it("creates space, sends invitations, and navigates to the new collab room", async () => {
    renderCreateProject();

    await waitFor(() => {
      expect(screen.getByText("Ava Chen")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/collaboration space name/i), {
      target: { value: "Graph Pod" },
    });
    fireEvent.click(screen.getByRole("button", { name: /select ava chen/i }));

    fireEvent.click(
      screen.getByRole("button", { name: /create space & send invitations/i }),
    );

    await waitFor(() => {
      expect(mockDispatch).toHaveBeenCalledTimes(1);
      expect(mockCollabApi.ensureProjectRoom).toHaveBeenCalledWith("proj-1");
      expect(mockCollabApi.createInvitation).toHaveBeenCalledWith("room-1", {
        inviteeUserId: "u2",
      });
      expect(mockNavigate).toHaveBeenCalledWith("/collab/room-1");
    });
  });

  it("handles partial invitation failures explicitly without silently redirecting", async () => {
    mockCollabApi.searchUsers.mockResolvedValue({
      users: [
        {
          _id: "u3",
          firstName: "Liam",
          lastName: "Patel",
          emailId: "liam@codex.dev",
          relation: null,
        },
      ],
    });
    mockCollabApi.createInvitation
      .mockResolvedValueOnce({ invitation: { _id: "inv-1" } })
      .mockRejectedValueOnce({
        response: { data: { message: "Active invitation already exists" } },
      });

    renderCreateProject();

    await waitFor(() => {
      expect(screen.getByText("Ava Chen")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/collaboration space name/i), {
      target: { value: "Graph Pod" },
    });
    fireEvent.click(screen.getByRole("button", { name: /select ava chen/i }));

    const searchInput = screen.getByLabelText(/search codex users by name or email/i);
    fireEvent.change(searchInput, { target: { value: "Liam" } });
    await waitFor(() => {
      expect(screen.getByText("Liam Patel")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /select liam patel/i }));

    fireEvent.click(
      screen.getByRole("button", { name: /create space & send invitations/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/collaboration space created with partial invitation failures/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/active invitation already exists/i),
      ).toBeInTheDocument();
    });

    expect(mockNavigate).not.toHaveBeenCalledWith("/collab/room-1");

    fireEvent.click(
      screen.getByRole("button", { name: /enter collaboration space/i }),
    );
    expect(mockNavigate).toHaveBeenCalledWith("/collab/room-1");
  });

  it("navigates back to dashboard on Cancel or Escape", () => {
    renderCreateProject();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(mockNavigate).toHaveBeenCalledWith("/dashboard");
  });
});
