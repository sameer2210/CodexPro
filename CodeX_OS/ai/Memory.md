# CodeX Project Memory

**Status:** Handoff after security hardening, AI guardrails, distributed rate limiting, and Render/Judge0 infrastructure audit (2027-01-02).

## Auth map (do not unify token domains)

| Domain | UI Entry | State | Token | API |
|--------|----------|-------|-------|-----|
| Team | `/login`, `/register` (`Team Workspace` tab) | Redux `authSlice` | `codex_token` | `/api/auth` |
| Academy / Individual | `/login`, `/register` (`Individual Account` tab; `/academy/*` redirects) | `AuthContext` | `academy_token` | `/api/user` |

Google Sign-In: Individual via `POST /api/user/googleLogin`; Team Workspace via `POST /api/auth/google`. Email OTP uses Resend (`email.service.js`). APITxT is the single SMS OTP provider (`/api/otp/{send,verify,resend}` + `/api/user/verifyMobileOTP` + `/api/user/link/mobile/{request,verify}` via `smsOtp.service.js` + `apitxtOtp.service.js` + `SmsOtp`/`SmsOtpSendQuota`); legacy `sms.service.js` and `/api/user/requestMobileOTP` were removed.

## Root cause fixed

Team Login/Register crashed: `motion` used without import from `framer-motion`.

## Env you must set for Google

```
# Backend
GOOGLE_CLIENT_ID=...apps.googleusercontent.com

# Frontend
VITE_GOOGLE_CLIENT_ID=...apps.googleusercontent.com
```

## Env for local Judge0 execution

```
# Backend/.env (token must match AUTHN_TOKEN in gitignored infra/judge0/judge0.conf)
EXECUTION_PROVIDER=auto
JUDGE0_URL=http://127.0.0.1:2358
JUDGE0_AUTH_HEADER=X-Auth-Token
JUDGE0_AUTH_TOKEN=<from infra/judge0/judge0.conf>
```

## UI Design System & Communication Architecture (2027-01-01)

- Centralized `--cx-*` Light (`#EFEFEF`/`#FFFFFF`/`#F7F7F8`) & Dark (`#222222`/`#2A2A2A`/`#323232`) studio tokens in `Frontend/src/index.css` (`ThemeContext.jsx`).
- Google Fonts loaded in `Frontend/index.html`: `Plus Jakarta Sans`, `Caveat`, `Geist Mono`.
- Centralized motion presets in `Frontend/src/lib/motion.js` with `<MotionConfig reducedMotion="user">` in `Frontend/src/App.jsx`.
- Shared primitives in `Frontend/src/components/ui/` (`Button`, `Card`, `Badge`, `Modal`, `ConfirmModal`, `Tabs`, `EmptyState`, `Skeleton`, `input`, `select`) and `Frontend/src/features/communication/components/` (`ConnectionPill`, `MessageBubble`, `MessageComposer`, `TypingIndicator`, `CallControlBar`).
- Global shell `AppShell.jsx` includes `Sidebar.jsx` (`Search ⌘K` → `CommandSearchModal.jsx`) and floating `AskAIChatWidget.jsx` (`⌘J` → `/ai/chat` plain-text SSE with `AbortController` & `requestSeqRef`).
- Rules: `Frontend/docs/CODEX_DESIGN_SYSTEM.md`, `Frontend/docs/CODEX_UI_UX_DEVELOPMENT_RULES.md`, `Frontend/docs/CODEX_THEME_DEVELOPMENT_RULES.md`.

## Security, AI Guardrails, Rate Limiting & Deployment (2027-01-02)

- **Deployment Topology (`render.yaml`):** Frontend (Static Site) and Backend (Node Web Service bound to `0.0.0.0:$PORT`, health `/health`) deploy on Render. **Judge0 (`infra/judge0/compose.yaml`) CANNOT run on Render** (requires `privileged: true`, `cgroup: private`, `Isolate 2.2.1` namespaces); host Judge0 on a dedicated Linux VM/VPS behind HTTPS (`JUDGE0_URL=https://...`) or use `EXECUTION_PROVIDER=rapidapi`. In `NODE_ENV=production`, `judge0.provider.js` rejects non-loopback plaintext `http://` `JUDGE0_URL`.
- **Payments:** `PaymentOrder` (`orderId` unique, `paymentId` sparse unique) + `crypto.timingSafeEqual` + `/api/payments/webhook`.
- **Rate Limiting:** Redis-backed `Backend/src/middlewares/rateLimiter.js` (fail-closed `503` on critical routes when Redis is unavailable in production) + `socketRateLimit.js`.
- **AI Guardrails:** Centralized `ai.service.js` + `aiGuardrails.service.js` (English/Hindi/Hinglish technical scope, obfuscated/base64 prompt-injection defense, `<untrusted_data>` wrapping, atomic token deduction/refund).
- **Env Templates:** `Backend/.env.example` and `Frontend/.env.example` (no root `.env.example`).
- **Production DB Indexes:** `autoIndex` is disabled in production; run `node Backend/scripts/sync-indexes.js` during deployment.

## Commands

```bash
cd Frontend && npm run lint && npm run build && npm run test:run
cd Backend && npm run lint && node --check server.js && node --check src/app.js && npm test -- tests/security tests/middleware/authMiddleware.test.js tests/execution/executionService.test.js
```

## Non-negotiables

- Preserve dual auth (ADR-001, ADR-006, ADR-007).
- Never overwrite `codex_token` with Academy JWT.
- Never trust Google email without ID-token verification.
- No silent account merge by email.
