# CodeX Communication Architecture, Reliability & UI/UX Master Implementation Plan

**Status:** Completed (Phase 4.2 — Phases A–E Implemented & Verified)  
**Project:** `C:\Users\Sam\Desktop\codexpro`  
**Supersedes:** `CODEX_COMMUNICATION_ARCHITECTURE_AUDIT.md`, `CODEX_CHAT_MEETING_UI_UX_ANALYSIS.md`, `CODEX_COMMUNICATION_ANIMATION_SPEC.md`, `CODEX_COMMUNICATION_RESPONSIVE_SPEC.md`, `CODEX_COMMUNICATION_REDESIGN_IMPLEMENTATION_PLAN.md`

---

## 1. Executive Summary
CodeX currently powers six real-time and conversational experiences (`/chat`, `/meeting/:projectId`, `/collab/:roomId`, `/help`, `AskAIChatWidget` + `/doubt-ai`, and `/discuss`). While `services/socket/socketClient.js` already provides an authenticated `sharedSocket` for `/chat` and Redux `socketMiddleware.js`, `utils/collabSocket.js` opens a redundant `io()` instance, and chat UIs (`ChatLayout.jsx`, `ChatSection.jsx`, `CollabRoom.jsx`, `Help.jsx`, `AskAIChatWidget.jsx`) duplicate message bubbles, composers, and connection indicators—with `/chat` and `ChatSection.jsx` still retaining dark `#0A0A0B`/`#17E1FF` legacy styling inside the Loopsii `--cx-*` studio shell.

This master plan defines a **shared presentational & socket infrastructure** (`Frontend/src/features/communication/`) while strictly preserving domain-specific state owners (`chatStore.js`, Redux `projectSlice`/`callSlice`, `CollabRoom` OT, `Help`, `/ai/chat` SSE, and `Discuss`), dual-auth isolation (`codex_token` vs `academy_token`), and all backend contracts.

---

## 2. Current Architecture Audit

```mermaid
flowchart TB
  subgraph Auth["api/authTokens.js"]
    T1["codex_token (Team)"]
    T2["academy_token (Individual)"]
  end

  subgraph SocketLayer["Socket.IO Layer"]
    SC["services/socket/socketClient.js (sharedSocket)"]
    CLS["utils/collabSocket.js (SEPARATE io() instance)"]
    US["utils/socket.js (wrapper over socketMiddleware)"]
  end

  subgraph Domains["Feature State & UI"]
    CHAT["/chat: ChatPage -> ChatLayout -> chatStore.js + chatApi.js + chatSocket.js"]
    MEET["/meeting/:projectId: Meeting.jsx -> ChatSection.jsx + ActiveMember.jsx + CallingPage.jsx (Redux + socketMiddleware.js)"]
    COLLAB["/collab/:roomId: CollabRoom.jsx -> collabApi.js + collabOtClient.js + CollabMeshManager"]
    HELP["/help: Help.jsx (utils/socket.js + local state)"]
    AI["AskAIChatWidget.jsx & DoubtAi.jsx (apiFetch /ai/chat SSE)"]
    DISC["/discuss: DiscussPage.jsx -> discuss/Chat.jsx (axiosClient + utils/socket.js)"]
  end

  Auth --> SC
  Auth --> CLS
  SC --> CHAT
  SC --> MEET
  CLS --> COLLAB
  US --> HELP
  US --> DISC
```

---

## 3. Complete Feature and File Inventory

