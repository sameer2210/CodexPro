import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Plus,
  Search,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import Sidebar from "../../components/layout/Sidebar";
import api, { getAcademyToken, getTeamToken } from "../../api/config";
import collabApi from "../../services/collabApi";
import { useAppSelector } from "../../store/hooks";
import { notify } from "../../lib/notify";

const CollabLobby = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated: reduxIsAuth } = useAppSelector(
    (state) => state.auth,
  );
  const hasTeamSession = Boolean(getTeamToken() || reduxIsAuth);
  const hasAcademySession = Boolean(getAcademyToken());

  const [isLargeScreen, setIsLargeScreen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(isLargeScreen);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [rooms, setRooms] = useState([]);
  const [actor, setActor] = useState(null);
  const [projects, setProjects] = useState([]);
  const [friends, setFriends] = useState({
    accepted: [],
    incomingPending: [],
    outgoingPending: [],
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(
    location.pathname === "/collab/create",
  );
  const [roomName, setRoomName] = useState("");
  const [roomDesc, setRoomDesc] = useState("");
  const [roomLang, setRoomLang] = useState("javascript");
  const [linkedProjectId, setLinkedProjectId] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setShowCreate(location.pathname === "/collab/create");
  }, [location.pathname]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const listener = () => setIsLargeScreen(media.matches);
    media.addListener(listener);
    return () => media.removeListener(listener);
  }, []);

  const isTeamAdmin = useMemo(() => {
    if (!hasTeamSession) return true;
    return Boolean(actor?.isAdmin ?? user?.isAdmin);
  }, [hasTeamSession, actor, user]);

  const loadLobby = useCallback(async () => {
    setLoading(true);
    try {
      const reqs = [
        collabApi.listRooms(),
        api.get("/projects/get-all").then((r) => r.data),
      ];
      if (!hasTeamSession && hasAcademySession) {
        reqs.push(collabApi.listFriends());
      } else {
        reqs.push(Promise.resolve(null));
      }

      const [roomsRes, projectsRes, friendsRes] = await Promise.allSettled(reqs);
      if (roomsRes.status === "fulfilled") {
        setRooms(roomsRes.value?.rooms || []);
        setActor(roomsRes.value?.actor || null);
      }
      if (projectsRes.status === "fulfilled") {
        const list =
          projectsRes.value?.projects || projectsRes.value?.data || [];
        setProjects(Array.isArray(list) ? list : []);
      }
      if (friendsRes.status === "fulfilled" && friendsRes.value) {
        setFriends({
          accepted: friendsRes.value.accepted || [],
          incomingPending: friendsRes.value.incomingPending || [],
          outgoingPending: friendsRes.value.outgoingPending || [],
        });
      }
    } finally {
      setLoading(false);
    }
  }, [hasTeamSession, hasAcademySession]);

  useEffect(() => {
    void loadLobby();
  }, [loadLobby]);

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!roomName.trim()) {
      notify("Room name is required", "warning");
      return;
    }
    setCreating(true);
    try {
      const res = await collabApi.createRoom({
        name: roomName.trim(),
        description: roomDesc.trim(),
        language: roomLang,
        linkedProjectId: linkedProjectId || undefined,
      });
      notify("Collab Room created", "success");
      navigate(`/collab/${res.room._id}`);
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to create room", "error");
    } finally {
      setCreating(false);
    }
  };

  const handleSearchUsers = async (e) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    try {
      const res = await collabApi.searchUsers(searchQuery.trim());
      setSearchResults(res.users || []);
    } catch (err) {
      notify(err?.response?.data?.message || "Search failed", "error");
    }
  };

  const handleSendFriendRequest = async (recipientId) => {
    try {
      await collabApi.sendFriendRequest(recipientId);
      notify("Friend request sent", "success");
      setSearchResults((prev) => prev.filter((u) => u._id !== recipientId));
      await loadLobby();
    } catch (err) {
      notify(err?.response?.data?.message || "Could not send request", "error");
    }
  };

  const handleRespondFriend = async (friendshipId, accept) => {
    try {
      if (accept) await collabApi.acceptFriendRequest(friendshipId);
      else await collabApi.rejectFriendRequest(friendshipId);
      notify(accept ? "Friend added" : "Request declined", "success");
      await loadLobby();
    } catch (err) {
      notify(err?.response?.data?.message || "Action failed", "error");
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-[#F4F4F5] flex">
      {!isLargeScreen && isMobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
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
        className="flex-1 p-4 sm:p-6 lg:p-10 max-w-7xl mx-auto space-y-6"
      >
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="p-2 rounded-lg bg-[#141416] border border-[#232326] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
              aria-label="Back to Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Collab Rooms</h1>
              <p className="text-xs text-[#A1A1AA]">
                Real-time collaborative coding, shared cursors, chat, and WebRTC calls
              </p>
            </div>
          </div>

          {isTeamAdmin ? (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{showCreate ? "Hide Form" : "New Collab Room"}</span>
            </button>
          ) : (
            <span className="px-3 py-1.5 rounded-lg bg-[#141416] border border-[#232326] text-[11px] text-[#A1A1AA]">
              Team Admin required to create Team Rooms
            </span>
          )}
        </header>

        {showCreate && isTeamAdmin && (
          <form
            onSubmit={handleCreateRoom}
            className="rounded-xl border border-[#232326] bg-[#141416] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Create Collab Room</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-[#71717A] hover:text-[#F4F4F5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">
                  Room Name
                </label>
                <input
                  type="text"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="e.g. Graph Algorithms Pairing"
                  className="w-full px-3 py-2 rounded-lg bg-[#0E0E10] border border-[#232326] text-xs text-[#F4F4F5]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">
                  Language
                </label>
                <select
                  value={roomLang}
                  onChange={(e) => setRoomLang(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0E0E10] border border-[#232326] text-xs text-[#F4F4F5]"
                >
                  <option value="javascript">JavaScript</option>
                  <option value="typescript">TypeScript</option>
                  <option value="python">Python</option>
                  <option value="cpp">C++</option>
                  <option value="java">Java</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">
                  Seed from Project (Optional)
                </label>
                <select
                  value={linkedProjectId}
                  onChange={(e) => setLinkedProjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0E0E10] border border-[#232326] text-xs text-[#F4F4F5]"
                >
                  <option value="">Blank Workspace</option>
                  {projects.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#A1A1AA] mb-1">
                Description
              </label>
              <input
                type="text"
                value={roomDesc}
                onChange={(e) => setRoomDesc(e.target.value)}
                placeholder="Optional session notes"
                className="w-full px-3 py-2 rounded-lg bg-[#0E0E10] border border-[#232326] text-xs text-[#F4F4F5]"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {creating ? "Creating..." : "Create & Enter Room"}
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Rooms List */}
          <section className="lg:col-span-7 rounded-xl border border-[#232326] bg-[#141416] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Video className="w-4 h-4 text-[#2563EB]" />
              <h2 className="text-sm font-semibold">Authorized Rooms</h2>
            </div>
            {loading ? (
              <p className="text-xs text-[#71717A]">Loading rooms...</p>
            ) : rooms.length === 0 ? (
              <p className="text-xs text-[#71717A]">
                No Collab Rooms available yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {rooms.map((room) => (
                  <div
                    key={room._id}
                    className="p-3.5 rounded-lg border border-[#232326] bg-[#0E0E10] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold truncate">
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
                      <p className="text-[11px] text-[#A1A1AA] mt-0.5">
                        {room.language} ·{" "}
                        {room.roomType === "team"
                          ? `Team: ${room.teamName}`
                          : "Individual Room"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/collab/${room._id}`)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                    >
                      Join Room
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Friends Panel (Individual) or Team Context */}
          <section className="lg:col-span-5 rounded-xl border border-[#232326] bg-[#141416] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#2563EB]" />
              <h2 className="text-sm font-semibold">
                {hasTeamSession ? "Team Collaboration" : "Friends"}
              </h2>
            </div>

            {hasTeamSession ? (
              <p className="text-xs text-[#A1A1AA]">
                You are in Team Workspace mode ({user?.teamName}).{" "}
                {isTeamAdmin
                  ? "As Team Admin, you can create Team Collab Rooms and invite teammates."
                  : "You can join and collaborate in Team Collab Rooms created by your Team Admin."}
              </p>
            ) : (
              <>
                <form onSubmit={handleSearchUsers} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Find friends by name or email..."
                      className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#0E0E10] border border-[#232326] text-xs text-[#F4F4F5]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-lg bg-[#1C1C1F] hover:bg-[#232326] text-xs font-semibold cursor-pointer"
                  >
                    Search
                  </button>
                </form>

                {searchResults.length > 0 && (
                  <div className="space-y-2 border-t border-[#232326] pt-3">
                    {searchResults.map((u) => (
                      <div
                        key={u._id}
                        className="flex items-center justify-between text-xs p-2 rounded-lg bg-[#0E0E10] border border-[#232326]"
                      >
                        <div className="min-w-0">
                          <div className="font-medium truncate">
                            {[u.firstName, u.lastName].filter(Boolean).join(" ") ||
                              u.emailId}
                          </div>
                          <div className="text-[11px] text-[#71717A] truncate">
                            {u.emailId}
                          </div>
                        </div>
                        {!u.relation ? (
                          <button
                            type="button"
                            onClick={() => handleSendFriendRequest(u._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#2563EB] text-white text-[11px] cursor-pointer"
                          >
                            <UserPlus className="w-3 h-3" />
                            <span>Add</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#A1A1AA] capitalize">
                            {u.relation.status}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {friends.incomingPending.length > 0 && (
                  <div className="space-y-2 border-t border-[#232326] pt-3">
                    <h3 className="text-[11px] font-semibold uppercase text-[#71717A]">
                      Incoming Requests
                    </h3>
                    {friends.incomingPending.map((req) => (
                      <div
                        key={req.friendshipId}
                        className="flex items-center justify-between text-xs p-2 rounded-lg bg-[#0E0E10] border border-[#232326]"
                      >
                        <span className="truncate">
                          {req.peer?.firstName || req.peer?.emailId}
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleRespondFriend(req.friendshipId, true)
                            }
                            className="p-1.5 rounded bg-[#2563EB] text-white cursor-pointer"
                            aria-label="Accept friend"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleRespondFriend(req.friendshipId, false)
                            }
                            className="p-1.5 rounded bg-[#1C1C1F] text-[#A1A1AA] cursor-pointer"
                            aria-label="Reject friend"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2 border-t border-[#232326] pt-3">
                  <h3 className="text-[11px] font-semibold uppercase text-[#71717A]">
                    Accepted Friends ({friends.accepted.length})
                  </h3>
                  {friends.accepted.length === 0 ? (
                    <p className="text-xs text-[#71717A]">
                      No accepted friends yet.
                    </p>
                  ) : (
                    friends.accepted.map((f) => (
                      <div
                        key={f.friendshipId}
                        className="flex items-center justify-between text-xs py-1.5"
                      >
                        <span className="truncate">
                          {[f.peer?.firstName, f.peer?.lastName]
                            .filter(Boolean)
                            .join(" ") || f.peer?.emailId}
                        </span>
                        <span className="text-[11px] text-emerald-400">
                          Connected
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};

export default CollabLobby;
