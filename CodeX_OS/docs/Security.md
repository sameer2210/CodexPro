# CodeX Security and Privacy

## Priority risks
1. Arbitrary code execution.
2. Broken access control between teams, projects, rooms, submissions, and contests.
3. Exposed API/database credentials and JWT secrets.
4. Unauthorized Socket.IO room access or event spoofing.
5. Contest score manipulation/replay.
6. Denial of service via expensive code, AI requests, or real-time payloads.
7. Source/chat/submission data leaking through logs or AI-provider requests.
8. XSS, injection, insecure CORS, unsafe file handling.

## Required controls
- Rotate exposed credentials and remove them from active use.
- Use strong environment-managed secrets and separate credentials by environment.
- Validate input and enforce object-level authorization on each endpoint and sensitive socket event.
- Use least-privilege service/database credentials.
- Apply payload limits, execution quotas, AI quotas, timeouts, and rate limits.
- Use HTTPS in production and explicit allowed CORS origins.
- Never trust client-supplied roles, score, acceptance, ownership, or authoritative timestamps.
- Keep hidden tests and expected answers out of public responses and client bundles.
- Redact secrets and unnecessary sensitive content from logs.
- Define retention/deletion policies for code, chat, submissions, AI requests, and accounts.
- Do not record calls by default; recording requires explicit product, consent, and legal review.

## Authentication, OTP & Webhook Security (Verified in Code & Tests)

### OTP Lifecycle & Rate Limiting (`userVerification.js`, `OtpRateLimit`, `OtpVerification`, `EmailVerification`)
- **Generation & Storage:** 6-digit OTPs generated with `crypto.randomInt(100000, 1000000)` and stored only as SHA-256 hashes; verified with `crypto.timingSafeEqual` (`timingSafeHexEqual`). Plaintext OTPs are never logged or persisted.
- **Atomic Attempt & Consumption Control:** Wrong-OTP attempts increment atomically via `findOneAndUpdate(..., { $inc: { attempts: 1 } })` with `attempts: { $lt: MAX_OTP_ATTEMPTS }`, `expiresAt: { $gt: now }`, and `usedAt: null` enforced in the database query condition (`MAX_OTP_ATTEMPTS = 5`). Successful verification consumes the OTP atomically (`usedAt: now`).
- **Independent Cooldown & Abuse Cap (`OtpRateLimit`):**
  - `reserveOtpSlot` atomically reserves a slot using a bounded 20-second `inFlightUntil` lease and enforces a 5-requests-per-10-minutes per-`(channel, purpose, identifier)` cap across all instances.
  - **Failed deliveries (`503`)** mark the OTP record `{ usedAt: now, deliveryFailed: true }`, **release** the 60-second `cooldownUntil` for retry, and **retain** the `attemptCount` increment so failed deliveries cannot be used to bypass the 5-per-10-minute abuse limit.
  - Route-level `rateLimiter` middleware provides secondary IP-based throttling (50 req / 15 min in non-test environments).

### SMS Webhook SSRF Controls (`Backend/src/services/sms.service.js`)
- Enforces HTTPS in production (`NODE_ENV === "production"`), rejects embedded URL credentials, and restricts ports.
- Blocks all non-public IPv4 CIDRs (`0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.0.0.0/24`, `192.0.2.0/24`, `192.168.0.0/16`, `198.18.0.0/15`, `198.51.100.0/24`, `203.0.113.0/24`, `224.0.0.0/4`, `240.0.0.0/4`) and IPv6 (`::`, `::1`, `fc00::/7`, `fe80::/10`, `ff00::/8`, `64:ff9b::/96`, `::ffff:0:0/96` IPv4-mapped).
- Resolves DNS (`dns.lookup(..., { all: true })`, 3s timeout), rejects if any resolved address is non-public, and connects via `http/https.request` with a **pinned `lookup` callback** preserving TLS `servername` (preventing DNS rebinding).
- Blocks `3xx` redirects (`SMS_REDIRECT_BLOCKED`), caps response bodies at 64 KB (`SMS_RESPONSE_TOO_LARGE`), enforces request timeout (`15s` default), and requires explicit JSON delivery confirmation.