- **Direct & Group Chat (`/chat`):** `Frontend/src/views/Chat/ChatPage.jsx`, `Frontend/src/components/chat/ChatLayout.jsx`, `ConversationListPanel.jsx`, `ActiveConversationPanel.jsx`, `GroupInfoDrawer.jsx`, `NewChatModal.jsx`, `Frontend/src/services/chat/chatApi.js`, `chatSocket.js`, `chatStore.js`, `Frontend/src/views/Chat/ChatExperience.test.jsx`.
- **Meeting & 1:1 Calling (`/meeting`, `/meeting/:projectId`):** `Frontend/src/components/connections/Meeting.jsx`, `ChatSection.jsx`, `CallingPage.jsx`, `Frontend/src/components/user/ActiveMember.jsx`, `Frontend/src/utils/socketMiddleware.js`, `Frontend/src/store/slices/callSlice.js`, `projectSlice.js`, `socketSlice.js`, `Frontend/src/webrtc/callManager.js`, `peer.js`, `media.js`.
- **Collaboration (`/collab/:roomId`):** `Frontend/src/views/Collab/CollabRouteEntry.jsx`, `CollabLobby.jsx`, `CollabRoom.jsx`, `CollabInviteAccept.jsx`, `Frontend/src/services/collabApi.js`, `Frontend/src/utils/collabSocket.js`, `collabOtClient.js`, `Frontend/src/webrtc/collabMeshManager.js`, `Frontend/src/views/Collab/CollabExperience.test.jsx`.
- **Help & Ask AI (`/help`, `/doubt-ai`, global widget):** `Frontend/src/components/page/Help.jsx`, `Frontend/src/components/Ai/AskAIChatWidget.jsx`, `DoubtAi.jsx`, `Frontend/src/utils/socket.js`, `Frontend/src/components/layout/CommandSearchAndAskAi.test.jsx`.
- **Discussion (`/discuss`):** `Frontend/src/components/connections/DiscussPage.jsx`, `DiscussionDetail.jsx`, `Frontend/src/components/discuss/Chat.jsx`.
- **Backend Reference Contracts (Read-Only):** `Backend/src/socket/index.js`, `socketAuth.middleware.js`, `socketRooms.js`, `handlers/chat.handler.js`, `handlers/call.handler.js`, `handlers/project.handler.js`, `services/collabSocket.service.js`, `routes/chat.routes.js`, `routes/collab.routes.js`, `routes/AiChat.js`.

---

## 4. Existing Functionality Matrix

| Feature | Route | UI Entry | State Owner | Transport | Backend Contract | Auth Requirement | Capabilities | Current Limitations |
|---|---|---|---|---|---|---|---|---|
| **Chat** | `/chat` | `ChatPage` → `ChatLayout` | `useChatController` (`chatStore.js`) | REST + `chatSocket` (`sharedSocket`) | `chat.routes.js`, `chat.handler.js` (`chat:join`, `chat:leave`, `chat:send`, `chat:typing`, `chat:delivered`, `chat:read`) | `codex_token` or `academy_token` | DMs, groups, pagination, optimistic `clientMessageId`, retry, receipts, unread filter | Dark `#0A0A0B`/`#141416`/`#2563EB` UI mismatch inside Loopsii shell |
| **Meeting** | `/meeting/:projectId` | `Meeting` → `ChatSection` + `ActiveMember` | Redux (`projectSlice`, `socketSlice`, `callSlice`) | Redux `socketMiddleware` (`sharedSocket`) | `project.handler.js` (`join-project`, `leave-project`, `chat-message`, `typing-start`, `typing-stop`) | Team (`codex_token`) | Project chat, markdown/attachments, typing, online team list | No unified video stage; `ChatSection` has legacy `#17E1FF`/`#0B0E11` styling |
| **1:1 Calling** | Overlay on Project/Meeting | `CallingPage` (`AudioCallPage`, `VideoCallPage`) | Redux `callSlice` + `callManager.js` | `socketMiddleware` + WebRTC `peer.js` | `call.handler.js` (`call:initiate`, `call:accept`, `call:reject`, `call:cancel`, `call:end`, `call:offer`, `call:answer`, `call:ice-candidate`) | Team (`codex_token`) | Audio/video 1:1 call, mute, cam toggle, duration timer, ICE restart | Visual overlay disconnected from `Meeting.jsx` |
| **Collab Room** | `/collab/:roomId` | `CollabRoom` | Local React state + `CollabMeshManager` | REST + `collabSocket.js` (separate `io()`) + WebRTC mesh | `collab.routes.js`, `collabSocket.service.js`, `collabOt.service.js` | `codex_token` or `academy_token` | OT sync, room chat, presence, N-way WebRTC mesh, invites | Separate `io()` connection; mesh scaling limit (>4–6 peers) |
| **Help** | `/help` | `Help` | Local React state | `utils/socket.js` (`getSocket()`) | Support socket events / demo fallback | Authenticated / public fallback | Quick prompts, support chat, WebAudio cues | Custom bubble markup |
| **Ask AI** | Global FAB & `/doubt-ai` | `AskAIChatWidget`, `DoubtAi` | Local React state | HTTP SSE (`apiFetch("/ai/chat")`) | `AiChat.js`, `doubtAi.js` | `academy_token` or `codex_token` | Plain-text SSE streaming, stop/abort, retry, quick prompts | `DoubtAi` retains dark styling; widget uses custom bubbles |
| **Discuss** | `/discuss` | `DiscussPage` → `discuss/Chat` | Local React state | `axiosClient` + `utils/socket.js` | `/discussions/:id`, `join-discussion`, `typing` | `academy_token` or `codex_token` | Thread comments, live discussion chat | Separate bubble/composer styling |

