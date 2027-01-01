import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockNavigate = vi.fn();
const mockMarkAsRead = vi.fn();
const mockMarkAllAsRead = vi.fn();
const mockDeleteNotification = vi.fn();
const mockRespondToNotification = vi.fn();

let mockNotifCtx = {
  notifications: [],
  unreadCount: 0,
  loading: false,
  error: null,
  hasMore: false,
  refresh: vi.fn(),
  loadMore: vi.fn(),
  markAsRead: mockMarkAsRead,
  markAllAsRead: mockMarkAllAsRead,
  deleteNotification: mockDeleteNotification,
  respondToNotification: mockRespondToNotification,
};

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../../components/layout/AppShell", () => ({
  default: ({ title, actions, children }) => (
    <div>
      <h1>{title}</h1>
      <div>{actions}</div>
      <main>{children}</main>
    </div>
  ),
}));

vi.mock("../../context/NotificationContext", () => ({
  useNotifications: () => mockNotifCtx,
}));

import Notification from "./Notification";

describe("Notification Updates Center (/notifications)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockNotifCtx = {
      ...mockNotifCtx,
      notifications: [],
      unreadCount: 0,
      loading: false,
      error: null,
      hasMore: false,
    };
  });

  it("renders empty state when no notifications exist", () => {
    render(
      <MemoryRouter>
        <Notification />
      </MemoryRouter>,
    );
    expect(screen.getByText("No notifications yet")).toBeInTheDocument();
  });

  it("renders notifications, filter tabs, mark-as-read, and accept/decline actions", () => {
    mockNotifCtx = {
      ...mockNotifCtx,
      unreadCount: 1,
      notifications: [
        {
          _id: "n1",
          type: "friend_request",
          title: "New Friend Request",
          message: "Alice sent you a friend request.",
          actorName: "Alice",
          entityType: "friendship",
          entityId: "f1",
          actionStatus: "pending",
          route: "/collab",
          read: false,
          createdAt: "2027-01-01T10:00:00Z",
        },
        {
          _id: "n2",
          type: "chat_message",
          title: "New message from Bob",
          message: "Ready for pairing?",
          actorName: "Bob",
          route: "/chat",
          read: true,
          createdAt: "2027-01-01T09:00:00Z",
        },
      ],
    };

    render(
      <MemoryRouter>
        <Notification />
      </MemoryRouter>,
    );

    expect(screen.getByText("New Friend Request")).toBeInTheDocument();
    expect(screen.getByText("New message from Bob")).toBeInTheDocument();

    // Filter to Unread
    fireEvent.click(screen.getByRole("tab", { name: /Unread/i }));
    expect(screen.getByText("New Friend Request")).toBeInTheDocument();
    expect(screen.queryByText("New message from Bob")).not.toBeInTheDocument();

    // Accept actionable notification
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    expect(mockRespondToNotification).toHaveBeenCalledWith(
      expect.objectContaining({ _id: "n1" }),
      true,
    );

    // Mark all as read
    fireEvent.click(screen.getByRole("button", { name: /Mark all as read/i }));
    expect(mockMarkAllAsRead).toHaveBeenCalledTimes(1);
  });
});
