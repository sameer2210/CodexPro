# CodeX Known Issues and Risks

Reproduce before treating as active defects. Items marked **Addressed** were fixed in the 2026-11-20 stabilization pass.

## Addressed this pass (Implemented)

- Case-sensitive `Context/ThemeContext` imports → `context/` (Sidebar, ActiveMember, ActiveMemberPage).
- Vite `publicDir` → `Frontend/public` with `logo.png`.
- Stale Vitest `setupFiles` removed (no tests required setup).
- Contest `GET /user/history` ordered before `/:id`.
- Duplicate `/api/ai` `/chat` and `/assistant` on interview router removed.
- AiAssistant / DoubtAi token + base URL aligned with canonical client; assistant POST body.
- AuthContext user login uses `emailId`; academy vs team identity selection without unification.
- Analytics dashboard data mapping + `/stats` route.
- `/premium` and `/doubt-ai` routes reconnected.
- EmailVerificationPopup for academy users with `emailVerified === false`.
- Central `errorHandler` mounted on Express app.

## Google Console (Blocked until configured)

- Set `GOOGLE_CLIENT_ID` (Backend) and `VITE_GOOGLE_CLIENT_ID` (Frontend) to the same OAuth 2.0 Web client ID.
- Authorized JavaScript origins: local Vite origin (e.g. `http://localhost:5173`) and production frontend origin.
- Do not place Google client secrets in `VITE_*` variables.

## Deferred

- Explicit authenticated identity linking APIs implemented (`/api/user/link/mobile/*`, `/api/user/link/email/*`); Google OAuth links verified-email accounts and rejects unverified collisions with `409`.
- Automated Jest (9 suites, 94 tests; obsolete `Backend/src/__tests__/auth.integration.test.js` excluded) and Vitest (12 files, 50 tests) suites implemented with mocked external providers.
- **Pending Live Infrastructure:** Live MongoDB `emailId_1` partial unique index migration (`Backend/scripts/migrate-email-partial-index.js` — not yet executed against live `codex.users`), live Resend email delivery verification, and live APITxT SMS smoke test (`APITXT_TEMPLATE_ID` currently unset/optional; `OTP_HASH_PEPPER` generated and `ENABLE_TEST_OTP=false` in `Backend/.env`).
- `PremiumDashboard` (`Frontend/src/deferred/PremiumDashboard.jsx`) — needs profile/entitlement fields not on authSlice.
- `Backend/src/modules/**` (future models) & `Backend/src/deferred/*`; `Frontend/src/deferred/*` (11 unmounted UI drafts). Obsolete duplicates removed.
- `/og-image.png` missing from public.
- Interview still uses inline SpeechRecognition (shared STT util optional).
- Dual identity: academy JWT still cannot drive team Socket.IO rooms.
- Payment checkout needs `VITE_RAZORPAY_KEY` / backend Razorpay config (UI only reconnected).
- `node:vm` / in-process execution risk — **Addressed** (`executeLocalJavaScript` stub and `problemUtility.js` replaced by `Backend/src/services/execution/` + Judge0; local Docker Desktop `workers` uses `privileged: true` for dev only).
- **Judge0 on Render (`FAIL`):** `infra/judge0/compose.yaml` **cannot** run on Render because Render does not support `privileged: true`, `cgroup: private`, `Isolate 2.2.1` Linux namespaces, or multi-container Docker Compose. Frontend and Backend deploy to Render via `render.yaml`, while Judge0 must be hosted on a dedicated Linux VM/VPS behind HTTPS or via RapidAPI (`EXECUTION_PROVIDER=rapidapi`).
- **Offline `npm audit` & CI Runner:** `npm audit` was blocked (403) in the offline sandbox, and `.github/workflows/{ci,deploy}.yml` have not yet run on GitHub Actions runners.
- Credential rotation if secrets were ever committed — security follow-up (do not paste secrets into docs).

## Architecture risks still open

- Overlapping FE API modules (`api/`, `services/`, `utils/apis/`) — canonical instance exists; helpers remain distributed by domain (acceptable).
- Contest scoring, hidden tests, and isolated execution need product decisions before claiming contest trustworthiness.
