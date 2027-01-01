# CodeX Architecture Decision Records

## ADR template
### ADR-NNN: Decision title
- **Status:** Proposed / Accepted / Superseded
- **Date:**
- **Context:**
- **Decision:**
- **Alternatives:**
- **Trade-offs:**
- **Security/privacy impact:**
- **Migration/rollback:**
- **Evidence and verification:**

---

### ADR-001: Preserve dual authentication systems
- **Status:** Accepted
- **Date:** 2026-11-20
- **Context:** Team JWT (`/api/auth`, projects, sockets) and User JWT (`/api/user`, academy, contests, AI) coexist with different models and consumers.
- **Decision:** Do not unify in the stabilization pass. Fix token/contract bugs within each system. Document ownership clearly.
- **Alternatives:** unifiedAuth + `src/modules/identity` (exists but unwired).
- **Trade-offs:** Academy users cannot join team sockets without a team session; simpler than a risky migration.
- **Evidence:** `auth.routes.js`, `userAuth.js`, `authSlice`, `AuthContext`, `server.js` handshake.

### ADR-002: Restored MainDashboard (`/dashboard`), Separate Study (`/study`) & Arena (`/arena`), and Authenticated Routing
- **Status:** Updated (2026-12-09)
- **Date:** 2026-11-20 (updated 2026-12-09)
- **Context:** Temporarily rendering `DashboardPage` at `/dashboard` for Individual sessions displaced the Main Workspace Dashboard (`MainDashboard.jsx`), and `/` lacked an authenticated redirect.
- **Decision:** Always render `MainDashboard.jsx` at `/dashboard` (gating Team API calls on `codex_token`), mount `StudyDashboard.jsx` at `/study` (and `/stats` alias) + `DSAVisualizer` at `/study/dsa`, and mount `ArenaDashboard.jsx` at `/arena` (and `/contests` alias). Redirect authenticated users on `/` to `/dashboard`, use `{ replace: true }` on auth entry transitions, and navigate to `/` on logout.
- **Evidence:** `Routes.jsx`, `MainDashboard.jsx`, `StudyDashboard.jsx`, `ArenaDashboard.jsx`, `Sidebar.jsx`, `Routes.test.jsx`.

### ADR-003: AI router ownership
- **Status:** Accepted
- **Date:** 2026-11-20
- **Context:** Both `AiChat.js` and `aiInterview.js` mounted at `/api/ai` with duplicate `/chat` and `/assistant`.
- **Decision:** Chat/assistant owned only by `AiChat.js`. Interview-only routes remain on `aiInterview.js`. Assistant accepts POST body `{ query }` (legacy query string still accepted).
- **Evidence:** Removed duplicate handlers from `aiInterview.js`; FE uses `apiFetch` POST.

### ADR-004: Vite public static assets
- **Status:** Accepted
- **Date:** 2026-11-20
- **Context:** `publicDir: "../public"` pointed at a missing folder; UI references `/logo.png`.
- **Decision:** Use `Frontend/public/` with `logo.png` copied from `Frontend/assets/logo.png`. Do not remount entire `assets/` as publicDir.
- **Deferred:** `/og-image.png` still missing.

### ADR-005: File moves during stabilization
- **Status:** Accepted
- **Date:** 2026-11-20
- **Decision:** No application source files were moved. Reconnect via routes and import fixes only.

---

### ADR-006: Unified Auth Entry Pages with Isolated Sessions & Verified-Email Google Linking
- **Status:** Updated (2026-12-09)
- **Date:** 2026-11-20 (updated 2026-12-09)
- **Context:** Separate `/academy/login` and `/academy/register` pages caused confusion; both Individual and Team users needed Google Sign-In, while Individual users also gained Email+OTP and Mobile+OTP login.
- **Decision:** Consolidate UI entry at `/login` and `/register` with explicit `Individual Account` and `Team Workspace` tabs (`/academy/login` and `/academy/register` redirect to `/login` and `/register`), keeping `codex_token` (`/api/auth`) and `academy_token` (`/api/user`) strictly isolated.
- **Account linking:** Google ID tokens (`POST /api/user/googleLogin`) link to an existing user **only** when `emailVerified === true` (and `googleId` does not conflict); unverified email accounts return `409`.
- **Evidence:** `Login.jsx`, `Register.jsx`, `AuthContext.jsx`, `userAuthenticate.googleLogin`, `userAuth.integration.test.js`.

### ADR-008: Atomic OTP Rate Limiting, Concurrency Reservation & SSRF-Safe SMS Webhook
- **Status:** Accepted
- **Date:** 2026-12-09
- **Context:** Failed OTP deliveries previously blocked retries for 60s or bypassed the 5-per-10m abuse cap, concurrent requests could double-send, and `fetch()` webhook calls lacked DNS pinning and full IPv4/IPv6 SSRF protection.
- **Decision:** Use MongoDB `OtpRateLimit` (`reserveOtpSlot` / `finalizeOtpSlot` with 20s `inFlightUntil` lease) to separate 60s resend cooldown (released on failure) from the 5-per-10m abuse counter (counts all attempts including failures). Enforce atomic `$inc` on OTP verification attempts and pinned-IP `http/https.request` with redirect blocking for SMS webhooks.
- **Evidence:** `otpRateLimit.model.js`, `userVerification.js`, `sms.service.js`, `otpHardening.test.js`, `smsSsrf.test.js`.

### ADR-007: Dual token isolation
- **Status:** Accepted
- **Date:** 2026-11-20
- **Context:** Academy login previously wrote into `codex_token`, colliding with Team sessions; 401 cleared all storage.
- **Decision:** Team uses `codex_token`; Academy uses `academy_token` / `academy_user`. Axios picks token by API path prefix. 401 clears only the failing domain. `Routes.jsx` validates JWT structure/expiry (`isTokenValid`) before redirecting, and `Sidebar.jsx` resolves the active auth context (`resolveActiveAuthContext` via route ownership + `codex_active_auth_context`) so logout clears only the active session.
- **Evidence:** `Frontend/src/api/authTokens.js`, `api/config.jsx`.

### ADR-009: Preserve `infra/judge0/` and Separate Render Hosting from External Judge0 Execution
- **Status:** Accepted
- **Date:** 2027-01-02
- **Context:** Audited `infra/` to determine whether to rename it (`JudgeEngine/`) and whether Judge0 (`infra/judge0/compose.yaml`) can be deployed on Render alongside Frontend and Backend.
- **Decision:** Preserve `infra/` (`infra/judge0/`) because it is a Docker Compose infrastructure stack (`server`, `workers`, `postgres`, `redis`), not a custom Node/Go microservice. Deploy Frontend (Static Site) and Backend (Node Web Service, `0.0.0.0:$PORT`) on Render via `render.yaml`, and host Judge0 externally on a dedicated Linux VM/VPS behind HTTPS (`JUDGE0_URL=https://...`) or RapidAPI (`EXECUTION_PROVIDER=rapidapi`). Backend rejects non-loopback plaintext `http://` `JUDGE0_URL` in `NODE_ENV=production`.
- **Evidence:** `render.yaml`, `infra/judge0/compose.yaml`, `Backend/server.js`, `Backend/src/services/execution/judge0.provider.js`, `Backend/tests/execution/executionService.test.js`.

## Decisions still open
1. Code execution provider vs self-managed isolated workers.
2. Collaboration protocol and persistence model evolution.
3. AI provider budgets and rate limits.
4. Contest scoring and tie-breakers.
5. Whether to wire `src/modules/**` / unifiedAuth as the long-term identity model.
6. Audio/video TURN deployment.
7. Payment/premium production scope.
