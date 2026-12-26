# Judge0 Phase 2 — Source-Level Compatibility & Security Audit

**Date:** 2026-12-26  
**Target Host:** Windows 11 (8 GB RAM) + WSL2 (`2.6.1.0`, kernel `6.6.87.2-microsoft-standard-WSL2`) + Docker Desktop (`4.93.0`, Engine `29.8.1`, cgroup v2, `cgroupfs`, no `systemd`)  
**Mode:** Read-only source-level audit (no images pulled/built, no containers started, no files modified)

---

## 1. Executive Decision

**Decision:** **`APPROVED FOR CONTROLLED LOCAL DEPLOYMENT`**

**Scope & Conditions:**
- Approved **only** for controlled, disposable local development/testing on this Windows 11 + Docker Desktop host using **Judge0 PR #606** (`Mountok/judge0` @ `a1caf55d9432d4c98aa80be4406bfc66f8059dac`), **not** for production.
- Must run with `CONCURRENCY=1`, Compose memory limits within the `3.5 GB` WSL2 budget, and must pass Gate 1 + Gate 2 runtime smoke tests before any CodeX integration.
- **PR #608** (`salman700-exam/judge0-fixedcgroupv2` @ `f4ecae34b021d019c84c5f28b47aef78cbb94981`) and **`mrkushalsm/judge0`** are **not** recommended over PR #606 (PR #608 silently continues without cgroups if `subtree_control` fails; `mrkushalsm/judge0` `:latest` lacks audited source provenance and commonly uses `/sys/fs/cgroup:/sys/fs/cgroup:rw` + `privileged: true` on `server`).

---

## 2. Exact Inspected Commits and URLs

