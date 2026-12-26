# Judge0 Phase 2.1 — Audit Corrections & Deployment Readiness

**Audited Source:** `Mountok/judge0` @ `a1caf55d9432d4c98aa80be4406bfc66f8059dac` (PR `#606`)  
**Date:** 2026-12-26  
**Mode:** Read-only source verification & readiness gate (no images pulled/built, no containers started, no config modified)

---

## Decision: **`READY FOR EXPLICIT DEPLOYMENT APPROVAL`**

*(Local development & testing only on Windows 11 + Docker Desktop. **Never production-safe.** Deployment remains paused pending your explicit approval.)*

---

## 1. Corrected Source Findings (`app/jobs/isolate_job.rb`)

### Open3 vs. Remaining Shell-Backtick Execution Paths
Contrary to a broad assumption that `IsolateJob` uses `Open3` throughout, `Open3.capture3` is used **only** for sandbox initialization and cleanup:
- **Open3 paths:**
  - `initialize_workdir` (line 87): `Open3.capture3("isolate", *cgroups.split, "-b", box_id.to_s, "--init")`
  - `cleanup` (line 330): `Open3.capture3("isolate", *cgroups.split, "-b", box_id.to_s, "--cleanup")`
- **Remaining shell-backtick (`` `...` ``) paths:**
  - `initialize_file` (line 112): `` `sudo touch #{file} && sudo chown $(whoami): #{file}` ``
  - `extract_archive` (line 140): `` `#{command}` ``
  - `compile` (line 201): `` `#{command}` `` (sanitizes `compiler_options` with `.gsub(/[$&;<>|`]/, "")` at line 168)
  - `compile` temp cleanup (line 215): `` `sudo rm -rf #{f}` ``
  - `run` (line 283): `` `#{command}` `` (sanitizes `command_line_arguments` with `.gsub(/[$&;<>|`]/, "")` at line 252)
  - `run` script removal (line 285): `` `sudo rm #{run_script}` unless submission.is_project ``
  - `reset_metadata_file` (line 341): `` `sudo rm -rf #{metadata_file}` ``
  - `fix_permissions` (line 346): `` `sudo chown -R $(whoami): #{boxdir}` ``
- **Security Implication:** Shell backticks invoke `/bin/sh -c` as the `judge0` user (which holds passwordless `sudo` for `touch`/`chown`/`rm`). While `compiler_options` and `command_line_arguments` filter metacharacters, `Open3.capture3` with argument arrays is safer; for local dev, CodeX should **not** forward untrusted `compiler_options` or `command_line_arguments` until hardened.

---

## 2. Network Isolation & SSRF Analysis

| Layer | Verified Behavior in `a1caf55d` | Risk & Required Fix |
|---|---|---|
| **Submitted-Program Network** | `isolate` disables network by default unless `--share-net` is passed (`isolate_job.rb:261` checks `submission.enable_network`). `ENABLE_NETWORK` defaults to `false`, **but `ALLOW_ENABLE_NETWORK` defaults to `true`** (`judge0.conf`, `submission.rb`). | If `ALLOW_ENABLE_NETWORK=false` is not set, a submission payload can request `enable_network: true` and bypass sandbox network isolation. **Must set `ALLOW_ENABLE_NETWORK=false` and `ENABLE_NETWORK=false`.** |
| **API Callback (`call_callback`)** | `isolate_job.rb:349-364` executes HTTP requests from the **worker container** (outside `isolate`) to `submission.callback_url` when `Config::ENABLE_CALLBACKS` is true. `submission.rb` does not block loopback/RFC1918 SSRF targets. | Potential SSRF from worker container if callbacks are enabled. **Must set `ENABLE_CALLBACKS=false`** (CodeX uses polling, not callbacks). |
| **Worker-Container Egress** | `contrib/cgroups-v2/compose.yaml` uses the default Compose bridge network, which allows outbound internet/LAN egress via Docker Desktop NAT. | Worker container can reach external hosts unless isolated. **Use an `internal: true` Compose network** (`judge0-internal`) for `workers`, `db`, and `redis`, with `server` attached to both `judge0-internal` and an external bridge for `127.0.0.1:2358:2358`. (Worker only talks to Redis & Postgres, not `server`.) |

---

## 3. Resource Limits & Exact Concurrency Configuration

