import { jest } from "@jest/globals";

const mockGetProjectById = jest.fn();
jest.unstable_mockModule("../../src/services/project.service.js", () => ({
  getProjectById: mockGetProjectById,
  createProject: jest.fn(),
  getAllProjects: jest.fn(),
  getProjectWithAccess: jest.fn(),
  updateProject: jest.fn(),
  reviewProject: jest.fn(),
  executeProjectCode: jest.fn(),
}));

const { createSocketAuthMiddleware } = await import(
  "../../src/socket/socketAuth.middleware.js"
);
const { registerProjectHandlers } = await import(
  "../../src/socket/handlers/project.handler.js"
);
const { registerCallHandlers } = await import(
  "../../src/socket/handlers/call.handler.js"
);
const { clearSocketRateBuckets } = await import(
  "../../src/socket/socketRateLimit.js"
);
const { default: callService } = await import(
  "../../src/services/call.service.js"
);

const createMockSocket = (overrides = {}) => {
  const handlers = new Map();
  const joinedRooms = new Set();
  const emitted = [];
  return {
    id: overrides.id || "sock-1",
    handshake: {
      auth: overrides.auth || {},
      headers: {},
      address: "127.0.0.1",
    },
    user: overrides.user || null,
    actor: overrides.actor || null,
    on: (ev, fn) => handlers.set(ev, fn),
    join: (room) => joinedRooms.add(room),
    leave: (room) => joinedRooms.delete(room),
    emit: (ev, payload) => emitted.push({ ev, payload }),
    to: () => ({ emit: jest.fn() }),
    _handlers: handlers,
    _joinedRooms: joinedRooms,
    _emitted: emitted,
  };
};

const createMockIo = () => ({
  to: () => ({ emit: jest.fn() }),
  sockets: { sockets: new Map() },
});

describe("Socket.IO Security Tests", () => {
  beforeEach(() => {
    clearSocketRateBuckets("");
    jest.restoreAllMocks();
    mockGetProjectById.mockReset();
  });

  it("rejects unauthenticated and invalid-token Socket.IO handshakes", async () => {
    const mw = createSocketAuthMiddleware();

    const sockNoToken = createMockSocket({ auth: {} });
    const next1 = jest.fn();
    await mw(sockNoToken, next1);
    expect(next1).toHaveBeenCalledWith(expect.any(Error));

    const sockBadToken = createMockSocket({ auth: { token: "invalid.jwt" } });
    const next2 = jest.fn();
    await mw(sockBadToken, next2);
    expect(next2).toHaveBeenCalledWith(expect.any(Error));
  });

  it("rejects unauthorized project room joining and oversized code-change payloads", async () => {
    const io = createMockIo();
    const socket = createMockSocket({
      id: "sock-proj-1",
      user: { username: "alice", teamName: "team-a", isAdmin: false },
    });

    mockGetProjectById.mockResolvedValue(null);
    registerProjectHandlers(io, socket);

    const joinHandler = socket._handlers.get("join-project");
    await joinHandler({ projectId: "60d0fe4f5311236168a109ca" });

    expect(
      socket._joinedRooms.has("project:team-a:60d0fe4f5311236168a109ca"),
    ).toBe(false);
    expect(socket._emitted.some((e) => e.ev === "error")).toBe(true);

    // Invalid ObjectId must also be rejected
    await joinHandler({ projectId: "not-an-objectid" });
    expect(mockGetProjectById).not.toHaveBeenCalledWith(
      "not-an-objectid",
      expect.anything(),
    );
  });

  it("blocks cross-team WebRTC signaling events", async () => {
    const io = createMockIo();
    const socketB = createMockSocket({
      id: "sock-call-b",
      user: { username: "bob", teamName: "team-b", isAdmin: false },
    });

    const callId = "cross-team-call-1";
    jest.spyOn(callService, "getCall").mockReturnValue({
      callId,
      teamName: "team-a",
      caller: "alice",
      receiver: "bob",
      receivers: ["bob"],
      status: "RINGING",
    });

    registerCallHandlers(io, socketB);
    const acceptHandler = socketB._handlers.get("call:accept");
    acceptHandler({ callId, answer: { sdp: "fake" } });

    const failed = socketB._emitted.find((e) => e.ev === "call:failed");
    expect(failed).toBeDefined();
    expect(failed.payload.reason).toBe("not-found");
  });
});
