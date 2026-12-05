import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Mail, MessageSquare, Share2, Trash2, UserPlus, X } from "lucide-react";
import api from "../../api/config";
import { notify } from "../../lib/notify";

const TeamInvitationsModal = ({ teamName, isOpen, onClose, isDarkMode = true }) => {
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [inviteeEmail, setInviteeEmail] = useState("");
  const [role, setRole] = useState("member");
  const [latestInviteUrl, setLatestInviteUrl] = useState(null);
  const [copied, setCopied] = useState(false);

  const fetchInvitations = useCallback(async () => {
    if (!teamName || !isOpen) return;
    setLoading(true);
    try {
      const res = await api.get(`/auth/team/${encodeURIComponent(teamName)}/invitations`);
      setInvitations(res.data?.invitations || []);
    } catch {
      // Non-admin or transient failure handled quietly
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Workspace Invitations"
    >
      <div
        className={`w-full max-w-lg rounded-2xl border p-6 shadow-2xl ${
          isDarkMode
            ? "bg-[#0F1419] border-white/10 text-white"
            : "bg-white border-[#0B0E11]/10 text-[#0B0E11]"
        }`}
      >
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[#17E1FF]" />
            <h3 className="text-lg font-bold">Invite Workspace Members</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invitations"
            className="opacity-60 hover:opacity-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleCreateInvitation} className="space-y-4 mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="email"
              value={inviteeEmail}
              onChange={(e) => setInviteeEmail(e.target.value)}
              placeholder="Member email (optional)"
              className={`sm:col-span-2 rounded-xl border bg-transparent px-3 py-2.5 text-sm outline-none focus:border-[#17E1FF] ${
                isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
              }`}
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              aria-label="Member role"
              className={`rounded-xl border px-3 py-2.5 text-sm outline-none focus:border-[#17E1FF] ${
                isDarkMode
                  ? "bg-[#0B0E11] border-white/15 text-white"
                  : "bg-white border-[#0B0E11]/15 text-[#0B0E11]"
              }`}
            >
              <option value="member">Member</option>
              <option value="moderator">Moderator</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="w-full py-2.5 rounded-xl bg-[#17E1FF] text-black font-semibold text-sm hover:opacity-90 disabled:opacity-50"
          >
            {creating ? "Generating…" : "Generate Shareable Invite Link"}
          </button>
        </form>

        {latestInviteUrl && (
          <div
            className={`mb-6 rounded-xl border p-4 space-y-3 ${
              isDarkMode
                ? "border-[#17E1FF]/30 bg-[#17E1FF]/5"
                : "border-[#17E1FF]/40 bg-cyan-50"
            }`}
          >
            <p className="text-xs font-mono uppercase tracking-wider opacity-70">
              Shareable Invitation Link
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={latestInviteUrl}
                aria-label="Invitation URL"
                className="flex-1 rounded-lg border border-white/10 bg-black/20 px-3 py-1.5 text-xs font-mono outline-none"
              />
              <button
                type="button"
                onClick={() => handleCopy(latestInviteUrl)}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleNativeShare(latestInviteUrl)}
                className="px-3 py-1.5 rounded-lg bg-[#17E1FF] text-black text-xs font-semibold flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </button>
              <a
                href={`https://wa.me/?text=${shareText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 text-xs font-medium flex items-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                WhatsApp
              </a>
              <a
                href={`sms:?body=${shareText}`}
                className="px-3 py-1.5 rounded-lg bg-blue-600/20 text-blue-300 border border-blue-500/30 text-xs font-medium"
              >
                SMS
              </a>
              <a
                href={`mailto:?subject=${encodeURIComponent(`Join ${teamName} on CodeX`)}&body=${shareText}`}
                className="px-3 py-1.5 rounded-lg bg-white/10 text-xs font-medium flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5" />
                Email
              </a>
            </div>
          </div>
        )}

        <div>
          <h4 className="text-xs font-mono uppercase tracking-wider opacity-60 mb-3">
            Workspace Invitations
          </h4>
          {loading ? (
            <p className="text-sm opacity-60">Loading invitations…</p>
          ) : invitations.length === 0 ? (
            <p className="text-sm opacity-60">No invitations created yet.</p>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {invitations.map((inv) => (
                <div
                  key={inv._id}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                    isDarkMode ? "border-white/10" : "border-[#0B0E11]/10"
                  }`}
                >
                  <div>
                    <p className="font-medium">
                      {inv.inviteeEmail || "Open Shareable Link"} ({inv.role})
                    </p>
                    <p className="opacity-60">
                      Status: {inv.status} · Expires{" "}
                      {new Date(inv.expiresAt).toLocaleDateString()}
                    </p>
                  </div>
                  {inv.status === "pending" && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(inv._id)}
                      aria-label="Revoke invitation"
                      className="text-rose-400 hover:text-rose-300 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TeamInvitationsModal;
