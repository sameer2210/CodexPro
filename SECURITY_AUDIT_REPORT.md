# CodeX Security Audit Report (Phase 1 & Phase 2 Second-Pass Audit)

**Date:** 2027-01-02
**Scope:** Full second-pass adversarial audit of `Backend/`, `Frontend/`, `.github/workflows/`, `infra/`, environment templates, and all `CodeX_OS/` + root documentation.

---

## 1. Phase 1 Verification Audit Matrix (Previous Findings)

| Previous Finding | Existing Fix | Verification | Remaining Gap | Required Action |
|---|---|---|---|---|
| **Payment IDOR & Replay** | `verifyOrder` derives `userId` from `req.result._id`, checks `paymentHistory.paymentId`, uses `timingSafeEqual`. | **PARTIALLY VERIFIED** | `createOrder` does not persist orders in DB; `verifyOrder` trusts `req.body.plan` (₹99 order can be verified as ₹799 `ultimate` plan!). No unique DB index on `paymentId`/`orderId`; no webhook handler; no hex format validation before `timingSafeEqual`. | Create `PaymentOrder` model with unique `orderId`/`paymentId` indexes, bind `plan`/`amount`/`currency`/`userId` server-side, add `/api/payments/webhook` with HMAC verification & idempotent state machine. |
| **Hardcoded JWT Fallback & Prod Defaults** | Removed fallback in `tokenService.js`; added fail-fast checks in `config.js`. | **VERIFIED** | `jwt.verify` / `jwt.sign` do not explicitly restrict `algorithms: ["HS256"]`. | Restrict `algorithm: "HS256"` on `jwt.sign` and `algorithms: ["HS256"]` on `jwt.verify`. |
| **Token Revocation & Query-Token Gaps** | Added `isTokenRevoked` to `verifyToken`, `optionalUserMiddleware`, `adminMiddleware`; removed `req.query.token` from auth middlewares. | **PARTIALLY VERIFIED** | `userAuthenticate.js:logout` still reads `req.query?.token`; `login` and `logout` leak `err.message`; no `logoutAllDevices` endpoint; `adminMiddleware` & `userMiddleware` don't restrict `algorithms: ["HS256"]`. | Remove `req.query?.token` from `logout`, remove `err.message` leaks, add `POST /api/user/logout-all`, enforce `HS256`. |
| **Weak Password Policy** | Added `validateStrongPassword` (8–128 chars) on Team & Individual `register`. | **PARTIALLY VERIFIED** | **bcrypt 72-byte silent truncation!** Policy allows 128 chars, but bcrypt truncates at 72 UTF-8 bytes. Also `userVerification.js` `resetPassword` and `changePassword` still check `length < 6`! | Enforce `Buffer.byteLength(password, "utf8") <= 72` in `validateStrongPassword`; apply `validateStrongPassword` in `resetPassword` and `changePassword`. |
| **NoSQL Injection & Body Limits** | Added `mongoSanitizeMiddleware`, Helmet CSP/CORP, `1mb` JSON limit. | **PARTIALLY VERIFIED** | `mongoSanitizeMiddleware` strips `$`/`.` globally, which is good, but controllers (`userAuthenticate.js`, `project.controllers.js`, `playlistRoute.js`, `paymentController.js`) still need explicit field allowlisting & schema validation. | Add explicit Zod/schema validation & field allowlisting on auth, project, payment, AI, and playlist routes. |
| **Error & Stack Leakage** | Hardened `errorHandler.js` for `NODE_ENV=production`. | **PARTIALLY VERIFIED** | `userAuthenticate.js` `login`/`logout`, `auth.controllers.js` `register`/`login`, and `userAuth.js` `/check` still return raw `err.message`. | Sanitize controller error responses or delegate to `errorHandler`. |
| **Distributed Rate Limiting** | Replaced in-memory `Map` with Redis `incrWindow` policies + `Retry-After` + fail-closed `503`. | **PARTIALLY VERIFIED** | IPv4-mapped IPv6 (`::ffff:127.0.0.1`) is not normalized to IPv4 (`127.0.0.1`), allowing dual-stack key splits; `X-Forwarded-For` fallback in `getClientIp` can be spoofed if `req.ip` is bypassed; Redis `isReady()` vs `incrWindow` recovery needs explicit tests. | Normalize IPv4-mapped IPv6 in `getClientIp` (rely on Express `req.ip` with configured `trust proxy`), add comprehensive concurrent/recovery/spoofed-header tests. |
| **Socket.IO Hardening** | Added `socketRateLimit.js`, connection rate limit, `code-change` bounds, `call.teamName` check. | **PARTIALLY VERIFIED** | `chat.handler.js` still uses in-memory `chatRateWindows` `Map` and **broadcasts `chat:presence` globally (`io.emit`) across all teams/users!** `collabSocket.service.js` still uses in-memory `socketRateBuckets`; `project.handler.js` does not validate `ObjectId` on `projectId`. | Migrate `chat.handler.js` & `collabSocket.service.js` to `checkSocketRate`, scope `chat:presence` to actor's conversation/team rooms (never global `io.emit`), validate `ObjectId` on `projectId`. |
| **AI Guardrails & Token Race** | Centralized `aiGuardrails.service.js` & `ai.service.js`; atomic `$inc` in `DoubtAi`. | **PARTIALLY VERIFIED** | `interview.js`, `aiRecommendation.service.js`, and `studyDailyTask.service.js` still call `new GoogleGenerativeAI` directly! `DoubtAi` does not refund 10 tokens if Gemini fails mid-stream before output! `aiGuardrails` lacks Hindi/Hinglish technical query support and obfuscated injection detection; `interviewSessions` has no max-size cap. | Route `interview.js`, `aiRecommendation.service.js`, `studyDailyTask.service.js` through `aiService`; refund tokens on pre-output `DoubtAi` failure; add Hindi/Hinglish & obfuscated injection detection; cap `interviewSessions`. |
| **Database Reliability** | Added Mongoose pool/timeout options (`autoIndex: !IS_PRODUCTION`), bounded `.limit()` on projects/messages/playlists. | **PARTIALLY VERIFIED** | No explicit index-sync script/documentation for production when `autoIndex: false`! | Add `Backend/scripts/sync-indexes.js` and document in `Database.md` & `PRODUCTION_DEPLOYMENT_CHECKLIST.md`. |
| **CI/CD Pipelines** | Created SHA-pinned `ci.yml` and `deploy.yml`. | **VERIFIED (Local)** | Not yet executed on GitHub Actions runners; missing `.github/dependabot.yml` for supply-chain updates. | Add `.github/dependabot.yml`; mark GitHub runner execution as `BLOCKED`/`NOT_RUN` until pushed. |
| **Environment Templates** | Created root `.env.example` and updated `Backend/.env.example`. | **NEW FINDING** | Root `.env.example` is redundant — no root-level app or Compose file consumes root `.env` (`Backend/.env.example` and `Frontend/.env.example` are the actual templates). | Remove redundant root `.env.example` and update docs to reference `Backend/.env.example` and `Frontend/.env.example`. |