---

## 5. Confirmed Problems and Root Causes
1. **Visual Token Mismatch in `/chat`:** `ChatPage.jsx` uses `--cx-bg-shell`/`--cx-bg-canvas`, but `ChatLayout.jsx:46` hardcodes `bg-[#0A0A0B] text-[#F4F4F5]`, and child panels use `#141416`, `#232326`, and `#2563EB`.
2. **Legacy Neon Styling in `ChatSection.jsx`:** Retains `#17E1FF` and `#0B0E11` styling from pre-Loopsii themes.
3. **Duplicate Socket.IO Connection in `collabSocket.js`:** Opens an independent `io()` connection instead of subscribing to `socketClient.js` (`sharedSocket`), bypassing `socketClient.js`'s centralized `AUTH_SESSION_EVENT` and `session:revoked` handlers.
4. **Duplicated Presentational Messaging Markup:** Five features reimplement message bubbles, composers, typing indicators, and connection status pills independently.
5. **Disconnected Meeting/Call UX:** `Meeting.jsx` (`ChatSection` + `ActiveMember`) and `CallingPage.jsx` do not share a cohesive stage-first Loopsii layout.

---

## 6. Proposed Shared Architecture

```
Frontend/src/features/communication/
├── core/
│   └── socketAdapter.js          # Thin scoped subscription helper over socketClient.js
├── components/
│   ├── MessageBubble.jsx         # Presentational bubble (self lime, peer surface, retry slot, ticks)
│   ├── MessageComposer.jsx       # Multiline input, Enter/Shift+Enter, Stop/Send button, slot for attachments
│   ├── TypingIndicator.jsx       # Reduced-motion-safe 3-dot indicator
│   ├── ConnectionPill.jsx        # Synced / Reconnecting / Offline badge
│   └── CallControlBar.jsx        # Mic, Camera, End/Leave pill controls (44px touch targets)
└── media/
    └── useMediaDevices.js        # Enumerates audio/video devices & surfaces MediaManager errors
```

**Architectural Boundary Rule:** Shared modules own **UI presentation and connection/device helpers only**. Feature state owners (`chatStore.js`, Redux `projectSlice`/`callSlice`, `CollabRoom` OT, `Help`, `/ai/chat` SSE, `Discuss`) remain isolated.

---

## 7. Socket and Authentication Lifecycle

```mermaid
stateDiagram-v2
  [*] --> Disconnected
  Disconnected --> Connecting: connectSharedSocket() with getValidAuthToken()
  Connecting --> Connected: socket "connect"
  Connecting --> Error: "connect_error" (invalid token -> disconnect)
  Connected --> Reconnecting: io "reconnect_attempt" (re-reads getValidAuthToken())
  Reconnecting --> Connected: "connect" (rejoin active rooms)
  Connected --> Disconnected: "session:revoked" / AUTH_SESSION_EVENT logout
```

