# CodeX API Contracts

**Status:** Verified mounts from `Backend/src/app.js` plus notes from the stabilization pass. Always re-check handlers before changing contracts.

## Canonical frontend client

- Base URL: `VITE_API_URL` or `${VITE_BACKEND_URL||http://localhost:8000}/api`
- Instance: `Frontend/src/api/config.jsx`
- Auth header: Path-based `Bearer` via `getAuthTokenForUrl(url)` (`codex_token` for Team paths, `academy_token` for Academy/User paths)
- SSE: `apiFetch(path, options)` — same base URL and path-based token
- 401 (non-auth pages, non-`AUTH_FORM_PATHS`): Scoped cleanup (`clearTeamSession()` or `clearAcademySession()`) → `/login` only if no other active session holds the shell

## Mounted prefixes (Verified)

| Prefix | Router file | Auth family |
|--------|-------------|-------------|
| `GET /` | health in `app.js` | public |
| `/api/auth` | `auth.routes.js` | team JWT (`verifyToken`) |
| `/api/projects` | `project.routes.js` | team |
| `/api/messages` | `message.routes.js` | team |
| `/api/webrtc` | `webrtc.routes.js` | team (TURN) |
| `/api/user` | `userAuth.js` | user JWT (`userMiddleware` / admin) |
| `/api/problem` | `problemRoutes.js` | mixed |
| `/api/submission` | `submit.js` | user |
| `/api/ai` | `AiChat.js` **then** `aiInterview.js` | user |
| `/api/video` | `video.js` | admin |
| `/api/payments` | `payment.js` | user |
| `/api/contest` | `contestRoute.js` | mixed |
| `/api/playlists` | `playlistRoute.js` | user |
| `/api/discussions` | `discussionRoute.js` | user / optional |
| `/api/dsa` | `dsa.js` | user |

## AI contracts (Implemented)

| Method | Path | Owner | Notes |
|--------|------|-------|-------|
| POST | `/api/ai/chat` | AiChat | Body: messages + problem context; premium/tokens middleware; SSE |
| POST | `/api/ai/assistant` | AiChat | Body `{ query }` (also accepts query string); SSE |
| POST | `/api/ai/create-session` etc. | aiInterview | Interview only |

## Contest note (Implemented)

`GET /api/contest/user/history` is registered **before** `GET /api/contest/:id` so `user` is not captured as an id.

## User authentication & OTP contracts (Verified)

- `POST /api/user/register`: Creates unverified user (`emailVerified: false`), issues hashed Email OTP, omits JWT (`201`, `needsVerification: true`, `emailDelivered`). Concurrent duplicate email returns `409`; existing unverified email returns `400` with `needsVerification: true`.
- `POST /api/user/login`: Expects `{ emailId, password }`. Rejects unverified email (`403`, `needsVerification: true`) and differentiates Google-only vs passwordless OTP accounts (`403`).
- `POST /api/user/requestEmailVerificationOTP` & `POST /api/user/verifyEmailOTP`: Resends/verifies registration OTP (`200` issues JWT on verify; `400`/`429`/`503` on invalid, rate-limited, or undelivered).
- `POST /api/user/requestEmailLoginOTP` & `POST /api/user/verifyEmailLoginOTP`: Passwordless Email + OTP login (Resend primary, SMTP fallback). Generic `200` on send; `429` with `retryAfterSeconds` on cooldown/abuse cap; `503` on delivery failure.
- `POST /api/user/verifyMobileOTP`: Verifies APITxT SMS OTP (`SmsOtp` via `smsOtp.service.js`), issues short-lived (`15m`) access JWT + rotated 30-day HttpOnly `refreshToken` cookie (`UserSession`), and creates/updates `phoneVerified` user (`E11000` returns `409`). Legacy `/api/user/requestMobileOTP` was removed.
- `POST /api/user/refresh`: Validates `Origin`/`Referer` against `FRONTEND_URLS`, atomically rotates the HttpOnly `refreshToken` cookie (`UserSession`), detects refresh-token reuse (`401 REFRESH_TOKEN_REUSE_DETECTED`, revoking all user sessions), and returns a fresh access JWT.
- `POST /api/user/logout-all`: `userMiddleware`-protected endpoint that blocks the current access token, revokes all `UserSession` records for the user, disconnects active user sockets, and clears auth cookies.
- `POST /api/payments/create-order`, `/verify`, `/webhook`: `create-order` persists a server-side `PaymentOrder` (`created`); `verify` validates `HS256`-authenticated ownership, HMAC-SHA256 (`timingSafeEqual`), and server-stored `plan`/`amount`/`currency` before atomic credit; `/webhook` verifies `x-razorpay-signature` and handles `payment.captured`, `payment.failed`, and `refund.processed` idempotently.
- `POST /api/projects/{create,get-all,:id,:id/execute,:id/review}` & `PUT /api/projects/:id`: Uses `authenticateProjectAccess` (accepts Bearer or HttpOnly `token` cookie for both Individual `User` JWTs and Team JWTs scoped by `teamName`). `GET /:id` and `POST /:id/execute` allow Individual owners as well as active collaborators on an active linked `CollabRoom` (`Project.collaborators` verified against `CollabRoom.participants`), returning `accessRole` and `permissions`; `PUT /:id` and `POST /:id/review` remain restricted to project owners/team (`403` for non-owner collaborators).
- `POST /api/user/link/mobile/request`, `/link/mobile/verify`, `/link/email/request`, `/link/email/verify`: `userMiddleware`-protected identity linking (mobile linking uses APITxT `smsOtp.service.js`); rejects identity collisions with `409`.

