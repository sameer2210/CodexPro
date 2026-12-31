import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Copy,
  Link2,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Play,
  Power,
  Send,
  Trash2,
  UserPlus,
  Users,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import CodeEditor from "../../components/project/CodeEditor";
import collabApi from "../../services/collabApi";
import createCollabSocket from "../../utils/collabSocket";
import CollabOtClient from "../../utils/collabOtClient";
import CollabMeshManager from "../../webrtc/collabMeshManager";
import { notify } from "../../lib/notify";

const CURSOR_COLORS = [
  "#2563EB",
  "#22C55E",
  "#F59E0B",
  "#EC4899",
  "#8B5CF6",
  "#06B6D4",
];

const RemoteVideoTile = ({ peer }) => {
  const videoRef = useRef(null);
  useEffect(() => {
    if (videoRef.current && peer.stream) {
      videoRef.current.srcObject = peer.stream;
    }
  }, [peer.stream]);

  return (
    <div className="rounded-lg border border-[#232326] bg-[#0E0E10] overflow-hidden">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className="w-full h-32 object-cover bg-black"
      />
      <div className="px-2.5 py-1.5 text-[11px] text-[#F4F4F5] truncate">
        {peer.displayName}
      </div>
    </div>
  );
};

const CollabRoom = ({ roomId: roomIdProp = null, embedded = false } = {}) => {
  const { roomId: routeRoomId } = useParams();
  const roomId = roomIdProp || routeRoomId;
  const navigate = useNavigate();

  const [room, setRoom] = useState(null);
  const [permissions, setPermissions] = useState({
    isOwnerOrAdmin: false,
    canEdit: false,
    canInvite: false,
    canClose: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [code, setCode] = useState("");
  const [language, setLanguage] = useState("javascript");
  const [docVersion, setDocVersion] = useState(0);
  const otClientRef = useRef(new CollabOtClient(0));
  const isRemoteApplyRef = useRef(false);
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const editorDisposablesRef = useRef([]);
  const decorationsRef = useRef([]);
  const [myActorKey, setMyActorKey] = useState(null);
  const myActorKeyRef = useRef(null);

  const [socketConnected, setSocketConnected] = useState(false);
  const socketRef = useRef(null);
  const [presence, setPresence] = useState([]);
  const [remoteCursors, setRemoteCursors] = useState({});

  const [rightTab, setRightTab] = useState("participants");
  const [mobileView, setMobileView] = useState("editor");
  const [dockOpen, setDockOpen] = useState(true);

  // Chat
  const [messages, setMessages] = useState([]);
  const [chatText, setChatText] = useState("");

  // Execution
  const [execLoading, setExecLoading] = useState(false);
  const [execResult, setExecResult] = useState(null);

  // Invites modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invitations, setInvitations] = useState([]);
  const [friends, setFriends] = useState([]);
  const [generatedLink, setGeneratedLink] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  // WebRTC call
  const meshRef = useRef(null);
  const localVideoRef = useRef(null);
  const [inCall, setInCall] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [mediaError, setMediaError] = useState(null);
  const [remotePeers, setRemotePeers] = useState([]);

  const updateVersion = (nextVer) => {
    setDocVersion(nextVer);
  };

  // Load initial room & messages via REST
  const loadRoom = useCallback(async () => {
    if (!roomId) return;
    setLoading(true);
    setError(null);
    try {
      const [joinRes, msgRes] = await Promise.all([
        collabApi.joinRoom(roomId),
        collabApi.getMessages(roomId, { limit: 50 }),
      ]);
      const r = joinRes.room;
      setRoom(r);
      setMyActorKey(joinRes.myActorKey || null);
      myActorKeyRef.current = joinRes.myActorKey || null;
      setPermissions(joinRes.permissions || {});
      setCode(r.code || "");
      setLanguage(r.language || "javascript");
      const ver = Number(r.docVersion) || 0;
      otClientRef.current.reset(ver);
      updateVersion(ver);
      setMessages(msgRes.messages || []);
    } catch (err) {
      setError(
        err?.response?.data?.message || "Unable to access this Collab Room",
      );
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    void loadRoom();
  }, [loadRoom]);

  // Render remote Monaco cursor decorations
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;

    const newDecorations = Object.entries(remoteCursors)
      .filter(([, c]) => c?.position)
      .map(([actorKey, c], idx) => {
        const line = c.position.lineNumber || 1;
        const col = c.position.column || 1;
        const color = CURSOR_COLORS[idx % CURSOR_COLORS.length];
        return {
          range: new monaco.Range(line, col, line, col),
          options: {
            className: "collab-remote-cursor",
            afterContentClassName: "collab-remote-cursor-label",
            hoverMessage: { value: `${c.displayName} (${color})` },
          },
        };
      });

    decorationsRef.current = editor.deltaDecorations(
      decorationsRef.current,
      newDecorations,
    );
  }, [remoteCursors]);

  // Socket.IO connection & OT sync + WebRTC signaling
  useEffect(() => {
    if (!roomId || loading || error) return;

    const socket = createCollabSocket();
    if (!socket) return;
    socketRef.current = socket;

    const emitOpWithAck = (opPayload) => {
      if (!opPayload) return;
      socket.emit("collab:op", { roomId, ...opPayload }, (ack) => {
        if (ack?.ok && typeof ack.docVersion === "number") {
          const { emitOp: nextBuffered } = otClientRef.current.onServerAck(
            ack.docVersion,
          );
          updateVersion(otClientRef.current.docVersion);
          if (nextBuffered) {
            emitOpWithAck(nextBuffered);
          }
        }
      });
    };

    const joinRoomSocket = () => {
      socket.emit("collab:join", { roomId }, (ack) => {
        if (ack?.ok) {
          setSocketConnected(true);
          const pendingOp = otClientRef.current.getReconnectOp();
          if (typeof ack.code === "string" && !pendingOp) {
            isRemoteApplyRef.current = true;
            setCode(ack.code);
            if (typeof ack.docVersion === "number") {
              otClientRef.current.reset(ack.docVersion);
              updateVersion(ack.docVersion);
            }
            setTimeout(() => {
              isRemoteApplyRef.current = false;
            }, 0);
          } else if (pendingOp) {
            emitOpWithAck(pendingOp);
          }
          if (ack.language) setLanguage(ack.language);
          if (ack.presence) setPresence(ack.presence);
        }
      });
    };

    socket.on("connect", joinRoomSocket);
    socket.on("disconnect", () => setSocketConnected(false));

    socket.on("collab:presence", ({ participants }) => {
      if (Array.isArray(participants)) {
        setPresence(participants);
      }
    });

    socket.on("collab:op", ({ op }) => {
      if (!op) return;
      const transformed = otClientRef.current.onRemoteOp(op);
      if (!transformed) return;

      const editor = editorRef.current;
      const model = editor?.getModel?.();
      if (model && monacoRef.current) {
        isRemoteApplyRef.current = true;
        try {
          const startPos = model.getPositionAt(transformed.rangeOffset || 0);
          const endPos = model.getPositionAt(
            (transformed.rangeOffset || 0) + (transformed.rangeLength || 0),
          );
          model.applyEdits([
            {
              range: new monacoRef.current.Range(
                startPos.lineNumber,
                startPos.column,
                endPos.lineNumber,
                endPos.column,
              ),
              text: transformed.text ?? "",
              forceMoveMarkers: true,
            },
          ]);
          setCode(model.getValue());
        } finally {
          isRemoteApplyRef.current = false;
        }
      }
      updateVersion(otClientRef.current.docVersion);
    });

    socket.on("collab:sync", ({ code: nextCode, docVersion: nextVer, language: nextLang }) => {
      isRemoteApplyRef.current = true;
      setCode(nextCode ?? "");
      if (typeof nextVer === "number") {
        otClientRef.current.reset(nextVer);
        updateVersion(nextVer);
      }
      if (nextLang) setLanguage(nextLang);
      setTimeout(() => {
        isRemoteApplyRef.current = false;
      }, 0);
    });

    socket.on("collab:language", ({ language: nextLang }) => {
      if (nextLang) setLanguage(nextLang);
    });

    socket.on("collab:cursor", ({ actorKey, displayName, position, selection }) => {
      if (!actorKey) return;
      setRemoteCursors((prev) => ({
        ...prev,
        [actorKey]: { displayName, position, selection, updatedAt: Date.now() },
      }));
    });

    socket.on("collab:chat", ({ message }) => {
      if (!message) return;
      setMessages((prev) => {
        if (prev.some((m) => m._id === message._id)) return prev;
        return [...prev, message];
      });
    });

    socket.on("collab:kicked", ({ targetActorKey } = {}) => {
      if (
        targetActorKey &&
        myActorKeyRef.current &&
        targetActorKey !== myActorKeyRef.current
      ) {
        return;
      }
      meshRef.current?.cleanup();
      setInCall(false);
      notify("You were removed from this Collab Room", "error");
      navigate("/collab", { replace: true });
    });

    socket.on("collab:closed", () => {
      meshRef.current?.cleanup();
      setInCall(false);
      notify("This Collab Room was closed by the owner/admin", "info");
      navigate("/collab", { replace: true });
    });

    // Multi-peer WebRTC signaling
    socket.on("collab:rtc-peer-joined", async ({ socketId, actorKey, displayName }) => {
      if (!meshRef.current) return;
      try {
        const offer = await meshRef.current.createOfferForPeer(socketId, {
          actorKey,
          displayName,
        });
        socket.emit("collab:rtc-offer", {
          roomId,
          targetSocketId: socketId,
          offer,
        });
      } catch {
        // ignore peer connection errors during join race
      }
    });

    socket.on("collab:rtc-offer", async ({ fromSocketId, fromActorKey, fromDisplayName, offer }) => {
      if (!meshRef.current || !offer) return;
      try {
        const answer = await meshRef.current.handleOfferFromPeer(
          fromSocketId,
          offer,
          { actorKey: fromActorKey, displayName: fromDisplayName },
        );
        socket.emit("collab:rtc-answer", {
          roomId,
          targetSocketId: fromSocketId,
          answer,
        });
      } catch {
        // ignore
      }
    });

    socket.on("collab:rtc-answer", async ({ fromSocketId, answer }) => {
      if (!meshRef.current || !answer) return;
      await meshRef.current.handleAnswerFromPeer(fromSocketId, answer);
    });

    socket.on("collab:rtc-ice", async ({ fromSocketId, candidate }) => {
      if (!meshRef.current || !candidate) return;
      await meshRef.current.handleIceFromPeer(fromSocketId, candidate);
    });

    socket.on("collab:rtc-peer-left", ({ socketId }) => {
      meshRef.current?.removePeer(socketId);
    });

    if (socket.connected) joinRoomSocket();

    return () => {
      meshRef.current?.cleanup();
      socket.emit("collab:leave", { roomId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [roomId, loading, error, navigate]);

  const handleEditorReady = useCallback(
    (editor, monaco) => {
      editorDisposablesRef.current.forEach((d) => d?.dispose?.());
      editorDisposablesRef.current = [];

      editorRef.current = editor;
      monacoRef.current = monaco;

      const emitLocalOp = (opPayload) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected || !opPayload) return;
        socket.emit("collab:op", { roomId, ...opPayload }, (ack) => {
          if (ack?.ok && typeof ack.docVersion === "number") {
            const { emitOp: nextBuffered } = otClientRef.current.onServerAck(
              ack.docVersion,
            );
            updateVersion(otClientRef.current.docVersion);
            if (nextBuffered) {
              emitLocalOp(nextBuffered);
            }
          }
        });
      };

      const contentSub = editor.onDidChangeModelContent((event) => {
        if (isRemoteApplyRef.current) return;

        for (const change of event.changes || []) {
          const opId =
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

          const { emitOp } = otClientRef.current.onLocalEdit({
            opId,
            rangeOffset: change.rangeOffset,
            rangeLength: change.rangeLength,
            text: change.text,
          });
          if (emitOp) {
            emitLocalOp(emitOp);
          }
        }
      });

      let lastCursorEmit = 0;
      const cursorSub = editor.onDidChangeCursorSelection((event) => {
        const now = Date.now();
        if (now - lastCursorEmit < 80) return;
        lastCursorEmit = now;
        const socket = socketRef.current;
        if (!socket || !socket.connected) return;

        socket.emit("collab:cursor", {
          roomId,
          position: event.selection?.getPosition?.() || null,
          selection: event.selection || null,
        });
      });

      editorDisposablesRef.current = [contentSub, cursorSub];
    },
    [roomId],
  );

  useEffect(() => {
    return () => {
      editorDisposablesRef.current.forEach((d) => d?.dispose?.());
      editorDisposablesRef.current = [];
    };
  }, []);

  const handleLanguageChange = (nextLang) => {
    setLanguage(nextLang);
    socketRef.current?.emit("collab:language", { roomId, language: nextLang });
  };

  const handleRunCode = async () => {
    setExecLoading(true);
    try {
      const res = await collabApi.executeCode(roomId, { code, language });
      setExecResult(res.data || null);
    } catch (err) {
      setExecResult({
        stderr: err?.response?.data?.message || "Execution failed",
        exitCode: 1,
      });
    } finally {
      setExecLoading(false);
    }
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed || !socketRef.current?.connected) return;
    const clientMessageId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`;
    socketRef.current.emit(
      "collab:chat",
      { roomId, text: trimmed, clientMessageId },
      (ack) => {
        if (ack?.ok) setChatText("");
        else if (ack?.error) notify(ack.error, "error");
      },
    );
  };

  const handleStartCall = async () => {
    setMediaError(null);
    const manager = new CollabMeshManager({
      onRemoteStream: (socketId, peerData) => {
        setRemotePeers((prev) => {
          const filtered = prev.filter((p) => p.socketId !== socketId);
          return [...filtered, peerData];
        });
      },
      onPeerRemoved: (socketId) => {
        setRemotePeers((prev) => prev.filter((p) => p.socketId !== socketId));
      },
      onIceCandidate: (targetSocketId, candidate) => {
        socketRef.current?.emit("collab:rtc-ice", {
          roomId,
          targetSocketId,
          candidate,
        });
      },
    });
    meshRef.current = manager;

    try {
      const stream = await manager.startLocalMedia({ video: true, audio: true });
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      setInCall(true);
      setIsMuted(false);
      setIsVideoOff(false);
      socketRef.current?.emit("collab:rtc-join", { roomId }, async (ack) => {
        if (ack?.ok && Array.isArray(ack.peers)) {
          for (const peer of ack.peers) {
            try {
              const offer = await manager.createOfferForPeer(peer.socketId, peer);
              socketRef.current?.emit("collab:rtc-offer", {
                roomId,
                targetSocketId: peer.socketId,
                offer,
              });
            } catch {
              // ignore
            }
          }
        }
      });
    } catch (err) {
      manager.cleanup();
      meshRef.current = null;
      setMediaError(
        err?.message || "Camera/microphone permission denied or device unavailable.",
      );
    }
  };

  const handleLeaveCall = () => {
    socketRef.current?.emit("collab:rtc-leave", { roomId });
    meshRef.current?.cleanup();
    meshRef.current = null;
    setRemotePeers([]);
    setInCall(false);
  };

  const handleOpenInvite = async () => {
    setInviteOpen(true);
    setGeneratedLink("");
    try {
      const invRes = await collabApi.listInvitations(roomId);
      setInvitations(invRes.invitations || []);
      if (room?.roomType === "individual") {
        const frRes = await collabApi.listFriends();
        setFriends(frRes.accepted || []);
      }
    } catch {
      // ignore
    }
  };

  const handleCreateInvite = async (inviteeUserId = null) => {
    try {
      const res = await collabApi.createInvitation(roomId, {
        inviteeUserId: inviteeUserId || undefined,
        singleUse: !inviteeUserId ? false : true,
        maxUses: inviteeUserId ? 1 : 10,
      });
      const fullUrl = `${window.location.origin}${res.invitePath}`;
      setGeneratedLink(fullUrl);
      const invRes = await collabApi.listInvitations(roomId);
      setInvitations(invRes.invitations || []);
      notify("Invitation created", "success");
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to invite", "error");
    }
  };

  const handleRevokeInvite = async (invitationId) => {
    try {
      await collabApi.revokeInvitation(roomId, invitationId);
      setInvitations((prev) =>
        prev.map((i) =>
          i._id === invitationId ? { ...i, status: "revoked" } : i,
        ),
      );
      notify("Invitation revoked", "success");
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to revoke", "error");
    }
  };

  const handleRemoveParticipant = async (actorKey) => {
    try {
      await collabApi.removeParticipant(roomId, actorKey);
      notify("Participant removed", "success");
      setRoom((prev) =>
        prev
          ? {
              ...prev,
              participants: prev.participants.map((p) =>
                p.actorKey === actorKey ? { ...p, status: "removed" } : p,
              ),
            }
          : prev,
      );
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to remove participant", "error");
    }
  };

  const handleCloseRoom = async () => {
    try {
      await collabApi.closeRoom(roomId);
      notify("Room closed", "info");
      navigate("/collab");
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to close room", "error");
    }
  };

  if (loading) {
    return (
      <div
        className={`${
          embedded ? "h-full min-h-[420px]" : "min-h-screen"
        } bg-[#0A0A0B] text-[#F4F4F5] flex items-center justify-center text-sm`}
      >
        Loading Collab Room...
      </div>
    );
  }

  if (error) {
    return (
      <div
        className={`${
          embedded ? "h-full min-h-[420px]" : "min-h-screen"
        } bg-[#0A0A0B] text-[#F4F4F5] flex items-center justify-center p-6`}
      >
        <div className="max-w-md rounded-xl border border-[#232326] bg-[#141416] p-6 space-y-4">
          <h1 className="text-base font-bold text-rose-400">Access Error</h1>
          <p className="text-xs text-[#A1A1AA]">{error}</p>
          {!embedded && (
            <button
              type="button"
              onClick={() => navigate("/collab")}
              className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
            >
              Back to Collab Lobby
            </button>
          )}
        </div>
      </div>
    );
  }

  const onlineMap = new Map(presence.map((p) => [p.actorKey, p]));

  return (
    <div
      className={`${
        embedded ? "h-full rounded-xl border border-[#232326]" : "h-screen"
      } bg-[#0A0A0B] text-[#F4F4F5] flex flex-col overflow-hidden`}
    >
      {/* Topbar */}
      <header className="h-14 px-3 sm:px-4 border-b border-[#232326] bg-[#0E0E10] flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {!embedded && (
            <button
              type="button"
              onClick={() => navigate("/collab")}
              className="p-1.5 rounded-lg bg-[#141416] border border-[#232326] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
              aria-label="Back to Collab Lobby"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold truncate">{room?.name}</h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#1C1C1F] border border-[#232326] text-[#A1A1AA]">
                {room?.roomType === "team" ? `Team · ${room.teamName}` : "Individual"}
              </span>
            </div>
            <div className="text-[11px] text-[#71717A] flex items-center gap-2">
              <span
                className={`inline-block w-2 h-2 rounded-full ${
                  socketConnected ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              <span>{socketConnected ? "Synced" : "Connecting..."}</span>
              <span>· v{docVersion}</span>
            </div>
          </div>
        </div>

        {/* Remote cursor pills */}
        <div className="hidden md:flex items-center gap-1.5">
          {Object.entries(remoteCursors).map(([key, c], idx) => (
            <span
              key={key}
              className="px-2 py-0.5 rounded-full text-[10px] font-medium border border-[#232326] bg-[#141416]"
              style={{ color: CURSOR_COLORS[idx % CURSOR_COLORS.length] }}
            >
              {c.displayName} L{c.position?.lineNumber || 1}:C
              {c.position?.column || 1}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRunCode}
            disabled={execLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/40 text-[#22C55E] text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{execLoading ? "Running..." : "Run"}</span>
          </button>

          {permissions.canInvite && (
            <button
              type="button"
              onClick={handleOpenInvite}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--cx-accent-lime)] hover:brightness-95 text-[#0E0E10] text-xs font-semibold cursor-pointer transition-all"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Invite</span>
            </button>
          )}

          {permissions.canClose && (
            <button
              type="button"
              onClick={handleCloseRoom}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs font-semibold cursor-pointer"
              aria-label="Close Room"
            >
              <Power className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Close</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="hidden lg:inline-flex px-2.5 py-1.5 rounded-lg bg-[#141416] border border-[#232326] text-xs text-[#A1A1AA] cursor-pointer"
          >
            {dockOpen ? "Hide Panel" : "Show Panel"}
          </button>
        </div>
      </header>

      {/* Mobile View Switcher */}
      <div className="lg:hidden flex border-b border-[#232326] bg-[#0E0E10] text-xs">
        {["editor", "participants", "chat", "video"].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setMobileView(tab)}
            className={`flex-1 py-2 font-medium capitalize ${
              mobileView === tab
                ? "text-[#F4F4F5] border-b-2 border-[#2563EB]"
                : "text-[#71717A]"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Main Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Editor + Output */}
        <div
          className={`flex-1 min-w-0 flex flex-col ${
            mobileView !== "editor" ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="flex-1 min-h-0">
            <CodeEditor
              contestMode={true}
              value={code}
              onChange={(val) => setCode(val)}
              language={language}
              onLanguageChange={handleLanguageChange}
              onRun={handleRunCode}
              runLoading={execLoading}
              hideActionButtons={true}
              showMinimap={false}
              onEditorReady={handleEditorReady}
              title={room?.name || "Collab Editor"}
            />
          </div>

          {execResult && (
            <div className="h-36 border-t border-[#232326] bg-[#0E0E10] p-3 overflow-y-auto font-mono text-xs">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <span className="text-[#A1A1AA] font-semibold">Output</span>
                  {execResult.status && (
                    <span className="text-[11px] text-[#71717A]">
                      {execResult.status}
                      {execResult.time != null ? ` · ${execResult.time}s` : ""}
                      {execResult.memory != null ? ` · ${execResult.memory} KB` : ""}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setExecResult(null)}
                  className="text-[#71717A] hover:text-[#F4F4F5] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {execResult.compileOutput && (
                <pre className="text-amber-400 whitespace-pre-wrap">
                  {execResult.compileOutput}
                </pre>
              )}
              {execResult.stdout && (
                <pre className="text-emerald-400 whitespace-pre-wrap">
                  {execResult.stdout}
                </pre>
              )}
              {execResult.stderr && (
                <pre className="text-rose-400 whitespace-pre-wrap">
                  {execResult.stderr}
                </pre>
              )}
            </div>
          )}
        </div>

        {/* Right Collaboration Dock */}
        {(dockOpen || mobileView !== "editor") && (
          <aside
            className={`${
              mobileView === "editor"
                ? "hidden lg:flex lg:w-80 xl:w-96"
                : "flex w-full lg:w-80 xl:w-96"
            } flex-col border-l border-[#232326] bg-[#0E0E10] min-h-0`}
          >
            {/* Desktop Dock Tabs */}
            <div className="hidden lg:flex border-b border-[#232326] text-xs">
              {[
                { id: "participants", label: "People", icon: Users },
                { id: "chat", label: "Chat", icon: MessageSquare },
                { id: "video", label: "Call", icon: Video },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRightTab(t.id)}
                    className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 font-medium cursor-pointer ${
                      rightTab === t.id
                        ? "text-[#F4F4F5] border-b-2 border-[#2563EB] bg-[#141416]"
                        : "text-[#71717A] hover:text-[#A1A1AA]"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Participants Panel */}
            {(rightTab === "participants" || mobileView === "participants") && (
              <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                  Participants ({(room?.participants || []).filter((p) => p.status !== "removed").length})
                </div>
                {(room?.participants || [])
                  .filter((p) => p.status !== "removed")
                  .map((p) => {
                    const isOnline = onlineMap.has(p.actorKey);
                    const isOwner = p.role === "owner";
                    return (
                      <div
                        key={p.actorKey}
                        className="p-2.5 rounded-lg bg-[#141416] border border-[#232326] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                isOnline ? "bg-emerald-400" : "bg-zinc-600"
                              }`}
                            />
                            <span className="font-medium truncate">
                              {p.displayName}
                              {p.actorKey === myActorKey ? " (You)" : ""}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#71717A] mt-0.5 capitalize">
                            {isOwner ? "Owner / Admin" : p.role} ·{" "}
                            {isOnline ? "Online" : "Offline"}
                          </div>
                        </div>

                        {permissions.isOwnerOrAdmin && !isOwner && (
                          <button
                            type="button"
                            onClick={() => handleRemoveParticipant(p.actorKey)}
                            className="p-1.5 rounded bg-[#1C1C1F] hover:bg-rose-500/20 text-[#A1A1AA] hover:text-rose-400 cursor-pointer"
                            aria-label={`Remove ${p.displayName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}

            {/* Chat Panel */}
            {(rightTab === "chat" || mobileView === "chat") && (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                  {messages.length === 0 ? (
                    <p className="text-xs text-[#71717A]">
                      No messages yet. Say hello to the room.
                    </p>
                  ) : (
                    messages.map((m) => (
                      <div
                        key={m._id}
                        className="p-2.5 rounded-lg bg-[#141416] border border-[#232326] text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between text-[10px] text-[#71717A]">
                          <span className="font-semibold text-[#F4F4F5]">
                            {m.senderName}
                          </span>
                          <span>
                            {m.createdAt
                              ? new Date(m.createdAt).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : ""}
                          </span>
                        </div>
                        <p className="text-[#E4E4E7] break-words">{m.message}</p>
                      </div>
                    ))
                  )}
                </div>
                <form
                  onSubmit={handleSendChat}
                  className="p-3 border-t border-[#232326] flex gap-2"
                >
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Message room..."
                    className="flex-1 px-3 py-2 rounded-lg bg-[#141416] border border-[#232326] text-xs text-[#F4F4F5]"
                  />
                  <button
                    type="submit"
                    className="p-2 rounded-lg bg-[#2563EB] text-white cursor-pointer"
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}

            {/* Video / Audio Call Panel */}
            {(rightTab === "video" || mobileView === "video") && (
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                {mediaError && (
                  <div className="p-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-[11px] text-rose-300">
                    {mediaError}
                  </div>
                )}

                {!inCall ? (
                  <button
                    type="button"
                    onClick={handleStartCall}
                    className="w-full py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Video className="w-4 h-4" />
                    <span>Join Room Audio/Video</span>
                  </button>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const next = !isMuted;
                          setIsMuted(next);
                          meshRef.current?.setAudioEnabled(!next);
                        }}
                        className="flex-1 py-2 rounded-lg bg-[#141416] border border-[#232326] text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {isMuted ? (
                          <MicOff className="w-3.5 h-3.5 text-rose-400" />
                        ) : (
                          <Mic className="w-3.5 h-3.5 text-emerald-400" />
                        )}
                        <span>{isMuted ? "Unmute" : "Mute"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !isVideoOff;
                          setIsVideoOff(next);
                          meshRef.current?.setVideoEnabled(!next);
                        }}
                        className="flex-1 py-2 rounded-lg bg-[#141416] border border-[#232326] text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {isVideoOff ? (
                          <VideoOff className="w-3.5 h-3.5 text-rose-400" />
                        ) : (
                          <Video className="w-3.5 h-3.5 text-emerald-400" />
                        )}
                        <span>{isVideoOff ? "Cam On" : "Cam Off"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleLeaveCall}
                        className="p-2 rounded-lg bg-rose-600 text-white cursor-pointer"
                        aria-label="Leave Call"
                      >
                        <PhoneOff className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="rounded-lg border border-[#232326] bg-[#141416] overflow-hidden">
                      <video
                        ref={localVideoRef}
                        autoPlay
                        muted
                        playsInline
                        className="w-full h-32 object-cover bg-black"
                      />
                      <div className="px-2.5 py-1.5 text-[11px] text-[#A1A1AA]">
                        You (Local)
                      </div>
                    </div>

                    {remotePeers.map((peer) => (
                      <RemoteVideoTile key={peer.socketId} peer={peer} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Invite Modal (Owner / Team Admin only) */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-[#232326] bg-[#141416] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Invite to {room?.name}</h2>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="text-[#71717A] hover:text-[#F4F4F5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleCreateInvite(null)}
              className="w-full py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Generate Shareable Invite Link</span>
            </button>

            {generatedLink && (
              <div className="p-2.5 rounded-lg bg-[#0E0E10] border border-[#232326] flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-[#A1A1AA]">{generatedLink}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(generatedLink);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 1500);
                  }}
                  className="p-1.5 rounded bg-[#1C1C1F] cursor-pointer"
                  aria-label="Copy invite link"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )}

            {room?.roomType === "individual" && friends.length > 0 && (
              <div className="space-y-2 border-t border-[#232326] pt-3">
                <div className="text-[11px] font-semibold uppercase text-[#71717A]">
                  Invite Accepted Friend
                </div>
                {friends.map((f) => (
                  <div
                    key={f.friendshipId}
                    className="flex items-center justify-between text-xs p-2 rounded-lg bg-[#0E0E10] border border-[#232326]"
                  >
                    <span className="truncate">
                      {f.peer?.firstName || f.peer?.emailId}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCreateInvite(f.peer?._id)}
                      className="px-2.5 py-1 rounded bg-[#1C1C1F] hover:bg-[#2563EB] text-[11px] cursor-pointer"
                    >
                      Invite
                    </button>
                  </div>
                ))}
              </div>
            )}

            {invitations.length > 0 && (
              <div className="space-y-2 border-t border-[#232326] pt-3 max-h-36 overflow-y-auto">
                <div className="text-[11px] font-semibold uppercase text-[#71717A]">
                  Recent Invitations
                </div>
                {invitations.map((inv) => (
                  <div
                    key={inv._id}
                    className="flex items-center justify-between text-[11px] p-2 rounded bg-[#0E0E10] border border-[#232326]"
                  >
                    <span className="capitalize text-[#A1A1AA]">
                      {inv.status} · {inv.useCount}/{inv.maxUses} uses
                    </span>
                    {inv.status === "pending" && (
                      <button
                        type="button"
                        onClick={() => handleRevokeInvite(inv._id)}
                        className="text-rose-400 hover:underline cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default CollabRoom;