- **Auth Isolation:** `socketClient.js` resolves `getValidAuthToken()` and binds `AUTH_SESSION_EVENT`. On token switch or logout, `disconnectSharedSocket()` tears down listeners before reconnecting.
- **Room & Listener Ownership:** Feature hooks (`useChatController`, `Meeting.jsx`, `CollabRoom.jsx`) join/leave rooms on mount/unmount and register **only** their namespaced listeners (`chat:*`, `project`, `call:*`, `collab:*`), removing exact handler references in `useEffect` cleanup to prevent duplicate listeners under React StrictMode or route transitions.
- **Collab Isolation Decision (Verified in `CollabRoom.jsx:386`):** `CollabRoom.jsx` calls `socket.disconnect()` on room unmount and uses `resolveCollabToken()` (`resolveActiveAuthContext()`), which can differ from `getValidAuthToken()` when both `codex_token` and `academy_token` exist. Therefore, `collabSocket.js` MUST remain an isolated room-scoped connection (not merged into `sharedSocket`), while `chatSocket.js` and `socketMiddleware.js` safely share `socketClient.js`.
- **AI Race Protection:** `AskAIChatWidget.jsx` must guard streaming chunks with a monotonic `requestSeqRef` so a `Retry` or `New chat` never applies stale chunks from an earlier aborted response.

---

## 8. Messaging Architecture & Lifecycle
1. **Validation:** Trim whitespace; reject empty messages.
2. **Optimistic Insertion (`/chat`):** `chatStore.js` generates `clientMessageId` (`crypto.randomUUID()`), inserts `_optimisticStatus: "sending"`.
3. **Emission & Ack:** `chatSocket.sendMessage` emits `"chat:send"` with 8s timeout; `ChatSection` dispatches `"socket/sendMessage"`; `AskAIChatWidget` posts SSE to `/ai/chat`.
4. **Reconciliation:** Incoming `"chat:message"` matches by `clientMessageId` or `_id` and sorts by `seq` then `createdAt`, preventing duplicates or out-of-order jumps.
5. **Receipts & Retry:** `chat:delivered` / `chat:read` update `seq`; failed sends display an inline `Retry` button reusing the original `clientMessageId`.

---

## 9. WebRTC and Media Architecture
- **1:1 Calling (`callManager.js` + `peer.js` + `callSlice.js`):** Single `RTCPeerConnection` per active call, signaling via `call.handler.js` (`call:initiate`, `call:accept`, `call:reject`, `call:cancel`, `call:end`, `call:offer`, `call:answer`, `call:ice-candidate`).
- **Multi-Peer Collab (`CollabMeshManager`):** `Map<socketId, { pc, actorKey, displayName, stream }>` sharing `MediaManager` (`webrtc/media.js`).
- **Single Stream Owner Rule:** `MediaManager` (`webrtc/media.js`) remains the sole owner of `currentStream` acquisition and `stopMedia()` track teardown. `CallingPage` and `CollabRoom` must never call `navigator.mediaDevices.getUserMedia` directly.
- **Scaling Note (Verified Limitation):** Mesh WebRTC uploads $N-1$ streams per participant; acceptable for 2–5 peers. Beyond ~6 concurrent video peers, an SFU migration would be required (out of scope for Phase 4).

---

## 10. Chat UI/UX Specification
- **Shell:** Keep `ChatPage.jsx` `--cx-bg-shell` (`#EFEFEF` light / `#222222` dark) + floating `--cx-bg-canvas` (`#FFFFFF` / `#2A2A2A`) `rounded-[16px]`.
- **Conversation Sidebar (`300px–320px`):** `--cx-bg-elevated`, `Search` input (`h-9 rounded-[8px]`), `All`/`Unread`/`Groups` pills (`--cx-bg-nav-active` when selected), `+ New Chat` pill (`--cx-accent-lime`).
- **Active Pane:** `56px` header with `ConnectionPill`, `GroupInfoDrawer` toggle, `MessageBubble` stream (self: `--cx-accent-lime` `#0E0E10`; peer: `--cx-bg-elevated` with hairline border), `TypingIndicator`, and `MessageComposer`.
- **Modals:** Migrate `NewChatModal.jsx` onto `Modal.jsx` (`backdrop-blur-[12px]`).

---

