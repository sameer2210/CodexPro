# CodeX — Production-Grade Individual & Group Chat Architecture Audit

**Date:** 2026-12-18  
**Mode:** Strict Read-Only Audit (Phase 1 — no source, test, config, or doc files modified)  
**Branch / HEAD:** `main` (`fe4cd17` + uncommitted working-tree changes)

---

## 1. Current Architecture Diagram

```mermaid
flowchart LR
  subgraph Frontend
    SM["socketMiddleware.js (Team Redux io() singleton)"]
    CS["collabSocket.js (Collab Room io() per mount)"]
    CHATUI["ChatSection.jsx (/project/:id, /meeting/:projectId)"]
    COLLABUI["CollabRoom.jsx (/collab/:roomId)"]
    DISCUI["DiscussPage.jsx / DiscussionDetail.jsx (utils/socket.js)"]
  end

  subgraph Backend
    APP["app.js (Express + /api/messages + /api/collab + /api/auth)"]
    SRV["server.js (1034-line monolith: HTTP, Socket.IO, RoomManager, Call, AI, Cron)"]
    COLSOCK["collabSocket.service.js (Collab OT, Cursors, Chat, WebRTC)"]
    MSGSVC["message.service.js + message.model.js (Team Project Chat)"]
    COLMSG["collab.service.js + collabMessage.model.js (Collab Room Chat)"]
  end

  SM -->|"codex_token (Team only)"| SRV
  CS -->|"codex_token OR academy_token"| SRV
  CHATUI --> SM
  COLLABUI --> CS
  DISCUI --> SM
  SRV --> MSGSVC
  SRV --> COLSOCK --> COLMSG
  APP --> MSGSVC
  APP --> COLMSG
```

---

## 2. Actual Backend & Frontend File Inventory

