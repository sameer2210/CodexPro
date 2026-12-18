import { getMedia, stopMedia, toggleAudio, toggleVideo } from "./media";

const DEFAULT_ICE_SERVERS = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

export class CollabMeshManager {
  constructor({ onRemoteStream, onPeerRemoved, onIceCandidate }) {
    this.peers = new Map(); // socketId -> { pc, actorKey, displayName, stream }
    this.localStream = null;
    this.onRemoteStream = onRemoteStream;
    this.onPeerRemoved = onPeerRemoved;
    this.onIceCandidate = onIceCandidate;
  }

  async startLocalMedia({ video = true, audio = true } = {}) {
    if (this.localStream) return this.localStream;
    this.localStream = await getMedia({ audio, video });
    return this.localStream;
  }

  createPeerConnection(targetSocketId, { actorKey, displayName } = {}) {
    if (this.peers.has(targetSocketId)) {
      return this.peers.get(targetSocketId).pc;
    }

    const pc = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream);
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.onIceCandidate?.(targetSocketId, event.candidate);
      }
    };

    pc.ontrack = (event) => {
      const stream = event.streams?.[0] || new MediaStream([event.track]);
      const entry = this.peers.get(targetSocketId);
      if (entry) {
        entry.stream = stream;
      }
      this.onRemoteStream?.(targetSocketId, {
        socketId: targetSocketId,
        actorKey: entry?.actorKey || actorKey,
        displayName: entry?.displayName || displayName || "Participant",
        stream,
      });
    };

    pc.onconnectionstatechange = () => {
      if (["failed", "closed", "disconnected"].includes(pc.connectionState)) {
        if (pc.connectionState === "closed") {
          this.removePeer(targetSocketId);
        }
      }
    };

    this.peers.set(targetSocketId, {
      pc,
      actorKey,
      displayName: displayName || "Participant",
      stream: null,
    });
    return pc;
  }

  async createOfferForPeer(targetSocketId, meta) {
    const pc = this.createPeerConnection(targetSocketId, meta);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    return offer;
  }

  async handleOfferFromPeer(fromSocketId, offer, meta) {
    const pc = this.createPeerConnection(fromSocketId, meta);
    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    return answer;
  }

  async handleAnswerFromPeer(fromSocketId, answer) {
    const entry = this.peers.get(fromSocketId);
    if (!entry) return;
    await entry.pc.setRemoteDescription(new RTCSessionDescription(answer));
  }

  async handleIceFromPeer(fromSocketId, candidate) {
    const entry = this.peers.get(fromSocketId);
    if (!entry || !candidate) return;
    try {
      await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // ignore stale ICE candidate during teardown
    }
  }

  removePeer(socketId) {
    const entry = this.peers.get(socketId);
    if (!entry) return;
    try {
      entry.pc.close();
    } catch {
      // ignore
    }
    this.peers.delete(socketId);
    this.onPeerRemoved?.(socketId);
  }

  setAudioEnabled(enabled) {
    toggleAudio(enabled);
  }

  setVideoEnabled(enabled) {
    toggleVideo(enabled);
  }

  cleanup() {
    for (const socketId of Array.from(this.peers.keys())) {
      this.removePeer(socketId);
    }
    stopMedia();
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
  }
}

export default CollabMeshManager;
