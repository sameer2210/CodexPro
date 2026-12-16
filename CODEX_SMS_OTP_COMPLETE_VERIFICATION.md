# CodeX — APITxT OTP Configuration & Single-Login Verification Report

**Date:** 2026-12-16  
**Status:** Verified & Automated Suites Passed (`9` Backend suites / `92` tests; `12` Frontend suites / `49` tests)  
**Live APITxT SMS Status:** **NOT EXECUTED** (mocked `global.fetch` in automated tests; requires manual test on a designated phone)

---

## 1. Exact Root Cause of `OTP_NOT_CONFIGURED`

- `Backend/src/services/otp/smsOtp.service.js:239-241` threw `AppError("OTP is not configured", 500, "OTP_NOT_CONFIGURED")` because `OTP_HASH_PEPPER` was **EMPTY** in `Backend/.env` (and `ENABLE_TEST_OTP` was `true`).
- Configuration validation in `Backend/src/config/smsOtpConfig.js`, `apitxtOtp.service.js`, and `smsOtp.service.js` has now been hardened to distinguish:
  - Missing pepper → `500 OTP_PEPPER_MISSING`
  - Missing APITxT key → `500 APITXT_AUTH_KEY_MISSING`
  - Invalid `APITXT_TEMPLATE_ID` (non-empty and not a positive integer) → `500 APITXT_TEMPLATE_INVALID`
  - Invalid SMS OTP policy configuration → `500 OTP_POLICY_INVALID`
  - Provider rejection/timeout/invalid JSON → `502 OTP_PROVIDER_ERROR`

---

## 2. `Backend/.env` Status (Names & Status Only — Zero Secrets Exposed)

| Variable | Status | Action Taken |
|---|---|---|
| `APITXT_AUTH_KEY` | `SET` | Preserved existing key untouched |
| `OTP_HASH_PEPPER` | `SET` | Generated 32-byte random hex secret via `crypto.randomBytes(32)` and persisted without printing |
| `ENABLE_TEST_OTP` | `false` | Updated from `true` to `false` so live APITxT delivery is active |
| `APITXT_TEMPLATE_ID` | `EMPTY` | Optional in code (omitted from payload when empty); set if your APITxT DLT template requires it |

---

## 3. Single Login & Academy Compatibility Architecture

- **One Primary Login Experience:** `/login` and `/register` are the single CodeX auth entry points (`/academy/login` and `/academy/register` redirect to `/login` and `/register`).
- **Frontend Token Adapter (`Frontend/src/api/authTokens.js:151-155` & `config.jsx:97-111`):**
  - Team collaboration routes (`/auth`, `/projects`, `/messages`, `/webrtc`) strictly use `codex_token`.
  - Academy routes (`/user`, `/problem`, `/submission`, `/contest`, `/playlists`, `/discussions`, `/ai`, `/payments`, `/dsa`, `/video`) use `getAcademyToken() || getTeamToken()`. An already-authenticated Team Workspace user (`codex_token`) is never asked to log in again for Academy.
- **Backend Compatibility Adapter (`Backend/src/middlewares/userMiddleware.js`):**
  - Standard `User` JWTs (`payload._id`) continue loading `User.findById(_id)` with revocation and `status === "active"` checks.
  - Verified Team Workspace JWTs (`payload.teamName` + `payload.username`) are validated against `authService.validateTeamAccess(teamName, username)` (never trusting client-supplied IDs), and deterministically resolve/provision an isolated `User` record (`<username>.<teamName>@team.codex.internal`), preserving cross-user ownership and isolation across all Academy endpoints.

---

## 4. Files Changed

- **Backend:**
  - `Backend/.env` (local only, uncommitted: `OTP_HASH_PEPPER` generated, `ENABLE_TEST_OTP=false`)
  - `Backend/src/config/smsOtpConfig.js`
  - `Backend/src/services/otp/apitxtOtp.service.js`
  - `Backend/src/services/otp/smsOtp.service.js`
  - `Backend/src/middlewares/userMiddleware.js`
  - `Backend/tests/otp/smsOtp.test.js` (`20` tests)
  - `Backend/tests/auth/userAuth.integration.test.js`
- **Frontend:**
  - `Frontend/src/api/authTokens.js`
  - `Frontend/src/api/config.jsx`
  - `Frontend/src/api/authTokens.test.js`
- **Docs:**
  - `CodeX_OS/docs/{API,Security}.md`, `CodeX_OS/planning/KnownIssues.md`, `CODEX_SMS_OTP_COMPLETE_VERIFICATION.md`

---

## 5. Exact Verification Results

| Check | Command | Result |
|---|---|---|
| Backend Full Jest Suite | `cd Backend; npm test` | **PASS** — `9` suites, `92` tests passed (`43.597s`) |
| Backend ESLint & Syntax | `cd Backend; npm run lint; node --check server.js; node --check src/app.js; node --check src/middlewares/userMiddleware.js` | **PASS** — `0` errors |
| Frontend Full Vitest Suite | `cd Frontend; npm run test:run` | **PASS** — `12` test files, `49` tests passed (`47.20s`) |
| Frontend ESLint & Build | `cd Frontend; npm run lint; npm run build` | **PASS** — ESLint `0` errors (`88` pre-existing warnings); Vite built in `30.95s` |
| Live APITxT SMS Delivery | *(not executed)* | **NOT TESTED** — Mocked `global.fetch` in automated tests; requires manual test on a designated phone |

---

## 6. Remaining APITxT Dashboard Actions

1. Confirm in your APITxT dashboard whether your DLT sender ID / route requires `APITXT_TEMPLATE_ID` (if mandatory, copy the positive integer template ID into `Backend/.env`).
2. Perform a manual live-SMS smoke test against a designated Indian mobile number once ready.