| Artifact | Details |
|---|---|
| **Primary Candidate (PR #606)** | `https://github.com/judge0/judge0/pull/606` (`state: open`, `merged: false`) |
| **PR #606 Source Repo & Commit** | `Mountok/judge0` branch `feat/cgroups-v2-experimental`, commit **`a1caf55d9432d4c98aa80be4406bfc66f8059dac`** |
| **Base Judge0 Image (PR #606)** | `judge0/judge0@sha256:6b5d6a66aa19a8e878a52ea3c6a560afc1086734d96e2885b561fd5c6018f082` |
| **Isolate Source (PR #606)** | `https://github.com/ioi/isolate.git` commit **`9c84554464d2aa9161a424e70af67f4210a12c45`** (Isolate 2.x / 2.2.1) |
| **Secondary Reference (PR #608)** | `https://github.com/judge0/judge0/pull/608` (`state: open`, `merged: false`, `salman700-exam/judge0-fixedcgroupv2` @ `f4ecae34b021d019c84c5f28b47aef78cbb94981`) |

---

## 3. Dockerfile and Entrypoint Findings (PR #606)

- **`contrib/cgroups-v2/Dockerfile`:**
  - Starts from pinned official digest `judge0/judge0@sha256:6b5d6a66aa19a8e878a52ea3c6a560afc1086734d96e2885b561fd5c6018f082`.
  - Clones `ioi/isolate` at commit `9c84554464d2aa9161a424e70af67f4210a12c45`, applies `contrib/cgroups-v2/old-headers.patch`, compiles with `-D_FORTIFY_SOURCE=2 -fstack-protector-strong -fPIE -pie`, and installs `/usr/local/bin/isolate` (`4755`, setuid-root).
  - Sets `ENV JUDGE0_CGROUPS_VERSION=2`, runs container as `USER judge0` (non-root), and uses `ENTRYPOINT ["/api/cgroup2-entrypoint"]`.
- **`contrib/cgroups-v2/entrypoint`:**
  - Runs `sudo /usr/local/sbin/bootstrap-cgroup2` **only** when `JUDGE0_CGROUPS_WORKER=1` (worker container), starts `cron`, and `exec "$@"` (`judge0` user).
- **`contrib/cgroups-v2/compose.yaml`:**
  - `server` binds strictly to `127.0.0.1:2358:2358` and runs **unprivileged** (`privileged` is **not** set).
  - `workers` sets `JUDGE0_CGROUPS_WORKER: '1'`, `privileged: true`, and **`cgroup: private`** (no `cgroup: host`, no `/sys/fs/cgroup` host bind mount).
  - `db` (`postgres:16.2`) and `redis` (`redis:7.2.4`) run unprivileged with internal healthchecks and no published host ports.

---

## 4. Isolate Version and cgroup v2 Implementation

1. **Private cgroup Namespace Enforcement:** `contrib/cgroups-v2/bootstrap` asserts `test -f /.dockerenv`, `test "$(cat /proc/self/cgroup)" = '0::/'` (fails immediately if not in a private cgroup namespace), and `test "$(stat -fc %T /sys/fs/cgroup)" = cgroup2fs`.
2. **Non-Systemd "No Internal Processes" Solution:**
   - Remounts `/sys/fs/cgroup` `rw` inside the container's private cgroupns.
   - Creates `/sys/fs/cgroup/service` and `/sys/fs/cgroup/sandboxes`.
   - Moves all current `cgroup.procs` PIDs into `service/cgroup.procs`.
   - Enables `+cpu +memory +pids` in `/sys/fs/cgroup/cgroup.subtree_control` and `/sys/fs/cgroup/sandboxes/cgroup.subtree_control`.
   - `contrib/cgroups-v2/isolate.conf` sets `cg_root = /sys/fs/cgroup/sandboxes`, `box_root = /var/local/lib/isolate`, `lock_root = /run/isolate/locks`, `num_boxes = 1000`.
3. **Worker Job Changes (`app/jobs/isolate_job.rb`):**
   - Uses `Open3.capture3("isolate", ...)` instead of shell backticks.
   - Uses `flock` slot locks (`/api/tmp/isolate-slot-#{candidate}.lock`) across `0..999` boxes.
   - Drops `--cg-timing` / `--no-cg-timing` (unsupported in Isolate 2.x) and enforces `isolate --cleanup` with directory-removal verification.

---

## 5. Privilege & Security Assessment

| Control | PR #606 State | Assessment |
|---|---|---|
| **Worker `privileged: true`** | Required on `workers` only | **Unavoidable** for stock Docker `isolate` (`CAP_SYS_ADMIN` for mount/PID/net namespaces & cgroup writes). Narrower capability-only profiles are not supported out-of-the-box. **Not production-safe** on a shared host, acceptable for isolated local dev. |
| **Host cgroup access** | **Blocked** (`cgroup: private` + `0::/` assertion) | Strong improvement over `cgroup: host` or `/sys/fs/cgroup:/sys/fs/cgroup:rw`. |
| **Docker socket** | **Not mounted** | No container-to-Docker-daemon escape vector. |
| **Network isolation** | Internal Compose network; `isolate` disables net by default | Submissions cannot reach LAN/internet unless `ENABLE_NETWORK` is enabled. |
| **FS / Limits / Cleanup** | `box_root` per-slot `flock`, `cpu`/`wall`/`cg-mem`/`pids`/`max_file_size`, `isolate --cleanup` | Clean lifecycle; `server`/`db`/`redis` remain unprivileged. |

---

## 6. Image Provenance

- **Repository / Tag:** Built locally from `Mountok/judge0` @ `a1caf55d9432d4c98aa80be4406bfc66f8059dac` (`contrib/cgroups-v2/Dockerfile`) into local tag `judge0:cgroups-v2-experimental`.
- **Base Digest:** `judge0/judge0@sha256:6b5d6a66aa19a8e878a52ea3c6a560afc1086734d96e2885b561fd5c6018f082` (immutable).
- **Prebuilt Image Digest:** None published upstream; local build digest is **UNKNOWN** until built in Phase 1.

---

## 7. Resource Feasibility (8 GB Physical RAM)

- **Host & WSL2:** ~4.3 GB for Windows 11 + CodeX + browser/IDE; `3.5 GB` (`3584 MB`, `swap=2048 MB`) for WSL2.
- **Compose Limits (to add to `compose.yaml`):** `server` (`384m`), `workers` (`1536m`, `CONCURRENCY=1`), `db` (`256m`), `redis` (`128m`).
- **Caveats (Unmeasured Estimates):** Java (`javac`/JVM) and Rust (`rustc`/LLVM) compilation memory is **estimated**, not measured on this machine. With ~630 MB WSL2 headroom at `CONCURRENCY=1`, swap may be touched during heavy compilations, and `CONCURRENCY >= 2` risks OOM.

---

## 8. Verified Facts vs. Assumptions

- **Verified:** PR #606 commit `a1caf55`, base digest `sha256:6b5d6a66...`, `ioi/isolate` commit `9c845544...`, `cgroup: private` + `0::/` check, `bootstrap` non-systemd leaf-cgroup logic, `isolate_job.rb` `flock` + `Open3` + `--cleanup`, `127.0.0.1:2358` binding, unprivileged `server`/`db`/`redis`.
- **Assumptions (Require Runtime Proof in Gate 1/2):** Whether Docker Desktop's `cgroupfs` VM delegates `+cpu +memory +pids` cleanly to `sandboxes/cgroup.subtree_control` under `cgroup: private`, and actual measured peak RAM for Java/Rust on this host.

---

## 9. Blockers & Unresolved Questions

1. **Unmerged Upstream PR:** PR #606 is `open` (`merged: false`), so it is a local-dev candidate only.
2. **Runtime Verification Pending:** `bootstrap-cgroup2` and `isolate --cg --init` have not yet been executed on this host's `6.6.87.2-microsoft-standard-WSL2` kernel.
3. **8 GB Swap/OOM Behavior:** Actual peak memory during Java/Rust compilation at `CONCURRENCY=1` is unmeasured.

---

## 10. Final Deployment Recommendation

Proceed **only when authorized** to **Phase 1 (Standalone Disposable Deployment of PR #606)** with:
1. Source pinned to `Mountok/judge0` @ `a1caf55d9432d4c98aa80be4406bfc66f8059dac`.
2. Added Compose `mem_limit` caps (`workers: 1536m`, `server: 384m`, `db: 256m`, `redis: 128m`) and `CONCURRENCY=1`.
3. Mandatory execution of **Gate 1** (verify `bootstrap-cgroup2`, `0::/`, `sandboxes/cgroup.subtree_control`, worker logs) and **Gate 2** (real multi-language execution + sandbox security + repeatability) before any CodeX integration.
