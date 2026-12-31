import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Mail, MessageSquare, Share2, Trash2, UserPlus } from "lucide-react";
import api from "../../api/config";
import { notify } from "../../lib/notify";
import Modal from "../ui/Modal";

const TeamInvitationsModal = ({ teamName, isOpen, onClose }) => {
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [inviteeEmail, setInviteeEmail] = useState("");
  const [role, setRole] = useState("member");
  const [latestInviteUrl, setLatestInviteUrl] = useState(null);
  const [copied, setCopied] = useState(false);

  const fetchInvitations = useCallback(async () => {
    if (!teamName || !isOpen) return;
    setLoading(true);
    setFetchError(null);
    try {
      const res = await api.get(`/auth/team/${encodeURIComponent(teamName)}/invitations`);
      setInvitations(res.data?.invitations || []);
    } catch (err) {
      setFetchError(err.response?.data?.message || "Unable to load invitations");
    } finally {
      setLoading(false);
    }
  }, [teamName, isOpen]);

  useEffect(() => {
    fetchInvitations();
  }, [fetchInvitations]);

  const handleCreateInvitation = async (e) => {
    e.preventDefault();
    if (creating || !teamName) return;
    setCreating(true);
    try {
      const res = await api.post(
        `/auth/team/${encodeURIComponent(teamName)}/invitations`,
        {
          inviteeEmail: inviteeEmail.trim() || undefined,
          role,
        },
      );
      const url = res.data?.inviteUrl;
      setLatestInviteUrl(url);
      setInviteeEmail("");
      notify("Invitation link generated", "success");
      await fetchInvitations();
    } catch (err) {
      notify(err.response?.data?.message || "Failed to create invitation", "error");
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (urlToCopy) => {
    if (!urlToCopy) return;
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      notify("Invitation link copied to clipboard", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify("Unable to copy automatically. Please copy the link manually.", "error");
    }
  };

  const handleNativeShare = async (urlToShare) => {
    if (!urlToShare) return;
    const shareData = {
      title: `Join ${teamName} on CodeX`,
      text: `You've been invited to collaborate in ${teamName} on CodeX.`,
      url: urlToShare,
    };

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    await handleCopy(urlToShare);
  };

  const handleRevoke = async (invitationId) => {
    try {
      await api.delete(
        `/auth/team/${encodeURIComponent(teamName)}/invitations/${invitationId}`,
      );
      notify("Invitation revoked", "success");
      await fetchInvitations();
    } catch (err) {
      notify(err.response?.data?.message || "Failed to revoke invitation", "error");
    }
  };

  if (!isOpen) return null;

  const shareText = encodeURIComponent(
    `Join workspace "${teamName}" on CodeX: ${latestInviteUrl || ""}`,
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Workspace Invitations"
      maxWidthClass="max-w-lg"
    >
      <div className="flex items-center gap-2.5 mb-5 -mt-1">
        <div className="w-8 h-8 rounded-full bg-[var(--cx-accent-lime)] text-black flex items-center justify-center">
          <UserPlus className="w-4 h-4" />
        </div>
        <div>
          <h3 className="text-lg font-semibold tracking-tight">Invite Workspace Members</h3>
          <p className="text-xs text-[var(--cx-text-secondary)]">
            Generate a shareable link or invite teammates by email.
          </p>
        </div>
      </div>

      <form onSubmit={handleCreateInvitation} className="space-y-4 mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="email"
            value={inviteeEmail}
            onChange={(e) => setInviteeEmail(e.target.value)}
            placeholder="Member email (optional)"
            className="sm:col-span-2 rounded-[10px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] px-3.5 py-2.5 text-sm text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] outline-none focus:border-[var(--cx-border-strong)]"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            aria-label="Member role"
            className="rounded-[10px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] px-3 py-2.5 text-sm text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
          >
            <option value="member">Member</option>
            <option value="moderator">Moderator</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={creating}
          className="w-full h-10 rounded-full bg-[var(--cx-accent-lime)] text-black hover:brightness-95 font-medium text-sm transition-all disabled:opacity-50 cursor-pointer"
        >
          {creating ? "Generating…" : "Generate Shareable Invite Link"}
        </button>
      </form>

      {latestInviteUrl && (
        <div className="mb-6 rounded-[12px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] p-4 space-y-3">
          <p className="text-[11px] font-medium text-[var(--cx-text-muted)]">
            Shareable Invitation Link
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={latestInviteUrl}
              aria-label="Invitation URL"
              className="flex-1 rounded-[10px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] px-3 py-1.5 text-xs text-[var(--cx-text-primary)] outline-none"
            />
            <button
              type="button"
              onClick={() => handleCopy(latestInviteUrl)}
              className="px-3 py-1.5 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] hover:border-[var(--cx-border-strong)] text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleNativeShare(latestInviteUrl)}
              className="px-3.5 py-1.5 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share
            </button>
            <a
              href={`https://wa.me/?text=${shareText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-full bg-[var(--cx-accent-lime)] text-black text-xs font-medium flex items-center gap-1.5"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              WhatsApp
            </a>
            <a
              href={`sms:?body=${shareText}`}
              className="px-3 py-1.5 rounded-full bg-[var(--cx-accent-sky)] text-black text-xs font-medium"
            >
              SMS
            </a>
            <a
              href={`mailto:?subject=${encodeURIComponent(`Join ${teamName} on CodeX`)}&body=${shareText}`}
              className="px-3 py-1.5 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] text-xs font-medium flex items-center gap-1.5"
            >
              <Mail className="w-3.5 h-3.5" />
              Email
            </a>
          </div>
        </div>
      )}

      <div>
        <h4 className="text-[11px] font-medium text-[var(--cx-text-muted)] mb-3">
          Workspace Invitations
        </h4>
        {loading ? (
          <p className="text-sm text-[var(--cx-text-muted)]">Loading invitations…</p>
        ) : fetchError ? (
          <div className="rounded-[10px] border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-[var(--cx-status-error)] flex items-center justify-between gap-2">
            <span>{fetchError}</span>
            <button
              type="button"
              onClick={fetchInvitations}
              className="underline font-medium cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : invitations.length === 0 ? (
          <p className="text-sm text-[var(--cx-text-muted)]">No invitations created yet.</p>
        ) : (
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {invitations.map((inv) => (
              <div
                key={inv._id}
                className="flex items-center justify-between rounded-[12px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-medium text-[var(--cx-text-primary)]">
                    {inv.inviteeEmail || "Open Shareable Link"} ({inv.role})
                  </p>
                  <p className="text-[var(--cx-text-muted)] mt-0.5">
                    Status: {inv.status} · Expires{" "}
                    {new Date(inv.expiresAt).toLocaleDateString()}
                  </p>
                </div>
                {inv.status === "pending" && (
                  <button
                    type="button"
                    onClick={() => handleRevoke(inv._id)}
                    aria-label="Revoke invitation"
                    className="text-[var(--cx-status-error)] hover:opacity-80 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default TeamInvitationsModal;
