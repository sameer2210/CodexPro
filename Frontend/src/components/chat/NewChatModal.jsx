import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import chatApi from "../../services/chat/chatApi";
import { notify } from "../../lib/notify";

export default function NewChatModal({
  isOpen,
  onClose,
  actor,
  onCreated,
}) {
  const isTeam = actor?.actorType === "team";
  const [mode, setMode] = useState(isTeam ? "group" : "direct");
  const [friends, setFriends] = useState([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupDescription, setGroupDescription] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [memberUsernamesText, setMemberUsernamesText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMode(isTeam ? "group" : "direct");
  }, [isTeam]);

  useEffect(() => {
    if (!isOpen || isTeam) return;
    setLoadingFriends(true);
    chatApi
      .listFriends()
      .then((res) => {
        setFriends(res.accepted || []);
      })
      .catch(() => {
        setFriends([]);
      })
      .finally(() => setLoadingFriends(false));
  }, [isOpen, isTeam]);

  if (!isOpen) return null;

  const toggleUserSelection = (userId) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  };

  const handleStartDirect = async (targetUserId) => {
    setSubmitting(true);
    try {
      const res = await chatApi.createDirectConversation(targetUserId);
      onCreated(res.conversation);
      onClose();
    } catch (err) {
      notify(err?.response?.data?.message || "Unable to start chat", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!groupName.trim()) {
      notify("Group name is required", "error");
      return;
    }
    setSubmitting(true);
    try {
      const payload = isTeam
        ? {
            name: groupName.trim(),
            description: groupDescription.trim(),
            memberUsernames: memberUsernamesText
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          }
        : {
            name: groupName.trim(),
            description: groupDescription.trim(),
            participantIds: selectedUserIds,
          };
      const res = await chatApi.createGroupConversation(payload);
      setGroupName("");
      setGroupDescription("");
      setSelectedUserIds([]);
      setMemberUsernamesText("");
      onCreated(res.conversation);
      onClose();
    } catch (err) {
      notify(err?.response?.data?.message || "Unable to create group", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Start new conversation"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#141416] border border-[#232326] text-[#F4F4F5] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#232326] flex items-center justify-between">
          <h3 className="text-base font-semibold">New Conversation</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isTeam && (
          <div className="px-5 pt-3 flex gap-2">
            <button
              type="button"
              onClick={() => setMode("direct")}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                mode === "direct"
                  ? "bg-[#2563EB] text-white"
                  : "bg-[#1C1C1F] text-[#A1A1AA]"
              }`}
            >
              Direct Message
            </button>
            <button
              type="button"
              onClick={() => setMode("group")}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                mode === "group"
                  ? "bg-[#2563EB] text-white"
                  : "bg-[#1C1C1F] text-[#A1A1AA]"
              }`}
            >
              Create Group
            </button>
          </div>
        )}

        <div className="p-5">
          {mode === "direct" && !isTeam ? (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {loadingFriends ? (
                <p className="text-xs text-[#A1A1AA]">Loading friends...</p>
              ) : friends.length === 0 ? (
                <p className="text-xs text-[#A1A1AA]">
                  No accepted friends yet. Accept a friend request to start a
                  direct chat.
                </p>
              ) : (
                friends.map((f) => {
                  const friendUser = f.peer || f.friend || f.user || f;
                  const uid = friendUser._id || f.friendId;
                  const label =
                    [friendUser.firstName, friendUser.lastName]
                      .filter(Boolean)
                      .join(" ") ||
                    friendUser.emailId ||
                    "Friend";
                  return (
                    <button
                      key={uid}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleStartDirect(uid)}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#0E0E10] border border-[#232326] hover:border-[#2563EB] flex items-center justify-between text-left cursor-pointer"
                    >
                      <span className="text-sm font-medium">{label}</span>
                      <span className="text-xs text-[#60A5FA]">Message</span>
                    </button>
                  );
                })
              )}
            </div>
          ) : (
            <form onSubmit={handleCreateGroup} className="space-y-3">
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">
                  Group Name
                </label>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="e.g. DSA Study Squad"
                  className="w-full px-3 py-2 rounded-lg bg-[#0E0E10] border border-[#232326] text-sm text-[#F4F4F5] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">
                  Description (optional)
                </label>
                <input
                  type="text"
                  value={groupDescription}
                  onChange={(e) => setGroupDescription(e.target.value)}
                  placeholder="Topic or team purpose"
                  className="w-full px-3 py-2 rounded-lg bg-[#0E0E10] border border-[#232326] text-sm text-[#F4F4F5] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              {isTeam ? (
                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">
                    Member usernames (comma-separated, leave blank for all team)
                  </label>
                  <input
                    type="text"
                    value={memberUsernamesText}
                    onChange={(e) => setMemberUsernamesText(e.target.value)}
                    placeholder="alice, bob"
                    className="w-full px-3 py-2 rounded-lg bg-[#0E0E10] border border-[#232326] text-sm text-[#F4F4F5] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">
                    Select Friends
                  </label>
                  <div className="max-h-36 overflow-y-auto space-y-1.5">
                    {friends.map((f) => {
                      const friendUser = f.peer || f.friend || f.user || f;
                      const uid = friendUser._id || f.friendId;
                      const checked = selectedUserIds.includes(uid);
                      const label =
                        [friendUser.firstName, friendUser.lastName]
                          .filter(Boolean)
                          .join(" ") ||
                        friendUser.emailId ||
                        "Friend";
                      return (
                        <label
                          key={uid}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#0E0E10] border border-[#232326] text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleUserSelection(uid)}
                          />
                          <span>{label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Creating..." : "Create Group"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
