# Judge0 Phase 3.3 — Server Entrypoint Regression Audit Report

**Audited Source:** `Mountok/judge0` @ `a1caf55d9432d4c98aa80be4406bfc66f8059dac`  
**Audited Local Config:** `infra/judge0/compose.yaml`, `infra/judge0/judge0.conf.example`  
**Date:** 2026-12-26  
**Mode:** Read-only source-level regression audit (no images pulled/built, no containers started, no files modified)

---

## Final Decision: **`READY FOR CONTROLLED RUNTIME TESTING`**

*(Source inspection confirms that bypassing `cgroup2-entrypoint` on `server` and the expected `sudo tee /api/environment` failure under `cap_drop: [ALL]` + `no-new-privileges:true` are genuinely harmless to `server`, `workers`, and environment propagation. No further Compose or source changes are required before controlled runtime testing.)*

---

## 1. Source Investigation: `/api/environment` & `scripts/server`

### Exact Upstream Sources Inspected (`Mountok/judge0@a1caf55d`)
- `scripts/server`:
  ```bash
  #!/bin/bash
  source ./scripts/load-config
  export | sudo tee /api/environment >/dev/null
  for i in $(seq 1 $RESTART_MAX_TRIES); do
      [[ -f tmp/pids/server.pid ]] && rm -f tmp/pids/server.pid
      rails db:create db:migrate db:seed
      rails s -b 0.0.0.0
      [[ $? -eq 0 ]] && break
      sleep 2s
  done
  ```
- `cron/clear_cache`: `0 0 * * * bash -c "source /api/environment && cd /api && rake judge0:clear_cache &> ./log/clear_cache.log"`
- `cron/telemetry`: `0 */12 * * * bash -c "source /api/environment && cd /api && ./bin/telemetry &> ./log/telemetry.log"`
- `scripts/load-config`: Sources `/api/judge0.conf` (or `./judge0.conf`) with `set -o allexport` and exports `RAILS_ENV`, `AUTHN_HEADER`, `COUNT`, `REDIS_HOST`, `POSTGRES_HOST`, etc.

### Verified Answers
1. **What `/api/environment` contains:** A snapshot of exported shell environment variables (`export`) written for `cron` jobs (which start in a clean non-login shell without container env vars).
2. **Which processes read `/api/environment`:** **Only** `cron/clear_cache` and `cron/telemetry`. Neither `scripts/server`, `scripts/workers`, Puma/Rails, nor Resque reads `/api/environment`.
3. **Do `workers` or other containers depend on it?** **No.** Containers have isolated filesystems; `workers` runs its own `cgroup2-entrypoint` (`sudo cron` + `scripts/workers`) and writes its own `/api/environment`.
4. **Does `sudo tee /api/environment` fail under `cap_drop: [ALL]` + `no-new-privileges:true`?** **Yes**, `sudo` will fail (`effective uid is not 0`) and print an error to stderr.
5. **Is that failure genuinely harmless?** **Yes.** `scripts/server` uses `#!/bin/bash` **without `set -e`**, so bash ignores the non-zero exit from `sudo tee` and proceeds directly to `rails db:create db:migrate db:seed` and `rails s -b 0.0.0.0`. All environment variables are already exported in-process by `source ./scripts/load-config`.

---

## 2. Entrypoint Compatibility Comparison

| Aspect | Original `cgroup2-entrypoint` | Compose `server` Override (`entrypoint: ["/api/scripts/server"]`) | `workers` (`cgroup2-entrypoint`) |
|---|---|---|---|
| **User** | `judge0` | `judge0` (non-root) | `judge0` + `privileged: true` |
| **`bootstrap-cgroup2`** | Skipped when `JUDGE0_CGROUPS_WORKER != 1` | Skipped (not a worker) | **Executed** (`JUDGE0_CGROUPS_WORKER=1`) |
| **`sudo cron`** | Executed | **Skipped** (not needed on `server`; `telemetry` disabled) | **Executed** (runs `clear_cache` in worker) |
| **`scripts/load-config`** | Executed by `scripts/server` | **Executed** by `scripts/server` | **Executed** by `scripts/workers` |
| **Rails / Resque** | `rails db:...` + `rails s -b 0.0.0.0` | **Executed** identically | `resque:scheduler` + `resque:workers` |
| **Security Posture** | Requires `sudo` | **`cap_drop: [ALL]` + `no-new-privileges:true` preserved** | `privileged: true` + `cgroup: private` |

---

## 3. Regression & Security Verification

- **No Compose or source changes needed:** `infra/judge0/compose.yaml` and `infra/judge0/judge0.conf.example` remain valid and minimal.
- **Regression Risks:**
  - `server` will log a single `sudo: effective uid is not 0` warning on startup (harmless; does not abort `scripts/server`).
  - `clear_cache` cron will not run inside `server` (runs in `workers` instead; `telemetry` is disabled via `JUDGE0_TELEMETRY_ENABLE=false`).
- **Checks Verified:**
  - **Source verified:** `scripts/server`, `scripts/workers`, `scripts/load-config`, `cron/clear_cache`, `cron/telemetry`, `contrib/cgroups-v2/entrypoint` inspected at `Mountok/judge0@a1caf55d`.
  - **Configuration verified:** `server` startup command, `workers` startup command, `judge0.conf` propagation, authenticated `/system_info` healthcheck, Redis/Postgres connectivity (`REDIS_HOST=redis`, `POSTGRES_HOST=db`), and `cap_drop: [ALL]` / `no-new-privileges:true` confirmed.
  - **Runtime tested:** None (awaiting explicit approval).
