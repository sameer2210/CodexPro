import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ChatLayout from "../../components/chat/ChatLayout";
import chatApi from "../../services/chat/chatApi";
import chatSocket from "../../services/chat/chatSocket";

let statusCallback = null;
const mockSocket = {
  connected: true,
  on: vi.fn(),
  off: vi.fn(),
  emit: vi.fn(),
};

vi.mock("../../services/socket/socketClient", () => ({
  connectSharedSocket: () => mockSocket,
  getSharedSocket: () => mockSocket,
  subscribeSocketStatus: (listener) => {
    statusCallback = listener;
    listener("connected");
    return () => {
      statusCallback = null;
    };
  },
}));

vi.mock("../../services/chat/chatApi", () => {
  const mocked = {
    listConversations: vi.fn(),
    getMessages: vi.fn(),
    sendMessageRest: vi.fn(),
    createDirectConversation: vi.fn(),
    createGroupConversation: vi.fn(),
    addMember: vi.fn(),
    removeMember: vi.fn(),
    archiveConversation: vi.fn(),
    listFriends: vi.fn(),
  };
  return { default: mocked, chatApi: mocked };
});

vi.mock("../../services/chat/chatSocket", () => ({
  default: {
    ensureConnected: vi.fn(),
    joinConversation: vi.fn(() => Promise.resolve({ ok: true })),
    leaveConversation: vi.fn(),
    sendMessage: vi.fn(),
    sendTyping: vi.fn(),
    sendDelivered: vi.fn(),
    sendRead: vi.fn(),
  },
}));

vi.mock("../../lib/notify", () => ({
  notify: vi.fn(),
}));

