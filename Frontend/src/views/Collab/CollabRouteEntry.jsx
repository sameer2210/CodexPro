import { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import api from "../../api/config";
import collabApi from "../../services/collabApi";
import { notify } from "../../lib/notify";
import CollabRoom from "./CollabRoom";

/**
 * Resolves `/collab/:roomId` for standalone CollabRooms, Project IDs, and pending invitations:
 * - Linked CollabRoom (`room.linkedProjectId`) -> redirects to `/project/:projectId?mode=collab&roomId=:roomId`
 * - Project ID passed directly -> redirects to `/project/:projectId?mode=collab`
 * - Pending invitation for this roomId -> prompts explicit Accept / Decline before room entry
 * - Standalone CollabRoom (`!linkedProjectId`) -> renders CollabRoom directly
 */
const CollabRouteEntry = () => {
  const { roomId } = useParams();
  const navigate = useNavigate();

  const [state, setState] = useState({
    status: "loading",
    redirectTo: null,
    pendingInvite: null,
    error: null,
  });
  const [responding, setResponding] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!roomId) {
      setState({
        status: "error",
        redirectTo: null,
        pendingInvite: null,
        error: "Invalid room ID",
      });
      return;
    }

    const resolveTarget = async () => {
      setState({
        status: "loading",
        redirectTo: null,
        pendingInvite: null,
        error: null,
      });
      try {
        const res = await collabApi.getRoom(roomId);
        if (cancelled) return;
        const room = res?.room;
        if (room?.linkedProjectId) {
          setState({
            status: "redirect",
            redirectTo: `/project/${room.linkedProjectId}?mode=collab&roomId=${room._id}`,
            pendingInvite: null,
            error: null,
          });
          return;
        }
        setState({
          status: "standalone",
          redirectTo: null,
          pendingInvite: null,
          error: null,
        });
      } catch (roomErr) {
        if (cancelled) return;
        const status = roomErr?.response?.status;
        if (status === 403) {
          try {
            const pendingRes = await collabApi.listPendingInvitations();
            if (cancelled) return;
            const match = (pendingRes?.invitations || []).find(
              (inv) => String(inv.roomId?._id || inv.roomId) === String(roomId),
            );
            if (match) {
              setState({
                status: "pending_invite",
                redirectTo: null,
                pendingInvite: match,
                error: null,
              });
              return;
            }
          } catch {
            /* fall through to 403 error UI */
          }
        }
        if (status === 404 || status === 400) {
          try {
            const projRes = await api.get(`/projects/${roomId}`);
            if (cancelled) return;
            const proj = projRes?.data?.data || projRes?.data?.project || projRes?.data;
            if (proj?._id) {
              setState({
                status: "redirect",
                redirectTo: `/project/${proj._id}?mode=collab`,
                pendingInvite: null,
                error: null,
              });
              return;
            }
          } catch {
            /* fall through to error UI */
          }
        }
        setState({
          status: "error",
          redirectTo: null,
          pendingInvite: null,
          error:
            roomErr?.response?.data?.message ||
            "Collaboration room or project not found",
        });
      }
    };

    resolveTarget();
    return () => {
      cancelled = true;
    };
  }, [roomId]);

  const handleAcceptPending = async () => {
    if (!state.pendingInvite?._id) return;
    setResponding(true);
    try {
      const res = await collabApi.acceptInvitationById(state.pendingInvite._id);
      notify("Joined Collab Room", "success");
      const room = res?.room;
      if (room?.linkedProjectId) {
        setState({
          status: "redirect",
          redirectTo: `/project/${room.linkedProjectId}?mode=collab&roomId=${room._id}`,
          pendingInvite: null,
          error: null,
        });
      } else {
        setState({
          status: "standalone",
          redirectTo: null,
          pendingInvite: null,
          error: null,
        });
      }
    } catch (err) {
      setState({
        status: "error",
        redirectTo: null,
        pendingInvite: null,
        error:
          err?.response?.data?.message || "Failed to accept room invitation",
      });
    } finally {
      setResponding(false);
    }
  };

  const handleDeclinePending = async () => {
    if (!state.pendingInvite?._id) return;
    setResponding(true);
    try {
      await collabApi.rejectInvitationById(state.pendingInvite._id);
      notify("Invitation declined", "info");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to decline", "error");
      setResponding(false);
    }
  };

  if (state.status === "loading") {
    return (
      <div className="min-h-screen bg-[#0A0A0B] text-[#F4F4F5] flex items-center justify-center text-sm">
        Opening Collaboration Workspace...
      </div>
    );
  }

  if (state.status === "redirect" && state.redirectTo) {
    return <Navigate to={state.redirectTo} replace />;
  }

  if (state.status === "pending_invite" && state.pendingInvite) {
    return (
      <div className="min-h-screen bg-[#0A0A0B] text-[#F4F4F5] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-[#232326] bg-[#141416] p-6 space-y-4">
          <h1 className="text-lg font-bold">Pending Collab Invitation</h1>
          <div className="p-3.5 rounded-lg bg-[#0E0E10] border border-[#232326] space-y-1">
            <div className="text-sm font-semibold">
              {state.pendingInvite.roomId?.name || "Collab Room"}
            </div>
            <div className="text-xs text-[#A1A1AA]">
              Invited by {state.pendingInvite.invitedByName}
            </div>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            Accept this invitation to join the room as an active participant.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleAcceptPending}
              disabled={responding}
              className="flex-1 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {responding ? "Joining..." : "Accept & Join Room"}
            </button>
            <button
              type="button"
              onClick={handleDeclinePending}
              disabled={responding}
              className="px-4 py-2 rounded-lg border border-[#232326] bg-[#1C1C1F] text-[#A1A1AA] hover:text-[#F4F4F5] text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Decline
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="min-h-screen bg-[#0A0A0B] text-[#F4F4F5] flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-[#232326] bg-[#141416] p-6 space-y-4">
          <h1 className="text-base font-bold text-rose-400">
            Workspace Unavailable
          </h1>
          <p className="text-xs text-[#A1A1AA]">{state.error}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigate("/collab")}
              className="px-4 py-2 rounded-lg border border-[#232326] bg-[#1C1C1F] text-[#F4F4F5] text-xs font-semibold cursor-pointer"
            >
              Collab Lobby
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <CollabRoom roomId={roomId} />;
};

export default CollabRouteEntry;
