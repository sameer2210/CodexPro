# Judge0 Phase 1 — Deployment Feasibility & Security Gate Report

**Date:** 2026-12-26  
**Target:** Windows 11 (8 GB physical RAM) + WSL2 (`2.6.1.0`, kernel `6.6.87.2-microsoft-standard-WSL2`) + Docker Desktop (`4.93.0`, Engine `29.8.1`, cgroup v2, `cgroupfs`, no Ubuntu WSL2)  
**Mode:** Read-only feasibility & security gate (no images pulled/built, no containers started, no config modified)

---

## Decision: **INSUFFICIENT EVIDENCE**

**Why not `APPROVED FOR CONTROLLED LOCAL DEPLOYMENT` yet:**
1. Exact source revision, Dockerfile, entrypoint script, and bundled `isolate --version` of the experimental cgroup v2 candidate (`mrkushalsm/judge0` or unmerged PR `#606`/`#608`) have **not** been inspected at source/digest level (prohibited from pulling/cloning in this task).
2. Without inspecting that entrypoint, it is **UNKNOWN** whether the candidate cleanly handles the cgroup v2 **"No Internal Processes"** rule in Docker Desktop's non-systemd `cgroupfs` VM using `cgroupns: private`, or whether it silently relies on `cgroup: host` (which weakens cgroup namespace isolation).
3. On an **8 GB physical RAM** host, `CONCURRENCY=1` leaves only ~600 MB headroom inside a 3.5 GB WSL2 VM during Rust/Java compilation spikes, creating non-trivial OOM risk if Windows host usage is not tightly bounded.

---

## 1. Candidate Implementation Inspection (Task 1)

| Item | Official `judge0/judge0:1.13.1` | Experimental Candidates (PR `#606`/`#608` / `mrkushalsm/judge0`) |
|---|---|---|
| **Base / Compilers Image** | `judge0/compilers:1.4.0` (verified via upstream Dockerfile) | **UNKNOWN** (unpinned/uninspected without repo clone or image inspect) |
| **Isolate Version / Commit** | `ioi/isolate` commit `ad39cc4d0fbb577fb545910095c9da5ef8fc9a1a` (Isolate 1.x) | Targets Isolate 2.x (`2.2.1` in PR `#606`); exact commit/version **UNKNOWN** until inspected |
| **cgroup v2 Support** | **None** (requires cgroup v1 `/sys/fs/cgroup/memory/box-*`) | Patched for `/sys/fs/cgroup` unified hierarchy; exact entrypoint logic **UNKNOWN** |
| **systemd / `isolate-cg-keeper`** | Not used (v1.x) | Isolate 2.x expects `isolate.service` / `isolate-cg-keeper` on systemd hosts, or manual non-systemd cgroup v2 subtree setup |
| **Required Capabilities / Mode** | `privileged: true` on `workers` | `privileged: true` on `workers` (plus possible `cgroup: host` in some workarounds — **UNKNOWN** for target image) |

---

## 2. cgroup v2 Feasibility Without `systemd` (Task 2)

1. **The Kernel Constraint ("No Internal Processes" Rule):**
   - Under Linux cgroup v2, controllers (`+cpu`, `+memory`, `+pids`) **cannot** be enabled in `/sys/fs/cgroup/cgroup.subtree_control` while any active process resides directly in `/sys/fs/cgroup/cgroup.procs`.
   - Docker Desktop's `docker-desktop` VM uses `Cgroup Driver: cgroupfs` and has **no `systemd`**. When a container starts without systemd as PID 1, `runc` places PID 1 directly in the container's cgroup root (`/sys/fs/cgroup/cgroup.procs`).
2. **How Isolate 2.x Can Work Without `systemd` (Theoretical Sequence):**
   - With `cgroupns: private` (Docker default) and `privileged: true`, a non-systemd worker entrypoint **must** before starting the Judge0 worker:
     1. Create a leaf sub-cgroup: `mkdir -p /sys/fs/cgroup/worker_init`
     2. Move all existing PIDs out of the cgroup root into the leaf: `for pid in $(cat /sys/fs/cgroup/cgroup.procs); do echo $pid > /sys/fs/cgroup/worker_init/cgroup.procs 2>/dev/null || true; done`
     3. Enable controllers on the now-empty root: `echo "+cpu +memory +pids" > /sys/fs/cgroup/cgroup.subtree_control`
     4. Point `isolate` (`cg_root` in `/etc/isolate`) to the delegated subtree so `isolate --cg --init` can create `box-N` child cgroups and run `isolate --cg --cleanup` without host cgroup access.
3. **Verdict for Candidate Image:** Whether `mrkushalsm/judge0` or PR `#606`/`#608` implements this exact `cgroupns: private` leaf-migration pattern (vs. failing or requiring `cgroup: host`) is **UNKNOWN** until its Dockerfile and entrypoint are inspected.

