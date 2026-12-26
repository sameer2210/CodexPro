# CodeX — Judge0 Security & Configuration Guide

**Purpose:** Security boundaries, credential isolation, resource/rate limits, and complete local configuration/deployment instructions for Judge0 + CodeX.  
**Last Verified Date:** 2026-12-26  
**Relevant Source Files:**
- `infra/judge0/compose.yaml`
- `infra/judge0/judge0.conf.example`
- `infra/.gitignore`
- `Backend/.env.example`
- `Backend/.gitignore`
- `Backend/src/config/config.js`
- `Backend/src/services/execution/{execution.service,judge0.provider}.js`

---

## 1. Security Boundaries (Verified)

| Boundary | Enforcement Mechanism |
|---|---|
| **Isolated Execution Engine** | All untrusted user code runs inside Judge0 (`Isolate 2.2.1` on `workers` with `cgroup: private`). CodeX **never** uses `eval`, `new Function`, `node:vm`, or unsandboxed `child_process`. |
| **Judge0 API Authentication** | `AUTHN_HEADER=X-Auth-Token` and `AUTHN_TOKEN` enforced on all Judge0 endpoints (`/system_info`, `/languages`, `/submissions/batch`). Unauthenticated requests return `401`. |
| **Backend-Only Credentials** | `JUDGE0_URL`, `JUDGE0_AUTH_TOKEN`, `JUDGE_0_API_KEY`, and `JUDGE_0_HOST_API` live strictly in `Backend/.env` and `infra/judge0/judge0.conf` (both gitignored). Never exposed to Frontend or `VITE_*`. |
| **User Auth & Object AuthZ** | Project (`/api/projects/:id/execute`: `authenticateProjectAccess`), Collab (`/api/collab/rooms/:roomId/execute`: `authenticateCollabAccess` + `assertRoomAccess`), DSA/Contest (`userMiddleware` + contest registration). |
| **Hidden Test Isolation** | `toPublicProblem` strips `hiddenTestCases`; `submitCode` and `submitContestCode` never return hidden test inputs, expected outputs, or raw hidden `stdout`. |
| **Payload & Output Bounds** | `MAX_CODE_BYTES = 64 KB`, `MAX_STDIN_BYTES = 64 KB`, `MAX_BATCH_SIZE = 25`, `MAX_OUTPUT_CHARS = 64 KB` truncation in `resultSerializer.js`. |
| **Rate Limiting & Polling** | `rateLimiter` middleware on all 5 execution routes; Judge0 `MAX_QUEUE_SIZE=20`, `COUNT=1`, `EXECUTION_POLL_TIMEOUT_MS=30000`, `EXECUTION_HTTP_TIMEOUT_MS=15000`. |
| **Sandbox Network & FS** | `ENABLE_NETWORK=false`, `ALLOW_ENABLE_NETWORK=false`, `ENABLE_CALLBACKS=false`, `ENABLE_COMPILER_OPTIONS=false`, `ENABLE_COMMAND_LINE_ARGUMENTS=false`, `ENABLE_ADDITIONAL_FILES=false`. |
| **Container Isolation** | `workers` runs `privileged: true` + `cgroup: private` on `judge0-internal` (`internal: true`, no internet/LAN route). `server`, `db`, and `redis` run with `no-new-privileges:true` and dropped capabilities. No Docker socket mounted. |
| **Error Sanitization** | `logger.error` logs only `upstreamStatus`, `errCode`, and `message`; tokens and source code are never logged or returned to clients. |

---

## 2. Environment Variables (`Backend/.env` & `Backend/src/config/config.js`)

| Variable | Default / Example | Purpose |
|---|---|---|
| `EXECUTION_PROVIDER` | `auto` | `auto` (prefers `JUDGE0_URL`, else RapidAPI), `self_hosted`, or `rapidapi` |
| `JUDGE0_URL` | `http://127.0.0.1:2358` | Self-hosted Judge0 API base URL |
| `JUDGE0_AUTH_HEADER` | `X-Auth-Token` | Header name matching `AUTHN_HEADER` in `infra/judge0/judge0.conf` |
| `JUDGE0_AUTH_TOKEN` | `<secret>` | Must match `AUTHN_TOKEN` in `infra/judge0/judge0.conf` (never commit) |
| `EXECUTION_HTTP_TIMEOUT_MS` | `15000` | Optional HTTP request timeout (ms) |
| `EXECUTION_POLL_TIMEOUT_MS` | `30000` | Optional max polling duration (ms) |
| `EXECUTION_POLL_INTERVAL_MS` | `1000` | Optional polling interval (ms) |
| `JUDGE_0_API_KEY` / `JUDGE_0_HOST_API` | *(unset)* | Optional RapidAPI fallback credentials |

---

## 3. Local Prerequisites & Deployment Runbook

- **Prerequisites:** Windows 11 + Docker Desktop (`4.93.0+`, WSL2 backend, Engine `29.8+`, Compose `v5.5+`), Node.js `v22+`, MongoDB.
- **Secret Protection (Verified):** `infra/.gitignore` ignores `judge0/judge0.conf`; `Backend/.gitignore` ignores `.env`. Never commit real credentials.
- **First-Time Setup:**
  1. Build `judge0:cgroups-v2-experimental` from `Mountok/judge0@a1caf55d9432d4c98aa80be4406bfc66f8059dac` (`contrib/cgroups-v2/Dockerfile`, with `core.autocrlf=false` so LF line endings are preserved).
  2. Copy `infra/judge0/judge0.conf.example` → `infra/judge0/judge0.conf` and populate strong random secrets for `AUTHN_TOKEN`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, and `SECRET_KEY_BASE`.
  3. Set `JUDGE0_URL=http://127.0.0.1:2358`, `JUDGE0_AUTH_HEADER=X-Auth-Token`, and `JUDGE0_AUTH_TOKEN=<same token>` in `Backend/.env`.
- **Start / Healthcheck / Restart / Shutdown:**
  - **Start Judge0:** `docker compose -f infra/judge0/compose.yaml up -d`
  - **Verify Health:** `docker compose -f infra/judge0/compose.yaml ps` (all 4 containers up; `db`, `redis`, `server` healthy)
  - **Inspect Logs:** `docker compose -f infra/judge0/compose.yaml logs --tail 50 server workers`
  - **Safe Restart:** `docker compose -f infra/judge0/compose.yaml restart server workers`
  - **Safe Shutdown (Preserves DB & Redis Data):** `docker compose -f infra/judge0/compose.yaml down` *(never run `down -v` or `volume prune` unless intentionally wiping volumes)*.

---

## 4. Known Limitations & Testing Evidence
- **Limitations:** `workers` requires `privileged: true` on Docker Desktop/WSL2 (local dev/testing only; **not** production-safe). Production deployments should use official Judge0 CE on a dedicated Linux VM/VPS with cgroup isolation.
- **Testing Evidence:** Authenticated `401` vs `200`, `NET_BLOCKED: URLError`, `HAS_AUTHN_TOKEN: False`, and `CAN_READ_CONF: False` verified live inside Isolate `2.2.1`.