**Correction:** `contrib/cgroups-v2/compose.yaml` in commit `a1caf55d` does **not** currently define `mem_limit` values, and Judge0 configures worker concurrency via **`COUNT`** in `judge0.conf` (read by `rails resque:workers` in `scripts/workers` — **not** `CONCURRENCY`).

| Setting | Exact Configuration Required | 8 GB Host Fit |
|---|---|---|
| **Worker Memory** | `mem_limit: 1536m` on `workers` | Fits within `3584 MB` WSL2 cap |
| **Server Memory** | `mem_limit: 384m` on `server` | Fits within `3584 MB` WSL2 cap |
| **PostgreSQL Memory** | `mem_limit: 256m` on `db` | Fits within `3584 MB` WSL2 cap |
| **Redis Memory** | `mem_limit: 128m` on `redis` | Fits within `3584 MB` WSL2 cap |
| **Worker Concurrency** | **`COUNT=1`** and **`MAX_QUEUE_SIZE=20`** in `judge0.conf` | Serializes heavy `javac`/`rustc` spikes |
| **WSL2 Host Cap** | `.wslconfig`: `memory=3584MB`, `swap=2048MB` | Leaves ~4.5 GB for Windows 11 + CodeX + IDE/browser |

Total container limits (`2304 MB`) + Docker Desktop VM overhead (`~600 MB`) = `~2.9 GB`, leaving `~680 MB` headroom inside the `3.5 GB` WSL2 VM.

---

## 4. Privileged Worker Security Boundary

- **`privileged: true` (workers only):** Grants full Linux capabilities and `/dev` access inside **Docker Desktop's Linux VM** (`docker-desktop`), **not** directly on the Windows 11 host kernel.
- **`cgroup: private` + `0::/` check:** Confines the worker to its own private cgroup namespace (`bootstrap` fails if not `0::/`), preventing host/sibling cgroup access.
- **`isolate` (`4755` setuid-root):** Drops user-code execution to unprivileged UID/GID `60000+box_id`.
- **Compromise Boundary:** If untrusted code escapes `isolate` into the `workers` container, the attacker gains root inside a `privileged: true` container, which risks **compromising the Docker Desktop Linux VM** (including Postgres/Redis credentials in worker env and sibling containers in that VM). It does **not** directly compromise Windows 11 unless a separate WSL2/Hyper-V hypervisor escape occurs. **This setup is NOT production-safe.**

---

## 5. Required Pre-Deployment Configuration & Runtime Checks

### Exact Configuration Still Required (When Approved)
1. **`.wslconfig`:** `memory=3584MB`, `swap=2048MB` (if not already capped).
2. **`judge0.conf`:** `COUNT=1`, `MAX_QUEUE_SIZE=20`, `ENABLE_CALLBACKS=false`, `ALLOW_ENABLE_NETWORK=false`, `ENABLE_NETWORK=false`, `POSTGRES_PASSWORD=<strong-secret>`, `REDIS_PASSWORD=<strong-secret>`, `AUTHN_HEADER=X-Auth-Token`, `AUTHN_TOKEN=<strong-secret>`.
3. **Local `compose.yaml` override:** Add `mem_limit` (`1536m` / `384m` / `256m` / `128m`), `internal: true` network for `workers`/`db`/`redis`, and `127.0.0.1:2358:2358` on `server` only.

### Mandatory Post-Deployment Runtime Checks (Gate 1 & Gate 2)
1. Verify `docker inspect` confirms `workers` has `CgroupnsMode: private`, `mem_limit` applied, and `judge0-internal` (`Internal: true`).
2. Verify worker logs show `bootstrap-cgroup2` succeeded (`0::/`, `+cpu +memory +pids` enabled on `sandboxes`) with zero `isolate` errors.
3. Verify `GET http://127.0.0.1:2358/languages` and run real submissions (JS, TS, Python, Java, C, C++, Go, Rust, PHP, Ruby) + `stdin`/CE/RE/TLE/MLE + network-blocked test + fork-bomb/fs-isolation test + sequential/concurrent repeatability.

### Rollback & Cleanup
- `docker compose down -v` removes all containers, internal networks, and volumes; CodeX remains untouched and returns `503 EXECUTION_UNAVAILABLE`.
