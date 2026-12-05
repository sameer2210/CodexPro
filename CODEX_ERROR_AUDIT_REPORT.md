# CodeX — Full Application Error Audit Report (Phase 0)

**Date:** 2026-12-06  
**Branch:** `main` (HEAD: `0d334bb testing setup`)  
**Working Tree Status:** Modified `Backend/.env.example`, `Backend/jest.config.cjs`, `Backend/package.json`, `Backend/src/middlewares/authMiddleware.js`; Untracked `Backend/tests/`.  
**Scope:** Read-only investigation across `Frontend/` and `Backend/`. No application source files were modified in Phase 0.

---

## 1. Executive Summary Table

| Issue | Root Cause | Evidence | Affected Files | Proposed Fix | Regression Risk |
|---|---|---|---|---|---|
| **A. Homepage crash (`ReferenceError: FaCode is not defined`)** | `Homepage.jsx` renders `<FaCode />` from `react-icons/fa`, but `react-icons` is not installed and `FaCode` is not imported. The file uses `lucide-react` (`Code`, `Code2`). | `Frontend/src/views/Homepage.jsx:1079` (`<FaCode className="w-6 h-6 text-orange-400" />`); `Frontend/package.json` has `lucide-react` and `@heroicons/react`, no `react-icons`. | `Frontend/src/views/Homepage.jsx` | Replace `<FaCode />` with `<Code2 />` (already imported from `lucide-react` at line 36). | **Low** — visual icon swap only. |
| **B. `/stats` returns 8x `503` errors** | All 8 endpoints on `/stats` are gated by `userMiddleware`. `userMiddleware` calls `redisWrapper.exists(...)` and returns `503` whenever Redis is disconnected (`exists()` returns `null`). In `Backend/.env`, `REDIS_PORT_NO` is unset and Redis is not connected. | `Backend/src/middlewares/userMiddleware.js:42-48`; `Backend/src/config/redis.js:36` (`client.isOpen ? client.exists(key) : Promise.resolve(null)`); `Backend/server.js` connects Redis with `.catch(() => {})`. | `Backend/src/middlewares/userMiddleware.js`, `Backend/src/config/redis.js`, `Backend/src/common/utils/sessionStore.js`, `Frontend/src/components/dashboards/DashboardPage.jsx` | Make Redis token-blocklist check fail-open (or fall back to MongoDB `UserSession` revocation) when Redis is unconfigured/offline in non-strict environments, while keeping revocation working when Redis/MongoDB is active. Improve `DashboardPage.jsx` retry & partial-error UX. | **Medium** — must preserve token revocation on logout without breaking auth when Redis is absent. |
| **C. Academy login "Email not verified" + duplicate email on register** | 1) `POST /api/user/register` creates user with `emailVerified: false` without sending an OTP. 2) `POST /api/user/login` blocks login with `403` (`needsVerification: true`), while `AcademyLogin.jsx` has no UI to resend or enter OTP. 3) `userVerification.js` stores OTPs only in volatile Redis (`null` when Redis is offline), so OTP verification always fails with `"OTP expired or not found"`. | `Backend/src/controllers/userAuthenticate.js:40-109, 132-140`; `Backend/src/controllers/userVerification.js:74-75, 127-133`; `Frontend/src/views/Auth/AcademyLogin.jsx:37-43`; `Frontend/src/views/Auth/AcademyRegister.jsx:59-66`. | `Backend/src/controllers/userAuthenticate.js`, `Backend/src/controllers/userVerification.js`, `Backend/src/modules/identity/models/emailVerification.model.js`, `Frontend/src/views/Auth/AcademyLogin.jsx`, `Frontend/src/views/Auth/AcademyRegister.jsx`, `Frontend/src/context/AuthContext.jsx` | Persist hashed OTPs in MongoDB `EmailVerification` (with TTL & attempt limits) alongside optional Redis; send OTP on registration; add inline/modal OTP verification & resend flow on `AcademyLogin` and `AcademyRegister` for unverified accounts without weakening duplicate-email protection. | **Medium** — must preserve duplicate-email protection and prevent unverified login bypass. |
| **D. Google Sign-In missing on Main Login & Register** | `AcademyLogin.jsx` and `AcademyRegister.jsx` already include `<GoogleSignInButton />`, but `Login.jsx` and `Register.jsx` (Team Collaboration Auth) do not. Also `Frontend/.env` lacks `VITE_GOOGLE_CLIENT_ID`, causing `GoogleSignInButton` to render `"Google Sign-In is not configured."`. | `Frontend/src/views/Auth/Login.jsx`, `Frontend/src/views/Auth/Register.jsx` (no `GoogleSignInButton`); `Frontend/.env` (missing `VITE_GOOGLE_CLIENT_ID`); `Backend/src/controllers/userAuthenticate.js:424-561` (`googleLogin` implemented). | `Frontend/src/views/Auth/Login.jsx`, `Frontend/src/views/Auth/Register.jsx`, `Frontend/src/components/auth/GoogleSignInButton.jsx`, `Frontend/.env.example` | Add `<GoogleSignInButton />` to `Login.jsx` and `Register.jsx` wired to `useAuth().loginWithGoogle` (authenticating the individual User/Academy session and redirecting to `/homepage`), and clearly document `VITE_GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_ID`. | **Low** — additive UI on `Login.jsx` and `Register.jsx`; preserves existing Team form auth. |
| **E. Additional Confirmed Issues** | 1) `Frontend` `npm run lint` fails with 11 `no-undef` errors (`Buffer`, `process` in `e2e/` and `playwright.config.js`). 2) `rateLimiter` on `/api/user` counts 8 `/stats` requests per page load toward a 50-req/15m IP cap. | `Frontend/eslint.config.js` missing node globals for Playwright files; `Backend/src/routes/userAuth.js:33`. | `Frontend/eslint.config.js`, `Backend/src/routes/userAuth.js` | Scope Node globals to `e2e/**` and `playwright.config.js` in `Frontend/eslint.config.js`; ensure `rateLimiter` doesn't prematurely throttle normal authenticated dashboard loads. | **Low** |