## Canonical APITxT SMS OTP (`/api/otp`) (Implemented)

APITxT is the single SMS OTP provider for both standalone `/api/otp/*` and Academy mobile login/linking:
- `POST /api/otp/send` body `{ phone }`: Normalizes Indian mobile (10 digits starting `6-9`), enforces `SmsOtpSendQuota` (30s cooldown, 3/min, 3/hour), sends via APITxT `POST https://apitxt.com/api/sendOTP` (10s timeout), returns `200` `{ success: true, message: "OTP sent successfully" }`.
- `POST /api/otp/verify` body `{ phone, otp }`: Atomically verifies/consumes pending `SmsOtp` (`5` min expiry, `5` max attempts); returns `200` or generic `400` (`Invalid or expired OTP`).
- `POST /api/otp/resend` body `{ phone }`: Re-issues OTP for active unexpired pending record (up to `OTP_MAX_RESENDS=3`); `429` with `details.retryAfterSeconds` & `Retry-After` on cooldown/quota limits; `502` generic error on provider failure.

## Removed Legacy Surface
- `POST /api/user/requestMobileOTP` and `Backend/src/services/sms.service.js` (webhook SMS provider) were removed in favor of APITxT (`/api/otp/send` + `/api/otp/resend`).

## Google Sign-In (Implemented)

- `POST /api/user/googleLogin` body `{ credential }` (Google ID token from GIS).
- Server verifies signature, `aud === GOOGLE_CLIENT_ID`, `iss`, `exp`, `sub`, `email`, and `email_verified === true`.
- Links `googleId` to an existing user only if `emailVerified === true` (and `googleId` does not conflict); unverified email collisions return `409`. Concurrent `E11000` returns `409`. Does not accept access tokens.
- Team Workspace Google OAuth: `POST /api/auth/google` (isolated under `codex_token`).

## Frontend token selection (Implemented)

| Paths | Token |
|-------|-------|
| `/auth`, `/projects`, `/messages`, `/webrtc` | `codex_token` |
| `/user`, `/problem`, `/submission`, `/contest`, `/playlists`, `/discussions`, `/ai`, `/payments`, `/dsa`, `/video` | `academy_token \|\| codex_token` (single-login compatibility: `userMiddleware` derives/validates an isolated Academy `User` from a verified `codex_token` Team JWT when no `academy_token` is present) |

## Removed Legacy Surface