### Standalone APITxT SMS OTP (`/api/otp`)
- Cryptographic `crypto.randomInt` OTP generation, HMAC-SHA256 hashing over `otp:nationalPhone` with `OTP_HASH_PEPPER`, and `crypto.timingSafeEqual` verification.
- Production fail-closed guard (`assertSmsOtpProductionConfig` in `Backend/server.js`) refuses startup if `OTP_HASH_PEPPER` or `APITXT_AUTH_KEY` is missing or if `ENABLE_TEST_OTP=true`.
- Separate `SmsOtp` & `SmsOtpSendQuota` collections with atomic `$inc` attempts and single-use `pending -> verified` transition; pino `LOG_REDACT_PATHS` redacts `otp`, `authkey`, `otpHash`, `hashPepper`, and `apitxtAuthKey`, and logs mask phone numbers to the last 4 digits.

### Identity & Session Isolation
- Google Sign-In verifies ID tokens server-side (`OAuth2Client.verifyIdToken`) and never merges unverified email accounts (`409`).
- Recognized `E11000` duplicate-key collisions return `409 Conflict` without leaking MongoDB internals.
- `academy_token` and `codex_token` remain strictly isolated for Team collaboration routes (`academy_token` cannot access `/api/auth`, `/api/messages`, `/api/webrtc`), while `/api/projects/*` (`authenticateProjectAccess`) scopes Individual users by `ownerId` and Team users by `teamName`, and `userMiddleware` safely resolves an isolated Academy `User` (`verified email` or `<username>.<teamName>@team.codex.internal`, verified via `authService.validateTeamAccess`) when a primary `codex_token` Team session accesses Academy endpoints (`RevokedToken` + `UserSession` + Redis fallback).
- Access JWTs (`15m`) + rotated 30-day HttpOnly `refreshToken` cookies (`UserSession` with SHA-256 `refreshTokenHash` & `previousTokenHashes` reuse detection + `Origin`/`Referer` CSRF check on `/api/user/refresh`). Logger `LOG_REDACT_PATHS` redacts `token`, `accessToken`, `refreshToken`, `req.cookies`, and `set-cookie`.

### Centralized Logging & Redaction
- **Backend (`Backend/src/utils/logger.js`):** Uses `pino` with `LOG_REDACT_PATHS` (`authorization`, `cookie`, `password`, `token`, `accessToken`, `refreshToken`, `otp`, `authkey`, `otpHash`, `hashPepper`, `apitxtAuthKey`), allowlisted `req`/`res`/`err` serializers (never logging request/response bodies or headers), strict boolean env parsing (`parseStrictBool`), and validated `X-Request-Id` (`^[A-Za-z0-9._-]{1,128}$` or UUID fallback).
- **Security & Fatal Isolation:** `securityLogger` (`SECURITY_LOG_ENABLED`) and `fatalLogger` remain active even when `LOG_ENABLED=false`; `pino-pretty` is a devDependency disabled in `NODE_ENV=production`.
- **Frontend (`Frontend/src/utils/logger.js`):** `createBrowserLogger` defaults to disabled in production builds (`import.meta.env.PROD`), and `sanitizeMeta` redacts passwords, tokens, auth headers, OTPs, secrets, cookies, peppers, API keys, storage objects, and full `user` objects before console output.