## 11. Meeting and Calling UI/UX Specification
- **Idle / Pre-call (`/meeting/:projectId`):** `AppShell` header with project name, `ConnectionPill`, `Start Audio` / `Start Video` buttons (triggering `ActiveMember` / `callSlice`), main `ChatSection` refactored with `MessageBubble`/`MessageComposer`, and `320px` `ActiveMember` right rail.
- **Active Call (`CallingPage.jsx` integrated):** Stage-first `#18181B` video canvas (`rounded-[16px]`), `180×120px` bottom-right local PiP, floating bottom `CallControlBar` (Mic, Cam, Chat drawer toggle, red End Call pill), and collapsible side drawer for project chat.
- **Decision:** Keep `CallingPage.jsx` state-driven by `callSlice` (so incoming/outgoing calls work from any project/meeting view) while aligning its visual surface to the Loopsii stage spec.

---

## 12. Collaboration Integration
- Adopt `ConnectionPill`, `MessageBubble`, `MessageComposer`, and `CallControlBar` inside `CollabRoom.jsx` right-hand chat/media panel.
- Preserve `collabOtClient.js`, `collabApi.js`, `CollabMeshManager`, and room invitation permissions untouched.

---

## 13. Help and Ask AI Integration
- **Help (`Help.jsx`):** Adopt `MessageBubble` and `MessageComposer` inside its existing `AppShell` container; preserve `utils/socket.js` support events, quick prompts, and WebAudio cues.
- **Ask AI (`AskAIChatWidget.jsx`, `DoubtAi.jsx`):** Adopt `MessageBubble` styling tokens while **strictly preserving** `apiFetch("/ai/chat")` HTTP SSE streaming, `AbortController` Stop/Cancel, plain-text chunk parsing, and `Retry`. Never route AI prompts through Socket.IO user chat.

---

## 14. Discuss Integration
- **Discuss (`DiscussPage.jsx`, `discuss/Chat.jsx`):** Adopt `MessageBubble` and `MessageComposer` in `discuss/Chat.jsx` while preserving `axiosClient` (`/discussions/:id`) and `utils/socket.js` (`join-discussion`, `typing`) contracts.

---

## 15. Design System
- **Typography:** `--font-sans` (`"Saans VF", "Plus Jakarta Sans", sans-serif`) everywhere; `16px` composer inputs (prevents iOS zoom).
- **Light Tokens:** Shell `#EFEFEF`, Canvas `#FFFFFF`, Elevated `#FAFAFA`, Active Nav `#E2E2E2`, Soft Sky `#DCF2FD`, Lime CTA `#D4F35A`.
- **Dark Tokens:** Shell `#222222`, Canvas `#2A2A2A`, Surface `#323232`, Border `#4D4D4D`, Sky `#778C96`.
- **Prohibited:** `#17E1FF`, `#0B0E11`, `#2563EB` blue primary buttons, and neon glows (exception: `#18181B` dark video stage for active WebRTC video contrast).

---

## 16. Responsive Specification
- **1440×900 & 1280×800:** Collapsed `80px` sidebar + `300px` conversation list + flex-1 chat; Meeting 2-col (`1fr` + `320px`).
- **768×1024 (Tablet):** Mobile sidebar drawer; `GroupInfoDrawer` & Meeting Chat as slide-over overlays.
- **390×844 (Mobile):** `100dvh` height; `/chat` list-first (`selectedId === null`) → full-screen thread (`selectedId !== null` with `←` back); Meeting stacks portrait `16:9` stage + `96×128px` PiP + sticky bottom `CallControlBar` (`pb-[env(safe-area-inset-bottom)]`, `44×44px` touch targets, `0` horizontal overflow).

---

## 17. Animation Specification
- Root `<MotionConfig reducedMotion="user">` (`App.jsx`).
- Message entry (`160ms`, `[0.22, 1, 0.36, 1]`, `opacity` + `y: 6`), Drawer/Modal (`180–200ms`), Typing dots (`900ms` loop, disabled under reduced motion).
- **Strict Rule:** Never animate `<video>` width/height during active calls; use GPU `opacity`/`transform` on wrapper tiles only.

---

## 18. Edge-Case Matrix (24 Core Scenarios)

