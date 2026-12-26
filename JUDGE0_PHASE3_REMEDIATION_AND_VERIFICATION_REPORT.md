# Judge0 Phase 3 — Critical Issues Remediation & Verification Report

**Target Candidate:** `Mountok/judge0` @ `a1caf55d9432d4c98aa80be4406bfc66f8059dac` (PR `#606`)  
**Date:** 2026-12-26  
**Mode:** Configuration remediation & offline validation only (no images pulled/built, no containers created/started, no CodeX source or `.env` modified)

---

## Final Decision: **`READY FOR CONTROLLED RUNTIME TESTING`**

*(This decision confirms that all remediable configuration, queue durability, network-isolation, and fail-closed security issues are fixed and validated offline. It is **not** deployment authorization; actual runtime Gate 1 & Gate 2 testing requires your separate explicit approval.)*

---

## 1. Remediated Issues & Root Causes

### A. Redis Queue Reliability (`allkeys-lru` Silent Job Loss)
- **Original Issue:** Phase 2.2 proposed `--maxmemory 96mb --maxmemory-policy allkeys-lru` without persistence. Under memory pressure, `allkeys-lru` can silently evict active Resque job queues or worker keys.
- **Verified Root Cause:** Resque stores pending jobs, queues, and worker heartbeats in Redis; LRU eviction silently drops queued jobs instead of failing closed.
- **Exact Fix (`infra/judge0/compose.yaml`):**
  - Switched Redis to **`--maxmemory-policy noeviction`** (fail-closed: Redis returns `OOM` error on enqueue instead of discarding jobs).
  - Enabled AOF persistence (`--appendonly yes --appendfsync everysec`) with named volume `redis-data:/data`.
  - Increased Redis `mem_limit: 192m` and `--maxmemory 128mb` to provide headroom for AOF rewrites.
- **Remaining Limitation:** If Redis rejects an enqueue with `OOM`, Rails `IsolateJob.perform_later` raises an error after the PostgreSQL `Submission` record is created, which can leave an `In Queue` DB row requiring client timeout or cleanup.

### B. Network Isolation & Destination Access
- **Original Issue:** Upstream `contrib/cgroups-v2/compose.yaml` used the default bridge network (outbound egress allowed), and `internal: true` alone does not enforce L4 destination-level firewalling between containers sharing the internal network.
- **Exact Fix (`infra/judge0/compose.yaml`):**
  - Placed `workers`, `db`, and `redis` exclusively on `judge0-internal` (`internal: true`, no default gateway/LAN/internet/metadata route).
  - Attached `server` to `judge0-internal` (to reach `db:5432` and `redis:6379`) and `judge0-edge` (solely to bind `127.0.0.1:2358:2358`).
- **Remaining Architectural Limitation:** `internal: true` blocks external/LAN/metadata egress, **but** Compose networking cannot block `workers` from reaching `server:2358` on `judge0-internal`. True L4 destination-level filtering requires host/VM `iptables`/`nftables` rules.

### C. Resource Limits & 8 GB Budget
- **Original Issue:** Upstream `contrib/cgroups-v2/compose.yaml` had no `mem_limit`, `cpus`, or `pids_limit` values.
- **Exact Fix (`infra/judge0/compose.yaml` & `infra/judge0/judge0.conf.example`):**
  - `workers`: `mem_limit: 1536m`, `cpus: 2.0`, `pids_limit: 256`, `stop_grace_period: 30s`, `COUNT=1`, `MAX_QUEUE_SIZE=20`.
  - `server`: `mem_limit: 384m`, `cpus: 1.0`, `pids_limit: 128`, `RAILS_SERVER_PROCESSES=1`, `RAILS_MAX_THREADS=4`.
  - `db`: `mem_limit: 320m`, `cpus: 1.0`, `pids_limit: 128`, `shared_buffers=64MB`, `max_connections=30`.
  - `redis`: `mem_limit: 192m`, `cpus: 0.5`, `pids_limit: 64`.
  - **Total Container Limits:** `2432 MB` (~2.38 GB) + ~600 MB Docker Desktop VM overhead = ~2.98 GB inside a `3.5 GB` (`3584 MB`) WSL2 cap. *Arithmetic budget only; Java/Rust peak memory remains unmeasured until runtime testing.*

