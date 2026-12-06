# CodeX Authentication Implementation Report

**Date:** 2026-12-06  
**Scope:** Individual Authentication Redirect Fix (`/dashboard`), Resend Email + OTP Login, Mobile + OTP Login (E.164), Google Sign-In Verified Account Linking, and Database-Level Identity Uniqueness.

---

## 1. Root Cause of the `/stats` Redirect Bug
- In the previous stabilization pass, `Frontend/src/views/Auth/Login.jsx`, `Frontend/src/views/Auth/Register.jsx`, and `Frontend/src/routes/Routes.jsx` (`PublicRoute`) were changed to navigate Individual (`academy_token`) users to `"/stats"` instead of `"/dashboard"`.
- That workaround was introduced because `/dashboard` unconditionally rendered `Frontend/src/views/Dashboard.jsx` (the Team Workspace Dashboard), which previously triggered Team-only `/api/projects/get-all` requests requiring `codex_token`, causing 401 -> `/login` -> `/dashboard` redirect loops for Individual users.

## 2. Redirect & Routing Fix
- Updated `Frontend/src/routes/Routes.jsx` with a `DashboardRoute` wrapper on `/dashboard`:
  - When a Team Workspace session (`reduxIsAuth || localStorage.getItem("codex_token")`) is active, `/dashboard` renders `<Dashboard />` (Team Workspace Dashboard, completely unchanged).
  - When only an Individual session (`academy_token`) is active, `/dashboard` renders `<StatsDashboard />` without firing any Team Workspace API calls.
  - `/stats` remains directly accessible and renders `<StatsDashboard />`.
- Updated `PublicRoute` in `Frontend/src/routes/Routes.jsx`, `Login.jsx`, and `Register.jsx` so all Individual authentication success paths (Email+Password, Email+OTP, Mobile+OTP, OTP verification, and Google Sign-In) navigate to `/dashboard`.

## 3. Authentication Architecture Summary
- **Team Workspace (`/api/auth/*`, `codex_token`, Redux `authSlice`):** Preserved and isolated from Individual auth.
- **Individual Auth (`/api/user/*`, `academy_token`, `AuthContext`):**
  - Email + Password (with mandatory email verification before issuing JWT).
  - Email + OTP passwordless login (`POST /api/user/requestEmailLoginOTP`, `POST /api/user/verifyEmailLoginOTP`).
  - Mobile + OTP passwordless login/registration (`POST /api/user/requestMobileOTP`, `POST /api/user/verifyMobileOTP`).
  - Google Sign-In (`POST /api/user/googleLogin`) via server-side `google-auth-library` ID token verification.
  - Authenticated identity linking (`POST /api/user/link/mobile/request`, `POST /api/user/link/mobile/verify`, `POST /api/user/link/email/request`, `POST /api/user/link/email/verify`).

## 4. Resend Email Integration Details
- Implemented `Backend/src/services/email.service.js` calling the official Resend REST API (`https://api.resend.com/emails`) via Node 22 built-in `fetch` using `RESEND_API_KEY` and `RESEND_FROM_EMAIL` (with optional SMTP fallback via `nodemailer` if Resend env vars are unset).
- Delivery failures and unconfigured providers are surfaced honestly (`503`, `emailDelivered: false`); OTP values and API keys are never logged.

## 5. SMS Provider Support Research & Implementation
- Verified against official Resend documentation (`resend.com`): **Resend is an email-only platform and does not support sending SMS messages.**
- Implemented a reusable, provider-agnostic SMS service in `Backend/src/services/sms.service.js` (`sendMobileOTP`, `normalizeE164Phone`, `maskPhoneNumber`):
  - Enforces strict E.164 normalization (`^\+[1-9]\d{6,14}$`).
  - Supports `SMS_PROVIDER=webhook` (`SMS_WEBHOOK_URL`, `SMS_WEBHOOK_TOKEN`) or a custom adapter without introducing unapproved paid third-party SMS SDKs.
  - Returns `503` (`smsDelivered: false`) if SMS delivery is unconfigured or fails.

## 6. Database Schema & Index Changes
- Updated `Backend/src/models/user.js`:
  - Added `phoneNumber` (E.164 string), `phoneVerified` (Boolean), `isPasswordless` (Boolean), and `authProviders` (`["password", "email_otp", "mobile_otp", "google"]`).
  - Made `emailId` required only when `!this.phoneNumber` and replaced inline `unique: true` with partial unique indexes:
    - `{ emailId: 1 }` (`unique: true`, `partialFilterExpression: { emailId: { $type: "string" } }`)
    - `{ phoneNumber: 1 }` (`unique: true`, `partialFilterExpression: { phoneNumber: { $type: "string" } }`)
    This allows multiple mobile-only users without `emailId` while strictly preventing duplicate normalized emails or phone numbers at the database level.
- Created `Backend/src/modules/identity/models/otpVerification.model.js`:
  - Stores channel (`email` | `mobile`), normalized `identifier`, `purpose` (`verify` | `login` | `link`), SHA-256 `otpHash`, `expiresAt` (MongoDB TTL index), `attempts`, and `usedAt`.