| ID | Feature | Initial State | Trigger | Expected / Recovery Behavior | Test Type | Priority |
|---|---|---|---|---|---|---|
| EC-01 | Auth/Socket | Logged in | Token expires / logout (`AUTH_SESSION_EVENT`) | `disconnectSharedSocket()` clears listeners & disconnects | Unit | P0 |
| EC-02 | Auth/Socket | Dual tokens | Switch Team ↔ Academy route | `resolveActiveAuthContext` isolates token; no cross-team leak | Unit | P0 |
| EC-03 | Socket | Connected | Server restarts | `reconnect_attempt` re-reads `getValidAuthToken()`, rejoins rooms | Integration | P0 |
| EC-04 | Socket | StrictMode | Double mount/unmount | Cleanup removes exact listeners; zero duplicate messages | Unit | P0 |
| EC-05 | Socket | Connected | Browser goes offline mid-send | Ack times out (8s) → `_optimisticStatus: "failed"` + `Retry` | Integration | P0 |
| EC-06 | Messaging | `/chat` | Send empty / whitespace message | Blocked client-side; no emit | Unit | P1 |
| EC-07 | Messaging | `/chat` | Retry failed message | Reuses same `clientMessageId`; server deduplicates | Integration | P0 |
| EC-08 | Messaging | `/chat` | Out-of-order broadcast | `mergeMessages` sorts by `seq` then `createdAt` | Unit | P1 |
| EC-09 | Messaging | `/chat` | Scroll top (`loadOlderMessages`) | `olderInFlightRef` prevents duplicate cursor fetches | Integration | P1 |
| EC-10 | Calling | Idle | Mic/Cam permission denied | `MediaManager` throws clear error; `MediaErrorBanner` shows retry | Unit/E2E | P0 |
| EC-11 | Calling | Active call | Device unplugged / track ends | Peer notified or clean fallback; no unhandled rejection | Integration | P1 |
| EC-12 | Calling | Active call | Incoming call while busy | `callSlice` rejects/ignores secondary call cleanly | Unit | P1 |
| EC-13 | Calling | Active call | User navigates away / unmounts | `cleanupCallMedia()` stops all `MediaStreamTrack`s & closes peer | Integration | P0 |
| EC-14 | Calling | Active call | ICE connection fails | `iceRestartListener` triggers ICE restart or clean call end | Integration | P1 |
| EC-15 | Collab | `/collab/:id` | Participant leaves abruptly | `CollabMeshManager.removePeer` closes PC & removes video tile | Unit | P0 |
| EC-16 | Collab | `/collab/:id` | Duplicate peer join event | `peers.has(socketId)` returns existing PC; no duplicate tracks | Unit | P1 |
| EC-17 | Collab | `/collab/:id` | Code OT + chat simultaneously | Independent handlers; OT `docVersion` unaffected by chat | E2E | P0 |
| EC-18 | Ask AI | Streaming | User clicks Stop (`Square`) | `AbortController.abort()` cancels fetch; partial text preserved | Unit | P0 |
| EC-19 | Ask AI | Error | User clicks `Retry` | Re-submits `lastFailedPrompt` without duplicating user bubble | Unit | P0 |
| EC-20 | Ask AI | Streaming | Chunk ends with trailing space | `line.slice(6).replace(/\r$/, "")` preserves whitespace | Unit | P1 |
| EC-21 | Help | `/help` | Support socket offline | Badge shows `System Offline`; demo/fallback safe | Integration | P2 |
| EC-22 | Responsive | `390×844` | Mobile keyboard opens in `/chat` | `100dvh` keeps composer visible; `0` horizontal overflow | E2E | P0 |
| EC-23 | A11y | Modal open | Press `Escape` | Closes modal & restores focus to trigger | E2E | P1 |
| EC-24 | A11y | Reduced motion | `prefers-reduced-motion: reduce` | `<MotionConfig reducedMotion="user">` disables transforms | E2E | P1 |

---

## 19. Failure and Recovery Scenarios
- **Auth Rejection (`connect_error`):** `socketClient.js` stops reconnect loops on invalid/expired token until a new token arrives via `AUTH_SESSION_EVENT`.
- **Media Acquisition Failure:** `MediaManager.getMedia` retries relaxed constraints on `OverconstrainedError` / `NotReadableError` before surfacing actionable error UI.
- **SSE Partial Stream Failure:** `AskAIChatWidget` flushes remaining `buffer` on `done: true` and cleans up empty model placeholders on `AbortError` or HTTP error.

---

