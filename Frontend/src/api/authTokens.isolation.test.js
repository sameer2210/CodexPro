import { describe, expect, it, beforeEach } from "vitest";
import {
  clearAcademySession,
  clearTeamSession,
  getAuthTokenForUrl,
} from "./authTokens";

describe("Token Isolation & Context Separation", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("attaches only Team token to Team APIs and only Academy token to Individual APIs", () => {
    localStorage.setItem("codex_token", "team-jwt");
    localStorage.setItem("academy_token", "academy-jwt");

    expect(getAuthTokenForUrl("/projects/get-all")).toBe("team-jwt");
    expect(getAuthTokenForUrl("/auth/team/alpha/members")).toBe("team-jwt");
    expect(getAuthTokenForUrl("/user/getProfile")).toBe("academy-jwt");
    expect(getAuthTokenForUrl("/problem/getAllProblems")).toBe("academy-jwt");
  });

  it("clearing Team session does not clear Individual session and vice versa", () => {
    localStorage.setItem("codex_token", "team-jwt");
    localStorage.setItem("codex_team", "alpha");
    localStorage.setItem("academy_token", "academy-jwt");
    localStorage.setItem("academy_user", '{"firstName":"Alice"}');

    clearTeamSession();
    expect(localStorage.getItem("codex_token")).toBeNull();
    expect(localStorage.getItem("academy_token")).toBe("academy-jwt");

    localStorage.setItem("codex_token", "team-jwt");
    clearAcademySession();
    expect(localStorage.getItem("academy_token")).toBeNull();
    expect(localStorage.getItem("codex_token")).toBe("team-jwt");
  });
});
