# CodeX — Production-Grade Individual & Group Chat Implementation Plan (Finalized)

**Date:** 2026-12-18  
**Status:** Phase 1 Documentation Finalized — Awaiting Explicit Approval Before Implementation  
**Baseline:** [CODEX_CHAT_ARCHITECTURE_AUDIT.md](file:///c:/Users/Sam/Desktop/codexpro/CODEX_CHAT_ARCHITECTURE_AUDIT.md)

---

## 1. Shared Socket Architecture & Collab Isolation Analysis

### 1.1 Single App-Level Session Lifecycle (`socketClient.js`)
- Maintain **one** controlled authenticated Socket.IO client (`Frontend/src/services/socket/socketClient.js`) per active browser session for:
  - **Individual Chat** (`chat:*`)
  - **Group Chat** (`chat:*`)
  - **Project Chat** (`join-project`, `chat-message`, `typing-start/stop` via `socketMiddleware.js`)
  - **Meeting / 1:1 & Group Call WebRTC** (`call:*` via `socketMiddleware.js`)
  - **Notifications & Leaderboard**
- `socketClient.js` handles token resolution (`codex_token` or `academy_token`), automatic disconnect on logout or Individual↔Team account switch, and listener cleanup so no component mount creates duplicate `io()` connections or leaked listeners.

### 1.2 Collab Room Isolation Decision
- **Do NOT blindly merge `collabSocket.js` into `socketMiddleware.js`:**
  - `socketMiddleware.js` is tightly coupled to Redux `authSlice` (Team-only) and `projectSlice`, whereas `CollabRoom.jsx` supports both Individual and Team sessions with room-scoped OT (`collab:op`, `collab:sync`), ephemeral cursors (`collab:cursor`), and mesh WebRTC (`collab:rtc-*`).
  - **Decision:** Keep `collabSocket.js` as a dedicated Collab Room lifecycle consumer (or share only `resolveSocketUrl` / `resolveCollabToken` utilities) so Collab OT state and `/project/:id` Redux state remain 100% isolated with zero regression risk.

---

## 2. Message Consistency & Persistence Strategy

1. **Idempotency First:** Every send (`chat:send` or `POST /api/chat/conversations/:id/messages`) requires a client UUID `clientMessageId` (validated `1..64` chars). Server checks `{ conversationId, senderActorKey, clientMessageId }` before allocating a sequence number; retries return the existing persisted message without creating duplicates.
2. **Atomic Sequence Allocation:**
   ```js
   ChatConversation.findOneAndUpdate(
     {
       _id: conversationId,
       status: "active",
       participants: { $elemMatch: { actorKey: actor.actorKey, status: "active" } },
     },
     { $inc: { lastSeq: 1 } },
     { new: true },
   )
   ```
   A successful socket `emit` is **never** treated as persistence or delivery; broadcast (`io.to("chat:" + id).emit("chat:message", ...)`) happens **only after** `ChatMessage.create(...)` resolves, and `ack({ ok: true, message })` confirms persistence to the sender.
3. **MongoDB Transaction & Standalone Fallback:**
   - When running on a replica set / Atlas, execute `lastSeq` increment + `ChatMessage.create` + conditional `lastMessage` update (`{ $or: [{ "lastMessage.seq": { $lt: seq } }, { lastMessage: null }] }`) inside `mongoose.startSession()` -> `withTransaction()`.
   - On standalone MongoDB (local dev / single-node `MongoMemoryServer`), run atomic `$inc` -> `ChatMessage.create` -> conditional `lastMessage` update (`"lastMessage.seq": { $lt: seq }`). If `ChatMessage.create` fails after `$inc`, the monotonic `seq` gap is harmless and handled cleanly by `seq`-ordered cursor pagination.
4. **Retry, Timeout & Cursor Pagination:**
   - Client waits up to `8000ms` for `chat:send` ack; on timeout or disconnect, retries with the same `clientMessageId` (falling back to REST `POST /messages`).
   - History pagination uses `{ conversationId, seq: { $lt: beforeSeq } }` sorted `{ seq: -1 }` (stable even under identical millisecond timestamps), reversed on response.
   - On reconnect, client fetches `GET /conversations/:id/messages?afterSeq=<lastSeenSeq>` to recover any missed messages deterministically.

---

## 3. Participant-Level Receipt Architecture

**Decision:** Store `lastDeliveredSeq` and `lastReadSeq` on each `ChatConversation.participants[]` entry instead of unbounded `deliveredTo[]` / `readBy[]` arrays on every `ChatMessage`.

- **Why:** Prevents document bloat in large groups (`O(1)` per participant per conversation instead of `O(M × P)` growth).
- **Monotonic Idempotent Update:**
  ```js
  ChatConversation.updateOne(
    {
      _id: conversationId,
      participants: {
        $elemMatch: {
          actorKey: actor.actorKey,
          status: "active",
          lastReadSeq: { $lt: clampedSeq },
        },
      },
    },
    { $set: { "participants.$.lastReadSeq": clampedSeq, "participants.$.lastReadAt": new Date() } },
  )
  ```
  (`clampedSeq = Math.min(requestedSeq, conversation.lastSeq)`; same monotonic pattern for `lastDeliveredSeq`).
- **Unread Count & Edge Cases:**
  - **Active participant:** `Math.max(0, conversation.lastSeq - participant.lastReadSeq)`.
  - **Newly joined participant:** Initialized with `lastDeliveredSeq = conversation.lastSeq` and `lastReadSeq = conversation.lastSeq` (no retroactive unread backlog).
  - **Removed / Left / Archived:** Unread count = `0`; removed/archived participants cannot emit `chat:read` or `chat:send` (`403` / `410`).

---

## 4. Identity & Authorization Model

Every REST route (`/api/chat/*` via `authenticateCollabAccess`) and Socket.IO event derives `actor` strictly from verified JWT + live MongoDB state (`resolveActorFromToken`):
- **Individual Actor:** `actorType: "individual"`, `actorKey: "user:<userId>"`
- **Team Actor:** `actorType: "team"`, `actorKey: "team:<teamId>:<memberId>"`, live `isAdmin` from `Team.members`

| Operation | Individual DM | Individual Group | Team Group |
|---|---|---|---|
| Create Conversation | Verified non-blocked Individual users (accepted `Friendship` required by default) | Any Individual user (becomes Group Admin) | **Team Admin only** (`403` for non-admin Member) |
| Add / Remove Member | Not allowed | Group Admin only (accepted friends) | **Team Admin only** (same `teamId` members only) |
| Archive / Delete | Not allowed | Group Admin only | **Team Admin only** |
| Send / Read / Receipt | Active DM participant only | Active group participant only | Active same-team group participant only |
| Cross-Team / External | Forbidden (`403`) | Forbidden (`403`) | Forbidden (`403`); group access never grants Team Workspace membership |

**Active Socket Revocation:**
- On `logout` (`auth.controllers.js`, `userAuthenticate.js`), revoke token in `sessionStore` AND immediately disconnect all active sockets authenticated with that `actorKey` / token.
- On group member removal (`DELETE /conversations/:id/members/:actorKey`), immediately evict all sockets of `targetActorKey` from `chat:${conversationId}`, emit targeted `chat:member-removed`, and re-check membership on `chat:send` / `chat:typing` / `chat:read`.

---

## 5. Multi-Instance Architecture & Redis Strategy

- **Single-Instance (Current Default):** `socketRooms` and `io.sockets.adapter.rooms` run in-memory; works without Redis.
- **Multi-Instance Scaling (Future / Production Cluster):**
  - Requires `@socket.io/redis-adapter` (not currently in `Backend/package.json`; **do not install unless multi-instance deployment is explicitly approved**).
  - Load balancer **must** enable sticky sessions (cookie/IP hash) for Socket.IO HTTP long-polling handshake before WebSocket upgrade.
  - Cross-instance revocation & member eviction publish to a Redis pub/sub channel (`codex:socket:evict`) so every node disconnects matching sockets.
  - **Redis Outage Behavior:** If Redis is unreachable, fall back to local node delivery + REST history recovery (`afterSeq`) on reconnect; never crash the Express/Socket process.

---

## 6. Backend & Frontend Modularization

### Backend
- `Backend/server.js`: Slim bootstrap (HTTP server, `connectToDb()`, `initSocketServer(server)`, `node-cron`, `gracefulShutdown`).
- `Backend/src/app.js`: Express middleware, CORS, `/health` (liveness) & `/ready` (MongoDB + Redis status), route mounts including `/api/chat`.
- `Backend/src/socket/`:
  - `index.js`: Socket.IO server setup, optional Redis adapter hook, connection registration.
  - `socketAuth.middleware.js`: Reuses `resolveActorFromToken`, attaches `socket.actor` & `socket.user`, indexes active sockets by `actorKey` for logout/removal eviction.
  - `socketRooms.js`: Room naming (`chat:`, `project:`, `team:`, `collab:`) and targeted eviction helpers.
  - `handlers/project.handler.js`, `handlers/call.handler.js`, `handlers/chat.handler.js`, and existing `collabSocket.service.js`.
- `Backend/src/models/`: `chatConversation.model.js`, `chatMessage.model.js`, plus hardened `message.model.js` (`clientMessageId` + `_id` index).
- `Backend/src/services/`: `chat.service.js`, plus `message.service.js` (`since` validation) and `auth.service.js` (`createdAt` sort fix).
- `Backend/src/controllers/chat.controller.js` & `Backend/src/routes/chat.routes.js`.

### Frontend
- `Frontend/src/services/socket/socketClient.js`: Single authenticated app-session Socket.IO manager (token lifecycle, reconnect, clean `on`/`off` subscription).
- `Frontend/src/services/chat/chatApi.js` & `Frontend/src/services/chat/chatSocket.js`: REST + Socket wrappers for Individual & Group Chat (`clientMessageId`, retry, receipts, pagination, presence).
- `Frontend/src/services/chat/chatStore.js` (or dedicated `useChatController` hook / isolated `chatSlice`): Centralized conversation/message state ownership, optimistic message reconciliation by `clientMessageId`, unread counters, and typing/presence state — completely separate from `projectSlice` and Collab OT state.
- `Frontend/src/views/Chat/ChatPage.jsx` (`/chat` route) & `Frontend/src/components/chat/`:
  - `ChatLayout.jsx`: Responsive two-panel shell inside CodeX `Sidebar` (`80px` desktop rail, mobile drawer). Desktop renders Conversation Panel (`340px–380px`) + Active Conversation Panel (`flex-1`) side by side; Mobile renders Conversation Panel first and switches to Active Conversation Panel with a Back button on selection.
  - `ConversationListPanel.jsx`: Header (`Chats` + New DM / New Group buttons), Search input, filter tabs (`All`, `Unread`, `Groups`), conversation rows (avatar + online dot, display name, last message preview + receipt ticks, timestamp, unread badge), loading/empty/error states.
  - `ActiveConversationPanel.jsx`: Header (avatar, name, online/member status, Group Info/Manage Members drawer trigger), paginated Message List (`Load older` cursor pagination, date separators, sender identity in groups, timestamps, `sent`/`delivered`/`read` indicators, typing indicator), and sticky Composer (Enter to send, Shift+Enter newline, `clientMessageId` reconciliation, reconnecting banner).
  - `NewChatModal.jsx` & `GroupInfoDrawer.jsx`: Create Individual DM (accepted friends search), Create Individual Group (accepted friends), Create Team Group (Team Admin only), add/remove members, archive group.
- `Frontend/src/components/layout/Sidebar.jsx` & `Frontend/src/views/MainDashboard.jsx` & `Frontend/src/routes/Routes.jsx`: Add `Chat` navigation item (`path: "/chat"`) in `Sidebar.jsx` and a `Chat` shortcut/section on `MainDashboard.jsx`, wired to `<Route path="/chat" element={<ChatPage />} />` inside `<PrivateRoute />`.
- **Visual System:** Follows WhatsApp's two-panel layout and interaction patterns from the reference screenshots while using CodeX's existing dark tokens (`#0A0A0B`, `#0E0E10`, `#141416`, `#1C1C1F`, `#232326`, `#2563EB`, `#F4F4F5`, `#A1A1AA`, `#71717A`).
- Preserved & hardened: `socketMiddleware.js` (uses `socketClient.js`), `ChatSection.jsx` (adds `clientMessageId`, sanitizes markdown links), `DiscussPage.jsx` (removes raw token `console.log`, fixes duplicate `socket.on` cleanup), `collabSocket.js` (isolated Collab lifecycle).

---

## 7. Real Socket.IO Multi-Client Integration Test Matrix

All new backend tests will run against **real `http.createServer` + `SocketServer` + multiple `socket.io-client` instances + `MongoMemoryServer`**:
1. **Auth & Revocation:** Valid Individual & Team tokens, invalid/expired/revoked tokens rejected, forged `actorId`/`teamId` ignored, logout immediately disconnects active sockets.
2. **Concurrency & Reliability:** Concurrent `chat:send` preserves monotonic `seq` without gaps/collisions; duplicate `clientMessageId` retry returns original message; simulated MongoDB write failure returns `ack({ ok: false })` without broadcasting.
3. **Individual DM:** Accepted friends create 1 DM (concurrent DM creation converges via `dmPairKey`), blocked user rejected (`403`), cross-user DM access rejected (`403`).
4. **Group Chat & RBAC:** Team Admin creates/adds/removes/archives; Team Member cannot (`403`); cross-team access rejected (`403`); removed member with open socket (2 tabs) is evicted immediately and rejected on subsequent `chat:send`.
5. **Receipts & Reconnect:** `chat:delivered` & `chat:read` update `lastDeliveredSeq`/`lastReadSeq` monotonically; newly joined members start with `0` unread; offline reconnect recovers missed messages via `afterSeq`.
6. **Frontend Dashboard Chat UI & State (`Vitest` + RTL):**
   - `Sidebar` renders `Chat` nav item (`/chat`); `MainDashboard` links cleanly to `/chat`.
   - Desktop two-panel layout (`ConversationListPanel` + `ActiveConversationPanel`) and Mobile list↔chat back-navigation switching.
   - Optimistic send reconciled cleanly with server `ack` (`clientMessageId`, zero duplicate bubbles); date separators, `sent`/`delivered`/`read` indicators, typing indicators, loading/empty/error/reconnecting states.
   - Individual DM/Group friend gating vs. Team Admin/Member group management visibility (backend-enforced `403` verified separately).
7. **Regressions:** Existing Project `chat-message`, Meeting `/meeting/:projectId`, Collab Room `collab:*`, and WebRTC `call:*` tests continue passing.

---

## 8. Confirmed Product Decisions & Remaining Deployment Question

- **Confirmed:** Individual 1:1 DMs require an **accepted `Friendship`** (enforced on backend).
- **Confirmed:** Individual users can create **Individual Groups** with accepted friends; **Team Groups** remain strictly Team Admin-only for creation/member management/archival.
- **Remaining Deployment Decision:** Is the target production deployment single-instance or multi-instance (which would authorize installing `@socket.io/redis-adapter` + sticky-session load balancing)?

---

## 9. Deployment, Compatibility & Rollback

- **Zero Breaking Changes:** All existing `/api/messages/*`, `join-project`, `chat-message`, `call:*`, and `collab:*` contracts remain intact.
- **Additive DB Changes:** New `chatconversations` and `chatmessages` collections + additive partial index on `messages`.
- **Rollback:** New `/api/chat/*` routes and `/chat` view can be disabled/reverted independently without affecting existing Project, Collab, or Meeting data.


---

## Post-Implementation Verification & Remediation Status

- All confirmed post-implementation findings (`NewChatModal` `participantIds` contract, blocked/deleted DM checks across REST/typing/receipts, replica-set `11000` rollback recovery, standalone membership race guard, inactive team member check, REST `chat:conversation:updated` fanout, `chatStore.js` StrictMode reconnect ref fix, UI error/reconnect banners, `cron` shutdown cleanup) have been resolved and covered by automated tests (`chat.integration.test.js`, `chat.replicaset.test.js`, `ChatExperience.test.jsx`).
- `ArenaDashboard.test.jsx` failure (`Add Two Numbers` search filter assertion) was verified against `HEAD` (`fe4cd17`) via `git diff fe4cd17 -- Frontend/vite.config.js Frontend/package.json Frontend/src/utils/problemFilters.js Frontend/src/hooks/useProblemsCatalog.js Frontend/src/views/Arena Frontend/src/components/arena` (zero diffs — pre-existing; isolated `git worktree` / `mklink` creation is blocked by the Windows sandbox).