## 20. Security and Performance
- **Security:** Never trust client-supplied sender IDs, roles, or project ownership; preserve `socketAuth.middleware.js` and `authTokens.js` token isolation; never expose secrets or hidden test data.
- **Performance:** Keep `MessageBubble` memoized for long histories; avoid animating `<video>` dimensions; stop all media tracks on unmount to prevent battery/camera leaks on mobile.

---

## 21–24. Test Strategy (Unit, Integration, E2E & Visual Regression)
- **Unit (Vitest):** `socketClient.test.js`, `CommandSearchAndAskAi.test.jsx`, new tests for `MessageBubble`, `MessageComposer`, `CallControlBar`, and `MediaManager` error/cleanup paths.
- **Integration (Vitest):** `ChatExperience.test.jsx` (6/6), `CollabExperience.test.jsx` (3/3), new `Meeting.test.jsx` (project join/leave + `CallingPage` state transitions).
- **E2E (Playwright with mocked `getUserMedia` / controlled socket & SSE):** Login → `/chat` send/retry/switch → `/meeting/:projectId` audio/video call & denied-permission handling → `/collab/:roomId` OT + chat → `/help` & `AskAIChatWidget` stream/stop/retry → route-change cleanup.
- **Visual Regression:** Capture & verify `1440×900`, `1280×800`, `768×1024`, `390×844` across `/chat`, `/meeting`, `/collab/:id`, `/help` (`0` overflow, `0` console/page errors).
- **Quality Gates:** `npm run lint` (`0` errors), `npm run build` passes, Vitest passes, Playwright `0` overflow/errors.

---

## 25–26. Implementation Roadmap & File-Level Change Matrix

| Phase | Goal | Status | Files to Create | Files to Modify | Must Not Modify |
|---|---|---|---|---|---|
| **Phase A** | Shared Foundation | `COMPLETED` | `features/communication/components/{MessageBubble,MessageComposer,ConnectionPill,TypingIndicator,CallControlBar}.jsx`, `features/communication/media/useMediaDevices.js` | `AskAIChatWidget.jsx` (stale-race guard) | `Backend/**`, `api/authTokens.js`, `utils/collabSocket.js` (keep isolated) |
| **Phase B** | `/chat` Redesign | `COMPLETED` | — | `ChatLayout.jsx`, `ConversationListPanel.jsx`, `ActiveConversationPanel.jsx`, `GroupInfoDrawer.jsx`, `NewChatModal.jsx` | `chatApi.js`, `chatSocket.js`, `chatStore.js` contracts |
| **Phase C** | `/meeting` & Calling | `COMPLETED` | — | `Meeting.jsx`, `ChatSection.jsx`, `CallingPage.jsx` | `callSlice.js`, `projectSlice.js`, `socketMiddleware.js`, `callManager.js`, `peer.js` signaling contracts |
| **Phase D** | Cross-Feature | `COMPLETED` | — | `Help.jsx`, `AskAIChatWidget.jsx`, `discuss/Chat.jsx` | `collabOtClient.js`, `/ai/chat` SSE contract, `DiscussPage` REST |
| **Phase E** | Verification | `COMPLETED` | `CommunicationPrimitives.test.jsx` | `verify_phase4.mjs` (Playwright) | Existing passing assertions |

---

## 27–30. Acceptance Criteria, Risks, Open Questions & Readiness Checklist
- **Acceptance Criteria:** Zero `#0A0A0B`/`#17E1FF`/`#2563EB` in active communication routes; single shared Socket.IO connection where compatible; `MediaManager` sole stream owner; all existing tests + new suites pass; `0` overflow at all 4 viewports.
- **Rollback Strategy:** Implement per phase (A → B → C → D → E) with small diffs so any phase can be reverted independently without touching backend or Redux/Zustand contracts.
- **Open Questions / Assumptions:** Screen sharing (`getDisplayMedia`) is not currently implemented in `media.js` or `callManager.js` — marked as out-of-scope unless explicitly requested later. Multi-peer SFU scaling (>6 peers) is deferred.
- **Readiness Checklist:** [x] Source & backend contracts verified; [x] Duplication vs domain boundaries mapped; [x] 24 edge cases & test gates defined; [x] Zero source code modified in Phase 4.1.
