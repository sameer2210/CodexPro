# CodeX — Dashboard Redesign + Collab Room Implementation Plan

**Date:** 2026-12-18  
**Branch / HEAD:** `main` (`dda782f`)  
**Status:** Audit Complete → Implementation Authorized

---

## 1. Source-Backed Architecture Audit Findings

### 1.1 Main Dashboard (`/dashboard` — `Frontend/src/views/MainDashboard.jsx`)
- **Current State:** Renders a 3-card hub (`Study Dashboard`, `Practice Dashboard`, `Arena Dashboard`) inside the `Sidebar` layout shell with a theme toggle. It does not surface recent projects, active Collab Rooms, friends/team presence, pending invitations, or activity.
- **Preservation Requirement:** Existing tests (`Routes.test.jsx`, `ThreeDashboards.test.jsx`) and navigation expectations require `/dashboard` to remain the authenticated Main Workspace Dashboard (for both Individual `academy_token` and Team `codex_token` sessions) and keep shortcuts to `/study`, `/practice`, and `/arena` without triggering Team-only APIs when only `academy_token` is present.

### 1.2 Socket.IO Authentication & Room Isolation (`Backend/server.js`)
- **Current Gap:** `io.use(...)` (`Backend/server.js:138-161`) only parses Team JWTs (`decoded.username`, `decoded.teamName`, `decoded.userId`) and does not validate `sessionStore.isTokenRevoked(token)` or Individual User JWTs (`_id`).
- **Resolution:** Extend `io.use(...)` to support **both** Team Workspace JWTs (`codex_token`) and Individual User JWTs (`academy_token`), verifying revocation via `sessionStore.isTokenRevoked(token)` and validating live `Team` membership or `User` status (`active`) from MongoDB. Attach a canonical `socket.actor` (`{ actorType: "team" | "individual", actorKey, displayName, userId?, teamName?, memberId?, isAdmin? }`). Preserve all existing `project:*`, `team:*`, and `call:*` events untouched for Team clients.

### 1.3 Collaborative Editing Synchronization (`Backend/server.js:391-405`)
- **Current Gap:** Existing `code-change` broadcasts raw `{ delta, code, cursorPos, username }` to `project:${teamName}:${projectId}` without document versioning, operation ordering, or conflict resolution.
- **Chosen Strategy — Server-Authoritative Text OT (`docVersion` + Bounded Op Log):**
  - **Operation format:** `{ opId, baseVersion, type: "replace", rangeOffset, rangeLength, text }` (exact Monaco `IModelContentChange` offset/length replacement).
  - **Why OT over full-document broadcast or new CRDT dependencies:** Zero new npm packages; deterministic linear history (`docVersion` increments monotonically); concurrent edits arriving with `baseVersion < currentVersion` are transformed against intervening ops in the in-memory `opLog` (`transformOp(incoming, prior)`); clients out of sync beyond `opLog` capacity receive a `collab:sync` authoritative snapshot (`{ code, docVersion, language }`).
  - **Persistence:** In-memory authoritative state (`code`, `docVersion`, `opLog`) debounced-persisted (2s + on leave/close) to `CollabRoom.code` & `CollabRoom.docVersion` in MongoDB.
  - **Ephemeral Presence & Cursors:** `collab:cursor` (line, column, selection, color, displayName) and `collab:presence` stay strictly in memory (never persisted to MongoDB) and are emitted only to authorized room sockets.

### 1.4 WebRTC Audio/Video Reuse (`Frontend/src/webrtc/callManager.js`, `Backend/server.js`)
- **Current Gap:** `callManager.js` manages a single `RTCPeerConnection` singleton for 1-to-1 / username-addressed calls.
- **Resolution:** Keep `callManager.js` untouched for `/project/:id` and `/meeting/:projectId`. Add a dedicated multi-peer mesh helper (`Frontend/src/webrtc/collabMeshManager.js`) reusing `Frontend/src/webrtc/media.js` and `Frontend/src/webrtc/peer.js` ICE config, keyed by `peerActorKey` / `socketId` inside `collab:${roomId}`. Backend verifies both sender and target socket belong to the same active `CollabRoom` before forwarding `collab:rtc-offer`, `collab:rtc-answer`, and `collab:rtc-ice`.

### 1.5 Persistent Projects vs. Collab Rooms
- **Decision:** `CollabRoom` is a **dedicated authoritative resource** (`Backend/src/models/collabRoom.model.js`), optionally referencing `linkedProjectId` (copied at creation time as initial code). Closing or deleting a `CollabRoom` **never** modifies or deletes any persistent `Project` (`/create-project`, `/project/:id`).

