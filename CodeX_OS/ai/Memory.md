# CodeX Project Memory

**Status:** Handoff after auth hardening & security remediation (2026-12-09).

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

## UI Design System (2026-12-31)

- Centralized `--cx-*` light/dark studio tokens in `Frontend/src/index.css` (`ThemeContext.jsx`).
- Google Fonts loaded in `Frontend/index.html`: `Plus Jakarta Sans`, `Caveat`, `Geist Mono`.
- Centralized motion presets in `Frontend/src/lib/motion.js` with `<MotionConfig reducedMotion="user">` in `Frontend/src/App.jsx`.
- Shared primitives in `Frontend/src/components/ui/` (`Button`, `Card`, `Badge`, `Input`, `Select`).

## Commands

```bash
cd Frontend && npm run lint && npm run build && npx vitest run src/api/authTokens.test.js
cd Backend && npm run lint && node --check src/controllers/userAuthenticate.js && npm test
```

## Non-negotiables

- Preserve dual auth (ADR-001, ADR-006, ADR-007).
- Never overwrite `codex_token` with Academy JWT.
- Never trust Google email without ID-token verification.
- No silent account merge by email.