---

## 2. Confirmed Issues vs. Unverified Assumptions

### Confirmed (Verified in Code / Command Output)
- **Issue A (`FaCode`)**: Verified at `Frontend/src/views/Homepage.jsx:1079`. `Frontend/src` JSX scan confirmed `FaCode` is the **only** undefined JSX component reference across `Frontend/src/*.jsx`.
- **Issue B (Stats 503s)**: Verified in `Backend/src/middlewares/userMiddleware.js:42-48` and `Backend/src/config/redis.js:36`. All 8 `/stats` endpoints depend on `userMiddleware`, which hard-fails with `503` when `redisWrapper.exists()` returns `null`.
- **Issue C (Academy Email Verification Dead-End)**: Verified in `userAuthenticate.js`, `userVerification.js`, `AcademyLogin.jsx`, and `AcademyRegister.jsx`.
- **Issue D (Google Sign-In)**: Verified present on `AcademyLogin.jsx` & `AcademyRegister.jsx`, absent on `Login.jsx` & `Register.jsx`, and `VITE_GOOGLE_CLIENT_ID` is absent in `Frontend/.env`.
- **Baseline Tests & Build**:
  - `Backend`: `npm test` passes (3 suites, 41 tests).
  - `Frontend`: `npm run test:run` passes (5 files, 16 tests); `npm run build` succeeds (Vite build); `npm run lint` fails with 11 errors in `e2e/` & `playwright.config.js` (`no-undef`).

### Unverified / Environment-Dependent
- **Live SMTP Email Delivery**: `EMAIL_USER` and `EMAIL_PASS` are not set in `Backend/.env`; `sendOTPEmail` runs in `[DEV MODE]` console log mode unless SMTP credentials are supplied.
- **Live Google OAuth Token Exchange**: `GOOGLE_CLIENT_ID` is set in `Backend/.env`, but `VITE_GOOGLE_CLIENT_ID` is not set in `Frontend/.env`. End-to-end Google popup sign-in requires a valid Google Web Client ID in `Frontend/.env` matching `Backend/.env`.

---

## 3. API Dependency Map for `/stats` (`DashboardPage.jsx`)

Route: `/stats` → `PrivateRoute` → `Frontend/src/components/dashboards/DashboardPage.jsx`

