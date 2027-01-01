# Standalone Judge0 Local Development Stack

**Purpose:** Local Docker Compose deployment and operations guide for Judge0 CE (`Mountok/judge0@a1caf55d9432d4c98aa80be4406bfc66f8059dac`, Isolate `2.2.1`) on Windows 11 + Docker Desktop (cgroup v2).
**Last Verified Date:** 2026-12-26
**Relevant Files:** `infra/judge0/compose.yaml`, `infra/judge0/judge0.conf.example`, `infra/.gitignore`

## Authoritative Documentation
- [JUDGE0_CODEX_ARCHITECTURE.md](../../JUDGE0_CODEX_ARCHITECTURE.md) — Architecture, module responsibilities, language registry, and verdict mapping
- [JUDGE0_EXECUTION_FLOW.md](../../JUDGE0_EXECUTION_FLOW.md) — Project, Collab Room, and Arena/Contest execution flows
- [JUDGE0_SECURITY_AND_CONFIGURATION.md](../../JUDGE0_SECURITY_AND_CONFIGURATION.md) — Security boundaries, environment variables, and runbook
- [JUDGE0_TESTING_AND_TROUBLESHOOTING.md](../../JUDGE0_TESTING_AND_TROUBLESHOOTING.md) — Test matrix, live verification evidence, and troubleshooting

## Quick Start & Operations
1. **Build Image:** Clone `Mountok/judge0` at `a1caf55d9432d4c98aa80be4406bfc66f8059dac` with `core.autocrlf=false` and build `docker build -f contrib/cgroups-v2/Dockerfile -t judge0:cgroups-v2-experimental .` (base digest `judge0/judge0@sha256:6b5d6a66aa19a8e878a52ea3c6a560afc1086734d96e2885b561fd5c6018f082`).
2. **Configure Secrets:** Copy `judge0.conf.example` to `judge0.conf` (gitignored by `infra/.gitignore`) and set strong secrets. Sync `AUTHN_TOKEN` into `Backend/.env` as `JUDGE0_AUTH_TOKEN`.
3. **Start:** `docker compose -f infra/judge0/compose.yaml up -d`
4. **Healthcheck:** `docker compose -f infra/judge0/compose.yaml ps`
5. **Safe Shutdown (Preserves DB & Redis):** `docker compose -f infra/judge0/compose.yaml down` *(do **not** run `down -v` unless wiping data)*.

## Known Limitations & Render Compatibility
- **Render Incompatibility (`FAIL`):** Judge0 (`infra/judge0/compose.yaml`) **cannot** run on Render. Render does not support `privileged: true`, `cgroup: private`, `Isolate 2.2.1` Linux namespaces, or multi-container Docker Compose stacks.
- **Production Hosting:** Deploy Frontend & Backend to Render via root [render.yaml](../../render.yaml), and host Judge0 on a **dedicated Linux VM/VPS** (with HTTPS + `X-Auth-Token`) or use **RapidAPI Judge0** (`EXECUTION_PROVIDER=rapidapi`). In `NODE_ENV=production`, Backend rejects non-loopback plaintext `http://` `JUDGE0_URL` values.
- **Local Dev Only:** `workers` requires `privileged: true` (`cgroup: private`, `COUNT=1`) and is **not** production-safe.
- **Verified:** All 4 containers healthy (`db`, `redis`, `server`, `workers`) and 11 languages compiled/executed live on `http://127.0.0.1:2358`.
