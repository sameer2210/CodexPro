> **Superseded:** This document has been consolidated into the authoritative Phase 4.1 master plan: [CODEX_COMMUNICATION_MASTER_IMPLEMENTATION_PLAN.md](./CODEX_COMMUNICATION_MASTER_IMPLEMENTATION_PLAN.md).

# CodeX Communication Architecture Audit (Phase 4)

**Project:** `C:\Users\Sam\Desktop\codexpro`  
**Scope:** Audit & Planning only (no source edits)  
**Backend Socket Entry:** `Backend/src/socket/index.js`

---

## 1. Current Architecture Overview

```mermaid
flowchart TB
  subgraph SharedSocket["services/socket/socketClient.js (sharedSocket)"]
    SC[connectSharedSocket / subscribeSocketStatus]
  end

  subgraph ChatFeature["/chat (ChatPage -> ChatLayout)"]
    CA[services/chat/chatApi.js]
    CS[services/chat/chatSocket.js]
    CST[services/chat/chatStore.js]
  end

  subgraph MeetingProject["/meeting/:projectId & /project/:id"]
    MT[components/connections/Meeting.jsx]
    CHS[components/connections/ChatSection.jsx]
    AM[components/user/ActiveMember.jsx]
    CP[components/connections/CallingPage.jsx]
    SM[utils/socketMiddleware.js]
    CM[webrtc/callManager.js]
    PR[webrtc/peer.js]
  end

  subgraph CollabFeature["/collab/:roomId"]
    CR[views/Collab/CollabRoom.jsx]
    CLAPI[services/collabApi.js]
    CLS[utils/collabSocket.js - SEPARATE io()]
    CMM[webrtc/collabMeshManager.js]
  end

  subgraph MediaLayer["webrtc/media.js (MediaManager)"]
    MM[getMedia / stopMedia / toggleAudio / toggleVideo]
  end

  CS --> SC
  SM --> SC
  CM --> MM
  CM --> PR
  CMM --> MM
  CR --> CLS
  CR --> CMM
```

---

## 2. Existing Functionality Matrix

| Feature / Route | Frontend Entry | State & Transport | Backend Contract | Key Capabilities |
|---|---|---|---|---|
| **Direct & Group Chat** (`/chat`) | `views/Chat/ChatPage.jsx`, `components/chat/ChatLayout.jsx` | Local hook/store (`services/chat/chatStore.js`), `chatApi.js`, `chatSocket.js` via `socketClient.js` | `Backend/src/routes/chat.routes.js`, `socket/handlers/chat.handler.js` | DMs & groups, cursor pagination, optimistic `clientMessageId` & retry, `chat:join`, `chat:leave`, `chat:send`, `chat:typing`, `chat:delivered`, `chat:read`, `chat:friendship:updated`, group info drawer, new chat modal. |
| **Project Meeting** (`/meeting`, `/meeting/:projectId`) | `components/connections/Meeting.jsx`, `ChatSection.jsx`, `ActiveMember.jsx`, `CallingPage.jsx` | Redux (`projectSlice`, `socketSlice`, `callSlice`), `utils/socketMiddleware.js` via `socketClient.js` | `socket/handlers/project.handler.js`, `call.handler.js` | Resolves project from `projectSlice`, emits `socket/joinProject` & `socket/leaveProject`, project chat with markdown/attachments/typing, online team presence, 1:1 audio/video call initiation via `callManager.js`. |
| **1:1 Audio/Video Calls** | `components/connections/CallingPage.jsx` (`AudioCallPage`, `VideoCallPage`) | Redux `callSlice` + `socketMiddleware.js` + `webrtc/callManager.js` + `webrtc/peer.js` | `socket/handlers/call.handler.js` | Outgoing/incoming call ringing, accept/reject/cancel/end, ICE candidate relay, disconnect recovery, mute & camera toggles, call duration timer. |
| **Collab Room** (`/collab/:roomId`) | `views/Collab/CollabRoom.jsx` | Local state + `services/collabApi.js` + `utils/collabSocket.js` + `utils/collabOtClient.js` + `webrtc/collabMeshManager.js` | `routes/collab.routes.js`, `services/collabSocket.service.js`, `collabOt.service.js` | OT real-time code editing, room chat, presence, multi-peer mesh WebRTC audio/video (`CollabMeshManager`), room invitations. |
| **Help Support** (`/help`) | `components/page/Help.jsx` | Local state + `utils/socket.js` -> `socketMiddleware.getSocket()` | Socket help events / local fallback | Quick prompts, support chat stream, synthesized sound cues. |
| **Ask AI** (Floating & `/doubt-ai`) | `components/Ai/AskAIChatWidget.jsx`, `DoubtAi.jsx` | Local state + `apiFetch("/ai/chat")` SSE | `Backend/src/routes/AiChat.js`, `controllers/doubtAi.js` | Plain-text SSE streaming (`data: <chunk>\n\n`), abort/stop, retry, problem-context hints in `DoubtAi`. |
| **Discuss Chat** (`/discuss`) | `components/discuss/Chat.jsx`, `utils/socket.js` | Local state + `axiosClient` (`/discussions/:id`) | Discussion REST/socket | Comment-backed live chat (`join-discussion`, `leave-discussion`, `typing`, `stop-typing`). |

