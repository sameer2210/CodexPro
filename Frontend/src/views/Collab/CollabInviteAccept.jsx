import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import collabApi from "../../services/collabApi";
import { notify } from "../../lib/notify";

const CollabInviteAccept = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await collabApi.previewInvitation(token);
        if (!cancelled) setPreview(res.invitation || null);
      } catch (err) {
        if (!cancelled) {
          setError(
            err?.response?.data?.message || "Invalid or expired invitation",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleAccept = async () => {
    setAccepting(true);
    try {
      const res = await collabApi.acceptInvitation(token);
      notify("Joined Collab Room", "success");
      navigate(`/collab/${res.room._id}`, { replace: true });
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to accept invitation");
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-[#F4F4F5] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-[#232326] bg-[#141416] p-6 space-y-4">
        <h1 className="text-lg font-bold">Collab Room Invitation</h1>
        {loading ? (
          <p className="text-xs text-[#A1A1AA]">Verifying invitation...</p>
        ) : error ? (
          <div className="space-y-3">
            <p className="text-xs text-rose-400">{error}</p>
            <button
              type="button"
              onClick={() => navigate("/collab")}
              className="px-4 py-2 rounded-lg bg-[#1C1C1F] text-xs font-semibold cursor-pointer"
            >
              Back to Collab Lobby
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-[#0E0E10] border border-[#232326] space-y-1">
              <div className="text-sm font-semibold">
                {preview?.roomId?.name || "Collab Room"}
              </div>
              <div className="text-xs text-[#A1A1AA]">
                Invited by {preview?.invitedByName} ·{" "}
                {preview?.roomType === "team"
                  ? `Team (${preview?.teamName})`
                  : "Individual Room"}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleAccept}
                disabled={accepting}
                className="flex-1 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {accepting ? "Joining..." : "Accept & Join Room"}
              </button>
              <button
                type="button"
                onClick={() => navigate("/dashboard")}
                className="px-4 py-2 rounded-lg bg-[#1C1C1F] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CollabInviteAccept;
