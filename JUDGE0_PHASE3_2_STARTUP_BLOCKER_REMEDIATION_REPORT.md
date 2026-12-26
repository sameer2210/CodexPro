# Judge0 Phase 3.2 — Startup Blocker Remediation Report

**Target Candidate:** `Mountok/judge0` @ `a1caf55d9432d4c98aa80be4406bfc66f8059dac` (PR `#606`)  
**Date:** 2026-12-26  
**Mode:** Remediation & offline validation only (no images pulled/built, no containers started, no CodeX source or `.env` modified)

---

## Final Decision: **`READY FOR CONTROLLED RUNTIME TESTING`**

*(Static checks confirm both startup blockers are resolved without weakening security. This is readiness for standalone Gate 1 & Gate 2 testing, **not** deployment authorization.)*

---

## Separate Gate Decisions

| Dimension | Decision | Notes |
|---|---|---|
| **Compose Configuration Validity** | **READY** | `docker compose config --quiet` exits `0` with valid YAML, `entrypoint`, `healthcheck`, `cap_drop`, and `no-new-privileges`. |
| **Server Startup Compatibility** | **READY (Source-Verified)** | `entrypoint: ["/api/scripts/server"]` bypasses `sudo cron` in `cgroup2-entrypoint` while preserving `USER judge0`, `cap_drop: [ALL]`, and `no-new-privileges:true`. |
| **Authenticated Healthcheck Compatibility** | **READY (Config-Verified)** | Healthcheck asserts `AUTHN_HEADER` and `AUTHN_TOKEN` are non-empty and passes `-H "$AUTHN_HEADER: $AUTHN_TOKEN"` to `/system_info`. |
| **Standalone Runtime Testing Readiness** | **`READY FOR CONTROLLED RUNTIME TESTING`** | Ready for your explicit approval to build & run standalone Gate 1 / Gate 2 tests. |
| **Sandbox Security Suitability** | **Local Dev Only (Not Production-Safe)** | `workers` still requires `privileged: true` + `cgroup: private`; `isolate_job.rb` retains internal backticks. |
| **Production Suitability** | **REJECTED FOR PRODUCTION** | Unmerged PR `#606` + `privileged: true` worker + single-host Docker Desktop topology. |

---

## 1. Original Defects & Verified Root Causes

1. **Defect 1 — `server` `sudo cron` vs. `cap_drop: [ALL]` + `no-new-privileges:true`:**
   - **Root Cause:** Upstream `contrib/cgroups-v2/Dockerfile` sets `USER judge0` and `ENTRYPOINT ["/api/cgroup2-entrypoint"]`, which runs `set -euo pipefail` and `sudo cron`. With `cap_drop: [ALL]` and `no-new-privileges:true`, `sudo` cannot elevate privileges and aborts `cgroup2-entrypoint`.
   - **Cron Investigation:** Upstream `Dockerfile` installs `/etc/cron.d/*` (log/maintenance cron). Standalone `server` does not require `cron` to serve HTTP/Rails; `workers` still runs `cgroup2-entrypoint` (`sudo cron` + `bootstrap-cgroup2`).
   - **Fix (`infra/judge0/compose.yaml`):** Added `entrypoint: ["/api/scripts/server"]` on `server` only. `server` runs directly as non-root `judge0` with `cap_drop: [ALL]` and `no-new-privileges:true` intact. *(Note: `scripts/server` line 7 runs `export | sudo tee /api/environment >/dev/null` without `set -e`, which will log a harmless `sudo` warning and proceed to `rails db:create db:migrate db:seed` and `rails s -b 0.0.0.0`.)*
2. **Defect 2 — Authenticated `/system_info` Healthcheck:**
   - **Root Cause:** `SessionsController` (`app/controllers/sessions_controller.rb`) enforces `before_action :authenticate_request` across all endpoints including `/system_info`. Unauthenticated `curl` returns `401`, blocking `workers` (`depends_on: server: condition: service_healthy`).
   - **Fix (`infra/judge0/compose.yaml`):** Updated `server.healthcheck.test` to:
     `test -n "$$AUTHN_HEADER" && test -n "$$AUTHN_TOKEN" && curl -fsS -H "$$AUTHN_HEADER: $$AUTHN_TOKEN" http://127.0.0.1:2358/system_info >/dev/null || exit 1`
   - **Fail-Closed & Token Safety:** Fails closed if `AUTHN_HEADER` or `AUTHN_TOKEN` is missing; never logs the token; `workers` starts only after `server` passes this authenticated check.

---

## 2. Files Modified

- [infra/judge0/compose.yaml](file:///c:/Users/Sam/Desktop/codexpro/infra/judge0/compose.yaml): Added `entrypoint: ["/api/scripts/server"]` and authenticated `/system_info` healthcheck on `server`.
- [infra/judge0/README.md](file:///c:/Users/Sam/Desktop/codexpro/infra/judge0/README.md): Documented `server` entrypoint override and `AUTHN_HEADER`/`AUTHN_TOKEN` healthcheck requirement.
- `JUDGE0_PHASE3_2_STARTUP_BLOCKER_REMEDIATION_REPORT.md`: Created this report.

---

## 3. Regression & Security Verification

- `server` remains **unprivileged** (`cap_drop: [ALL]`, `no-new-privileges:true`, `USER judge0`).
- `workers` remains the **only** `privileged: true` service (with `cgroup: private`).
- No Docker socket mount, no host `/sys/fs/cgroup` mount, `judge0-internal` (`internal: true`) + `judge0-edge` preserved, Redis `noeviction` + AOF preserved, `data` and `redis-data` volumes preserved, all `mem_limit`/`cpus`/`pids_limit` and `judge0.conf.example` fail-closed flags unchanged.

| Check | Result | Classification |
|---|---|---|
| Upstream `scripts/server` & `docker-entrypoint.sh` & `sessions_controller.rb` | Verified `sudo cron` and `authenticate_request` behavior | **1. Source verified** |
| `docker compose -f .../compose.yaml config --quiet` | Exited `0`; rendered `entrypoint`, `cap_drop`, `no-new-privileges`, and `$$AUTHN_HEADER`/`$$AUTHN_TOKEN` | **2. Configuration verified** |
| Actual `server` startup & `200` healthcheck response | Cannot run without pulling/building images and starting containers | **5. Not verified / blocked** (awaiting deployment approval) |
