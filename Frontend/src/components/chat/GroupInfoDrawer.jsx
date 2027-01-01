import React, { useState } from "react";
import { Archive, Shield, Trash2, UserPlus, X } from "lucide-react";
import chatApi from "../../services/chat/chatApi";
import { notify } from "../../lib/notify";

export default function GroupInfoDrawer({
  isOpen,
  onClose,
  conversation,
  actor,
  onUpdated,
}) {
  const [newMemberInput, setNewMemberInput] = useState("");
  const [busy, setBusy] = useState(false);

  if (!isOpen || !conversation || conversation.type !== "group") return null;

  const isAdmin =
    conversation.scope === "team"
      ? Boolean(actor?.isAdmin)
      : conversation.myRole === "admin";

  const handleAddMember = async (e) => {
    e.preventDefault();
    const val = newMemberInput.trim();
    if (!val) return;
    setBusy(true);
    try {
      const payload =
        conversation.scope === "team" ? { username: val } : { userId: val };
      await chatApi.addMember(conversation._id, payload);
      setNewMemberInput("");
      notify("Member added", "success");
      onUpdated();
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to add member", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (actorKey) => {
    setBusy(true);
    try {
      await chatApi.removeMember(conversation._id, actorKey);
      notify("Member removed", "success");
      onUpdated();
    } catch (err) {
      notify(
        err?.response?.data?.message || "Failed to remove member",
        "error",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleArchive = async () => {
    setBusy(true);
    try {
      await chatApi.archiveConversation(conversation._id);
      notify("Group archived", "success");
      onUpdated();
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to archive group", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside
      aria-label="Group details"
      className="w-80 shrink-0 h-full bg-[var(--cx-bg-elevated)] border-l border-[var(--cx-border-subtle)] flex flex-col"
    >
      <div className="px-4 py-3.5 border-b border-[var(--cx-border-subtle)] flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[var(--cx-text-primary)]">Group Info</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close group info"
          className="p-1 rounded-[8px] text-[var(--cx-text-muted)] hover:text-[var(--cx-text-primary)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-4 overflow-y-auto flex-1">
        <div>
          <p className="text-base font-semibold text-[var(--cx-text-primary)]">
            {conversation.name}
          </p>
          {conversation.description && (
            <p className="text-xs text-[var(--cx-text-secondary)] mt-1">
              {conversation.description}
            </p>
          )}
          <span className="inline-block mt-2 px-2 py-0.5 rounded-[6px] bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-subtle)] text-[10px] font-medium uppercase tracking-wider text-[var(--cx-text-muted)]">
            {conversation.scope === "team" ? "Team Group" : "Individual Group"}
          </span>
        </div>

        {isAdmin && conversation.status === "active" && (
          <form onSubmit={handleAddMember} className="space-y-2">
            <label className="block text-xs text-[var(--cx-text-secondary)]">
              {conversation.scope === "team"
                ? "Add team member by username"
                : "Add accepted friend by User ID"}
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newMemberInput}
                onChange={(e) => setNewMemberInput(e.target.value)}
                placeholder={
                  conversation.scope === "team" ? "username" : "userId"
                }
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-[8px] bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] focus:outline-none focus:border-[var(--cx-border-strong)]"
              />
              <button
                type="submit"
                disabled={busy || !newMemberInput.trim()}
                aria-label="Add member"
                className="px-2.5 py-1.5 rounded-[8px] bg-[var(--cx-accent-lime)] text-[#0E0E10] text-xs font-medium disabled:opacity-50 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        )}

        <div>
          <p className="text-xs font-semibold text-[var(--cx-text-secondary)] mb-2">
            Participants ({conversation.participants?.length || 0})
          </p>
          <div className="space-y-1.5">
            {(conversation.participants || []).map((p) => (
              <div
                key={p.actorKey}
                className="px-3 py-2 rounded-[10px] bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-subtle)] flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      p.online ? "bg-[var(--cx-status-success)]" : "bg-[var(--cx-text-muted)]"
                    }`}
                  />
                  <span className="text-xs text-[var(--cx-text-primary)] truncate">
                    {p.displayName}
                  </span>
                  {p.role === "admin" && (
                    <Shield
                      title="Admin"
                      className="w-3 h-3 text-[var(--cx-text-primary)] shrink-0"
                    />
                  )}
                </div>

                {isAdmin &&
                  p.actorKey !== actor?.actorKey &&
                  conversation.status === "active" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRemoveMember(p.actorKey)}
                      aria-label={`Remove ${p.displayName}`}
                      className="p-1 text-[var(--cx-text-muted)] hover:text-[var(--cx-status-error)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
              </div>
            ))}
          </div>
        </div>

        {isAdmin && conversation.status === "active" && (
          <button
            type="button"
            disabled={busy}
            onClick={handleArchive}
            className="w-full py-2 rounded-[10px] border border-red-500/35 text-[var(--cx-status-error)] hover:bg-red-500/10 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Archive Group</span>
          </button>
        )}
      </div>
    </aside>
  );
}