---

## 3. Communication Duplication Audit

| Area | Source Files | Classification | Shared Dependencies | Consolidation Risk & Recommendation |
|---|---|---|---|---|
| **Socket.IO Connections** | `services/socket/socketClient.js` vs `utils/collabSocket.js` vs `utils/socket.js` | **Actual Duplication** (`collabSocket.js` opens a second `io()` instance) | `authTokens.js`, `socket.io-client` | **Low risk:** Refactor `collabSocket.js` to reuse `connectSharedSocket()` from `socketClient.js` while keeping `collab:*` event listeners scoped per room mount/unmount. |
| **Message Composers & Lists** | `ActiveConversationPanel.jsx` (`/chat`) vs `ChatSection.jsx` (`/meeting`, `/project`) vs `CollabRoom.jsx` chat vs `Help.jsx` vs `AskAIChatWidget.jsx` | **Partial Duplication / Domain-Specific** | `lucide-react`, `--cx-*` tokens | **Medium risk:** Do NOT merge backend stores (`chat:send` vs `socket/joinProject` vs `/ai/chat` SSE). Instead extract **presentational UI primitives** (`MessageBubble`, `MessageComposer`, `ConnectionPill`, `TypingIndicator`) under `features/communication/components/`. |
| **WebRTC Peer & Media** | `webrtc/media.js`, `webrtc/callManager.js`, `webrtc/peer.js`, `webrtc/collabMeshManager.js` | **Well-factored Media / Separate Signaling** | `MediaManager` (`webrtc/media.js`) | `MediaManager` is already shared. Keep `callManager` (1:1 Redux `callSlice`) and `CollabMeshManager` (N-way mesh) distinct, and extract a shared `useMediaDevices` / `CallControlBar` UI hook/component. |
| **Auth Token Resolution** | `socketClient.js` (`getValidAuthToken`) vs `collabSocket.js` (`resolveCollabToken`) | **Minor Duplication** | `api/authTokens.js` | Standardize on `authTokens.js` helpers without changing `codex_token` vs `academy_token` isolation. |

---

## 4. Architecture Decisions Evaluated

1. **Keep `/chat` and `/meeting/:projectId` as separate routes?** **Yes.** `/chat` is user-to-user DM/group messaging (`chatConversation`), whereas `/meeting/:projectId` is project-scoped collaboration (`currentProject`, `ActiveMember`, `callSlice`).
2. **Reuse a common messaging UI component?** **Yes (UI primitives only).** Share `MessageBubble`, `MessageComposer`, `TypingIndicator`, and `ConnectionStatusBadge` while keeping `chatStore` (Zustand) and `projectSlice` (Redux) separate.
3. **Reuse one Socket.IO connection across Chat, Meeting, Collab, and Help?** **Yes.** `socketClient.js` already authenticates once and supports multiple namespaces/handlers on `Backend/src/socket/index.js`.
4. **Keep Ask AI SSE separate from user-to-user chat?** **Yes.** `/ai/chat` uses HTTP SSE streaming (`apiFetch`), not Socket.IO rooms.
