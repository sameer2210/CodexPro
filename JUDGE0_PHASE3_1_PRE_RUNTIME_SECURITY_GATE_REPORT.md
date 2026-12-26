# Judge0 Phase 3.1 — Independent Pre-Runtime Security Gate Report

**Audited Artifacts:**
- `infra/judge0/compose.yaml`
- `infra/judge0/judge0.conf.example`
- `infra/judge0/README.md`
- `JUDGE0_PHASE3_REMEDIATION_AND_VERIFICATION_REPORT.md`
- Upstream source: `Mountok/judge0@a1caf55d9432d4c98aa80be4406bfc66f8059dac`

**Date:** 2026-12-26  
**Mode:** Independent read-only security & compatibility gate (no images pulled/built, no containers started, no files modified)

---

## Overall Final Decision: **`NOT READY`**

An independent source-level check of `infra/judge0/compose.yaml` against `Mountok/judge0@a1caf55d` uncovered **two startup-blocking configuration defects** that were missed in Phase 3:

1. **`server` Startup Crash (`cap_drop: [ALL]` + `no-new-privileges:true` vs. `sudo cron`):**
   - `contrib/cgroups-v2/Dockerfile` sets `USER judge0` and `ENTRYPOINT ["/api/cgroup2-entrypoint"]`.
   - `contrib/cgroups-v2/entrypoint` unconditionally executes **`sudo cron`** before `exec "$@"`.
   - `infra/judge0/compose.yaml` sets `cap_drop: [ALL]` and `security_opt: [no-new-privileges:true]` on `server`, which blocks `sudo` setuid elevation (`effective uid is not 0`) and will cause `server` to **exit immediately on startup**.
2. **`server` Healthcheck Failure (`401 Unauthorized` under `AUTHN_TOKEN`):**
   - `SessionsController` (`app/controllers/sessions_controller.rb`) enforces `before_action :authenticate_request` globally across all controllers (including `InfoController#system_info`).
   - `infra/judge0/compose.yaml` configures `curl -fsS http://127.0.0.1:2358/system_info` **without** `-H "$${AUTHN_HEADER}: $${AUTHN_TOKEN}"`. With `AUTHN_TOKEN` set in `judge0.conf`, `/system_info` returns HTTP `401`, `curl -fsS` fails, and `workers` (`depends_on: server: condition: service_healthy`) will **never start**.

---

## Separate Gate Decisions (Section 6)

| Gate Dimension | Decision | Rationale |
|---|---|---|
| **1. Compose Configuration Validity** | **`NOT READY`** | YAML syntax passes `docker compose config`, **but** `server` `cap_drop`/`no-new-privileges` breaks `sudo cron` and `/system_info` healthcheck lacks `AUTHN_TOKEN`. |
| **2. Standalone Runtime Testing Safety** | **`NOT READY`** (fixable) | Safe for disposable local testing **only after** fixing the two `server` Compose defects above and verifying `judge0.conf` fail-closed flags. |
| **3. Sandbox Security Suitability** | **Local Dev Only (Not Production-Safe)** | `workers` requires `privileged: true` (risks Docker Desktop Linux VM compromise on `isolate` escape), `isolate_job.rb` retains shell backticks, and `internal: true` allows `workers -> server:2358` on `judge0-internal`. |
| **4. Production Suitability** | **REJECTED FOR PRODUCTION** | Unmerged experimental PR `#606` + `privileged: true` worker + single-host Docker Desktop topology. |

---

## 1. Compose Security Review

