import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Check,
  Plus,
  Search,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import AppShell from "../../components/layout/AppShell";
import Badge from "../../components/ui/Badge";
import Card from "../../components/ui/Card";
import Modal from "../../components/ui/Modal";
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
    <AppShell
      eyebrow="Collaboration"
      title="Collab Rooms"
      subtitle="Real-time collaborative coding, shared cursors, chat, and WebRTC calls."
      actions={
        isTeamAdmin ? (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="h-9 px-4 rounded-full bg-[var(--cx-accent-lime)] text-black hover:brightness-95 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showCreate ? "Hide Form" : "New Collab Room"}</span>
          </button>
        ) : (
          <Badge tone="subtle">Team Admin required to create Team Rooms</Badge>
        )
      }
    >
      <div className="space-y-6">
        <Modal
          isOpen={showCreate && isTeamAdmin}
          onClose={() => setShowCreate(false)}
          title="Create Collab Room"
          subtitle="Start a real-time collaborative coding session."
          maxWidthClass="max-w-2xl"
        >
          <form onSubmit={handleCreateRoom} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--cx-text-secondary)] mb-1">
                  Room Name
                </label>
                <input
                  type="text"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="e.g. Graph Algorithms Pairing"
                  className="w-full px-3.5 py-2 rounded-[10px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--cx-text-secondary)] mb-1">
                  Language
                </label>
                <select
                  value={roomLang}
                  onChange={(e) => setRoomLang(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-[10px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                >
                  <option value="javascript">JavaScript</option>
                  <option value="typescript">TypeScript</option>
                  <option value="python">Python</option>
                  <option value="cpp">C++</option>
                  <option value="java">Java</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--cx-text-secondary)] mb-1">
                  Seed from Project (Optional)
                </label>
                <select
                  value={linkedProjectId}
                  onChange={(e) => setLinkedProjectId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-[10px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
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
              <label className="block text-xs font-medium text-[var(--cx-text-secondary)] mb-1">
                Description
              </label>
              <input
                type="text"
                value={roomDesc}
                onChange={(e) => setRoomDesc(e.target.value)}
                placeholder="Optional session notes"
                className="w-full px-3.5 py-2 rounded-[10px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-full border border-[var(--cx-border-default)] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2 rounded-full bg-[var(--cx-accent-lime)] text-black hover:brightness-95 text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {creating ? "Creating..." : "Create & Enter Room"}
              </button>
            </div>
          </form>
        </Modal>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Rooms List */}
          <Card className="lg:col-span-7 space-y-4">
            <div className="flex items-center gap-2">
              <Video className="w-4 h-4 text-[var(--cx-text-primary)]" />
              <h2 className="text-sm font-semibold tracking-tight">Authorized Rooms</h2>
            </div>
            {loading ? (
              <p className="text-xs text-[var(--cx-text-muted)]">Loading rooms...</p>
            ) : rooms.length === 0 ? (
              <p className="text-xs text-[var(--cx-text-muted)]">
                No Collab Rooms available yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {rooms.map((room) => (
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
                        {room.roomType === "team"
                          ? `Team: ${room.teamName}`
                          : "Individual Room"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/collab/${room._id}`)}
                      className="px-3.5 py-1.5 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] hover:bg-[var(--cx-cta-hover-bg)] text-xs font-medium cursor-pointer"
                    >
                      Join Room
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Friends Panel (Individual) or Team Context */}
          <Card className="lg:col-span-5 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--cx-text-primary)]" />
              <h2 className="text-sm font-semibold tracking-tight">
                {hasTeamSession ? "Team Collaboration" : "Friends"}
              </h2>
            </div>

            {hasTeamSession ? (
              <p className="text-xs text-[var(--cx-text-secondary)]">
                You are in Team Workspace mode ({user?.teamName}).{" "}
                {isTeamAdmin
                  ? "As Team Admin, you can create Team Collab Rooms and invite teammates."
                  : "You can join and collaborate in Team Collab Rooms created by your Team Admin."}
              </p>
            ) : (
              <>
                <form onSubmit={handleSearchUsers} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[var(--cx-text-muted)] absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Find friends by name or email..."
                      className="w-full pl-8 pr-3 py-2 rounded-[10px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] hover:border-[var(--cx-border-strong)] text-xs font-medium cursor-pointer"
                  >
                    Search
                  </button>
                </form>

                {searchResults.length > 0 && (
                  <div className="space-y-2 border-t border-[var(--cx-border-subtle)] pt-3">
                    {searchResults.map((u) => (
                      <div
                        key={u._id}
                        className="flex items-center justify-between text-xs p-2.5 rounded-[10px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)]"
                      >
                        <div className="min-w-0">
                          <div className="font-medium truncate">
                            {[u.firstName, u.lastName].filter(Boolean).join(" ") ||
                              u.emailId}
                          </div>
                          <div className="text-[11px] text-[var(--cx-text-muted)] truncate">
                            {u.emailId}
                          </div>
                        </div>
                        {!u.relation ? (
                          <button
                            type="button"
                            onClick={() => handleSendFriendRequest(u._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] text-[11px] cursor-pointer"
                          >
                            <UserPlus className="w-3 h-3" />
                            <span>Add</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[var(--cx-text-muted)] capitalize">
                            {u.relation.status}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {friends.incomingPending.length > 0 && (
                  <div className="space-y-2 border-t border-[var(--cx-border-subtle)] pt-3">
                    <h3 className="text-[11px] font-mono uppercase text-[var(--cx-text-muted)]">
                      Incoming Requests
                    </h3>
                    {friends.incomingPending.map((req) => (
                      <div
                        key={req.friendshipId}
                        className="flex items-center justify-between text-xs p-2.5 rounded-[10px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)]"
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
                            className="p-1.5 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] cursor-pointer"
                            aria-label="Accept friend"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleRespondFriend(req.friendshipId, false)
                            }
                            className="p-1.5 rounded-full border border-[var(--cx-border-default)] text-[var(--cx-text-secondary)] cursor-pointer"
                            aria-label="Reject friend"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2 border-t border-[var(--cx-border-subtle)] pt-3">
                  <h3 className="text-[11px] font-mono uppercase text-[var(--cx-text-muted)]">
                    Accepted Friends ({friends.accepted.length})
                  </h3>
                  {friends.accepted.length === 0 ? (
                    <p className="text-xs text-[var(--cx-text-muted)]">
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
                        <Badge tone="sage">Connected</Badge>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
};

export default CollabLobby;
