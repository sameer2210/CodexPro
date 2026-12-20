import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearAcademySession,
  clearTeamSession,
  emitAuthSessionChange,
  getValidAuthToken,
  setActiveAuthContext,
} from "../../api/authTokens";
import {
  connectSharedSocket,
  disconnectSharedSocket,
  getSharedSocket,
  resetSharedSocketForTests,
} from "./socketClient";

const makeJwt = (expOffsetSec) => {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(
    JSON.stringify({ _id: "u1", exp: Math.floor(Date.now() / 1000) + expOffsetSec }),
  );
  return `${header}.${payload}.sig`;
};

const mockIo = vi.fn(() => ({
  connected: true,
  auth: {},
  io: { on: vi.fn(), off: vi.fn() },
  on: vi.fn(),
  off: vi.fn(),
  removeAllListeners: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
}));

vi.mock("socket.io-client", () => ({
  io: (...args) => mockIo(...args),
}));

describe("socketClient auth lifecycle", () => {
  beforeEach(() => {
    localStorage.clear();
    resetSharedSocketForTests();
    mockIo.mockClear();
  });

  it("refuses to connect with an expired JWT and returns null", () => {
    localStorage.setItem("academy_token", makeJwt(-60));
    expect(getValidAuthToken()).toBeNull();
    expect(connectSharedSocket()).toBeNull();
    expect(mockIo).not.toHaveBeenCalled();
  });

  it("connects with valid academy_token, updates on refresh event, and disconnects on logout", () => {
    const tok1 = makeJwt(300);
    const tok2 = makeJwt(600);
    localStorage.setItem("academy_token", tok1);
    setActiveAuthContext("academy");

    const sock = connectSharedSocket();
    expect(sock).toBeTruthy();
    expect(mockIo).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ auth: { token: tok1 } }),
    );

    localStorage.setItem("academy_token", tok2);
    emitAuthSessionChange({ type: "refreshed", context: "academy" });
    expect(mockIo).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({ auth: { token: tok2 } }),
    );

    clearAcademySession();
    expect(getSharedSocket()).toBeNull();
  });

  it("respects active team context when both tokens are valid and disconnects on team clear", () => {
    const acad = makeJwt(300);
    const team = makeJwt(300);
    localStorage.setItem("academy_token", acad);
    localStorage.setItem("codex_token", team);
    setActiveAuthContext("team");

    connectSharedSocket();
    expect(mockIo).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ auth: { token: team } }),
    );

    clearTeamSession();
    disconnectSharedSocket();
    expect(getSharedSocket()).toBeNull();
  });
});
