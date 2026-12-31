import {
  AcademicCapIcon,
  ArrowRightIcon,
  CodeBracketSquareIcon,
  PlusIcon,
  TrophyIcon,
  UserGroupIcon,
  VideoCameraIcon,
} from "@heroicons/react/24/outline";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getAcademyToken, getTeamToken } from "../api/authTokens";
import api from "../api/config";
import AppShell from "../components/layout/AppShell";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import TeamInvitationsModal from "../components/project/TeamInvitationsModal";
import { useTheme } from "../context/ThemeContext";
import { notify } from "../lib/notify";
import collabApi from "../services/collabApi";
import { useAppSelector } from "../store/hooks";

const SHORTCUT_CONTAINERS = [
  {
    key: "study",
    title: "Study Dashboard",
    subtitle: "Structured Learning Workspace",
    description:
      "DSA Practice Set, Prephub roadmaps, System Design modules, Planly, and Visualizer.",
    route: "/study",
    cta: "Open Study",
    icon: AcademicCapIcon,
    badge: "DSA · System Design",
    accentTone: "var(--cx-accent-sky)",
  },
  {
    key: "arena",
    title: "Arena Dashboard",
    subtitle: "Problem of the Day & Contests",
    description:
      "Compete in live coding contests, solve the daily challenge, and climb leaderboards.",
    route: "/arena",
    cta: "Enter Arena",
    icon: TrophyIcon,
    badge: "Contests · POTD",
    accentTone: "var(--cx-accent-lime)",
  },
];

