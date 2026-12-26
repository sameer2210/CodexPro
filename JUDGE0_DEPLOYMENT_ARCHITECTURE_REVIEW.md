# Judge0 Deployment Architecture Review — 8 GB Windows 11 / WSL2 Host

**Date:** 2026-12-26  
**Target:** Local development & testing on Windows 11 (8 GB physical RAM, WSL `2.6.1.0`, Docker Desktop `4.93.0`, Docker Engine `29.8.1`, cgroup v2)  
**Mode:** Architecture & security review only (no changes applied)

---

## 1. Independent Verification of Technical Assumptions (Task 1)

| Assumption | Verification Result | Evidence / Technical Reality |
|---|---|---|
| **Official Judge0 CE (`v1.13.1`) cgroup v2 compatibility** | **Incompatible** | Official `judge0/judge0:1.13.1` uses `judge0/compilers:1.4.0` as its base, which compiles `ioi/isolate` from commit `ad39cc4d0fbb577fb545910095c9da5ef8fc9a1a` (Isolate 1.x). Isolate 1.x requires cgroup v1 mounts (`/sys/fs/cgroup/memory/box-*`) and fails on cgroup v2. |
| **Isolate 1.x vs. 2.x requirement** | **Isolate 2.x required for cgroup v2** | Only Isolate 2.x (`ioi/isolate` 2.0+) supports the unified cgroup v2 hierarchy (`/sys/fs/cgroup`). |
| **cgroup v2 delegation in Docker Desktop WSL2** | **Constrained** | Docker Desktop's `docker-desktop` VM runs kernel `6.6.87.2-microsoft-standard-WSL2` with `Cgroup Version: 2`, `Cgroup Driver: cgroupfs`, and **no `systemd`**. Isolate 2.x's `isolate.service` / `isolate-cg-keeper` expects systemd subtree delegation; without systemd, Isolate 2.x requires non-systemd cgroup v2 subtree configuration or privileged cgroup setup inside the worker. |
| **Does Ubuntu WSL2 help Docker Desktop containers?** | **No** | When using Docker Desktop (`desktop-linux` context), containers execute inside Docker Desktop's `docker-desktop` VM, **not** inside Ubuntu WSL2. Installing Ubuntu WSL2 adds zero kernel/cgroup/Isolate advantage for Docker Desktop and consumes extra RAM. |
| **Official vs. experimental distinction** | **Critical** | Official releases (`judge0/judge0:1.13.1`) are cgroup v1 only. PRs `#606` and `#608` (Isolate 2.x) are unmerged upstream. Community images (e.g., `mrkushalsm/judge0`) are experimental and **not** officially supported or production-safe. |

---

## 2. Deployment Option Comparison (Task 2)

| Criterion | A. Official Judge0 CE in Dedicated Linux VM (cgroup v1) | B. Docker Desktop + Reviewed cgroup v2 Judge0/Isolate 2.x (with or without Ubuntu WSL2) | C. Official Judge0 CE (`1.13.1`) via Docker Desktop Directly |
|---|---|---|---|
| **Compatibility** | **High** (GRUB `systemd.unified_cgroup_hierarchy=0` enables native cgroup v1) | **Conditional** (requires Isolate 2.x + cgroup v2 non-systemd config; must pass Gate 1 & 2) | **Broken** (Isolate `ad39cc4` fails on cgroup v2 with `/box/script.*` / Status 13) |
| **Security Isolation** | **Strongest** (full VM hypervisor boundary + official Isolate 1.x) | **Moderate / Experimental** (relies on privileged worker in shared WSL2 VM + unmerged/community Isolate 2.x patches) | N/A (non-functional) |
| **Resource Consumption (on 8 GB RAM)** | **High** if Docker Desktop also runs; **Viable** (~2.5 GB headless Ubuntu Server VM) only if Docker Desktop is stopped | **Lowest** (~1.8–2.2 GB for Judge0 stack inside existing 3.7 GB WSL2 VM; skip Ubuntu WSL2 to save RAM) | N/A |
| **Maintenance Complexity** | Medium (VM + GRUB + Docker inside VM) | Medium-High (digest pinning, verifying cgroup v2 patches) | Low (but broken) |
| **Reproducibility** | **High** (official pinned image + standard Ubuntu Server LTS) | **Medium** (depends on pinned commit/Dockerfile or pinned community digest) | Broken |
| **Image Provenance** | **Official** (`judge0/judge0:1.13.1`) | **Unverified / Experimental** (unless built from audited Dockerfile) | Official |
| **Ease of Debugging** | High (standard systemd + Docker + `isolate`) | Medium (must inspect `docker-desktop` cgroupfs behavior) | N/A |
| **Future Production Migration** | **Direct** (matches standard Linux VPS topology) | **Indirect** (prod should use official CE on cgroup v1 Linux or verified upstream Isolate 2.x) | N/A |