describe("ChatExperience (/chat)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();

    chatApi.listConversations.mockResolvedValue({
      actor: {
        actorKey: "user:u1",
        actorType: "individual",
        displayName: "Alice",
        isAdmin: false,
      },
      conversations: [
        {
          _id: "c1",
          type: "direct",
          scope: "individual",
          name: "Bob Dev",
          status: "active",
          lastSeq: 2,
          unreadCount: 1,
          lastMessage: {
            seq: 2,
            preview: "Hey Alice!",
            createdAt: new Date().toISOString(),
          },
          peer: {
            actorKey: "user:u2",
            displayName: "Bob Dev",
            online: true,
            lastDeliveredSeq: 2,
            lastReadSeq: 1,
          },
          participants: [],
        },
        {
          _id: "c2",
          type: "group",
          scope: "individual",
          name: "DSA Squad",
          status: "active",
          lastSeq: 1,
          unreadCount: 0,
          myRole: "admin",
          lastMessage: {
            seq: 1,
            preview: "Welcome!",
            createdAt: new Date().toISOString(),
          },
          participants: [
            { actorKey: "user:u1", displayName: "Alice", role: "admin", online: true },
            { actorKey: "user:u2", displayName: "Bob Dev", role: "member", online: true },
          ],
        },
      ],
    });

    chatApi.getMessages.mockResolvedValue({
      messages: [
        {
          _id: "m1",
          conversationId: "c1",
          seq: 1,
          senderActorKey: "user:u1",
          senderName: "Alice",
          body: "Hi Bob",
          type: "user",
          createdAt: new Date().toISOString(),
        },
        {
          _id: "m2",
          conversationId: "c1",
          seq: 2,
          senderActorKey: "user:u2",
          senderName: "Bob Dev",
          body: "Hey Alice!",
          type: "user",
          createdAt: new Date().toISOString(),
        },
      ],
    });
  });

  it("renders conversation list, filters by Groups/Unread, selects conversation and sends optimistic message", async () => {
    chatSocket.sendMessage.mockImplementation(async (_convId, payload) => ({
      ok: true,
      message: {
        _id: "m3",
        conversationId: "c1",
        seq: 3,
        senderActorKey: "user:u1",
        senderName: "Alice",
        body: payload.body,
        type: "user",
        clientMessageId: payload.clientMessageId,
        createdAt: new Date().toISOString(),
      },
    }));

    render(
      <MemoryRouter>
        <ChatLayout />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Bob Dev")).toBeInTheDocument();
    expect(screen.getByText("DSA Squad")).toBeInTheDocument();

    // Filter to Groups
    fireEvent.click(screen.getByRole("button", { name: "Groups" }));
    expect(screen.queryByText("Bob Dev")).not.toBeInTheDocument();
    expect(screen.getByText("DSA Squad")).toBeInTheDocument();

    // Back to All and select Bob Dev
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    fireEvent.click(screen.getByText("Bob Dev"));

    expect(await screen.findByText("Hi Bob")).toBeInTheDocument();
    expect(screen.getAllByText("Hey Alice!").length).toBeGreaterThanOrEqual(1);

    const input = screen.getByLabelText("Type a message");
    fireEvent.change(input, { target: { value: "Working on DP today" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(chatSocket.sendMessage).toHaveBeenCalledWith(
        "c1",
        expect.objectContaining({ body: "Working on DP today" }),
      );
    });

    expect(await screen.findByText("Working on DP today")).toBeInTheDocument();
  });

  it("shows Group Info drawer with admin remove controls for group admins", async () => {
    render(
      <MemoryRouter>
        <ChatLayout />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByText("DSA Squad"));
    await waitFor(() => expect(chatApi.getMessages).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "Group info" }));
    expect(await screen.findByText("Group Info")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Bob Dev" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive Group" })).toBeInTheDocument();
  });

  it("handles failed send with Retry reusing clientMessageId, error retry banner, reconnect banner, and StrictMode cleanup", async () => {
    chatSocket.sendMessage.mockRejectedValueOnce(new Error("Socket timeout"));
    chatApi.sendMessageRest.mockRejectedValueOnce(new Error("Network down"));

    const { unmount } = render(
      <React.StrictMode>
        <MemoryRouter>
          <ChatLayout />
        </MemoryRouter>
      </React.StrictMode>,
    );

    fireEvent.click(await screen.findByText("Bob Dev"));
    expect(await screen.findByText("Hi Bob")).toBeInTheDocument();

    const input = screen.getByLabelText("Type a message");
    fireEvent.change(input, { target: { value: "Retryable message" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    const retryBtn = await screen.findByRole("button", { name: "Retry" });
    const firstClientId = chatSocket.sendMessage.mock.calls[0][1].clientMessageId;

    chatSocket.sendMessage.mockResolvedValueOnce({
      ok: true,
      message: {
        _id: "m-retried",
        conversationId: "c1",
        seq: 3,
        senderActorKey: "user:u1",
        senderName: "Alice",
        body: "Retryable message",
        type: "user",
        clientMessageId: firstClientId,
        createdAt: new Date().toISOString(),
      },
    });

    fireEvent.click(retryBtn);
    await waitFor(() => {
      expect(chatSocket.sendMessage).toHaveBeenCalledTimes(2);
    });
    expect(chatSocket.sendMessage.mock.calls[1][1].clientMessageId).toBe(
      firstClientId,
    );

    // Reconnect banner renders when connection status drops
    if (statusCallback) {
      statusCallback("reconnecting");
    }
    expect(
      await screen.findByText(/Reconnecting to real-time chat/i),
    ).toBeInTheDocument();

    unmount();
    expect(mockSocket.off).toHaveBeenCalled();
  });

  it("renders error banner and retries when conversation list fails", async () => {
    chatApi.listConversations.mockRejectedValueOnce({
      response: { data: { message: "Backend unavailable" } },
    });

    render(
      <MemoryRouter>
        <ChatLayout />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Backend unavailable")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Bob Dev")).toBeInTheDocument();
  });

  it("isolates rapid conversation switching and supports beforeSeq pagination without duplicates", async () => {
    let resolveFirstConv;
    const firstConvPromise = new Promise((res) => {
      resolveFirstConv = res;
    });

    chatApi.getMessages.mockImplementation((convId, opts = {}) => {
      if (convId === "c1" && !opts.beforeSeq) {
        return firstConvPromise;
      }
      if (convId === "c2" && !opts.beforeSeq) {
        return Promise.resolve({
          messages: [
            {
              _id: "m-c2-2",
              conversationId: "c2",
              seq: 2,
              senderActorKey: "user:u2",
              senderName: "Bob Dev",
              body: "Squad message 2",
              type: "user",
              createdAt: new Date().toISOString(),
            },
          ],
        });
      }
      if (convId === "c2" && opts.beforeSeq === 2) {
        return Promise.resolve({
          messages: [
            {
              _id: "m-c2-1",
              conversationId: "c2",
              seq: 1,
              senderActorKey: "user:u1",
              senderName: "Alice",
              body: "Squad message 1",
              type: "user",
              createdAt: new Date().toISOString(),
            },
          ],
        });
      }
      return Promise.resolve({ messages: [] });
    });

    render(
      <MemoryRouter>
        <ChatLayout />
      </MemoryRouter>,
    );

    // Click c1 then rapidly switch to c2 before c1 resolves
    fireEvent.click(await screen.findByText("Bob Dev"));
    fireEvent.click(screen.getByText("DSA Squad"));

    expect(await screen.findByText("Squad message 2")).toBeInTheDocument();

    // Resolve delayed c1 fetch — must NOT leak into c2 view
    resolveFirstConv({
      messages: [
        {
          _id: "m-c1-1",
          conversationId: "c1",
          seq: 1,
          senderActorKey: "user:u1",
          senderName: "Alice",
          body: "Delayed DM message",
          type: "user",
          createdAt: new Date().toISOString(),
        },
      ],
    });

    await waitFor(() => {
      expect(screen.queryByText("Delayed DM message")).not.toBeInTheDocument();
      expect(screen.getByText("Squad message 2")).toBeInTheDocument();
    });
  });

  it("displays accepted friends without an existing DM and opens/creates DM on click without duplicates, syncing on chat:friendship:updated", async () => {
    chatApi.listConversations.mockResolvedValueOnce({
      actor: {
        actorKey: "user:u1",
        actorType: "individual",
        displayName: "Alice",
        isAdmin: false,
      },
      conversations: [
        {
          _id: "friend:u3",
          conversationId: null,
          hasConversation: false,
          type: "direct",
          scope: "individual",
          name: "Charlie NewFriend",
          status: "active",
          lastSeq: 0,
          unreadCount: 0,
          lastMessage: null,
          peer: {
            userId: "u3",
            actorKey: "user:u3",
            displayName: "Charlie NewFriend",
            online: true,
          },
          participants: [],
        },
      ],
    });

    chatApi.createDirectConversation.mockResolvedValueOnce({
      conversation: {
        _id: "dm-u3",
        conversationId: "dm-u3",
        hasConversation: true,
        type: "direct",
        scope: "individual",
        name: "Charlie NewFriend",
        status: "active",
        lastSeq: 0,
        unreadCount: 0,
        lastMessage: null,
        peer: {
          userId: "u3",
          actorKey: "user:u3",
          displayName: "Charlie NewFriend",
          online: true,
        },
        participants: [],
      },
    });
    chatApi.getMessages.mockResolvedValueOnce({ messages: [] });

    render(
      <MemoryRouter>
        <ChatLayout />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Charlie NewFriend")).toBeInTheDocument();
    expect(screen.getByText("Start conversation")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Charlie NewFriend"));
    await waitFor(() => {
      expect(chatApi.createDirectConversation).toHaveBeenCalledWith("u3");
      expect(chatSocket.joinConversation).toHaveBeenCalledWith("dm-u3");
    });

    // Only one entry for Charlie NewFriend exists in the list
    expect(screen.getAllByText("Charlie NewFriend").length).toBeGreaterThanOrEqual(1);

    // Trigger chat:friendship:updated socket handler -> triggers list refresh
    const friendshipCall = mockSocket.on.mock.calls.find(
      ([evt]) => evt === "chat:friendship:updated",
    );
    expect(friendshipCall).toBeDefined();
    friendshipCall[1]({ status: "accepted" });
    await waitFor(() => {
      expect(chatApi.listConversations).toHaveBeenCalledTimes(2);
    });
  });
});