| Widget / Key | Frontend API (`dashboardApi.js`) | Backend Route | Middleware | Controller → Model |
|---|---|---|---|---|
| `profile` | `GET /api/user/getProfile` | `userAuth.js:39` | `rateLimiter`, `userMiddleware` | `userAuthenticate.getProfile` → `User` |
| `solved` | `GET /api/problem/problemsSolvedByUser` | `problemRoutes.js:24` | `userMiddleware` | `userProblems.problemsSolvedByUser` → `User`, `Problem` |
| `problems` | `GET /api/problem/getAllProblems` | `problemRoutes.js:23` | `userMiddleware` | `userProblems.getAllProblems` → `Problem` |
| `streaks` | `GET /api/user/streaks` | `userAuth.js:62` | `rateLimiter`, `userMiddleware` | `dashboardController.getUserStreaks` → `Submission` |
| `badges` | `GET /api/user/badges` | `userAuth.js:63` | `rateLimiter`, `userMiddleware` | `dashboardController.getUserBadges` → `Submission` |
| `rank` | `GET /api/user/rank` | `userAuth.js:64` | `rateLimiter`, `userMiddleware` | `dashboardController.getUserRank` → `User` |
| `submissions` | `GET /api/user/submissions` | `userAuth.js:65-69` | `rateLimiter`, `userMiddleware` | `dashboardController.getAllUserSubmissions` → `Submission` |
| `heatmap` | `GET /api/user/heatmap` | `userAuth.js:70` | `rateLimiter`, `userMiddleware` | `dashboardController.getHeatmapData` → `Submission` |

**Note on Dual Auth:** `PrivateRoute` allows entry with either `codex_token` (Team) or `academy_token` (User), but `authTokens.js` only attaches `academy_token` to `/user/*` and `/problem/*`. If a Team-only user visits `/stats`, `academy_token` is `null` and all 8 calls return `401`. `DashboardPage.jsx` should detect missing `academy_token` and show a clear prompt to sign in with an Academy account rather than firing 8 failing requests.

---

## 4. Authentication & Email Verification Flow

```text
Current Flow (Broken when Redis is offline & missing UI on AcademyLogin):
1. POST /api/user/register
   └─ Creates User (emailVerified: false) → returns JWT → DOES NOT send OTP
2. AcademyRegister.jsx
   └─ Navigates to /homepage (user appears logged in locally, but emailVerified=false)
3. Later, POST /api/user/login
   └─ Checks user.emailVerified === false → returns 403 { needsVerification: true, email }
4. AcademyLogin.jsx
   └─ Shows text error only; NO "Resend OTP" button, NO OTP input form
5. POST /api/user/requestEmailVerificationOTP & /verifyEmailOTP
   └─ Stores plaintext OTP in Redis only → fails silently if Redis is down

Target Flow (Secure & Resilient):
1. POST /api/user/register
   └─ Creates User (emailVerified: false) + generates 6-digit OTP → hashes & stores in MongoDB EmailVerification (10m TTL) + optional Redis → attempts email delivery (and logs dev notice if SMTP unconfigured) → returns 201 { needsVerification: true, email }
2. AcademyRegister.jsx & AcademyLogin.jsx
   └─ On `needsVerification: true`, renders inline OTP verification & "Resend Verification Code" UI (with cooldown)
3. POST /api/user/requestEmailVerificationOTP
   └─ Rate-limited per email; generates new hashed OTP in MongoDB EmailVerification (invalidating prior unused OTPs)
4. POST /api/user/verifyEmailOTP
   └─ Validates hashed OTP, checks expiry & max attempts (5), marks `usedAt` & sets `User.emailVerified = true`, returns JWT + user so user can sign in immediately
```

---

## 5. Google OAuth Implementation Status

| Surface | Status | Details |
|---|---|---|
| Backend `POST /api/user/googleLogin` | **Implemented** | Verifies Google ID token via `google-auth-library`, validates `iss` & `email_verified`, creates `User` with `googleId`, returns `409` on unlinked password account collision. |
| `Frontend/src/components/auth/GoogleSignInButton.jsx` | **Implemented** | Loads GIS script, renders button, passes `credential` to `onCredential`. Shows `"Google Sign-In is not configured."` if `VITE_GOOGLE_CLIENT_ID` is empty. |
| `AcademyLogin.jsx` & `AcademyRegister.jsx` | **Implemented** | Both render `<GoogleSignInButton />` and call `useAuth().loginWithGoogle(credential)`. |
| Main `Login.jsx` & `Register.jsx` | **Missing** | Team auth pages do not include `<GoogleSignInButton />`. Adding it will let users sign in/up with Google directly from all 4 auth screens (routing to `/homepage` for their individual account). |