---

## 3. Conservative Resource Planning for 8 GB Physical RAM (Task 3)

**Rule:** Never assign `6–8 GB` to WSL2 on an `8 GB` host. Windows 11 + CodeX (`Node.js` + `Vite` + `MongoDB` + browser/IDE) requires **~4.2–4.5 GB** to avoid severe paging.

| Component | Recommended Allocation | Notes & Limits |
|---|---|---|
| **Windows 11 Host + CodeX + Browser/IDE** | **4.3 GB** | Keeps host responsive without disk thrashing |
| **WSL2 VM (`.wslconfig` ceiling)** | **3.5 GB** (`memory=3584MB`, `swap=2048MB`, `processors=4`–`6`) | Current `3.666 GiB` allocation is already at the safe upper bound |
| **Docker Desktop VM Overhead** | **~0.6 GB** | `docker-desktop` + `containerd` + `runc` |
| **PostgreSQL** | **256 MB** (`mem_limit: 256m`) | `shared_buffers=64MB`, `max_connections=30` |
| **Redis** | **128 MB** (`mem_limit: 128m`) | `maxmemory 96mb`, `maxmemory-policy allkeys-lru` |
| **Judge0 API (`server`)** | **384 MB** (`mem_limit: 384m`) | Bounded Puma/Rails workers (`WEB_CONCURRENCY=1`) |
| **Judge0 Worker (`workers`)** | **1.5 GB** (`mem_limit: 1536m`) | **Concurrency = `1`** (serializes heavy `javac`/`g++`/`rustc` bursts), `MAX_QUEUE_SIZE=20` |
| **Per-Submission Sandbox Caps** | `cpu_time_limit=5s`, `wall_time_limit=10s`, `memory_limit=256000 KB` (256 MB) | Leaves ~600 MB headroom inside the 3.5 GB WSL2 VM |

---

## 4. Minimum Security & Sandbox Configuration (Task 4)

1. **Isolate Sandbox Enforcement:** Every submission must run inside `isolate` (never `eval`, `node:vm`, or unsandboxed `child_process`).
2. **Network Isolation:** `ENABLE_NETWORK=false` inside `isolate`; place `server`, `workers`, `db`, and `redis` on an internal Docker bridge network.
3. **CPU, Memory, Process & Time Limits:** Enforce `cpu_time_limit <= 5s`, `wall_time_limit <= 10s`, `memory_limit <= 256 MB`, `max_processes_and_or_threads <= 60` (prevents fork bombs), and `max_file_size <= 4096 KB`.
4. **Filesystem Isolation & Cleanup:** Ephemeral `/box/` per job; verify `isolate --cleanup` runs after both normal exits and killed/TLE/MLE jobs.
5. **Privilege Boundaries:** Only the `workers` container may have `privileged: true` (required by `isolate`); **never** grant `privileged: true` to `server`, `db`, or `redis`. Do **not** mount `/var/run/docker.sock` into any Judge0 container. Do **not** use `cgroup: host` unless strictly verified as non-escaping, and treat any setup requiring `cgroup: host` as **local-dev-only (never production)**.
6. **Submission & Output Limits:** CodeX must cap `source_code <= 64 KB`, `stdin <= 64 KB`, batch size `<= 25`, and truncate `stdout`/`stderr` (`<= 64 KB`).
7. **DB & Redis Exposure:** Do **not** publish PostgreSQL (`5432`) or Redis (`6379`) ports to `0.0.0.0` (internal network only). Bind Judge0 API (`2358`) strictly to `127.0.0.1:2358` with `AUTHN_TOKEN` enabled.

---

## 5. Final Recommendation (Task 5)