### Backend
- Entry / App: [server.js](file:///c:/Users/Sam/Desktop/codexpro/Backend/server.js) (1,034 lines), [app.js](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/app.js) (136 lines), [socket.js](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/config/socket.js), [redis.js](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/config/redis.js)
- Project Chat (Team-only): [message.routes.js](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/routes/message.routes.js), [message.controllers.js](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/controllers/message.controllers.js), [message.service.js](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/services/message.service.js), [message.model.js](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/models/message.model.js)
- Team Messages (Legacy/broken sort): [auth.routes.js:35-39](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/routes/auth.routes.js#L35-L39), [auth.controllers.js:352-364](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/controllers/auth.controllers.js#L352-L364), [auth.service.js:728-742](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/services/auth.service.js#L728-L742)
- Collab Room Chat & Auth: [collabSocket.service.js](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/services/collabSocket.service.js), [collabAuth.service.js](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/services/collabAuth.service.js), [collabMessage.model.js](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/models/collabMessage.model.js)
- Global Broadcasts: [leaderboardController.js:187,220,441](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/controllers/leaderboardController.js) (`io.emit("leaderboard:update", ...)`), [discussionController.js](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/controllers/discussionController.js), [userSubmission.js:195](file:///c:/Users/Sam/Desktop/codexpro/Backend/src/controllers/userSubmission.js#L195)
- **Missing:** No `Conversation`, `DirectMessage`, `ChatGroup`, or `ReadReceipt` model/service/controller/route exists.

### Frontend
- Socket Infrastructure: [socketMiddleware.js](file:///c:/Users/Sam/Desktop/codexpro/Frontend/src/utils/socketMiddleware.js) (1,026 lines, Team Redux `io()` singleton), [socket.js](file:///c:/Users/Sam/Desktop/codexpro/Frontend/src/utils/socket.js) (wrapper emitting unwired discussion events), [collabSocket.js](file:///c:/Users/Sam/Desktop/codexpro/Frontend/src/utils/collabSocket.js) (creates separate `io()` per `CollabRoom` mount)
- Chat & Consumers: [ChatSection.jsx](file:///c:/Users/Sam/Desktop/codexpro/Frontend/src/components/connections/ChatSection.jsx), [Meeting.jsx](file:///c:/Users/Sam/Desktop/codexpro/Frontend/src/components/connections/Meeting.jsx), [CollabRoom.jsx](file:///c:/Users/Sam/Desktop/codexpro/Frontend/src/views/Collab/CollabRoom.jsx), [DiscussPage.jsx](file:///c:/Users/Sam/Desktop/codexpro/Frontend/src/components/connections/DiscussPage.jsx), [DiscussionDetail.jsx](file:///c:/Users/Sam/Desktop/codexpro/Frontend/src/components/connections/DiscussionDetail.jsx), [Help.jsx:179](file:///c:/Users/Sam/Desktop/codexpro/Frontend/src/components/page/Help.jsx#L179)

---

## 3. Existing Event Contract Table

| Event | Direction | Scope / Auth | Handler Location | Status |
|---|---|---|---|---|
| `join-project` / `leave-project` | C → S | Team JWT only | `Backend/server.js:211-311` | Active (preserve) |
| `chat-message` | C ↔ S | Team JWT (`project:${teamName}:${projectId}`) | `Backend/server.js:315-361` | Active; **no rate limit / no idempotency** |
| `typing-start` / `typing-stop` → `user-typing` | C ↔ S | Team JWT (`connection.currentProjectId`) | `Backend/server.js:363-387` | Active; **no live membership re-check** |
| `code-change` / `get-review` | C ↔ S | Team JWT | `Backend/server.js:391-405, 821-860` | Active (preserve) |
| `call:*` / legacy `call-accepted`, `ice-candidate` | C ↔ S | Team JWT | `Backend/server.js:576-815` | Active (preserve) |
| `collab:join`, `collab:leave`, `collab:op`, `collab:cursor`, `collab:chat`, `collab:rtc-*` | C ↔ S | Dual-auth (`socket.actor`) | `collabSocket.service.js` | Active (preserve) |
| `join-discussion`, `leave-discussion`, `typing`, `stop-typing`, `ai-message` | C → S | Frontend emits (`socket.js`, `Help.jsx`) | **No server handler** (deferred) | **Dead / orphaned** |
| `leaderboard:update` | S → All | Unscoped `io.emit` | `leaderboardController.js:187,220,441` | **Global broadcast** |

---

## 4. Individual Chat Assessment — **MISSING (Not Implemented)**

- **Current state:** Zero backend models, routes, controllers, services, or frontend UI exist for 1:1 Direct Messaging or general Group Chat between Individual users (`academy_token`), and there is no `/chat` route or `Chat` navigation item in `Sidebar.jsx` / `MainDashboard.jsx`.
- `/api/messages/*` (`message.routes.js:10`) uses `verifyToken` (Team JWT only) and requires `projectId` + `teamName`.
- `Friendship` (`Backend/src/models/friendship.model.js`) exists for Individual users, providing the natural authorization boundary for 1:1 DMs, but no `Conversation` or `DirectMessage` resource exists yet.

---

## 5. Group Chat & Team Chat Assessment

- **General Group Chat:** **MISSING** (no `ChatGroup` / multi-member conversation outside `Project` and `CollabRoom`).
- **Team Project Chat (`Message` model + `server.js:315-361`):** Exists for Team Workspace projects (`projectId`, `teamName`), with `ChatSection.jsx`.
- **Legacy Team Messages (`auth.service.js:728-742`):** `GET /api/auth/team/:teamName/messages` queries `Message.find({ teamName }).sort({ timestamp: 1 })` — **`timestamp` field does not exist on `Message` schema** (schema uses `timestamps: true` -> `createdAt`), producing unsorted results.
- **Collab Room Chat (`CollabMessage` + `collabSocket.service.js`):** Works for both Individual and Team rooms with `clientMessageId` idempotency and rate limiting (`15/10s`).

---

## 6. Socket Authentication & Authorization Findings

- **Handshake (`Backend/server.js:138-161`):** Now delegates to `resolveActorFromToken(token)` (`collabAuth.service.js`), which verifies JWT signature, checks `sessionStore.isTokenRevoked`, and loads live `User` / `Team` records.
- **Gaps:**
  1. `socketMiddleware.js` (Frontend) ONLY connects with Team Redux `token` (`codex_token`); Individual users (`academy_token`) have **no persistent app-level socket** (only per-mount `collabSocket.js` inside `CollabRoom`).
  2. Logout (`POST /api/auth/logout` or `/api/user/logout`) revokes the token in `sessionStore` for *future* handshakes, but **does NOT disconnect already-connected sockets** for that token/actor!
  3. `Backend/server.js:363-387` (`typing-start`, `typing-stop`, `code-change`) checks `connection.currentProjectId` in memory rather than re-validating live `Team` membership if a member is removed mid-session.
  4. `Backend/server.js:187-190` (`authorizeProject`) checks `getProjectById(projectId, teamName)` (team-level), not whether the member is still active in `Team` if removed after handshake.

---

## 7. `server.js` & 8. `app.js` Assessment

- **`Backend/server.js` (1,034 lines):** Overloaded monolith combining HTTP server creation, Socket.IO server setup, `SocketRoomManager`, Socket auth, Project chat/code/AI handlers, 1:1/group WebRTC call signaling, `node-cron` contest finalization, Redis connect, and `gracefulShutdown`. Should be modularized under `Backend/src/socket/`.
- **`Backend/src/app.js` (136 lines):** Cleanly structured (`helmet`, `corsOptions` with `FRONTEND_URLS` allowlist + `credentials: true`, `cookieParser`, `X-Request-Id`, `pinoHttp`, `express.json({ limit: "10mb" })`, route mounts, 404, `errorHandler`).
  - **Missing in `app.js`:** Dedicated `/health` / `/ready` readiness probe checking MongoDB (`mongoose.connection.readyState === 1`) and Redis status (currently only `GET /` returns static JSON).

---

## 9. Frontend Socket Architecture Assessment

- **Dual / Fragmented Clients:** `socketMiddleware.js` (1,026 lines, Redux-coupled, Team-only) AND `collabSocket.js` (separate `io()` per `CollabRoom` mount).
- **Duplicate Listeners & Token Leak (`DiscussPage.jsx`):**
  - `DiscussPage.jsx:39-44` logs raw `token` to `console.log`!
  - `DiscussPage.jsx:121-127` and `316-322` attach duplicate `socket.on(...)` listeners without `socket.off` cleanup!
- **Recommendation:** Consolidate around **one** shared authenticated Socket.IO client manager (`Frontend/src/services/socket/socketClient.js`) supporting `codex_token` and `academy_token` (with clean disconnect/reconnect on token change, logout, or Individual↔Team context switch), while keeping `socketMiddleware.js` Redux actions backward-compatible for `Project` and `Call` flows.

---

## 10. Message Reliability & Data Consistency Findings

1. **Project Chat (`MessageService` + `server.js:315-361`):**
   - Persisted before broadcast (`createMessage` awaits `message.save()` before `io.to(projectRoom).emit`).
   - **No `clientMessageId` idempotency** (retries on network blip create duplicate MongoDB documents).
   - **No `_id` tie-breaker** in `sort({ createdAt: -1 })` (unstable cursor pagination when two messages share the same millisecond).
   - **`getUnreadCount`** (`message.service.js:46-52`): `new Date(since)` throws/returns `NaN` when `since` is missing or invalid (`500`), and there is **no per-user `ReadReceipt` / `lastReadAt`** model.
   - **No delivery/read receipts (`sent` / `delivered` / `read`)** in either Project Chat or Collab Chat.
2. **Collab Room Chat (`CollabMessage`):** Has `clientMessageId` unique partial index and `before` pagination, but also lacks `_id` tie-breaking and read receipts.

---

## 11. Production Security Findings

- **CRITICAL — Token Exposure in Console (`DiscussPage.jsx:39-44`):** Logs raw JWT `token` via `console.log`.
- **HIGH — No Disconnect on Logout / Token Revocation:** Active sockets remain connected after `logout` until natural disconnect or token expiry.
- **HIGH — No Rate Limiting on `chat-message` (`server.js:315-361`):** Authenticated team sockets can flood MongoDB writes without per-socket throttling.
- **MEDIUM — Unbounded `io.emit` (`leaderboardController.js`):** Broadcasts contest leaderboard updates globally to every connected socket instead of scoped rooms.
- **MEDIUM — `ChatSection.jsx` Markdown Rendering:** Uses `react-markdown` without explicit URL protocol allowlist (`urlTransform` / safe link handling) or `rehype-sanitize` review for `javascript:` links if markdown links are rendered.

---

## 12. Performance & Scalability Findings

- **Single-Instance In-Memory State:** `@socket.io/redis-adapter` is **not installed** (`Backend/package.json`). `SocketRoomManager`, `callService`, and `collabPresence` live strictly in Node process memory. Multi-instance horizontal scaling will fail without `@socket.io/redis-adapter`, sticky sessions for HTTP long-polling fallback, and Redis-backed revocation/presence pub-sub.
- **Receipt & Message Array Scaling:** Any future receipt design must use participant-level sequence watermarks (`lastDeliveredSeq`, `lastReadSeq`) rather than unbounded `deliveredTo[]`/`readBy[]` arrays on every message document.
- **Listener Leak Risk:** `DiscussPage.jsx` registers `socket.on` listeners without `.off` cleanup on unmount/re-render.

---

## 13. Existing Test Coverage & Missing Tests

- **Verified Existing:** `collabRoom.test.js` (Collab chat `clientMessageId` & RBAC), `authMiddleware.test.js`, `logger.test.js`, `authTokens.*.test.js`.
- **Missing:**
  - Real Socket.IO multi-client integration tests (auth handshake rejection, logout disconnect, Project chat idempotency/rate-limit, Individual 1:1 DM, Group chat RBAC & immediate member eviction, Read receipts, Reconnect missed-message recovery).
  - Frontend tests for `socketClient` lifecycle, duplicate-listener prevention, and `ChatSection` / new Chat UI.

---

## 14. Severity-Ranked Findings Summary

| Severity | Finding | Location |
|---|---|---|
| **Critical** | No Individual 1:1 DM or General Group Chat backend/UI exists | `Backend/src/`, `Frontend/src/` |
| **Critical** | Raw JWT `token` logged to browser console | `Frontend/src/components/connections/DiscussPage.jsx:39-44` |
| **High** | Active sockets are not disconnected on logout/revocation | `Backend/server.js`, `auth.controllers.js`, `userAuthenticate.js` |
| **High** | Duplicate `socket.on` listeners without cleanup; orphaned discussion/AI socket emits | `DiscussPage.jsx`, `utils/socket.js`, `Help.jsx:179` |
| **High** | Project `chat-message` lacks rate limiting & `clientMessageId` idempotency | `Backend/server.js:315-361`, `message.model.js` |
| **High** | Single-instance in-memory `SocketRoomManager` / no `@socket.io/redis-adapter` | `Backend/server.js`, `Backend/package.json` |
| **Medium** | `auth.service.js:730` sorts by non-existent `timestamp` field; `getUnreadCount` lacks `since` validation & per-user `ReadReceipt` | `auth.service.js:730`, `message.service.js:46-52` |
| **Medium** | Global `io.emit("leaderboard:update")` instead of scoped room | `leaderboardController.js:187,220,441` |
| **Medium** | Separate `io()` connection in `collabSocket.js` vs `socketMiddleware.js` | `Frontend/src/utils/collabSocket.js`, `socketMiddleware.js` |
| **Low** | No `/health` / `/ready` DB+Redis readiness endpoint in `app.js` | `Backend/src/app.js` |


---

## Post-Implementation Deep Audit & Remediation Findings (Verified)

| Severity | Finding | Root Cause | Resolution | Status |
|---|---|---|---|---|
| **High** | `NewChatModal` Individual Group creation silently dropped selected friends | `NewChatModal.jsx` sent `memberUserIds`, whereas `chat.service.js` read `participantIds` | Updated `chat.service.js` to accept both `participantIds` & `memberUserIds`, and updated `NewChatModal.jsx` to send `participantIds` | Fixed |
| **High** | Blocked friendships did not stop writes on existing DMs | `sendMessage` only checked active `ChatConversation` participants | Added `Friendship` `blocked` check in `chat.service.js` `sendMessage` (`403 USER_BLOCKED`) | Fixed |
| **Medium** | Standalone MongoDB membership removal race window | Without multi-document transactions, `removeGroupMember` between `$inc lastSeq` and `ChatMessage.create` could persist an unauthorized message | Added post-insert active membership verification in `chat.service.js` standalone path (deletes orphaned message and throws `403 REMOVED_FROM_CONVERSATION`) | Fixed |
| **High** | Replica-set transaction `11000` duplicate-key lookup inside aborted WiredTiger tx caused 60s hang/retry | `ChatMessage.create` caught `11000` inside `runWithOptionalTransaction` and queried without aborting, leaving aborted session | Moved `11000` duplicate recovery outside `runWithOptionalTransaction` so aborted transactions clean up immediately (`chat.replicaset.test.js` passes in `214ms`) | Fixed |
| **High** | Blocked or deleted `Friendship` still allowed `chat:typing`, `chat:delivered`, `chat:read` on existing DMs | `assertConversationAccess` did not validate DM friendship status for typing/receipts | Added `assertDirectFriendshipActive` and `requireActiveFriendship` enforced across `sendMessage`, `updateReceipt`, and `chat:typing` | Fixed |
| **Medium** | Inactive team member (`isActive: false`) accepted by `resolveActorFromToken` | `collabAuth.service.js` checked member existence without `member.isActive !== false` | Added `member.isActive === false` rejection (`401 INVALID_TEAM_MEMBER`) | Fixed |
| **Medium** | REST `sendMessage` skipped `chat:conversation:updated` actor room fanout | `chat.controller.js` emitted only `chat:message` to room | Extracted `broadcastChatMessage` in `chat.handler.js` and reused it in `chat.controller.js` | Fixed |
| **Medium** | `chatStore.js` `handleReconnect` called `loadMessages` inside `setMessagesByConv` updater & read optimistic `MAX_SAFE_INTEGER` `seq` | React StrictMode invokes state updaters twice; optimistic items used `MAX_SAFE_INTEGER` | Added `messagesByConvRef` and filtered out unpersisted/optimistic items in `handleReconnect` and `loadOlderMessages` | Fixed |
| **Low** | Missing UI error retry & reconnect banner on `/chat`; `cron` not stopped in `gracefulShutdown` | `ConversationListPanel`/`ActiveConversationPanel` omitted `error` & `connectionStatus` banners; `server.js` didn't capture `cron.schedule` handle | Added banners + retry in UI and `contestCronTask.stop()` in `gracefulShutdown` | Fixed |

### Deployment Assumptions & Limitations
- **Single-instance Socket.IO:** `@socket.io/redis-adapter` is not installed; horizontal multi-instance scaling requires adding `@socket.io/redis-adapter` and `REDIS_STRING`.
- **Standalone vs Replica Set MongoDB:** Replica sets use ACID transactions for `lastSeq` + `ChatMessage` + `lastMessage`; standalone deployments allow sequence gaps on failed inserts (recovered cleanly by cursor pagination).
- **`/ready` probe:** Requires MongoDB (`readyState === 1`); Redis is treated as optional unless `REDIS_STRING` is configured.
