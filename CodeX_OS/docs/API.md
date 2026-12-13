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
- `POST /api/user/requestMobileOTP` & `POST /api/user/verifyMobileOTP`: E.164 normalized Mobile + OTP login/registration via `sms.service.js` (`503` when no SMS provider is configured).
- `POST /api/user/link/mobile/request`, `/link/mobile/verify`, `/link/email/request`, `/link/email/verify`: `userMiddleware`-protected identity linking; rejects identity collisions with `409`.

## Google Sign-In (Implemented)

- `POST /api/user/googleLogin` body `{ credential }` (Google ID token from GIS).
- Server verifies signature, `aud === GOOGLE_CLIENT_ID`, `iss`, `exp`, `sub`, `email`, and `email_verified === true`.
- Links `googleId` to an existing user only if `emailVerified === true` (and `googleId` does not conflict); unverified email collisions return `409`. Concurrent `E11000` returns `409`. Does not accept access tokens.
- Team Workspace Google OAuth: `POST /api/auth/google` (isolated under `codex_token`).

## Frontend token selection (Implemented)

| Paths | Token |
|-------|-------|
| `/auth`, `/projects`, `/messages`, `/webrtc` | `codex_token` |
| `/user`, `/problem`, `/submission`, `/contest`, `/playlists`, `/discussions`, `/ai`, `/payments`, `/dsa`, `/video` | `academy_token` |

## Removed Legacy Surface

- `routes/user.js` (unmounted legacy Google surface) was removed; `routes/userAuth.js` (`/api/user/googleLogin`) is canonical.