---

## 2. Data Models & Indexes

1. **`CollabRoom` (`Backend/src/models/collabRoom.model.js`)**
   - `name`, `description`, `roomType` (`"individual" | "team"`), `status` (`"active" | "closed"`)
   - `ownerActorKey`, `ownerUserId` (individual), `teamId` & `teamName` & `createdByMemberId` (team)
   - `linkedProjectId` (optional `ObjectId` ref `Project`)
   - `language`, `code`, `docVersion`, `maxParticipants`
   - `participants`: `[{ actorKey, actorType, userId, memberId, teamName, displayName, role: "owner" | "editor" | "viewer", status: "active" | "removed" | "left", joinedAt, leftAt }]`
   - Indexes: `{ roomType: 1, status: 1, updatedAt: -1 }`, `{ teamId: 1, status: 1 }`, `{ "participants.actorKey": 1, status: 1 }`.
2. **`Friendship` (`Backend/src/models/friendship.model.js`)**
   - `requesterId`, `recipientId`, `pairKey` (`unique: true`, canonical sorted `${minId}_${maxId}`)
   - `status`: `"pending" | "accepted" | "rejected" | "blocked"`, `blockedBy`
   - Indexes: `{ pairKey: 1 }` (unique), `{ recipientId: 1, status: 1 }`, `{ requesterId: 1, status: 1 }`.
3. **`CollabInvitation` (`Backend/src/models/collabInvitation.model.js`)**
   - `roomId` (ref `CollabRoom`), `roomType`, `teamId`, `invitedByActorKey`, `inviteeUserId`, `inviteeEmail`
   - `tokenHash` (`unique: true`, SHA-256 of 32-byte crypto random token — raw token never stored)
   - `singleUse` (Boolean), `maxUses`, `useCount`, `status`: `"pending" | "accepted" | "revoked" | "expired"`, `expiresAt` (TTL index)
4. **`CollabMessage` (`Backend/src/models/collabMessage.model.js`)**
   - `roomId` (ref `CollabRoom`, indexed), `senderActorKey`, `senderName`, `message` (max 5000), `type` (`"user" | "system"`), `clientMessageId` (idempotency / duplicate prevention).
   - Unique sparse/compound index `{ roomId: 1, senderActorKey: 1, clientMessageId: 1 }` when `clientMessageId` is present.

---

## 3. Individual vs. Team Permission Matrix

| Action | Individual Room Owner | Individual Accepted Friend (Invited) | Team Admin | Team Member (Non-Admin) | External / Non-Member |
|---|---|---|---|---|---|
| Create Individual Room | Yes | Yes (own room) | N/A | N/A | No (`401`) |
| Create Team Room | N/A | N/A | **Yes** | **No (`403`)** | No (`401/403`) |
| Send/Manage Friend Requests | Yes | Yes | N/A | N/A | No |
| Invite Friend / Generate Link | **Yes** (own room) | **No (`403`)** | **Yes** (team room) | **No (`403`)** | No |
| Revoke Room Invitation | **Yes** | **No (`403`)** | **Yes** | **No (`403`)** | No |
| Join Authorized Room | Yes | Yes (only if invited & accepted) | Yes (same team) | Yes (same team, not removed) | **No (`403`)** |
| Edit Code / Execute / Chat / Call | Yes | Yes (`editor` role) | Yes | Yes (`editor` role) | **No (`403`)** |
| Remove Participant / Close Room | **Yes** | **No (`403`)** | **Yes** | **No (`403`)** | No |

---

## 4. API & Route Architecture

- **Backend REST Mounts (`Backend/src/app.js`):**
  - `/api/collab/*` (`collab.routes.js` with `authenticateCollabAccess` dual-auth middleware):
    - `GET /rooms` (authorized active/recent rooms for current actor)
    - `POST /rooms` (Individual user creates individual room; Team Admin creates team room; Team Member `403`)
    - `GET /rooms/:roomId` (authorized participant/owner/team-member only)
    - `POST /rooms/:roomId/join` & `POST /rooms/:roomId/leave`
    - `POST /rooms/:roomId/close` (owner/Team Admin only)
    - `POST /rooms/:roomId/participants/:actorKey/remove` (owner/Team Admin only; immediately revokes access + emits socket eviction)
    - `POST /rooms/:roomId/execute` (authorized room participants; executes via Judge0 / `problemUtility` safely without touching persistent `Project`)
    - `GET /rooms/:roomId/messages` (paginated chat history)
    - `POST /rooms/:roomId/invitations` (owner or Team Admin only; validates accepted friendship for friend invites; returns raw token once)
    - `GET /rooms/:roomId/invitations` & `DELETE /rooms/:roomId/invitations/:invitationId` (owner/Team Admin only)
    - `GET /invitations/pending` (pending room invitations for current actor)
    - `GET /invitations/:token` (safe preview, no user enumeration) & `POST /invitations/:token/accept` (atomic idempotent acceptance; Team rooms require verified same-team membership or Team Admin explicit invite)
  - `/api/friends/*` (`friend.routes.js` with `userMiddleware` — Individual users):
    - `GET /` (accepted friends, pending incoming/outgoing, blocked)
    - `GET /search?q=` (safe user lookup by email/name without leaking private fields)
    - `POST /request` (prevent self-request, duplicate, or blocked)
    - `POST /:friendshipId/accept`, `POST /:friendshipId/reject`, `POST /:friendshipId/block`, `DELETE /:friendshipId`