## Code sandbox (Implemented — Judge0 Primary)
- **Isolated Runner:** All untrusted code executes inside Judge0 (`Isolate 2.2.1` on `workers` with `cgroup: private`). `eval`, `new Function`, `node:vm`, and unsandboxed `child_process` are prohibited.
- **API Authentication & Secret Isolation:** Self-hosted Judge0 enforces `AUTHN_HEADER=X-Auth-Token` and `AUTHN_TOKEN`; `JUDGE0_URL` and `JUDGE0_AUTH_TOKEN` (plus optional `JUDGE_0_API_KEY`) are backend-only (`Backend/.env` and `infra/judge0/judge0.conf`, both gitignored) and never sent to the frontend or logged.
- **Authorization & Hidden Tests:** Project execution (`authenticateProjectAccess`), Collab execution (`authenticateCollabAccess` + `assertRoomAccess`), and DSA/Contest execution (`userMiddleware` + contest registration) enforce server-side ownership/membership. `hiddenTestCases` and expected outputs are stripped from public responses (`toPublicProblem`, `submitCode`, `submitContestCode`).
- **Bounds, Rate Limits & Fail-Closed Defaults:** `MAX_CODE_BYTES = 64 KB`, `MAX_STDIN_BYTES = 64 KB`, `MAX_BATCH_SIZE = 25`, `MAX_OUTPUT_CHARS = 64 KB`, `rateLimiter` on all 5 execution routes, `EXECUTION_POLL_TIMEOUT_MS = 30000`, `EXECUTION_HTTP_TIMEOUT_MS = 15000`, and no blind `POST` retry on failure. `infra/judge0/judge0.conf.example` disables `ENABLE_NETWORK`, `ALLOW_ENABLE_NETWORK`, `ENABLE_CALLBACKS`, `ENABLE_COMPILER_OPTIONS`, `ENABLE_COMMAND_LINE_ARGUMENTS`, and `ENABLE_ADDITIONAL_FILES`.
- **Local Dev Caveat:** Local Docker Desktop `workers` uses `privileged: true` + `cgroup: private` on `judge0-internal` (`internal: true`, no Docker socket) for Windows 11/WSL2 cgroup v2 compatibility; **local dev/testing only, not production-safe**. Production requires official Judge0 CE on a dedicated Linux VM/VPS.

## Incident response
Document credential revocation, disabling execution/AI, abuse investigation, restoration, required notifications, and service recovery.

## Second-Pass Security Controls (2027-01-02)
- **Payment Integrity (`PaymentOrder`, `paymentController.js`):** Server-persisted `PaymentOrder` binds `orderId`, `userId`, `plan`, `amountInr`, `currency`, and `status` (`created -> paid | failed | refunded`) with unique indexes (`orderId`, sparse `paymentId`), `crypto.timingSafeEqual` HMAC verification, DB rollback on partial failure, and signed `/api/payments/webhook` handling.
- **Auth, JWT & Password Policy:** Explicit `HS256` algorithm restriction on `jwt.sign`/`jwt.verify`, `POST /api/user/logout-all` multi-session revocation, no query-string token acceptance, and `validateStrongPassword` (8 chars min, complexity, max 72 UTF-8 bytes to prevent bcrypt silent truncation) enforced across registration, `resetPassword`, and `changePassword`.
- **Distributed Rate Limiting (`rateLimiter.js`):** Redis atomic `incrWindow` policies (`login`, `register`, `authVerify`, `general`, `aiChat`, `aiReview`, `aiStudy`, `projectWrite`, `codeExecution`, `expensiveDb`) with IPv4/IPv6 normalization, `Retry-After` headers, and fail-closed `503` on critical endpoints when Redis is unavailable in production.
- **Socket.IO Isolation:** `checkSocketRate` across `project`, `call`, `chat`, and `collab` handlers, `ObjectId` validation on `projectId`, `call.teamName` verification, and room-scoped `chat:presence` (no global `io.emit`).
- **Centralized AI Guardrails (`aiGuardrails.service.js`, `ai.service.js`):** Hybrid scope enforcement (English, Hindi, Hinglish technical support; fail-closed on off-topic/ambiguous), obfuscated/base64 prompt-injection detection, `<untrusted_data>` wrapping, output secret redaction, and atomic token deduction/refund in `DoubtAi`. See [AI_GUARDRAILS.md](../../AI_GUARDRAILS.md) and [SECURITY_IMPLEMENTATION_REPORT.md](../../SECURITY_IMPLEMENTATION_REPORT.md).
