import {
  AcademicCapIcon,
  ArrowRightIcon,
  Bars3Icon,
  CodeBracketSquareIcon,
  MoonIcon,
  PlusIcon,
  SunIcon,
  TrophyIcon,
  UserGroupIcon,
  VideoCameraIcon,
} from "@heroicons/react/24/outline";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Sidebar from "../components/layout/Sidebar";
import api, { getAcademyToken, getTeamToken } from "../api/config";
import collabApi from "../services/collabApi";
import { useTheme } from "../context/ThemeContext";
import { useAppSelector } from "../store/hooks";
import { notify } from "../lib/notify";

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
  },
];

const MainDashboard = () => {
  const { user, isAuthenticated: reduxIsAuth } = useAppSelector(
    (state) => state.auth,
  );
  const hasTeamSession = Boolean(getTeamToken() || reduxIsAuth);
  const hasAcademySession = Boolean(getAcademyToken());
  const { isDarkMode, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [isLargeScreen, setIsLargeScreen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(isLargeScreen);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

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

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const listener = () => setIsLargeScreen(media.matches);
    media.addListener(listener);
    return () => media.removeListener(listener);
  }, []);

  useEffect(() => {
    if (isLargeScreen && isMobileSidebarOpen) {
      setIsMobileSidebarOpen(false);
    }
  }, [isLargeScreen, isMobileSidebarOpen]);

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
    if (!hasTeamSession) return true; // Individual users can always create individual rooms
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

  const surfaceClass = isDarkMode
    ? "bg-[#141416] border-[#232326] text-[#F4F4F5]"
    : "bg-white border-black/10 text-[#0B0E11]";
  const subTextClass = isDarkMode ? "text-[#A1A1AA]" : "text-black/65";

  return (
    <div
      className={`min-h-screen relative overflow-hidden transition-colors duration-300 ${
        isDarkMode ? "bg-[#0A0A0B] text-[#F4F4F5]" : "bg-[#F4F4F5] text-[#0B0E11]"
      }`}
    >
      {isMobileSidebarOpen && !isLargeScreen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {!isLargeScreen && (
        <div className="fixed inset-y-0 left-0 z-50 lg:hidden">
          <Sidebar
            isCollapsed={false}
            isMobile={true}
            isOpen={isMobileSidebarOpen}
            onClose={() => setIsMobileSidebarOpen(false)}
          />
        </div>
      )}

      <div className="hidden lg:block fixed inset-y-0 left-0 z-40">
        <Sidebar
          isCollapsed={isSidebarCollapsed}
          onHoverExpand={() => setIsSidebarCollapsed(false)}
          onHoverCollapse={() => setIsSidebarCollapsed(true)}
        />
      </div>

      <main
        style={{ marginLeft: isLargeScreen ? 80 : 0 }}
        className="relative z-10 p-4 sm:p-6 lg:p-10 min-h-screen min-w-0 max-w-7xl mx-auto space-y-6"
      >
        {/* Welcome / Profile Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className={`lg:hidden p-2.5 rounded-xl border ${
                isDarkMode ? "border-[#232326] bg-[#141416]" : "border-black/10 bg-white"
              }`}
              aria-label="Open sidebar"
            >
              <Bars3Icon className="w-5 h-5" />
            </button>
            <div>
              <p className="text-xs font-mono uppercase tracking-widest text-[#2563EB]">
                {hasTeamSession
                  ? `Team Workspace${user?.teamName ? ` · ${user.teamName}` : ""}`
                  : "Individual Workspace"}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-0.5">
                Welcome back, {displayName}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {isTeamAdmin && (
              <button
                type="button"
                onClick={() => navigate("/collab/create")}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <PlusIcon className="w-4 h-4" />
                <span>Create Collab Room</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate("/chat")}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${surfaceClass}`}
            >
              <span>Messages</span>
            </button>
            <button
              type="button"
              onClick={() => navigate("/create-project")}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${surfaceClass}`}
            >
              <CodeBracketSquareIcon className="w-4 h-4" />
              <span>New Project</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className={`p-2.5 rounded-lg border transition-colors cursor-pointer ${surfaceClass}`}
              aria-label="Toggle theme"
            >
              {isDarkMode ? (
                <SunIcon className="w-4 h-4 text-amber-400" />
              ) : (
                <MoonIcon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-center justify-between gap-4">
            <p className="text-xs text-rose-300">{error}</p>
            <button
              type="button"
              onClick={loadDashboard}
              className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-200 text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Primary Grid: Collab Rooms + Recent Projects */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Collab Rooms */}
          <section className={`lg:col-span-7 rounded-xl border p-5 ${surfaceClass}`}>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <VideoCameraIcon className="w-4 h-4 text-[#2563EB]" />
                <h2 className="text-sm font-semibold">Collab Rooms</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate("/collab")}
                className="text-xs text-[#2563EB] hover:underline font-medium cursor-pointer"
              >
                Open Lobby →
              </button>
            </div>

            {loading ? (
              <div className="space-y-2.5">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-14 rounded-lg bg-[#1C1C1F]/60 animate-pulse"
                  />
                ))}
              </div>
            ) : rooms.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#232326] p-6 text-center space-y-2">
                <p className={`text-xs ${subTextClass}`}>
                  {hasTeamSession && !isTeamAdmin
                    ? "No active Team Collab Rooms yet. Ask your Team Admin to create one."
                    : "No Collab Rooms yet. Start a real-time coding session with friends or teammates."}
                </p>
                {isTeamAdmin && (
                  <button
                    type="button"
                    onClick={() => navigate("/collab/create")}
                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
                  >
                    Create Room
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {rooms.slice(0, 4).map((room) => (
                  <div
                    key={room._id}
                    className="p-3 rounded-lg border border-[#232326] bg-[#0E0E10]/70 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium truncate">
                          {room.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            room.status === "active"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-zinc-500/15 text-zinc-400"
                          }`}
                        >
                          {room.status}
                        </span>
                      </div>
                      <p className={`text-[11px] ${subTextClass}`}>
                        {room.language} ·{" "}
                        {(room.participants || []).filter((p) => p.status === "active")
                          .length}{" "}
                        members
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/collab/${room._id}`)}
                      className="px-3 py-1.5 rounded-lg bg-[#1C1C1F] hover:bg-[#2563EB] text-xs font-medium transition-colors cursor-pointer"
                    >
                      Open
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Friends / Team Presence + Pending Invitations */}
          <section className={`lg:col-span-5 rounded-xl border p-5 space-y-5 ${surfaceClass}`}>
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <UserGroupIcon className="w-4 h-4 text-[#2563EB]" />
                  <h2 className="text-sm font-semibold">
                    {hasTeamSession ? "Team Activity" : "Friends & Connections"}
                  </h2>
                </div>
                {!hasTeamSession && (
                  <button
                    type="button"
                    onClick={() => navigate("/collab")}
                    className="text-xs text-[#2563EB] hover:underline font-medium cursor-pointer"
                  >
                    Manage Friends
                  </button>
                )}
              </div>

              {hasTeamSession ? (
                teamMembers.length === 0 ? (
                  <p className={`text-xs ${subTextClass}`}>
                    No team members loaded.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {teamMembers.slice(0, 6).map((m) => (
                      <div
                        key={m._id || m.username}
                        className="flex items-center justify-between text-xs py-1.5 border-b border-[#232326]/60 last:border-0"
                      >
                        <span className="font-medium truncate">{m.username}</span>
                        <span
                          className={`text-[11px] ${
                            m.isActive ? "text-emerald-400" : subTextClass
                          }`}
                        >
                          {m.isActive ? "Active" : "Offline"}
                        </span>
                      </div>
                    ))}
                  </div>
                )
              ) : friendsData.accepted.length === 0 ? (
                <p className={`text-xs ${subTextClass}`}>
                  No accepted friends yet. Search and add friends in Collab Lobby.
                </p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {friendsData.accepted.slice(0, 5).map((f) => (
                    <div
                      key={f.friendshipId}
                      className="flex items-center justify-between text-xs py-1.5 border-b border-[#232326]/60 last:border-0"
                    >
                      <span className="font-medium truncate">
                        {[f.peer?.firstName, f.peer?.lastName]
                          .filter(Boolean)
                          .join(" ") || f.peer?.emailId}
                      </span>
                      <span className="text-[11px] text-emerald-400">Friend</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Pending Invitations & Friend Requests */}
            <div className="pt-3 border-t border-[#232326]">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#71717A] mb-2.5">
                Pending Invitations
              </h3>
              {pendingInvites.length === 0 &&
              friendsData.incomingPending.length === 0 ? (
                <p className={`text-xs ${subTextClass}`}>
                  No pending invitations.
                </p>
              ) : (
                <div className="space-y-2">
                  {friendsData.incomingPending.map((req) => (
                    <div
                      key={req.friendshipId}
                      className="p-2.5 rounded-lg bg-[#0E0E10] border border-[#232326] flex items-center justify-between gap-2 text-xs"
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
                          className="px-2 py-1 rounded bg-[#2563EB] text-white text-[11px] cursor-pointer"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleRespondFriend(req.friendshipId, false)
                          }
                          className="px-2 py-1 rounded bg-[#1C1C1F] text-[#A1A1AA] text-[11px] cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                  {pendingInvites.map((inv) => (
                    <div
                      key={inv._id}
                      className="p-2.5 rounded-lg bg-[#0E0E10] border border-[#232326] flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate">
                        Room invite:{" "}
                        <strong>{inv.roomId?.name || "Collab Room"}</strong>
                      </span>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRespondRoomInvite(inv._id, true)}
                          className="px-2 py-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium cursor-pointer"
                        >
                          Accept & View
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRespondRoomInvite(inv._id, false)}
                          className="px-2 py-1 rounded bg-[#1C1C1F] text-[#A1A1AA] hover:text-[#F4F4F5] text-[11px] cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Recent Projects */}
        <section className={`rounded-xl border p-5 ${surfaceClass}`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Recent Projects</h2>
            <button
              type="button"
              onClick={() => navigate("/create-project")}
              className="text-xs text-[#2563EB] hover:underline font-medium cursor-pointer"
            >
              Create Project →
            </button>
          </div>
          {projects.length === 0 ? (
            <p className={`text-xs ${subTextClass}`}>
              No persistent projects yet. Create a project to save code and AI reviews.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {projects.slice(0, 4).map((proj) => (
                <button
                  key={proj._id}
                  type="button"
                  onClick={() => navigate(`/project/${proj._id}`)}
                  className="text-left p-3.5 rounded-lg border border-[#232326] bg-[#0E0E10]/70 hover:border-[#323236] transition-colors cursor-pointer"
                >
                  <div className="text-sm font-medium truncate">{proj.name}</div>
                  <div className={`text-[11px] mt-1 ${subTextClass}`}>
                    {proj.ownerType === "individual" ? "Personal" : proj.teamName}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Learning & Competition Shortcuts (Study, Arena) */}
        <section aria-label="Workspace Shortcuts">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {SHORTCUT_CONTAINERS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.key}
                  className={`rounded-xl border p-5 flex flex-col justify-between transition-colors ${surfaceClass} hover:border-[#323236]`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <div className="w-10 h-10 rounded-lg bg-[#1C1C1F] border border-[#232326] flex items-center justify-center">
                        <Icon className="w-5 h-5 text-[#2563EB]" />
                      </div>
                      <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full border border-[#232326] text-[#A1A1AA]">
                        {card.badge}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold tracking-tight">
                      {card.title}
                    </h3>
                    <p className="text-xs text-[#2563EB] mt-0.5">{card.subtitle}</p>
                    <p className={`text-xs leading-relaxed mt-2 ${subTextClass}`}>
                      {card.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(card.route)}
                    className="mt-5 w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[#1C1C1F] hover:bg-[#2563EB] text-[#F4F4F5] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <span>{card.cta}</span>
                    <ArrowRightIcon className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};

export default MainDashboard;
