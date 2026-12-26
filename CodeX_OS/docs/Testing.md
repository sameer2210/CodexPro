# CodeX Testing Strategy

## Layers
- Unit: business rules, validation, scoring, complexity metadata; Frontend Vitest + React Testing Library (auth pages, token isolation).
- Integration: Backend Jest + Supertest against a **dedicated test database** (MongoMemoryServer for auth suites). Never production credentials or production user data.
- Real-time: room authorization, event validation, reconnect, ordering/versioning, simultaneous edits.
- E2E: Playwright (Frontend) — Team/Academy Login/Register, mocked Google Sign-In, logout, protected routes.
- Security: cross-team access, invalid/expired Google credentials, wrong audience, email collisions, duplicate Google identities, unauthorized access, scoped 401 / token isolation.
- Performance: concurrent editors, execution queue pressure, contest spikes, AI quota exhaustion.
- Accessibility: keyboard navigation, focus, labels, contrast, reduced motion.

## Authentication test map

| Layer | Tool | Location | Notes |
| --- | --- | --- | --- |
| FE unit | Vitest + RTL | `Frontend/src/**/*.test.{js,jsx}` | Login, Register, DashboardPage, `authTokens` isolation, ContestPage, Homepage, Problem, TeamInvitationsModal |
| BE integration (Team) | Jest + Supertest | `Backend/tests/auth/auth.integration.test.js` | `MongoMemoryServer`; `/api/auth/*`, RBAC, Team Google OAuth, invitations |
| BE integration (User/OTP/Google) | Jest + Supertest | `Backend/tests/auth/userAuth.integration.test.js` | `MongoMemoryServer`; mocked Resend/SMS/Google `verifyIdToken`; E11000 & concurrency |
| BE OTP hardening | Jest + Supertest | `Backend/tests/auth/otpHardening.test.js` | `OtpRateLimit` abuse cap vs cooldown, 20-request burst, 10-attempt atomic `$inc` |
| BE SMS SSRF | Jest | `Backend/tests/auth/smsSsrf.test.js` | IPv4/IPv6/mapped-IPv6 blocking, DNS pinning, redirect/oversized/JSON validation |
| BE DB migration | Jest | `Backend/tests/auth/migration.test.js` | Dry-run, `--execute`, duplicate blocking, idempotency, `checkRollbackCompatibility` |
| BE middleware | Jest | `Backend/tests/middleware/authMiddleware.test.js` | `verifyToken`, `checkTeamAccess`, `requireAdmin` |
| E2E (mocked GIS) | Playwright | `Frontend/e2e/auth.spec.js` | Intercepts API; stubs GIS (not run in offline sandbox) |
| E2E (live Google) | Playwright | `Frontend/e2e/google.live.spec.js` | **Skipped** unless `RUN_LIVE_GOOGLE_E2E=1` + real Google test account |

## Code execution test map

| Layer | Tool | Location | Notes |
| --- | --- | --- | --- |
| BE execution unit & project integration | Jest + Supertest | `Backend/tests/execution/executionService.test.js` | `resolveJudge0Config`, `languageRegistry`, `resultSerializer`, payload limits, polling timeout (no retry), mocked `/api/projects/:id/execute` |
| BE collab execution | Jest + Supertest | `Backend/tests/collab/collabRoom.test.js` | AuthZ, empty/unsupported input (`400`), unconfigured Judge0 (`503 EXECUTION_UNAVAILABLE`) |
| BE arena & contest execution | Jest + Supertest | `Backend/tests/arena/{arena,contestLifecycle,contestSecurityHardening}.test.js` | Mocked Judge0; verifies hidden test isolation and `503` handling |
| FE editor & collab UI | Vitest + RTL | `Frontend/src/components/project/CodeEditor.test.jsx`, `Frontend/src/views/Collab/CollabExperience.test.jsx` | Language selector, `executeCode`, mocked Collab execution |
| Live Judge0 & Backend API | Node / HTTP | `http://127.0.0.1:2358` & `http://127.0.0.1:8000` | Verified live across 11 languages (`63, 71, 62, 54, 50, 51, 74, 60, 73, 68, 72`), CE/RE/TLE/MLE, `stdin`, batch, and network/FS isolation; Browser Chrome DevTools MCP remains blocked when `DevToolsActivePort` is inactive |

### Google Sign-In distinction
- **Mocked verification** (Jest + Playwright GIS stub): proves server/client handling of credentials, audience errors, collisions — does **not** prove live Google login.
- **Live Google browser integration**: only when a real Google test account is used (`RUN_LIVE_GOOGLE_E2E=1`). Do not claim live Google login is verified without that.

## Commands
```bash
# Frontend unit
cd Frontend && npm run test:run

# Backend auth, security, concurrency & migration (unit + integration)
cd Backend && npm test

# Backend lint & ESM syntax check
cd Backend && npm run lint && node --check server.js && node --check src/app.js && node --check scripts/migrate-email-partial-index.js

# Frontend lint & build
cd Frontend && npm run lint && npm run build

# Playwright E2E (starts Vite; mocked Google only by default)
cd Frontend && npm run test:e2e
```

## CI
`.github/workflows/auth-ci.yml` runs Frontend Vitest + build, Backend Jest auth suite, and Playwright Chromium E2E on pull requests.

## Regression scenarios
- Users cannot read/write another team's private resources.
- Socket cannot join a room without authorization.
- Reconnect does not silently lose accepted edits.
- Duplicate submissions do not double-count score.
- Client cannot forge accepted status or leaderboard points.
- Execution timeout/output limits are enforced.
- AI provider failures return safe, understandable errors.
- Malformed input and empty states do not crash the app.
- Failed provider/database operations are not reported as success.
- Team JWT does not unlock Academy routes; Academy JWT does not unlock Team verify.
- Scoped 401 clears only the matching session keys (`codex_*` vs `academy_*`).

## Test discipline
Inspect current scripts/frameworks first. Use deterministic fixtures and isolate external services where appropriate. Keep hidden tests server-side. Run focused tests during development and relevant broader checks before completion. State which checks were not run and why. Preserve existing Vitest/Jest tests when extending coverage.