- **Networks & Egress:** `workers`, `db`, and `redis` are on `judge0-internal` (`internal: true`), which blocks default-gateway routing to external internet, LAN, and cloud metadata IPs (`169.254.169.254`). **However**, `internal: true` does **not** provide destination-level L4 firewalling between services on `judge0-internal`: `workers` can still reach `server:2358`, `db:5432`, and `redis:6379`. Blocking `workers -> server:2358` requires host/VM `iptables`/`nftables` rules or an externalized network policy.
- **Capabilities Compatibility:**
  - `server`: **Incompatible** with `cap_drop: [ALL]` + `no-new-privileges:true` because `cgroup2-entrypoint` runs `sudo cron` as `judge0` user. (Requires either removing `no-new-privileges:true` + retaining `SETUID`/`SETGID`/`DAC_OVERRIDE`/`CHOWN`, or patching the entrypoint to not require `sudo cron` on `server`.)
  - `db` (`postgres:16.2`): Compatible (`CHOWN`, `DAC_OVERRIDE`, `FOWNER`, `SETGID`, `SETUID` retained for `gosu postgres`).
  - `redis` (`redis:7.2.4`): Compatible (`SETGID`, `SETUID` retained).

---

## 2. Worker Privilege & Sandbox Review

- `workers` runs with `privileged: true` + `cgroup: private` (`0::/` enforced by `bootstrap`) + setuid `isolate` (`4755`, UID `60000+box_id`). No Docker socket or host `/sys/fs/cgroup` is mounted.
- **Compromise Impact:** If a submission escapes `isolate` and gains control of the `workers` container, `privileged: true` enables compromise of the **Docker Desktop Linux VM** (including `db`/`redis` credentials in worker env, sibling containers, and `server` on `judge0-internal`). Direct Windows 11 host compromise remains an additional unproven attack path (requiring a further WSL2/Hyper-V escape).
- **Mitigating Architecture for Production:** Move execution workers to dedicated, ephemeral, single-tenant Linux VMs (e.g., Firecracker/Kata or isolated Linux VPS instances per worker pool) with host-level `iptables` egress blocking `workers -> API`.

---

## 3. Redis Reliability Review

- `--maxmemory-policy noeviction` + `--appendonly yes --appendfsync everysec` + `redis-data:/data` prevents silent LRU eviction of Resque queues and preserves queued jobs across normal container restarts.
- **OOM & Orphaned DB Rows:** `128mb` `maxmemory` inside `192m` `mem_limit` leaves `64 MB` for AOF rewrite/overhead. Under Redis OOM, `IsolateJob.perform_later` fails closed (raising an error instead of dropping jobs silently), **but** a `Submission` row created in PostgreSQL before enqueue can remain stuck in `In Queue` until cleaned up or timed out.

---

## 4. Resource Budget Review (8 GB Host)

- Arithmetic sum of container `mem_limit`s (`1536 + 384 + 320 + 192 = 2432 MB`) + `~600 MB` Docker Desktop VM overhead = `~3.03 GB` inside a `3.5 GB` (`3584 MB`) WSL2 cap.
- **Unmeasured Risk:** Heavy Java (`javac` + JVM) or Rust (`rustc` + LLVM) compilations can still spike inside `workers` (`1536m`) or trigger WSL2 swap/OOM. All memory figures remain **arithmetic estimates**, not measured runtime capacity.

---

## 5. Configuration & Source Compatibility (`a1caf55d`)

- All keys in `infra/judge0/judge0.conf.example` (`COUNT=1`, `MAX_QUEUE_SIZE=20`, `REDIS_HOST=redis`, `POSTGRES_HOST=db`, `ENABLE_CALLBACKS=false`, `ALLOW_ENABLE_NETWORK=false`, `ENABLE_NETWORK=false`, `ENABLE_COMPILER_OPTIONS=false`, `ENABLE_COMMAND_LINE_ARGUMENTS=false`, `ENABLE_ADDITIONAL_FILES=false`, `ALLOW_ENABLE_PER_PROCESS_AND_THREAD_TIME_LIMIT=false`, `ENABLE_PER_PROCESS_AND_THREAD_TIME_LIMIT=false`, `AUTHN_HEADER`, `AUTHN_TOKEN`) are **verified present** in `Mountok/judge0@a1caf55d`.
- **Required Fixes Before Next Gate:**
  1. Fix `server` capabilities/entrypoint compatibility (`sudo cron` in `cgroup2-entrypoint`) in `infra/judge0/compose.yaml`.
  2. Fix `server` healthcheck in `infra/judge0/compose.yaml` to pass `-H "$${AUTHN_HEADER}: $${AUTHN_TOKEN}"` to `/system_info`.