---

## 3. Privilege & Sandbox Review (Task 3)

| Permission | Required? | Narrower Alternative Possible? | Security Boundary Weakened | Exploitable by Compromised Submission? |
|---|---|---|---|---|
| `privileged: true` (on `workers`) | **Yes** (for `isolate` namespace/mount/cgroup syscalls in standard images) | Theoretically (`CAP_SYS_ADMIN` + `CAP_SETUID`/`CAP_SETGID`/`CAP_SYS_CHROOT` + custom seccomp/AppArmor), not supported by stock Judge0 images | Grants full root capabilities & device access inside the `docker-desktop` WSL2 VM | **Yes, if `isolate` is bypassed** (kernel/namespace escape from `isolate` → privileged container → WSL2 VM). **Never production-safe.** |
| `cgroup: host` | **Avoid** (only if `cgroupns: private` fails) | Yes — `cgroupns: private` with leaf-cgroup entrypoint | Exposes host VM's `/sys/fs/cgroup` tree | **Yes** — allows observing/interfering with sibling containers' cgroups |
| Writable `/sys/fs/cgroup` | **Yes** (within private cgroupns) | Scoped to container's private cgroupns (`cgroupns: private`) | Minimal if `cgroupns: private` is enforced | Low risk if `cgroupns: private` holds |
| Root execution (inside worker) | **Yes** (`isolate` binary uses setuid/root to drop privileges to `nobody`/box UID) | `isolate` drops privileges for user code, but worker Ruby process runs as root | Compromise of worker Ruby process = root in container | Only if worker/Ruby code itself is exploited |
| Docker socket (`/var/run/docker.sock`) | **NO — REJECTED** | Must never be mounted | Full host/VM takeover | Trivial container-to-host escape |
| Device access / `server`/`db`/`redis` privileges | **NO — REJECTED** | `cap_drop: ALL` on `server`, `postgres`, `redis` | Unnecessary attack surface | N/A |

---

## 4. Resource Feasibility on 8 GB Physical RAM (Task 4)

| Layer | Memory Budget | Risk Assessment |
|---|---|---|
| **Windows 11 + CodeX (Node/Vite/Mongo) + IDE/Browser** | **~4.3 GB** | Essential baseline; starving Windows causes severe host paging |
| **WSL2 VM (`.wslconfig` cap)** | **3.5 GB** (`3584 MB`, `swap=2048 MB`) | Leaves ~0.7 GB OS/GPU buffer |
| **Docker Desktop VM Overhead** | **~600 MB** | Fixed runtime overhead |
| **PostgreSQL** (`mem_limit: 256m`) + **Redis** (`128m`) + **Judge0 API** (`384m`) | **768 MB** | Bounded via Compose limits |
| **Judge0 Worker** (`mem_limit: 1536m`, **`CONCURRENCY=1`**) | **1.5 GB** | Serializes jobs to prevent parallel compiler OOM |
| **Headroom inside WSL2** | **~630 MB** | **Tight** |

**OOM Reality Check:** Container `mem_limit` does **not** prevent host/VM OOM. At `CONCURRENCY=1`, Java (`javac` + JVM) and Rust (`rustc` + LLVM) compilations can peak at `500 MB–1.2 GB`. This fits tightly within `1536m` + swap at `CONCURRENCY=1`, but **any `CONCURRENCY >= 2` or heavy background browser/IDE load on Windows risks OOM kills**.

---

## 5. Final Decision & Next Steps to Unlock Approval

- **Decision:** **`INSUFFICIENT EVIDENCE`** (deployment **not** yet authorized).
- **Exact Evidence Required to Re-Evaluate for `APPROVED FOR CONTROLLED LOCAL DEPLOYMENT`:**
  1. Inspect the exact candidate Dockerfile, entrypoint (`docker-entrypoint.sh`), and `isolate` commit/version (either from an audited GitHub commit/PR `#606`/`#608` or by inspecting the image manifest/entrypoint in a disposable check) to confirm **non-systemd cgroup v2 initialization works under `cgroupns: private` without `cgroup: host`**.
  2. Pin the candidate by **exact version + immutable `@sha256` digest**.
- **Safest Alternative if Experimental cgroup v2 Fails or Requires `cgroup: host`:**
  - Use a **remote Linux VPS** (e.g., Ubuntu 22.04 with `systemd.unified_cgroup_hierarchy=0` and official `judge0/judge0:1.13.1`), which eliminates both the 8 GB local RAM bottleneck and WSL2 cgroup v2/privileged-container risks; **or** run a **2.5 GB headless Ubuntu Linux VM** locally with Docker Desktop stopped.