- **Frontend Routes (`Frontend/src/routes/Routes.jsx`):**
  - `/dashboard` → Redesigned `MainDashboard.jsx` (dark developer UI, real data, preserved Study/Practice/Arena shortcuts)
  - `/collab` → `CollabLobby.jsx` (rooms list, create room, friends & invites)
  - `/collab/create` → `CollabLobby.jsx` (opens create modal/view)
  - `/collab/:roomId` → `CollabRoom.jsx` (split-pane shared `CodeEditor`, participant presence + cursors, chat, multi-peer WebRTC audio/video, output drawer, owner/admin controls)
  - `/collab/invite/:token` → `CollabInviteAccept.jsx`
  - Existing `/create-project`, `/project/:id`, `/meeting/:projectId`, `/study/*`, `/arena/*` preserved intact.

---

## 5. Execution Phases

1. **Phase 1:** Architecture audit & plan (`CODEX_COLLAB_ROOM_IMPLEMENTATION_PLAN.md`) — Complete.
2. **Phase 2:** Main Dashboard (`/dashboard`) dark redesign with real backend data (Collab Rooms, Recent Projects, Friends/Team Activity, Pending Invitations, Study/Practice/Arena shortcuts).
3. **Phase 3–5:** Collab Room models/services/controllers/routes + Individual Friendships + Team Admin RBAC + Invitation tokens.
4. **Phase 6–7:** Dual-auth Socket.IO, OT text sync, ephemeral cursors/presence, room chat, and multi-peer WebRTC signaling.
5. **Phase 8:** Responsive `CollabLobby`, `CollabRoom`, and `CollabInviteAccept` UI reusing `CodeEditor` & UI primitives.
6. **Phase 9–10:** Comprehensive Jest & Vitest security/concurrency/regression suites, ESLint, Vite build, `git diff --check`, and `CodeX_OS/docs/*` sync.

---

## 6. Post-Audit Remediation Sequence (2026-12-18)

1. **Editor Contract & Isolation (`CodeEditor.jsx`):** Pass `(editor, monaco)` to `onEditorReady`; guard `resetCode` and `formatCode` under `isContestMode` so Collab Room never dispatches Project Redux updates, `socket/codeChange`, or `saveProjectCode`.
2. **Client-Side OT State Machine (`Frontend/src/utils/collabOtClient.js` + `CollabRoom.jsx`):** Implement `synchronized` / `awaitingAck` / `awaitingWithBuffer` OT client state with `transformReplaceOp`, transforming incoming remote ops against unacknowledged local ops, handling duplicate `opId`s, and recovering on `collab:sync` / reconnect.
3. **Server OT Persistence Retry (`collabOt.service.js`):** Preserve `dirty = true` on transient MongoDB `updateOne` failure and reschedule flush.
4. **Targeted Socket Eviction & Atomic Join (`collabSocket.service.js`, `collab.controller.js`, `collab.service.js`, `CollabRoom.jsx`):** Evict only `targetActorKey`'s sockets from `collabPresence` + `socket.leave`, emit `collab:kicked` only to those sockets, re-check `assertRoomAccess` / room membership on `collab:cursor` and `collab:language`, return `myActorKey` from `getRoomDetails`, and make `joinRoom` participant insertion atomic.
5. **Sandboxed Code Execution (`collab.service.js` + `CollabRoom.jsx`):** Reuse `problemUtility.js` (`SubmitBatch` + `submitToken`) when `isJudge0Configured()` is true; return `503 EXECUTION_UNAVAILABLE` cleanly when unconfigured without executing code in Express.
6. **Expanded Automated Verification:** Add tests for client/server OT convergence, `CodeEditor` isolation, targeted multi-socket eviction, concurrent `joinRoom`, and Judge0 execution / 503 fallback.
