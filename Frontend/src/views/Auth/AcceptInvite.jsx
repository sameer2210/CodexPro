import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../api/config";
import { notify } from "../../lib/notify";
import { useAppDispatch } from "../../store/hooks";
import { setTeamSession } from "../../store/slices/authSlice";

const AcceptInvite = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await api.get(`/auth/invitations/${token}`);
        if (!cancelled) {
          setPreview(res.data?.invitation);
          if (res.data?.invitation?.inviteeEmail) {
            setEmail(res.data.invitation.inviteeEmail);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || "Invalid or expired invitation");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleAccept = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setError("Name and email are required.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.post(`/auth/invitations/${token}/accept`, {
        name: name.trim(),
        email: email.trim().toLowerCase(),
      });
      if (res.data?.token && res.data?.user) {
        dispatch(setTeamSession({ user: res.data.user, token: res.data.token }));
        notify(`Joined workspace ${res.data.user.teamName}`, "success");
        navigate("/dashboard");
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to accept invitation");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--cx-bg-shell)] text-[var(--cx-text-primary)] font-sans flex items-center justify-center p-6">
      <div className="w-full max-w-[461px] rounded-[16px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-canvas)] shadow-[var(--cx-shadow-card)] p-8">
        <h1 className="text-2xl font-semibold tracking-tight mb-2">Workspace Invitation</h1>
        {loading ? (
          <p className="text-sm text-[var(--cx-text-muted)]">Loading invitation details…</p>
        ) : error && !preview ? (
          <div className="space-y-4">
            <p className="text-sm text-[var(--cx-status-error)]">{error}</p>
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="px-5 py-2.5 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] text-sm font-medium cursor-pointer"
            >
              Go to Login
            </button>
          </div>
        ) : (
          <>
            <p className="text-sm text-[var(--cx-text-secondary)] mb-6">
              You were invited by{" "}
              <span className="text-[var(--cx-text-primary)] font-semibold">
                {preview?.inviterName}
              </span>{" "}
              to join{" "}
              <span className="text-[var(--cx-text-primary)] font-semibold">
                {preview?.teamName}
              </span>{" "}
              as <span className="capitalize font-medium">{preview?.role}</span>.
            </p>
            {preview?.status !== "pending" ? (
              <p className="text-sm text-[var(--cx-status-warning)]">
                This invitation is {preview?.status} and can no longer be accepted.
              </p>
            ) : (
              <form onSubmit={handleAccept} className="space-y-4">
                {error && (
                  <div className="rounded-[10px] border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-[var(--cx-status-error)]">
                    {error}
                  </div>
                )}
                <label className="block">
                  <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
                    Your Name
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="mt-1.5 w-full h-10 rounded-[10px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] px-3.5 text-sm text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
                    Email
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={!!preview?.inviteeEmail}
                    className="mt-1.5 w-full h-10 rounded-[10px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] px-3.5 text-sm text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)] disabled:opacity-60"
                  />
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-full bg-[var(--cx-accent-lime)] text-[#0E0E10] font-semibold text-sm hover:brightness-95 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Joining…" : "Accept & Join Workspace"}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default AcceptInvite;
