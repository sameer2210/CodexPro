import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const {
  mockNavigate,
  mockAxiosGet,
  mockAxiosPost,
  mockDiscoverUsers,
  mockSendFriendRequest,
  mockAcceptFriendRequest,
  mockRejectFriendRequest,
  mockCreateDirectConversation,
} = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockAxiosGet: vi.fn(),
  mockAxiosPost: vi.fn(),
  mockDiscoverUsers: vi.fn(),
  mockSendFriendRequest: vi.fn(),
  mockAcceptFriendRequest: vi.fn(),
  mockRejectFriendRequest: vi.fn(),
  mockCreateDirectConversation: vi.fn(),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock("../../utils/axiosClient", () => ({
  default: {
    get: (...args) => mockAxiosGet(...args),
    post: (...args) => mockAxiosPost(...args),
    delete: vi.fn(),
  },
}));

vi.mock("../../services/collabApi", () => ({
  default: {
    discoverUsers: (...args) => mockDiscoverUsers(...args),
    sendFriendRequest: (...args) => mockSendFriendRequest(...args),
    acceptFriendRequest: (...args) => mockAcceptFriendRequest(...args),
    rejectFriendRequest: (...args) => mockRejectFriendRequest(...args),
  },
}));

vi.mock("../../services/chat/chatApi", () => ({
  chatApi: {
    createDirectConversation: (...args) => mockCreateDirectConversation(...args),
  },
}));

vi.mock("react-redux", () => ({
  useSelector: (sel) =>
    sel({
      auth: { isAuthenticated: false, user: null, token: null },
      notifications: { unreadCount: 0, items: [] },
      socket: { connected: false },
    }),
  useDispatch: () => vi.fn(),
}));

vi.mock("../../store/hooks", () => ({
  useAppSelector: (sel) =>
    sel({
      auth: { isAuthenticated: false, user: null },
      notifications: { unreadCount: 0, items: [] },
      socket: { connected: false },
    }),
  useAppDispatch: () => vi.fn(),
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    user: { _id: "u1", firstName: "Sam", emailId: "sam@codex.dev" },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}));

vi.mock("../../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: true, toggleTheme: vi.fn() }),
}));

vi.mock("../../hooks/useToast", () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock("../../utils/socket", () => ({
  initializeSocket: () => null,
  getSocket: () => null,
}));

vi.mock("../layout/Sidebar", () => ({
  default: () => <div data-testid="sidebar" />,
}));

vi.mock("../layout/GlobalCommandSearch", () => ({
  default: () => <div data-testid="global-command-search" />,
}));

import DiscussPage from "./DiscussPage";

describe("DiscussPage (/discuss) — Creation Fix & Community Discovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAxiosGet.mockResolvedValue({ data: { discussions: [] } });
    mockAxiosPost.mockResolvedValue({
      data: {
        discussion: {
          _id: "d1",
          title: "DP on Trees",
          content: "How to optimize?",
          author: { _id: "u1", firstName: "Sam" },
          upvotes: [],
          downvotes: [],
          createdAt: new Date().toISOString(),
        },
      },
    });
    mockDiscoverUsers.mockResolvedValue({
      users: [
        {
          _id: "u2",
          firstName: "Ava",
          lastName: "Chen",
          username: "avac",
          bio: "Backend & Graphs",
          skills: ["Node.js", "Graphs"],
          relation: null,
        },
        {
          _id: "u3",
          firstName: "Liam",
          lastName: "Patel",
          username: "liamp",
          bio: "Frontend & UI",
          skills: ["React"],
          relation: { friendshipId: "f3", status: "accepted", direction: "outgoing" },
        },
      ],
      pagination: { page: 1, limit: 8, total: 2, hasMore: false },
    });
    mockSendFriendRequest.mockResolvedValue({
      friendship: { _id: "f2", status: "pending" },
    });
    mockCreateDirectConversation.mockResolvedValue({
      conversation: { _id: "conv-3" },
    });
  });

  it("opens CreateDiscussionModal for Individual authenticated users on New Discussion and Start a Discussion without redirecting", async () => {
    render(
      <MemoryRouter>
        <DiscussPage />
      </MemoryRouter>,
    );

    const startBtn = await screen.findByRole("button", {
      name: /start a discussion/i,
    });
    fireEvent.click(startBtn);

    expect(mockNavigate).not.toHaveBeenCalledWith("/login");
    expect(mockNavigate).not.toHaveBeenCalledWith("/dashboard");
    expect(
      screen.getByRole("heading", { name: /create new discussion/i }),
    ).toBeInTheDocument();

    // Close modal and test New Discussion button
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    fireEvent.click(screen.getByRole("button", { name: /new discussion/i }));
    expect(
      screen.getByRole("heading", { name: /create new discussion/i }),
    ).toBeInTheDocument();
  });

  it("renders community user discovery, sends connection requests, and starts chat for connected users", async () => {
    render(
      <MemoryRouter>
        <DiscussPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Ava Chen")).toBeInTheDocument();
    expect(screen.getByText("@avac")).toBeInTheDocument();
    expect(screen.getByText("Liam Patel")).toBeInTheDocument();

    // Connect with Ava -> Request Sent
    const connectBtn = screen.getByRole("button", { name: /^connect$/i });
    fireEvent.click(connectBtn);

    await waitFor(() => {
      expect(mockSendFriendRequest).toHaveBeenCalledWith("u2");
      expect(screen.getByText("Request Sent")).toBeInTheDocument();
    });

    // Message connected user Liam -> navigates to /chat?conversation=conv-3
    const msgBtn = screen.getByRole("button", { name: /message/i });
    fireEvent.click(msgBtn);

    await waitFor(() => {
      expect(mockCreateDirectConversation).toHaveBeenCalledWith("u3");
      expect(mockNavigate).toHaveBeenCalledWith("/chat?conversation=conv-3");
    });
  });
});