const MainDashboard = () => {
  const { user, isAuthenticated: reduxIsAuth } = useAppSelector(
    (state) => state.auth,
  );
  const hasTeamSession = Boolean(getTeamToken() || reduxIsAuth);
  const hasAcademySession = Boolean(getAcademyToken());
  const navigate = useNavigate();

  const { isDarkMode } = useTheme();
  const [inviteModalOpen, setInviteModalOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [projects, setProjects] = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [friendsData, setFriendsData] = useState({
    accepted: [],
    incomingPending: [],
  });
  const [teamMembers, setTeamMembers] = useState([]);
  const [actorInfo, setActorInfo] = useState(null);

  const displayName = useMemo(() => {
    if (hasTeamSession && user?.username) return user.username;
    try {
      const academy = JSON.parse(localStorage.getItem("academy_user") || "null");
      if (academy?.firstName) return academy.firstName;
    } catch {
      /* ignore */
    }
    return user?.username || "Developer";
  }, [hasTeamSession, user]);

  const isTeamAdmin = useMemo(() => {
    if (!hasTeamSession) return true;
    return Boolean(actorInfo?.isAdmin ?? user?.isAdmin);
  }, [hasTeamSession, actorInfo, user]);

  const loadDashboard = useCallback(async () => {
    if (!hasTeamSession && !hasAcademySession) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    try {
      const requests = [
        collabApi.listRooms(),
        collabApi.listPendingInvitations(),
        api.get("/projects/get-all").then((r) => r.data),
      ];

      if (hasTeamSession && user?.teamName) {
        requests.push(
          api
            .get(`/auth/team/${encodeURIComponent(user.teamName)}/members`)
            .then((r) => r.data),
        );
      } else if (!hasTeamSession && hasAcademySession) {
        requests.push(collabApi.listFriends());
      } else {
        requests.push(Promise.resolve(null));
      }

      const [roomsRes, invitesRes, projectsRes, socialRes] =
        await Promise.allSettled(requests);

      if (roomsRes.status === "fulfilled") {
        setRooms(roomsRes.value?.rooms || []);
        if (roomsRes.value?.actor) setActorInfo(roomsRes.value.actor);
      } else if (roomsRes.reason?.response?.status === 401) {
        setError("Session expired. Please sign in again.");
      }

      if (invitesRes.status === "fulfilled") {
        setPendingInvites(invitesRes.value?.invitations || []);
      }

      if (projectsRes.status === "fulfilled") {
        const list =
          projectsRes.value?.projects || projectsRes.value?.data || [];
        setProjects(Array.isArray(list) ? list : []);
      }

      if (socialRes.status === "fulfilled" && socialRes.value) {
        if (hasTeamSession) {
          setTeamMembers(socialRes.value?.members || []);
        } else {
          setFriendsData({
            accepted: socialRes.value?.accepted || [],
            incomingPending: socialRes.value?.incomingPending || [],
          });
        }
      }
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load dashboard data");
    } finally {
      setLoading(false);
    }
  }, [hasTeamSession, hasAcademySession, user?.teamName]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleRespondFriend = async (friendshipId, accept) => {
    try {
      if (accept) await collabApi.acceptFriendRequest(friendshipId);
      else await collabApi.rejectFriendRequest(friendshipId);
      notify(accept ? "Friend request accepted" : "Request declined", "success");
      await loadDashboard();
    } catch (err) {
      notify(err?.response?.data?.message || "Action failed", "error");
    }
  };

  const handleRespondRoomInvite = async (invitationId, accept) => {
    try {
      if (accept) {
        const res = await collabApi.acceptInvitationById(invitationId);
        setPendingInvites((prev) => prev.filter((i) => i._id !== invitationId));
        notify("Joined Collab Room", "success");
        if (res?.room?._id) {
          navigate(`/collab/${res.room._id}`);
          return;
        }
      } else {
        await collabApi.rejectInvitationById(invitationId);
        setPendingInvites((prev) => prev.filter((i) => i._id !== invitationId));
        notify("Invitation declined", "info");
      }
      await loadDashboard();
    } catch (err) {
      notify(
        err?.response?.data?.message || "Unable to respond to invitation",
        "error",
      );
    }
  };

  const workspaceEyebrow = hasTeamSession
    ? `Team Workspace${user?.teamName ? ` · ${user.teamName}` : ""}`
    : "Individual Workspace";

  return (
    <AppShell
      eyebrow={workspaceEyebrow}
      title={`Welcome back, ${displayName}`}
      subtitle="Manage your collaborative rooms, projects, invitations, and learning tracks."
      actions={
        <>
          {hasTeamSession && user?.teamName && isTeamAdmin && (
            <button
              type="button"
              onClick={() => setInviteModalOpen(true)}
              className="h-9 px-4 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)] hover:border-[var(--cx-border-strong)] text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <UserGroupIcon className="w-3.5 h-3.5" />
              Share & Invite
            </button>
          )}
          {isTeamAdmin && (
            <button
              type="button"
              onClick={() => navigate("/collab/create")}
              className="h-9 px-4 rounded-full bg-[var(--cx-accent-lime)] text-black hover:brightness-95 text-xs font-medium transition-all cursor-pointer inline-flex items-center gap-1.5"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              Create Collab Room
            </button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/chat")}
          >
            Messages
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/create-project")}
          >
            <CodeBracketSquareIcon className="w-3.5 h-3.5 mr-1.5" />
            New Project
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {error && (
          <div
            role="alert"
            className="rounded-[15px] border border-[#EF4444]/30 bg-[#EF4444]/10 p-4 flex items-center justify-between gap-4"
          >
            <p className="text-xs text-[var(--cx-status-error)]">{error}</p>
            <button
              type="button"
              onClick={loadDashboard}
              className="px-3 py-1.5 rounded-full bg-[#EF4444]/15 text-[var(--cx-status-error)] text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Primary Grid: Collab Rooms + Social / Invitations */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <VideoCameraIcon className="w-4 h-4 text-[var(--cx-text-primary)]" />
                <h2 className="text-sm font-semibold tracking-tight">Collab Rooms</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate("/collab")}
                className="text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] underline underline-offset-4 cursor-pointer"
              >
                Open Lobby →
              </button>
            </div>

            {loading ? (
              <div className="space-y-2.5">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-14 rounded-[12px] bg-[var(--cx-bg-muted)] animate-pulse"
                  />
                ))}
              </div>
            ) : rooms.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-[var(--cx-border-default)] p-6 text-center space-y-2.5">
                <p className="text-xs text-[var(--cx-text-secondary)]">
                  {hasTeamSession && !isTeamAdmin
                    ? "No active Team Collab Rooms yet. Ask your Team Admin to create one."
                    : "No Collab Rooms yet. Start a real-time coding session with friends or teammates."}
                </p>
                {isTeamAdmin && (
                  <Button
                    size="sm"
                    onClick={() => navigate("/collab/create")}
                  >
                    Create Room
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {rooms.slice(0, 4).map((room) => (
                  <div
                    key={room._id}
                    className="p-3.5 rounded-[12px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium truncate">
                          {room.name}
                        </span>
                        <Badge tone={room.status === "active" ? "lime" : "subtle"}>
                          {room.status}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-[var(--cx-text-muted)] mt-0.5">
                        {room.language} ·{" "}
                        {(room.participants || []).filter((p) => p.status === "active")
                          .length}{" "}
                        members
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/collab/${room._id}`)}
                      className="px-3.5 py-1.5 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] text-xs font-medium hover:bg-[var(--cx-cta-hover-bg)] transition-colors cursor-pointer"
                    >
                      Open
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="lg:col-span-5 space-y-5">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <UserGroupIcon className="w-4 h-4 text-[var(--cx-text-primary)]" />
                  <h2 className="text-sm font-semibold tracking-tight">
                    {hasTeamSession ? "Team Activity" : "Friends & Connections"}
                  </h2>
                </div>
                {!hasTeamSession && (
                  <button
                    type="button"
                    onClick={() => navigate("/collab")}
                    className="text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] underline underline-offset-4 cursor-pointer"
                  >
                    Manage Friends
                  </button>
                )}
              </div>

              {hasTeamSession ? (
                teamMembers.length === 0 ? (
                  <p className="text-xs text-[var(--cx-text-secondary)]">
                    No team members loaded.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--cx-border-subtle)] max-h-40 overflow-y-auto">
                    {teamMembers.slice(0, 6).map((m) => (
                      <div
                        key={m._id || m.username}
                        className="flex items-center justify-between text-xs py-2"
                      >
                        <span className="font-medium truncate">{m.username}</span>
                        <span
                          className={`text-[11px] ${
                            m.isActive
                              ? "text-[var(--cx-status-success)] font-medium"
                              : "text-[var(--cx-text-muted)]"
                          }`}
                        >
                          {m.isActive ? "Active" : "Offline"}
                        </span>
                      </div>
                    ))}
                  </div>
                )
              ) : friendsData.accepted.length === 0 ? (
                <p className="text-xs text-[var(--cx-text-secondary)]">
                  No accepted friends yet. Search and add friends in Collab Lobby.
                </p>
              ) : (
                <div className="divide-y divide-[var(--cx-border-subtle)] max-h-40 overflow-y-auto">
                  {friendsData.accepted.slice(0, 5).map((f) => (
                    <div
                      key={f.friendshipId}
                      className="flex items-center justify-between text-xs py-2"
                    >
                      <span className="font-medium truncate">
                        {[f.peer?.firstName, f.peer?.lastName]
                          .filter(Boolean)
                          .join(" ") || f.peer?.emailId}
                      </span>
                      <Badge tone="sage">Friend</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[var(--cx-border-subtle)]">
              <h3 className="text-[11px] font-mono uppercase tracking-wider text-[var(--cx-text-muted)] mb-2.5">
                Pending Invitations
              </h3>
              {pendingInvites.length === 0 &&
              friendsData.incomingPending.length === 0 ? (
                <p className="text-xs text-[var(--cx-text-secondary)]">
                  No pending invitations.
                </p>
              ) : (
                <div className="space-y-2">
                  {friendsData.incomingPending.map((req) => (
                    <div
                      key={req.friendshipId}
                      className="p-2.5 rounded-[12px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate">
                        Friend request from{" "}
                        <strong>
                          {req.peer?.firstName || req.peer?.emailId}
                        </strong>
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleRespondFriend(req.friendshipId, true)
                          }
                          className="px-2.5 py-1 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] text-[11px] font-medium cursor-pointer"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleRespondFriend(req.friendshipId, false)
                          }
                          className="px-2.5 py-1 rounded-full border border-[var(--cx-border-default)] text-[var(--cx-text-secondary)] text-[11px] cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                  {pendingInvites.map((inv) => (
                    <div
                      key={inv._id}
                      className="p-2.5 rounded-[12px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate">
                        Room invite:{" "}
                        <strong>{inv.roomId?.name || "Collab Room"}</strong>
                      </span>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRespondRoomInvite(inv._id, true)}
                          className="px-2.5 py-1 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] text-[11px] font-medium cursor-pointer"
                        >
                          Accept & View
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRespondRoomInvite(inv._id, false)}
                          className="px-2.5 py-1 rounded-full border border-[var(--cx-border-default)] text-[var(--cx-text-secondary)] text-[11px] cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Recent Projects */}
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold tracking-tight">Recent Projects</h2>
            <button
              type="button"
              onClick={() => navigate("/create-project")}
              className="text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] underline underline-offset-4 cursor-pointer"
            >
              Create Project →
            </button>
          </div>
          {projects.length === 0 ? (
            <p className="text-xs text-[var(--cx-text-secondary)]">
              No persistent projects yet. Create a project to save code and AI reviews.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {projects.slice(0, 4).map((proj) => (
                <button
                  key={proj._id}
                  type="button"
                  onClick={() => navigate(`/project/${proj._id}`)}
                  className="text-left p-3.5 rounded-[12px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)] hover:border-[var(--cx-border-strong)] transition-colors cursor-pointer"
                >
                  <div className="text-sm font-medium truncate">{proj.name}</div>
                  <div className="text-[11px] mt-1 text-[var(--cx-text-muted)]">
                    {proj.ownerType === "individual" ? "Personal" : proj.teamName}
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>

        {/* Learning & Competition Shortcuts (Loopsii Quick-Start Strip) */}
        <section
          aria-label="Workspace Shortcuts"
          className="rounded-[16px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] p-5"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-3 flex flex-col justify-between p-2">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold tracking-tight">
                  Welcome to CodeX
                </h2>
                <p className="text-xs text-[var(--cx-text-secondary)]">
                  Jump into structured DSA practice or live Arena contests.
                </p>
              </div>
              <span className="text-[11px] font-mono text-[var(--cx-text-muted)] mt-4">
                Workspaces · 2/2
              </span>
            </div>

            <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {SHORTCUT_CONTAINERS.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.key}
                    className="rounded-[14px] p-4 border border-[var(--cx-border-subtle)] flex flex-col justify-between gap-4 text-black transition-transform duration-200 hover:-translate-y-0.5"
                    style={{
                      backgroundColor:
                        card.key === "study"
                          ? "var(--cx-accent-sky-soft)"
                          : "var(--cx-bg-elevated)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className={card.key === "study" ? "text-black" : "text-[var(--cx-text-primary)]"}>
                        <h3 className="text-base font-medium tracking-[-0.02em]">
                          {card.title}
                        </h3>
                        <p className={`text-xs mt-1 ${card.key === "study" ? "text-black/70" : "text-[var(--cx-text-secondary)]"}`}>
                          {card.description}
                        </p>
                      </div>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/85 text-black border border-black/10 flex-shrink-0">
                        {card.badge}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <div className="w-8 h-8 rounded-full bg-white/80 flex items-center justify-center text-black">
                        <Icon className="w-4 h-4" />
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate(card.route)}
                        className="px-4 py-1.5 rounded-full bg-[var(--cx-accent-lime)] text-black hover:brightness-95 text-xs font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        <span>{card.cta}</span>
                        <ArrowRightIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {hasTeamSession && user?.teamName && (
        <TeamInvitationsModal
          teamName={user.teamName}
          isOpen={inviteModalOpen}
          onClose={() => setInviteModalOpen(false)}
          isDarkMode={isDarkMode}
        />
      )}
    </AppShell>
  );
};

export default MainDashboard;