---

## 2. Newly Discovered Findings (Second-Pass Audit)

1. **[CRITICAL] Payment Plan/Amount Substitution (`paymentController.js`):**
   - `createOrder` did not persist the order's `plan`, `amountInr`, `currency`, or `userId`; `verifyOrder` trusted `req.body.plan`. Attacker could pay ₹99 (`buy_tokens`) and verify as ₹799 (`ultimate`).
   - **Fix:** Introduce `PaymentOrder` model with unique `orderId` and unique sparse `paymentId`, bind `plan`/`amount`/`currency`/`userId` on `createOrder`, validate against stored `PaymentOrder` on `verifyOrder`, and add `POST /api/payments/webhook`.
2. **[HIGH] bcrypt 72-Byte Silent Truncation (`validate.js`):**
   - `validateStrongPassword` allowed 128 chars while `bcrypt` silently ignores bytes > 72.
   - **Fix:** Reject passwords exceeding 72 UTF-8 bytes (`Buffer.byteLength(password, "utf8") > 72`).
3. **[HIGH] Weak Password Policy on Reset & Change (`userVerification.js`):**
   - `resetPassword` and `changePassword` only checked `length < 6`.
   - **Fix:** Enforce `validateStrongPassword` on both endpoints.
4. **[HIGH] Cross-Tenant Global Presence Broadcast (`chat.handler.js`):**
   - `io.emit("chat:presence", ...)` broadcast online status to every connected socket regardless of team/friendship.
   - **Fix:** Scope presence updates to the actor's active conversation rooms (`chat:<id>`).
5. **[HIGH] Direct AI SDK Calls Bypassing Guardrails (`interview.js`, `aiRecommendation.service.js`, `studyDailyTask.service.js`):**
   - Bypassed centralized `aiService` timeouts, guardrails, and output validation.
   - **Fix:** Route all AI calls through `aiService`.
6. **[MEDIUM] Non-Refunded Tokens on AI Provider Failure (`doubtAi.js`):**
   - Atomic deduction occurred before streaming; if Gemini threw before sending any chunk, user lost 10 tokens.
   - **Fix:** Refund 10 tokens atomically if streaming fails with 0 output emitted.
7. **[LOW] Redundant Root `.env.example`:**
   - Root `.env.example` has no runtime consumer.
   - **Fix:** Remove root `.env.example`; keep `Backend/.env.example` and `Frontend/.env.example` as canonical templates.
