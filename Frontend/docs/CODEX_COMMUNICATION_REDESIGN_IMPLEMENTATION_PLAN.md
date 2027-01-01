> **Superseded:** This document has been consolidated into the authoritative Phase 4.1 master plan: [CODEX_COMMUNICATION_MASTER_IMPLEMENTATION_PLAN.md](./CODEX_COMMUNICATION_MASTER_IMPLEMENTATION_PLAN.md).

# CodeX Communication Architecture & UI/UX Redesign Implementation Plan (Phase 4)

**Status:** Planning Only (Zero source edits performed in Phase 4)  
**Target:** Unified, Loopsii-aligned communication infrastructure powering `/chat`, `/meeting/:projectId`, `/collab/:roomId`, `/help`, and `AskAIChatWidget` without breaking dual-auth (`codex_token` vs `academy_token`) or backend contracts.

---

## 1. Proposed Shared Architecture

```mermaid
flowchart TB
  subgraph SharedComm["Frontend/src/features/communication/ (Proposed)"]
    CORE[core/ - socketClient bridge & auth context]
    MSG[components/ - MessageBubble, MessageComposer, TypingIndicator, ConnectionPill]
    MEDIA[media/ - useMediaDevices, CallControlBar, MediaErrorBanner]
  end

  subgraph Domains["Feature-Specific State & Transport (Preserved)"]
    CHAT["/chat: chatStore.js + chatApi.js + chatSocket.js"]
    MEET["/meeting/:projectId: projectSlice + callSlice + socketMiddleware.js + callManager.js"]
    COLLAB["/collab/:roomId: collabApi.js + collabSocket.js (reusing sharedSocket) + collabMeshManager.js"]
    HELP["/help: Help.jsx + utils/socket.js"]
    AI["Ask AI: AskAIChatWidget.jsx + DoubtAi.jsx (/ai/chat SSE)"]
  end

  CHAT --> CORE
  CHAT --> MSG
  MEET --> CORE
  MEET --> MSG
  MEET --> MEDIA
  COLLAB --> CORE
  COLLAB --> MSG
  COLLAB --> MEDIA
  HELP --> CORE
  HELP --> MSG
  AI --> MSG
```

### Message & Socket Connection Lifecycle

```mermaid
sequenceDiagram
  participant UI as Chat / Meeting / Collab UI
  participant SC as socketClient.js (sharedSocket)
  participant BE as Backend Socket.IO (socket/index.js)

  UI->>SC: connectSharedSocket() with getValidAuthToken()
  SC->>BE: io(url, { auth: { token } })
  BE-->>SC: connect + registerChat/Collab/Project/Call handlers
  UI->>SC: emit("chat:join" / "socket/joinProject" / "collab:join")
  UI->>SC: send message (optimistic clientMessageId)
  SC->>BE: chat:send / project_message
  BE-->>SC: ack { ok } + broadcast new message
  SC-->>UI: reconcile optimistic message & update seq
```

---

## 2. Phased Implementation Roadmap

### Phase A — Shared Communication Foundation
- **Goal:** Eliminate the duplicate `io()` connection in `utils/collabSocket.js` and extract presentational messaging/media primitives.
- **New Files (Proposed):**
  - `Frontend/src/features/communication/components/MessageBubble.jsx`
  - `Frontend/src/features/communication/components/MessageComposer.jsx`
  - `Frontend/src/features/communication/components/ConnectionPill.jsx`
  - `Frontend/src/features/communication/components/TypingIndicator.jsx`
  - `Frontend/src/features/communication/components/CallControlBar.jsx`
- **Refactor:**
  - `Frontend/src/utils/collabSocket.js` → wrap `connectSharedSocket()` from `services/socket/socketClient.js` while keeping `collab:*` listeners scoped to `CollabRoom.jsx` unmount cleanup.
- **Risk & Mitigation:** Verify `CollabExperience.test.jsx` & `socketClient.test.js` pass without listener leaks across route transitions.

### Phase B — `/chat` Redesign
- **Goal:** Remove all dark `#0A0A0B` / `#141416` / `#2563EB` overrides inside `ChatLayout` and child panels so `/chat` matches the Loopsii `--cx-*` light/dark studio system.
- **Files Expected to Change:**
  - `Frontend/src/components/chat/ChatLayout.jsx`
  - `Frontend/src/components/chat/ConversationListPanel.jsx`
  - `Frontend/src/components/chat/ActiveConversationPanel.jsx`
  - `Frontend/src/components/chat/GroupInfoDrawer.jsx`
  - `Frontend/src/components/chat/NewChatModal.jsx` (migrate onto `Modal.jsx`)
- **Acceptance Criteria:** `ChatExperience.test.jsx` (6/6) passes; zero `#0A0A0B` / `#2563EB` remaining; `0` horizontal overflow at `1440×900`, `1280×800`, `768×1024`, `390×844`.

### Phase C — `/meeting/:projectId` & Calling Redesign
- **Goal:** Unify `Meeting.jsx`, `ChatSection.jsx`, `ActiveMember.jsx`, and `CallingPage.jsx` under `AppShell` + Loopsii `--cx-*` tokens with a stage-first active call layout.
- **Files Expected to Change:**
  - `Frontend/src/components/connections/Meeting.jsx`
  - `Frontend/src/components/connections/ChatSection.jsx` (adopt shared `MessageBubble` / `MessageComposer`, remove `#17E1FF` / `#0B0E11`)
  - `Frontend/src/components/connections/CallingPage.jsx` (adopt `CallControlBar` and clean dark `#18181B` video stage + safe-area controls)
  - `Frontend/src/components/user/ActiveMember.jsx`
- **Acceptance Criteria:** `socket/joinProject`, `socket/leaveProject`, `callSlice` WebRTC 1:1 audio/video signaling, and `MediaManager` error handling remain 100% functional.

### Phase D — Cross-Feature Alignment (Collab, Help, Ask AI)
- **Goal:** Adopt shared `MessageBubble` / `MessageComposer` / `ConnectionPill` in `CollabRoom.jsx` chat sidebar, `Help.jsx`, and `AskAIChatWidget.jsx` while keeping their distinct backends (`collabSocket`, `utils/socket.js`, `/ai/chat` SSE) untouched.

### Phase E — Regression & Verification
- **Tests:** Full Vitest suite (`ChatExperience.test.jsx`, `CollabExperience.test.jsx`, `socketClient.test.js`, `CommandSearchAndAskAi.test.jsx`, plus new `Meeting` & `CallControlBar` unit tests), ESLint (`0` errors), `vite build`, and Playwright 4-viewport verification across `/chat`, `/meeting`, `/collab/:roomId`, and `/help`.