### D. Worker Security & Upstream Shell-Backtick Mitigation
- **Original Issue:** `ALLOW_ENABLE_NETWORK` and `ENABLE_CALLBACKS` default to `true` in `app/helpers/config.rb`, exposing `--share-net` and `call_callback` SSRF; `isolate_job.rb` retains shell-backtick calls for `compiler_options`, `command_line_arguments`, and `extract_archive`.
- **Exact Fix (`infra/judge0/judge0.conf.example` & `infra/judge0/compose.yaml`):**
  - Fail-closed flags verified against `judge0.conf` @ `a1caf55d`: `ENABLE_CALLBACKS=false`, `ALLOW_ENABLE_NETWORK=false`, `ENABLE_NETWORK=false`, **`ENABLE_COMPILER_OPTIONS=false`**, **`ENABLE_COMMAND_LINE_ARGUMENTS=false`**, **`ENABLE_ADDITIONAL_FILES=false`**, `ALLOW_ENABLE_PER_PROCESS_AND_THREAD_TIME_LIMIT=false`, `ENABLE_PER_PROCESS_AND_THREAD_TIME_LIMIT=false`, `AUTHN_HEADER=X-Auth-Token`.
  - Dropped all capabilities (`cap_drop: [ALL]`) + `no-new-privileges:true` on `server`, `db`, and `redis`; kept `privileged: true` + `cgroup: private` **only** on `workers`; no Docker socket mount; no host `/sys/fs/cgroup` bind mount.
- **Unresolved Upstream Blocker:** `workers` still requires `privileged: true` and `isolate_job.rb` still uses backticks internally (`initialize_file`, `compile`, `run`, `cleanup`) — cannot be fixed without modifying Judge0's Ruby source.

### E. Configuration & Volume Safety
- Verified every key in `infra/judge0/judge0.conf.example` against `Mountok/judge0` @ `a1caf55d` (`judge0.conf`, `scripts/load-config`, `app/helpers/config.rb`, `app/controllers/submissions_controller.rb`).
- `REDIS_HOST=redis` and `POSTGRES_HOST=db` explicitly set (overriding `localhost` defaults in `scripts/load-config`).
- Documented in `infra/judge0/README.md` that `data` and `redis-data` volumes must be preserved during normal restarts (`docker compose down` without `-v`).

---

## 2. Files Created & Modified

| File | Purpose |
|---|---|
| `infra/judge0/compose.yaml` | Hardened standalone Compose stack (networks, limits, `noeviction`, healthchecks, `cgroup: private`) |
| `infra/judge0/judge0.conf.example` | Source-verified fail-closed configuration template (`COUNT=1`, `MAX_QUEUE_SIZE=20`, callbacks/network/compiler-options disabled) |
| `infra/judge0/README.md` | Standalone usage & volume-preservation notes |
| `JUDGE0_PHASE3_REMEDIATION_AND_VERIFICATION_REPORT.md` | This Phase 3 remediation & verification report |

*(Zero CodeX source files, `.env` files, or prior audit reports were modified.)*

---

## 3. Verification Results & Classification

| Check | Result | Classification |
|---|---|---|
| `judge0.conf` keys (`COUNT`, `MAX_QUEUE_SIZE`, `REDIS_HOST`, `POSTGRES_HOST`, `ENABLE_*`) | All keys matched against `Mountok/judge0@a1caf55d` | **1. Source verified** |
| `infra/judge0/compose.yaml` + `judge0.conf.example` syntax & interpolation | `docker compose -f .../compose.yaml config --quiet` exited `0` | **2. Configuration verified** |
| Existing CodeX backend/frontend tests | Not re-run (no CodeX code touched) | **5. Not verified / blocked** (out of scope) |
| Redis `noeviction` OOM behavior, `isolate` cgroup v2 bootstrap, 10-language execution, egress block, 8 GB memory pressure | Cannot run without pulling/building images and starting containers | **5. Not verified / blocked** (awaiting deployment approval) |

---

## 4. Remaining Security Risks & Next Phase

- **Remaining Risks:** `privileged: true` on `workers` (Docker Desktop Linux VM compromise risk if `isolate` is escaped; Windows host compromise is an unproven further path); unmeasured Java/Rust peak RAM on 8 GB host; upstream `isolate_job.rb` shell backticks (mitigated by disabling `ENABLE_COMPILER_OPTIONS`, `ENABLE_COMMAND_LINE_ARGUMENTS`, `ENABLE_ADDITIONAL_FILES`).
- **Next Recommended Phase:** **Controlled Standalone Runtime Testing (Gate 1 & Gate 2)** — upon your explicit approval, build `Mountok/judge0@a1caf55d` locally, copy `judge0.conf.example` to `judge0.conf` with generated secrets, start `infra/judge0/compose.yaml` standalone, and execute Gate 1 + Gate 2 verification.