**Preferred Local Dev Architecture (8 GB Host):** **Modified Approach B — Docker Desktop Directly (No Ubuntu WSL2) + Reviewed, Pinned-Digest cgroup v2 Judge0/Isolate 2.x Build**, with **Approach A (Headless 2.5 GB Linux VM with Docker Desktop stopped)** as the immediate fallback if Approach B fails Gate 1/Gate 2.

- **Why:** On an 8 GB Windows 11 host, skipping Ubuntu WSL2 avoids redundant OS memory overhead, while Docker Desktop's `3.5 GB` WSL2 VM can host a single-concurrency (`CONCURRENCY=1`) Judge0 stack. However, because cgroup v2 Judge0 builds are experimental, **no option is considered production-safe on WSL2**, and production must use a dedicated Linux VPS/VM (Approach A).
- **Image & Digest Strategy:** Never use `:latest`. Build from a reviewed Judge0 + Isolate 2.x Dockerfile/commit (e.g., audited PR `#606`/`#608` fork) or pin an exact community image by **version tag + immutable `@sha256:...` digest** after inspecting `isolate --version` and Dockerfile provenance.
- **Required Host Config:** `.wslconfig` capped at `memory=3584MB`, `swap=2048MB` (do not set `6–8 GB`).
- **Required Ubuntu Version:** None required for Docker Desktop containers (if using Approach A fallback VM instead, use **Ubuntu 22.04 LTS Server** with `systemd.unified_cgroup_hierarchy=0`).
- **Required Docker Compose Services:** `judge0-server` (port `127.0.0.1:2358:2358`, `mem_limit: 384m`), `judge0-worker` (`privileged: true`, `mem_limit: 1536m`, `CONCURRENCY=1`), `postgres` (`mem_limit: 256m`, no host port), `redis` (`mem_limit: 128m`, no host port).
- **Required Env Vars:** `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `AUTHN_HEADER=X-Auth-Token`, `AUTHN_TOKEN=<random-32b>`, `ENABLE_WAIT_RESULT=false`, `ENABLE_NETWORK=false`, `MAX_QUEUE_SIZE=20`.
- **Deployment & Verification Sequence:**
  1. Deploy standalone Compose stack (do not touch CodeX).
  2. Run **Gate 1** (inspect worker logs, `isolate --version`, cgroup v2 delegation, DB/Redis health).
  3. Run **Gate 2** (all 10 languages via `/languages`, `stdin`/`stdout`, CE/RE/TLE/MLE, network/FS/fork-bomb checks, sequential + concurrent repeatability).
  4. Only after Gate 1 & Gate 2 pass, integrate with CodeX `ExecutionService`.
- **Rollback Approach:** Stop/remove the Judge0 Compose stack; CodeX returns `503 EXECUTION_UNAVAILABLE` cleanly.

---

## 6. Decision Table & Unresolved Technical Assumptions

| Option | Local 8 GB Feasibility | Sandbox Security | Production Readiness | Verdict |
|---|---|---|---|---|
| **A. Dedicated Linux VM (cgroup v1)** | Tight (must stop Docker Desktop) | **Strong** | **Yes** (mirrors Linux VPS) | **Best fallback / Prod model** |
| **B. Docker Desktop + cgroup v2 Judge0 (No Ubuntu WSL2)** | **Best fit (3.5 GB WSL2 cap, `CONCURRENCY=1`)** | **Experimental (must pass Gate 2)** | **No (Dev/Test only)** | **Recommended for local 8 GB dev** |
| **C. Official `judge0:1.13.1` on Docker Desktop** | Broken | Broken | No | **Rejected** |

### Unresolved Technical Assumptions
1. Whether a reviewed Isolate 2.x / cgroup v2 Judge0 image can initialize `/box/` cleanly inside Docker Desktop's `cgroupfs` (`no systemd`) VM without requiring `cgroup: host`.
2. Whether `1.5 GB` worker RAM with `CONCURRENCY=1` is sufficient for Rust (`rustc`) and Java (`javac`/JVM) compilation inside `isolate` without hitting OOM.
3. Exact pinned `@sha256` digest and language availability (`/languages`) of the chosen cgroup v2 image (can only be verified once pulled and tested in Phase 1/2).
