# CodeX — Authentication, Identity, Token Lifecycle & Project Creation Implementation Report

**Date:** 2026-12-17  
**Status:** Implemented & Verified (`9` Backend suites / `94` tests passed; `12` Frontend suites / `50` tests passed; ESLint & Vite build passed)

---

## 1. Original Flow & Exact Root Cause of `POST /api/projects/create` 401

- **Original Flow:** User logged in via APITxT Mobile OTP (`POST /api/otp/send` → `POST /api/user/verifyMobileOTP`), receiving an Individual `User` JWT (`academy_token` in `localStorage` + HttpOnly `token` cookie). Immediately afterward, `CreateProject.jsx` → `projectSlice.js` → `POST /api/projects/create` returned `401`.
- **Root Causes:**
  1. `Frontend/src/api/authTokens.js` placed `"/projects"` in `TEAM_PREFIXES`, so `getAuthTokenForUrl("/projects/create")` returned `getTeamToken()` (`null` after OTP login) and omitted `Authorization: Bearer`.
  2. `Backend/src/routes/project.routes.js` used `verifyToken` (`authMiddleware.js`), which ignored `req.cookies.token` and rejected any JWT lacking `teamName` + `username` (`authService.validateTeamAccess`).
  3. `Backend/src/models/project.model.js` required `teamName` with no `ownerId` / `ownerType` for individual projects.

---

## 2. Changes Made

### Project Authorization & Individual Ownership
- `Backend/src/models/project.model.js`: Added `ownerId` (`ObjectId` ref `user`, indexed) and `ownerType` (`"team" | "individual"`, default `"team"`); made `teamName` required only when `ownerType !== "individual"`.
- `Backend/src/middlewares/authMiddleware.js`: Added `authenticateProjectAccess` (accepts Bearer or HttpOnly `token` cookie, enforces `sessionStore.isTokenRevoked`, checks `decoded._id` for active `User` accounts first, then `decoded.teamName && decoded.username` via `authService.validateTeamAccess`).
- `Backend/src/routes/project.routes.js`, `project.controllers.js`, `project.service.js`: Mounted `authenticateProjectAccess` and scoped all project CRUD + AI review by server-derived `ownerId` (`individual`) or `teamName` (`team`), ignoring client-supplied `ownerId`/`teamName`.
- `Frontend/src/api/authTokens.js`: Added `isProjectApiPath`; `getAuthTokenForUrl("/projects/*")` returns `getTeamToken() || getAcademyToken()`, allowing Individual users to create/manage their own projects while preserving `codex_token` priority when both tokens exist.
- `Frontend/src/views/MainDashboard.jsx` & `projectSlice.js`: Enabled project fetching for `academy_token` users without initializing Team sockets or Team member fetches when `teamName` is absent.

### Canonical User Identity
- `Backend/src/middlewares/userMiddleware.js`: `resolveOrProvisionTeamAcademyUser` validates Team membership via `authService.validateTeamAccess` and resolves an existing verified canonical `User` when `payload.email` matches a verified email before falling back to `<username>.<teamName>@team.codex.internal`.
- `Backend/src/controllers/userAuthenticate.js` & `userVerification.js`: Enforce `user.status === "active"` across password, Google, Email OTP, Mobile OTP, and refresh flows.

### Access & Refresh Token Lifecycle
- `Backend/src/common/utils/tokenService.js`: Short-lived access JWT (`ACCESS_TOKEN_EXPIRES_IN || "15m"`) + 30-day `crypto.randomBytes(40)` refresh token.
- `Backend/src/modules/identity/models/userSession.model.js` & `Backend/src/common/utils/sessionStore.js`:
  - `issueUserAuthSession(res, req, user)` creates `UserSession` (`refreshTokenHash`) and sets consistent HttpOnly `token` (`path: "/"`, `sameSite: isProd ? "none" : "lax"`, `secure: isProd`) and `refreshToken` (`path: "/api/user"`) cookies across password, Google, Email OTP, and Mobile OTP logins.
  - Added `previousTokenHashes` + atomic `findOneAndUpdate` rotation in `validateAndRotateSession`, revoking all user sessions (`revokeAllUserSessions`) on refresh-token reuse detection (`REFRESH_TOKEN_REUSE_DETECTED`).
  - Added `revokeByRefreshToken` and `clearAuthCookies` on `POST /api/user/logout`.
- `Backend/src/controllers/userAuthenticate.js` & `userAuth.js`: Mounted `POST /api/user/refresh` with `Origin`/`Referer` CSRF validation (`403 CSRF_ORIGIN_DENIED`) and CORS `403` status (`Backend/src/app.js`).
- `Frontend/src/api/config.jsx`: Added single-flight `refreshAcademyAccessToken()` (`academyRefreshPromise` deduplication) on `401` for Academy/Project requests with `_retry` single-retry guard and scoped cleanup on failure.
- `Backend/src/utils/logger.js`: Added `accessToken`, `refreshToken`, `*.token`, `*.accessToken`, `*.refreshToken`, `req.cookies`, and `res.headers["set-cookie"]` to `LOG_REDACT_PATHS`.

---

## 3. Verification Results

| Check | Command | Result |
|---|---|---|
| Backend Full Jest Suite | `cd Backend; npm test` | **PASS** — `9` suites, `94` tests passed (`45.824s`) |
| Backend ESLint & Syntax | `cd Backend; npm run lint; node --check ...` | **PASS** — `0` errors |
| Frontend Full Vitest Suite | `cd Frontend; npm run test:run` | **PASS** — `12` test files, `50` tests passed (`31.36s`) |
| Frontend ESLint & Vite Build | `cd Frontend; npm run lint; npm run build` | **PASS** — ESLint `0` errors (`88` warnings); Vite built in `36.26s` |

---

## 4. Remaining Risks & Manual Verification

- **Live APITxT SMS:** Automated tests mock `global.fetch`; run one manual SMS test against a designated phone (with `APITXT_TEMPLATE_ID` set if required by your APITxT DLT route).
- **Live Browser Check:**
  1. Log in on `/login` via Mobile OTP → verify redirect to `/dashboard`.
  2. Navigate to `/create-project`, create a project → verify `POST /api/projects/create` returns `201` and project appears on `/dashboard`.
  3. Navigate to `/study` and `/arena` → verify no second login is requested.
  4. Click Logout in Sidebar → verify redirect to `/` and cookies/storage cleared.
- **Pending Live MongoDB Index Migration:** `Backend/scripts/migrate-email-partial-index.js` remains dry-run-verified only; schedule `--execute` against live `codex.users` if legacy `emailId_1` is still non-partial.