---

## 6. Required Environment Configuration

**Backend (`Backend/.env`):**
- `JWT_SECRET` (32+ chars, required)
- `MONGODB_URI` (MongoDB connection string)
- `GOOGLE_CLIENT_ID` (Google OAuth Web Client ID for server-side ID token verification)
- `EMAIL_USER`, `EMAIL_PASS` (Optional for dev, required in production for SMTP OTP delivery)
- `REDIS_STRING`, `REDIS_PORT_NO`, `REDIS_PASSWORD` (Optional; if omitted/unreachable, auth & OTP should gracefully fall back to MongoDB)

**Frontend (`Frontend/.env`):**
- `VITE_API_URL=http://localhost:8000/api`
- `VITE_BACKEND_URL=http://localhost:8000`
- `VITE_GOOGLE_CLIENT_ID=<your-google-web-client-id>` (Public Web Client ID; never put client secret in Frontend)

---

## 7. Proposed Test Coverage

1. **Backend Integration Tests (Jest + Supertest + MongoMemoryServer):**
   - `userMiddleware`: succeeds when Redis is disconnected; blocks revoked tokens when Redis/SessionStore marks them revoked.
   - `POST /api/user/register`, `POST /api/user/login`, `POST /api/user/requestEmailVerificationOTP`, `POST /api/user/verifyEmailOTP`:
     - Register creates unverified user + OTP record.
     - Unverified login returns `403` with `needsVerification: true`.
     - Duplicate registration returns `400` without deleting/overwriting existing user.
     - Resend OTP + Verify OTP activates `emailVerified: true` and allows login.
     - Expired / wrong / >5-attempt OTPs are rejected (`400`/`429`).
   - Stats endpoints (`/api/user/getProfile`, `/api/user/streaks`, `/api/user/badges`, `/api/user/rank`, `/api/user/submissions`, `/api/user/heatmap`, `/api/problem/getAllProblems`, `/api/problem/problemsSolvedByUser`) return `200` without Redis.
   - `POST /api/user/googleLogin` (with mocked `OAuth2Client.verifyIdToken`): new user creation, existing Google user login, `409` conflict on existing unlinked email/password account, `401` on invalid token.
2. **Frontend Tests (Vitest + Testing Library):**
   - `Homepage.jsx` renders without `ReferenceError`.
   - `DashboardPage.jsx` (`/stats`) handles success, partial failure, full failure + retry button, and missing Academy token state.
   - `AcademyLogin.jsx` & `AcademyRegister.jsx` handle `needsVerification` OTP flow and resend button.
   - `Login.jsx` & `Register.jsx` render `GoogleSignInButton` alongside existing Team auth forms.

---

## 8. Ordered Implementation Plan (Pending Approval)

1. **Priority 1 — Homepage Crash:** Replace `<FaCode />` with `<Code2 />` in `Frontend/src/views/Homepage.jsx`.
2. **Priority 2 — Stats 503 Failures:** Update `Backend/src/middlewares/userMiddleware.js` so Redis unavailability does not return `503` on every authenticated request; update `DashboardPage.jsx` to guard against missing `academy_token` and provide a proper `onRetry` handler without `window.location.reload()`.
3. **Priority 3 — Academy Email Verification:** Migrate OTP storage/verification in `userVerification.js` and `userAuthenticate.js` to use MongoDB `EmailVerification` (hashed OTPs, TTL, max attempts) with optional Redis, send OTP on register, and add OTP verification + resend UI to `AcademyLogin.jsx` & `AcademyRegister.jsx`.
4. **Priority 4 — Google Sign-In on All 4 Screens:** Add `<GoogleSignInButton />` to `Frontend/src/views/Auth/Login.jsx` and `Frontend/src/views/Auth/Register.jsx` using `useAuth().loginWithGoogle`.
5. **Priority 5 — Lint & Hygiene:** Fix `Frontend/eslint.config.js` Node globals for `e2e/**` & `playwright.config.js` so `npm run lint` passes cleanly.
6. **Verification:** Run backend Jest suite, frontend Vitest suite, `npm run lint`, and `npm run build`, then produce `CODEX_ERROR_FIX_REPORT.md`.
