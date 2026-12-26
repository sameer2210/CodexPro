# CodeX — Judge0 Testing & Troubleshooting Guide

**Purpose:** Verified test commands, current test coverage inventory, runtime verification steps, and troubleshooting runbook for Judge0 + CodeX.  
**Last Verified Date:** 2026-12-26  
**Relevant Source Files:**
- `Backend/tests/execution/executionService.test.js`
- `Backend/tests/collab/collabRoom.test.js`
- `Backend/tests/arena/{arena,contestLifecycle,contestSecurityHardening}.test.js`
- `Backend/tests/projects/project.integration.test.js`
- `Frontend/src/components/project/CodeEditor.test.jsx`
- `Frontend/src/views/Collab/CollabExperience.test.jsx`

---

## 1. Verified Test Commands & Coverage

| Layer | Command | Latest Verified Result | Classification |
|---|---|---|---|
| **Backend ESLint** | `cd Backend && npm run lint` | `0` errors | Automated static check |
| **Backend Execution & Collab Jest** | `cd Backend && npm test -- tests/execution/executionService.test.js tests/collab/collabRoom.test.js` | `2/2` suites, `14/14` tests passed | Unit + Mocked Integration |
| **Backend Full Jest Suite** | `cd Backend && npm test` | `19/19` suites, `156/156` tests passed *(run before final `logger.error`/`proxy: false` edit)* | Unit + Mocked Integration |
| **Frontend ESLint & Build** | `cd Frontend && npm run lint && npm run build` | `0` errors (`91` pre-existing warnings), built in `19.91s` | Static + Build |
| **Frontend Execution Vitest** | `cd Frontend && npx vitest run src/components/project/CodeEditor.test.jsx src/views/Collab/CollabExperience.test.jsx` | `2/2` files, `6/6` tests passed | Unit / Component |
| **Frontend Full Vitest Baseline** | `cd Frontend && npm test` | `27/28` files (`105/106` tests; 1 pre-existing unrelated failure in `ArenaDashboard.test.jsx`) | Unit / Component |
| **Live Judge0 11-Language & Security Matrix** | Direct API + `executionService` + `POST /api/collab/rooms/:roomId/execute` + `POST /api/projects/:id/execute` | All 11 languages, `CE`, `RE`, `TLE`, `MLE`, `stdin`, `batch`, net/FS isolation passed | Live Judge0 & Backend API |
| **Browser UI E2E** | Chrome DevTools MCP (`http://localhost:5173`) | **BLOCKED** (`DevToolsActivePort` not active on Chrome) | Not yet verified in browser |

---

## 2. Troubleshooting Runbook

| Symptom | Likely Cause | Diagnosis & Fix |
|---|---|---|
| `503 EXECUTION_UNAVAILABLE` from CodeX | `JUDGE0_AUTH_TOKEN` missing/mismatched in `Backend/.env`, Backend not restarted after `.env` edit, or Judge0 containers stopped | Verify `JUDGE0_URL` and `JUDGE0_AUTH_TOKEN` in `Backend/.env` match `infra/judge0/judge0.conf` `AUTHN_TOKEN`; restart Backend; check `docker compose -f infra/judge0/compose.yaml ps`. |
| `401 Unauthorized` on `curl http://127.0.0.1:2358/languages` | Expected when `AUTHN_TOKEN` is enabled and no `X-Auth-Token` header is sent | Pass `-H "X-Auth-Token: <token>"`. Never disable Judge0 auth. |
| `400 Direct IP access is not allowed` | Sandbox/system `HTTP_PROXY` intercepting `127.0.0.1:2358` | `judge0.provider.js` sets `proxy: false` for loopback `self_hosted` URLs. |
| `400 some attributes ... cannot be converted to UTF-8` | Judge0 called with `base64_encoded=false` when compiler emits UTF-8 smart quotes | `judge0.provider.js` uses `base64_encoded=true` in `self_hosted` mode. |
| `redis-1` restarting with `appendonlydir: Permission denied` | Missing `CHOWN`/`DAC_OVERRIDE`/`FOWNER` capabilities on `redis` | Already fixed in `infra/judge0/compose.yaml`. |
| `git apply old-headers.patch` fails on Windows build | Git `core.autocrlf=true` converted patch/scripts to CRLF | Clone `Mountok/judge0` with `core.autocrlf=false` before `docker build`. |
| `504 EXECUTION_TIMEOUT` | Polling exceeded `EXECUTION_POLL_TIMEOUT_MS` (30s) or worker overloaded | Check `docker compose logs workers` and `GET /workers` queue depth (`COUNT=1`, `MAX_QUEUE_SIZE=20`). |

---

## 3. Known Gaps
- Browser UI E2E via Chrome DevTools MCP remains **BLOCKED** until Chrome is launched with remote debugging enabled (`DevToolsActivePort`).
- Full `Backend && npm test` (`19` suites) was run prior to the final `logger.error`/`proxy: false` polish; `executionService.test.js` + `collabRoom.test.js` (`14/14`) ran and passed after the final edit.
