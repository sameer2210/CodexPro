# CodeX Data Model Notes

**Status:** Partial model inventory from supplied files; proposals are not implemented schemas.

## Models observed
### Team
Fields shown include `teamName`, `password`, `members`, `createdAt`, and `updatedAt`. Embedded members include `username`, `isAdmin`, `lastLogin`, `joinedAt`, and `isActive`.

### Project
Fields shown include `name`, `teamName`, `code`, `review`, and timestamps.

### Message
Fields shown include `teamName`, optional `projectId`, `username`, `message`, and `timestamp`.

Verify constraints, indexes, uniqueness/collation, ownership checks, data retention, and actual query patterns in the full codebase.

### User (`Backend/src/models/user.js`)
- Core identity fields: `firstName`, `lastName`, `emailId` (lowercase, required only when `!this.phoneNumber`), `phoneNumber` (E.164, optional), `googleId`, `password` (required unless `googleId`, `phoneNumber`, or `isPasswordless`), `isPasswordless`, `emailVerified`, `phoneVerified`, `authProviders` (`["password", "email_otp", "mobile_otp", "google"]`), `role`.
- Unique indexes:
  - `{ emailId: 1 }` — `unique: true`, `partialFilterExpression: { emailId: { $type: "string" } }`
  - `{ phoneNumber: 1 }` — `unique: true`, `partialFilterExpression: { phoneNumber: { $type: "string" } }`
  - `{ googleId: 1 }` — `unique: true`, `sparse: true`

### Identity & Session Support Collections
- `EmailVerification` (`Backend/src/modules/identity/models/emailVerification.model.js`): SHA-256 `otpHash`, `expiresAt` TTL index, `attempts` (max 5), `usedAt`, `deliveryFailed`.
- `OtpVerification` (`Backend/src/modules/identity/models/otpVerification.model.js`): `channel` (`email` | `mobile`), `identifier`, `purpose` (`verify` | `login` | `link`), SHA-256 `otpHash`, `expiresAt` TTL index, `attempts`, `usedAt`, `deliveryFailed`.
- `OtpRateLimit` (`Backend/src/modules/identity/models/otpRateLimit.model.js`): unique `key` (`channel:purpose:identifier`), `windowStart`, `attemptCount`, `cooldownUntil`, `inFlightUntil`, `expiresAt` TTL index.
- `RevokedToken` (`Backend/src/modules/identity/models/revokedToken.model.js`): unique `tokenHash`, `expiresAt` TTL index (MongoDB fallback when Redis is offline).

### Pending Live MongoDB Migration (`Backend/scripts/migrate-email-partial-index.js`)
- **Status:** Implemented and verified against `MongoMemoryServer` (`Backend/tests/auth/migration.test.js`); **NOT YET EXECUTED against live `codex.users`**.
- **Reason:** Live `codex.users` previously had a legacy non-partial `emailId_1` index (`unique: true`, `sparse: false`), which causes `E11000` on `{ emailId: null }` when creating more than one mobile-only user.
- **Safety:** Script defaults to dry-run, requires `--execute --operator <id> --reason <text>`, checks duplicate/null/whitespace emails before execution, never calls `syncIndexes()` or drops unrelated indexes, and includes `checkRollbackCompatibility()` (recreating the legacy non-partial index will fail if >1 mobile-only user exists).

### Standalone APITxT SMS OTP Models (`Backend/src/models/`)
- `smsOtp.model.js` (`SmsOtp`): Stores `phone`, `otpHash` (HMAC-SHA256), `status` (`pending|verified|expired|invalidated`), `resendCount`, `verifyAttempts`, `expiresAt` (TTL `expireAfterSeconds: 0`), `lastSentAt`, `verifiedAt`, `providerRequestId`, plus indexes on `{ phone: 1, status: 1 }` and `{ phone: 1, createdAt: -1 }`.
- `smsOtpSendQuota.model.js` (`SmsOtpSendQuota`): One document per `phone` (`unique: true`) tracking `minuteWindowStart`, `minuteCount`, `hourWindowStart`, `hourCount`, `cooldownUntil`, `inFlightUntil`, and TTL `expiresAt`. Separate from Academy `OtpVerification` / `OtpRateLimit`.

### Payment Order Persistence (`Backend/src/models/paymentOrder.model.js`)
- `PaymentOrder` stores `orderId` (`unique: true`), `paymentId` (`unique: true, sparse: true`), `userId`, `plan`, `amountInr`, `currency`, and `status` (`created | paid | failed | refunded`).
- Production index synchronization: `Backend/src/db/db.js` sets `autoIndex: !config.IS_PRODUCTION`; run `node Backend/scripts/sync-indexes.js` during production deployments.

## Proposed future entities/concepts
Problem, Topic, Submission, ExecutionJob, LearningProgress, StudyRoom, RoomMembership, Contest, ContestEntry, ScoreEvent/LeaderboardSnapshot, AIUsage, SystemDesignExercise, and Evaluation.

Do not create these collections wholesale before domain and query requirements are approved. Some may be embedded, derived, or implemented through existing models.

## Data rules
- Never store plaintext passwords, API keys, or access tokens.
- Validate ownership and membership on the server.
- Keep hidden tests/expected answers protected.
- Treat scores and accepted status as server-derived.
- Use idempotency/unique constraints where duplicate events could double-count.
- Add indexes based on query and sort patterns; measure before over-indexing.
- Plan schema migrations/backfills and rollback before destructive changes.
- Define deletion and retention policies for user data, code, chat, submissions, and AI records.
## Current model inventory to verify
The supplied backend tree lists models for user, team, project, message, problem, submission, contest, contest submission, participation, leaderboard, discussion, comment, playlist, and solution video. This is a filename inventory only; inspect each schema, references, indexes, uniqueness constraints, timestamps, and actual usage before migrations.

Before adding or changing a model:
- Identify the authoritative owner/tenant and resource access rules.
- Define uniqueness and indexes from query patterns.
- Decide whether records need soft deletion, retention, audit history, or idempotency.
- Plan backfill/compatibility and rollback.
- Add tests for cross-user access and invalid references.
- Keep verdicts, contest scores, and progress derivable from trusted server-side events.
