import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Check,
  Clock,
  Loader2,
  MessageSquare,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import collabApi from "../../services/collabApi";
import { chatApi } from "../../services/chat/chatApi";
import { useToast } from "../../hooks/useToast";
import Card from "../ui/Card";
import Button from "../ui/Button";
import Badge from "../ui/Badge";

const getInitials = (firstName, lastName, username) => {
  const parts = [firstName, lastName].filter(Boolean);
  if (parts.length > 0) {
    return parts
      .map((p) => p.trim()[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }
  return (username || "U").trim().slice(0, 2).toUpperCase();
};

const CommunityDiscovery = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [users, setUsers] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [busyMap, setBusyMap] = useState({});

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const fetchUsers = useCallback(
    async (targetPage = 1, append = false) => {
      try {
        if (append) setLoadingMore(true);
        else setLoading(true);
        setError(null);

        const data = await collabApi.discoverUsers({
          q: debouncedQuery,
          page: targetPage,
          limit: 8,
        });

        const incoming = Array.isArray(data?.users) ? data.users : [];
        setUsers((prev) => (append ? [...prev, ...incoming] : incoming));
        setPage(data?.pagination?.page || targetPage);
        setHasMore(Boolean(data?.pagination?.hasMore));
        setTotal(Number(data?.pagination?.total || incoming.length));
      } catch (err) {
        setError(
          err?.response?.data?.message || "Failed to load community members.",
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [debouncedQuery],
  );

  useEffect(() => {
    fetchUsers(1, false);
  }, [fetchUsers]);

  const setUserBusy = (userId, isBusy) => {
    setBusyMap((prev) => ({ ...prev, [userId]: isBusy }));
  };

  const updateUserRelation = (userId, nextRelation) => {
    setUsers((prev) =>
      prev.map((u) =>
        String(u._id) === String(userId) ? { ...u, relation: nextRelation } : u,
      ),
    );
  };

  const handleConnect = async (targetUser) => {
    if (busyMap[targetUser._id]) return;
    setUserBusy(targetUser._id, true);
    try {
      const res = await collabApi.sendFriendRequest(targetUser._id);
      const friendshipId = res?.friendship?._id || res?.friendshipId || null;
      updateUserRelation(targetUser._id, {
        friendshipId,
        status: "pending",
        direction: "outgoing",
      });
      showToast("Connection request sent", "success");
    } catch (err) {
      showToast(
        err?.response?.data?.message || "Unable to send connection request",
        "error",
      );
    } finally {
      setUserBusy(targetUser._id, false);
    }
  };

  const handleAccept = async (targetUser) => {
    const friendshipId = targetUser?.relation?.friendshipId;
    if (!friendshipId || busyMap[targetUser._id]) return;
    setUserBusy(targetUser._id, true);
    try {
      await collabApi.acceptFriendRequest(friendshipId);
      updateUserRelation(targetUser._id, {
        friendshipId,
        status: "accepted",
        direction: "incoming",
      });
      showToast("Connection accepted", "success");
    } catch (err) {
      showToast(
        err?.response?.data?.message || "Unable to accept request",
        "error",
      );
    } finally {
      setUserBusy(targetUser._id, false);
    }
  };

  const handleReject = async (targetUser) => {
    const friendshipId = targetUser?.relation?.friendshipId;
    if (!friendshipId || busyMap[targetUser._id]) return;
    setUserBusy(targetUser._id, true);
    try {
      await collabApi.rejectFriendRequest(friendshipId);
      updateUserRelation(targetUser._id, null);
      showToast("Connection request declined", "info");
    } catch (err) {
      showToast(
        err?.response?.data?.message || "Unable to decline request",
        "error",
      );
    } finally {
      setUserBusy(targetUser._id, false);
    }
  };

  const handleStartChat = async (targetUser) => {
    if (busyMap[targetUser._id]) return;
    setUserBusy(targetUser._id, true);
    try {
      const res = await chatApi.createDirectConversation(targetUser._id);
      const convId = res?.conversation?._id || res?._id;
      if (convId) {
        navigate(`/chat?conversation=${convId}`);
      } else {
        navigate("/chat");
      }
    } catch (err) {
      showToast(
        err?.response?.data?.message || "Unable to start conversation",
        "error",
      );
    } finally {
      setUserBusy(targetUser._id, false);
    }
  };

  return (
    <Card className="mt-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-base font-semibold text-[var(--cx-text-primary)] flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--cx-accent-lime)]" />
            Community Members
          </h2>
          <p className="text-xs text-[var(--cx-text-secondary)] mt-0.5">
            Discover registered CodeX developers, connect, and start direct conversations.
            {total > 0 ? ` (${total} developers)` : ""}
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[var(--cx-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or username..."
            aria-label="Search community members"
            className="w-full pl-8 pr-3 py-2 rounded-full bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] outline-none focus:border-[var(--cx-border-strong)]"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-3.5 mb-4 flex items-center justify-between gap-3"
        >
          <span className="text-xs text-[var(--cx-status-error)]">{error}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchUsers(1, false)}
          >
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-44 rounded-2xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)] animate-pulse"
            />
          ))}
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-2xl border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] p-8 text-center">
          <p className="text-xs text-[var(--cx-text-secondary)]">
            {debouncedQuery
              ? `No community members found matching "${debouncedQuery}".`
              : "No other community members available yet."}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {users.map((member) => {
              const fullName =
                [member.firstName, member.lastName].filter(Boolean).join(" ").trim() ||
                "CodeX Developer";
              const relation = member.relation;
              const status = relation?.status || null;
              const direction = relation?.direction || null;
              const isBusy = Boolean(busyMap[member._id]);

              return (
                <div
                  key={member._id}
                  className="rounded-2xl border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] hover:border-[var(--cx-border-default)] p-4 flex flex-col justify-between gap-3 transition-colors"
                >
                  <div className="space-y-2.5 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-full overflow-hidden border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] flex items-center justify-center shrink-0">
                          {member.profileImage ? (
                            <img
                              src={member.profileImage}
                              alt={fullName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-xs font-bold text-[var(--cx-text-primary)]">
                              {getInitials(
                                member.firstName,
                                member.lastName,
                                member.username,
                              )}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--cx-text-primary)] truncate">
                            {fullName}
                          </p>
                          {member.username && (
                            <p className="text-[11px] font-mono text-[var(--cx-text-muted)] truncate">
                              @{member.username.replace(/^@/, "")}
                            </p>
                          )}
                        </div>
                      </div>

                      {status === "accepted" && (
                        <Badge variant="lime" size="sm">
                          Connected
                        </Badge>
                      )}
                    </div>

                    {member.bio && (
                      <p className="text-[11px] text-[var(--cx-text-secondary)] line-clamp-2">
                        {member.bio}
                      </p>
                    )}

                    {Array.isArray(member.skills) && member.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {member.skills.slice(0, 3).map((skill) => (
                          <span
                            key={skill}
                            className="px-2 py-0.5 rounded-full text-[10px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] text-[var(--cx-text-secondary)]"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[var(--cx-border-subtle)] flex items-center gap-2">
                    {status === "accepted" ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStartChat(member)}
                        className="w-full h-8 px-3 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] hover:bg-[var(--cx-cta-hover-bg)] text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Message</span>
                      </button>
                    ) : status === "pending" && direction === "outgoing" ? (
                      <button
                        type="button"
                        disabled
                        className="w-full h-8 px-3 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] text-[var(--cx-text-secondary)] text-[11px] font-medium inline-flex items-center justify-center gap-1.5 opacity-80"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Request Sent</span>
                      </button>
                    ) : status === "pending" && direction === "incoming" ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAccept(member)}
                          className="flex-1 h-8 px-2.5 rounded-full bg-[var(--cx-accent-lime)] text-black hover:brightness-95 text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Accept Request</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleReject(member)}
                          aria-label={`Reject request from ${fullName}`}
                          className="h-8 px-2.5 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] text-[var(--cx-text-secondary)] hover:text-[var(--cx-status-error)] text-[11px] font-medium inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleConnect(member)}
                        className="w-full h-8 px-3 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] hover:border-[var(--cx-border-strong)] text-[var(--cx-text-primary)] text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <UserPlus className="w-3.5 h-3.5" />
                        )}
                        <span>Connect</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {hasMore && (
            <div className="mt-5 flex justify-center">
              <Button
                variant="outline"
                size="sm"
                onClick={() => fetchUsers(page + 1, true)}
                disabled={loadingMore}
              >
                {loadingMore ? "Loading..." : "Load More Members"}
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
};

export default CommunityDiscovery;