## 7. Account Linking & Duplicate Prevention Rules
- **Verified Google Sign-In (`POST /api/user/googleLogin`):** If an existing user has the same email AND `emailVerified === true` (and no conflicting `googleId`), `googleId` is linked and the existing user is authenticated without creating a duplicate record. If the existing email account is unverified (`emailVerified === false`), auto-merging is rejected (`409`).
- **Mobile/Email OTP Login:** Matches by normalized `phoneNumber` (E.164) or `emailId` (lowercase), handles `E11000` race conditions safely, and never auto-merges unrelated accounts.
- **Authenticated Linking:** Logged-in users can link a new verified mobile number or email; attempts to link an identity owned by another user return `409 Conflict`.

## 8. Security Protections Implemented
- OTPs are generated with `crypto.randomInt(100000, 1000000)` and stored only as SHA-256 hashes.
- Strict OTP expiry (`OTP_EXPIRY_MINUTES`, default 10), max attempts (`OTP_MAX_ATTEMPTS`, default 5), resend cooldown (`OTP_RESEND_COOLDOWN_SECONDS`, default 60), rate limiting (5 requests / 10 min), and atomic single-use consumption (`findOneAndUpdate` with `usedAt: null`).
- Email login OTP request returns a generic `200` message on successful delivery regardless of account existence to prevent email enumeration.
- No JWT session is issued before OTP or Google ID token verification succeeds.

## 9. Frontend Authentication UI Changes
- Updated `Frontend/src/context/AuthContext.jsx` with `requestEmailLoginOtp`, `verifyEmailLoginOtp`, `requestMobileOtp`, and `verifyMobileOtp`.
- Updated `Frontend/src/views/Auth/Login.jsx` to provide `Password`, `Email OTP`, and `Mobile OTP` tabs alongside `GoogleSignInButton`, with country-code selector (`+91`, `+1`, `+44`, `+61`, `+65`), 60s resend cooldown, loading/error states, and duplicate-submit protection.
- Updated `Frontend/src/views/Auth/Register.jsx` and `Frontend/src/routes/Routes.jsx` to route all Individual logins/verifications to `/dashboard`.

## 10. Environment Variables Required
Documented in `Backend/.env.example`:
- `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
- `SMS_PROVIDER`, `SMS_WEBHOOK_URL`, `SMS_WEBHOOK_TOKEN`
- `OTP_EXPIRY_MINUTES`, `OTP_MAX_ATTEMPTS`, `OTP_RESEND_COOLDOWN_SECONDS`
- Existing `JWT_SECRET`, `MONGODB_URI`, `GOOGLE_CLIENT_ID`, and `Frontend/.env` `VITE_GOOGLE_CLIENT_ID`.

## 11. Files Modified & Created
- **Backend Created:**
  - `Backend/src/services/email.service.js`
  - `Backend/src/services/sms.service.js`
  - `Backend/src/modules/identity/models/otpVerification.model.js`
- **Backend Modified:**
  - `Backend/src/models/user.js`
  - `Backend/src/controllers/userVerification.js`
  - `Backend/src/controllers/userAuthenticate.js`
  - `Backend/src/routes/userAuth.js`
  - `Backend/.env.example`
  - `Backend/tests/auth/userAuth.integration.test.js`
- **Frontend Modified:**
  - `Frontend/src/routes/Routes.jsx`
  - `Frontend/src/context/AuthContext.jsx`
  - `Frontend/src/views/Auth/Login.jsx`
  - `Frontend/src/views/Auth/Register.jsx`
  - `Frontend/src/views/Auth/Login.test.jsx`
  - `Frontend/src/views/Auth/Register.test.jsx`
- **Documentation Created:**
  - `CODEX_AUTHENTICATION_IMPLEMENTATION_REPORT.md`

## 12. Test & Verification Results
- **Backend (`cd Backend; npm test`):** 4/4 suites passed, 50/50 tests passed (with MongoDB Memory Server and transport mocks for Resend, SMS, and Google ID token verification).
- **Frontend Tests (`cd Frontend; npm run test:run`):** 10/10 files passed, 31/31 tests passed.
- **Frontend Lint (`cd Frontend; npm run lint`):** 0 errors (88 pre-existing warnings).
- **Frontend Build (`cd Frontend; npm run build`):** Verified separately in command output.

## 13. Known Limitations & Unverified Items
- **Live Resend Email Delivery:** Verified via unit/integration transport mocks; live delivery to an inbox requires valid `RESEND_API_KEY` and verified `RESEND_FROM_EMAIL` domain in `Backend/.env`.
- **Live SMS OTP Delivery:** Resend does not support SMS; live SMS delivery requires configuring `SMS_PROVIDER=webhook` (or integrating an approved paid SMS provider such as Twilio/MSG91).
- **Live Google OAuth Popup Flow:** Verified via backend `OAuth2Client.verifyIdToken` mocks and frontend component tests; live browser popup requires matching `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID`.