- `routes/user.js` (unmounted legacy Google surface) was removed; `routes/userAuth.js` (`/api/user/googleLogin`) is canonical.
- **Study (`/api/study/*`):** Personal `GET /categories`, `GET /tree`, `POST/PATCH/DELETE /folders`, `POST/GET/PATCH/DELETE /files`, `PUT /progress`, `GET /today-tasks`, `POST /today-tasks/regenerate`, `PATCH /today-tasks/:taskId`, `GET/POST /plans`, `PATCH /plans/:planId/items/:itemId`, `DELETE /plans/:planId`, `GET /system-design`, `GET /system-design/:slug`, `POST /system-design/:slug/quiz`, `POST /system-design/:slug/bookmark`, `GET/POST /recommendations(/refresh)` (`userMiddleware`); Team `GET/POST /team/assignments` and `PATCH /team/assignments/:id/status` (`verifyToken` + `requireAdmin` for creation).
- **Problems (`/api/problem/*`):** Includes `GET /bookmarks` and `POST /:id/bookmark` (`userMiddleware`); `getProblemById` returns `hints`, `constraints`, `companies`, and `visibleTestCases` while stripping `hiddenTestCases`.
- **Arena (`/api/arena/*`):** `GET /daily` (`Asia/Kolkata`), `GET /problems`, `GET /submissions`, `GET /progress`, `GET/POST /recommendations(/refresh)` (`userMiddleware`); Team `GET/POST /team/assignments` (`verifyToken` + `requireAdmin` for creation).
- **Contests (`/api/contest/*`):** `GET /overview` (allowlisted `toPublicContest`), `POST /:contestId/register` (atomic registration), `GET /:contestId/participants` (global or team-scoped), `GET /:contestId/problems` & `/:contestId/problem/:problemId` (registration-enforced), `POST /:contestId/problem/:problemId/run` (visible cases) & `submit` (sanitized aggregate verdict, zero hidden testcase output), `GET /:contestId/leaderboard` (no email PII), `GET /user/history`, and admin lifecycle `POST /:contestId/pause|resume|cancel`.
- **Collab Rooms (`/api/collab/*`):** Dual-auth (`authenticateCollabAccess`: `codex_token` Team JWT or `academy_token` Individual JWT, live DB role verification): `GET/POST /rooms` (Team Admin only for team rooms; Individual users for individual rooms), `POST /projects/:projectId/room` (resolve/create project-linked room for owners, or open existing active linked room for accepted collaborators), `GET /rooms/:roomId`, `POST /rooms/:roomId/join|leave|close`, `POST /rooms/:roomId/participants/:actorKey/remove`, `POST /rooms/:roomId/execute`, `GET /rooms/:roomId/messages`, `GET/POST /rooms/:roomId/invitations`, `DELETE /rooms/:roomId/invitations/:invitationId`, `GET /invitations/pending`, `GET /invitations/:token`, `POST /invitations/:token/accept`, `POST /invitations/id/:invitationId/accept|reject` (acceptance atomically syncs `Project.collaborators` for project-linked rooms; `leave`/`remove`/`close` revoke it).
- **Friendships (`/api/friends/*`):** Individual auth (`userMiddleware`): `GET /`, `GET /search?q=`, `POST /request`, `POST /:friendshipId/accept|reject|block`, `DELETE /:friendshipId`.
- **Chat (`/api/chat/*` & `/health`, `/ready`):** Dual-auth (`authenticateCollabAccess`: `codex_token` Team JWT or `academy_token` Individual JWT): `GET /conversations` (for Individual actors, includes accepted friends without an existing DM as `hasConversation: false, conversationId: null` without duplicates), `POST /conversations/direct` (requires accepted `Friendship`), `POST /conversations/group` (Individual friends or Team Admin), `POST /conversations/:conversationId/members`, `DELETE /conversations/:conversationId/members/:actorKey` (evicts active sockets), `POST /conversations/:conversationId/archive`, `GET /conversations/:conversationId/messages` (`beforeSeq`, `afterSeq`), `POST /conversations/:conversationId/messages` (`clientMessageId` idempotent), `POST /conversations/:conversationId/read|delivered`. Socket event `chat:friendship:updated` syncs accepted/blocked/removed friendships to actor rooms. Health/Readiness: `GET /health`, `GET /ready`.

## Code Execution Contracts (Implemented — Judge0 Primary)

All execution routes validate `code` (`<= 64 KB`, non-empty), `language` (11 supported keys), and optional `stdin` (`<= 64 KB`), and return `503 EXECUTION_UNAVAILABLE` if Judge0 is unconfigured/unreachable, `504 EXECUTION_TIMEOUT` on polling timeout, `502 EXECUTION_FAILED` on malformed responses, `400 UNSUPPORTED_LANGUAGE` on unknown languages, and `413 PAYLOAD_TOO_LARGE` on oversized payloads.

| Endpoint | Auth & Rate Limit | Request Body | Success Response |
|---|---|---|---|
| `POST /api/projects/:id/execute` | `authenticateProjectAccess` + `rateLimiter` | `{ code, language, stdin? }` | `200 { success: true, data: { stdout, stderr, compileOutput, message, statusId, status, exitCode, time, memory, provider } }` |
| `POST /api/collab/rooms/:roomId/execute` | `authenticateCollabAccess` + `assertRoomAccess` + `rateLimiter` | `{ code, language, stdin? }` | `200 { success: true, data: { stdout, stderr, compileOutput, statusId, status, exitCode, time, memory } }` |
| `POST /api/submission/run/:id` | `userMiddleware` + `rateLimiter` | `{ code, language }` | `201 { success, testCases, runtime, memory, errorMessage }` (visible test cases only) |
| `POST /api/submission/submit/:id` | `userMiddleware` + `rateLimiter` | `{ code, language }` | `201 { success, message, status, accepted, totalTestCases, passedTestCases, runtime, memory, errorMessage }` (no hidden test cases) |
| `POST /api/contest/:contestId/problem/:problemId/run` | `userMiddleware` + registration + `rateLimiter` | `{ code, language }` | `200 { success, testCases, testCasesPassed, totalTestCases, runtime, memory, errorMessage }` (visible test cases only) |
| `POST /api/contest/:contestId/problem/:problemId/submit` | `userMiddleware` + registration + `rateLimiter` | `{ code, language }` | `200 { success: true, submission: { id, status, testCasesPassed, totalTestCases, runtime, memory, errorMessage, score } }` (zero hidden test data) |
