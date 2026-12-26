# CodeX Deployment and Operations

**Status:** Checklist; actual hosting provider and production topology are not verified.

## Environments
Maintain separate development, staging, and production configuration and credentials. Never commit `.env`. Validate required environment variables at startup and fail fast when required secrets or connection strings are missing.

### Authentication & OTP Environment Requirements
- **Core:** `JWT_SECRET` (32+ chars), `MONGODB_URI`, `FRONTEND_URLS`, `GOOGLE_CLIENT_ID` (Backend) + `VITE_GOOGLE_CLIENT_ID` (Frontend).
- **Email OTP (Resend primary, SMTP fallback):** `RESEND_API_KEY`, `RESEND_FROM_EMAIL` (must be a Resend-verified sender domain).
- **Mobile OTP (optional; Resend does not support SMS):** `SMS_PROVIDER=webhook`, HTTPS `SMS_WEBHOOK_URL`, `SMS_WEBHOOK_TOKEN` (or an approved SMS provider adapter). Mobile OTP returns `503` when unconfigured.
- **OTP Policy:** `OTP_EXPIRY_MINUTES` (default 10), `OTP_MAX_ATTEMPTS` (default 5), `OTP_RESEND_COOLDOWN_SECONDS` (default 60).
- **Logging Controls:** Backend `LOG_ENABLED`, `LOG_HTTP_ENABLED`, `LOG_LEVEL`, `LOG_PRETTY` (ignored in `NODE_ENV=production`; `pino-pretty` is dev-only), and `SECURITY_LOG_ENABLED`; Frontend `VITE_ENABLE_LOGS` (defaults disabled in production builds) and `VITE_LOG_LEVEL`.
- **Judge0 Code Execution (`Backend/.env`):** `EXECUTION_PROVIDER=auto`, `JUDGE0_URL=http://127.0.0.1:2358`, `JUDGE0_AUTH_HEADER=X-Auth-Token`, `JUDGE0_AUTH_TOKEN` (must match `AUTHN_TOKEN` in `infra/judge0/judge0.conf`, gitignored via `infra/.gitignore`), optional `EXECUTION_HTTP_TIMEOUT_MS` (`15000`), `EXECUTION_POLL_TIMEOUT_MS` (`30000`), `EXECUTION_POLL_INTERVAL_MS` (`1000`), or RapidAPI `JUDGE_0_API_KEY` + `JUDGE_0_HOST_API`.

### Local Judge0 Stack (`infra/judge0/`)
- **Build & Configure:** Clone `Mountok/judge0@a1caf55d9432d4c98aa80be4406bfc66f8059dac` with `core.autocrlf=false`, build `judge0:cgroups-v2-experimental` from `contrib/cgroups-v2/Dockerfile` (base `judge0/judge0@sha256:6b5d6a66aa19a8e878a52ea3c6a560afc1086734d96e2885b561fd5c6018f082`), copy `infra/judge0/judge0.conf.example` to `infra/judge0/judge0.conf` with strong random secrets, and sync `AUTHN_TOKEN` to `Backend/.env` `JUDGE0_AUTH_TOKEN`.
- **Start / Health / Safe Shutdown:**
  - Start: `docker compose -f infra/judge0/compose.yaml up -d`
  - Health: `docker compose -f infra/judge0/compose.yaml ps` (`db`, `redis`, `server` healthy; `workers` up with `COUNT=1`, Redis `noeviction` + AOF)
  - Logs / Troubleshoot: `docker compose -f infra/judge0/compose.yaml logs --tail 50 server workers` (`401` on `/languages` without `X-Auth-Token` is expected; `503 EXECUTION_UNAVAILABLE` usually indicates missing/mismatched `JUDGE0_AUTH_TOKEN` or stale Backend env)
  - Shutdown (preserves volumes): `docker compose -f infra/judge0/compose.yaml down` (do **not** run `down -v`)

## Pre-Deployment Verification Boundaries (Current Status)
- **Automated Tests (Verified with Mocks):** Backend Jest (`10` suites, `106` tests), Frontend Vitest (`13` files, `55` tests), ESLint, and Vite production build pass using `MongoMemoryServer` and mocked Resend/SMS/Google transports.
- **Pending Live Infrastructure Verification (Not Yet Production-Verified):**
  1. **Live MongoDB Migration:** `Backend/scripts/migrate-email-partial-index.js` has not been executed against live `codex.users`; run `mongodump` backup, dry-run, and `--execute --operator <id> --reason <text>` before allowing multiple mobile-only users.
  2. **Live Resend Email Delivery:** Not yet verified end-to-end in a networked environment against a verified sender domain.
  3. **Live SMS Provider:** No production SMS gateway is configured (`SMS_WEBHOOK_URL` unset); do not enable Mobile OTP in production until configured and verified.

## Before deployment
- Review Git diff and ensure no unrelated changes or secrets.
- Run relevant tests, lint, type checks, and production build.
- Verify database migrations/backfills and rollback plan.
- Verify CORS allowlist, HTTPS, JWT secrets, cookie/token strategy, rate limits, and proxy configuration.
- Verify execution sandbox resource/network limits and worker isolation.
- Verify Socket.IO authentication, room authorization, adapter, and reconnect behavior.
- Verify AI quotas, timeouts, and provider failure behavior.
- Verify logs redact credentials and sensitive user content.

## Operations
- Provide health/readiness checks that do not expose secrets.
- Monitor API errors/latency, database health, socket connections, execution queue depth/failures, AI usage/cost, and abuse signals.
- Keep backups and test restoration.
- Document credential rotation, rollback, incident response, and disabling execution/AI in an incident.
- Use graceful shutdown for HTTP/socket servers and execution workers.

## Scale decisions
Do not add Redis, microservices, or orchestration solely for fashion. Add shared state, queues, adapters, or separate workers when measured load and reliability requirements justify them.
