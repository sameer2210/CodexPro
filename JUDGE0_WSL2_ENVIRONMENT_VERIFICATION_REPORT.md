# WSL2 + Judge0 Environment Verification Report — CodeX

**Date:** 2026-12-26  
**Target:** `WSL2 + Ubuntu + Docker` (Local development and testing only)  
**Mode:** Read-only audit (no files, packages, containers, WSL, or cgroup settings were modified)

---

## 1. Executive Result

- **Overall Readiness:** **FAILED (No Judge0 Deployment Present; cgroup v2 + Missing Ubuntu Blocker)**
- **Summary:**
  - **Docker Desktop (`4.93.0`, Engine `29.8.1`, Compose `v5.5.1`)** is installed and running on **Windows 11 (`10.0.26300.10251`)** with **WSL `2.6.1.0`** (**VERIFIED**).
  - **Ubuntu is NOT installed in WSL2** — only `docker-desktop` (`Version 2`, `Running`) is present (**VERIFIED**).
  - **No Judge0 deployment exists** (`0` containers, `0` images, `0` custom volumes, ports `2358`/`5432`/`6379` closed) (**VERIFIED**).
  - **cgroup v2 only:** Both Docker Desktop (`Cgroup Version: 2`, `Cgroup Driver: cgroupfs`) and the WSL2 kernel (`6.6.87.2-microsoft-standard-WSL2`) run exclusively on **cgroup v2** with no `systemd` in `docker-desktop` (**VERIFIED**). Official Judge0 CE (`v1.13.x`, bundled with `isolate` 1.x) is **incompatible** with cgroup v2 on WSL2.
  - **Worker Execution:** **NOT TESTED** (no Judge0 container or worker exists).

---

## 2. Host Environment Details

| Property | Value | Status |
|---|---|---|
| Host OS | Windows (`Microsoft Windows NT 10.0.26300.0`, Build `10.0.26300.10251`) | **VERIFIED** |
| WSL Version | `2.6.1.0` | **VERIFIED** |
| WSL Kernel | `6.6.87.2-1` (`6.6.87.2-microsoft-standard-WSL2`) | **VERIFIED** |
| WSLg Version | `1.0.66` | **VERIFIED** |
| Host Architecture | `windows/amd64` / `x86_64` | **VERIFIED** |

---

## 3. WSL2 and Ubuntu Configuration

| Check | Observed Result | Status |
|---|---|---|
| `wsl --status` | Default Distribution: `docker-desktop`, Default Version: `2` | **VERIFIED** |
| `wsl --list --verbose` | Only `docker-desktop` (`Running`, Version `2`) is installed | **VERIFIED** |
| Ubuntu WSL2 Distro | **Not installed** (`Ubuntu` missing from `wsl --list --verbose`) | **FAILED** |
| OS inside active WSL2 VM (`docker-desktop`) | `PRETTY_NAME="Docker Desktop"` (not Ubuntu) | **VERIFIED** |
| `systemd` inside `docker-desktop` | `sh: systemd: not found` | **FAILED** (for systemd-dependent tooling) |
| WSL2 CPUs (`nproc`) | `8` vCPUs | **VERIFIED** |
| WSL2 Memory (`free -h`) | `3.7G` total (`3.1G` available, `1.0G` swap) | **VERIFIED** |
| WSL2 Root Disk (`df -h /` in `docker-desktop`) | `124.8M` total, `53.9M` available (ephemeral rootfs; Docker data in `/var/lib/docker`) | **VERIFIED** |

- **Observed Behavior:** WSL2 is active and running Docker Desktop's internal VM, but no user-facing Ubuntu WSL2 distribution is installed.
- **Technical Inference:** `3.7G` total WSL2 RAM is tight for running Judge0 (API + worker + PostgreSQL + Redis + multi-language compilers) alongside CodeX (Node + MongoDB + Vite) and may cause OOM kills under concurrent Java/C++/Rust compilations.

---

## 4. Docker Configuration

| Property | Observed Value | Status |
|---|---|---|
| Integration Mode | Docker Desktop `4.93.0 (240920)` (`desktop-linux` context) | **VERIFIED** |
| Docker Engine | `29.8.1` (`linux/amd64`, `overlayfs` / `containerd v2.3.5`, `runc v1.5.1`) | **VERIFIED** |
| Docker Compose | `v5.5.1` | **VERIFIED** |
| Docker Daemon Availability | Running and reachable from unsandboxed host shell (`npipe:////./pipe/docker_engine`) | **VERIFIED** |
| Containers / Images / Volumes | `0` containers, `0` images, `0` custom volumes | **VERIFIED** |
| Networks | Default only: `bridge`, `host`, `none` | **VERIFIED** |

- **Observed Behavior:** Docker CLI works normally on the host (note: restricted sandboxed shells receive `Access is denied` on `npipe:////./pipe/docker_engine` and `.docker\config.json`).

---

## 5. cgroup and Isolate Compatibility

| Check | Observed Value | Status |
|---|---|---|
| Docker `Cgroup Version` | `2` (`Cgroup Driver: cgroupfs`) | **VERIFIED** |
| WSL2 `mount \| grep cgroup` | `cgroup2 on /sys/fs/cgroup type cgroup2 (rw,nosuid,nodev,noexec,relatime)` | **VERIFIED** |
| `stat -fc %T /sys/fs/cgroup` | Returned `UNKNOWN` (BusyBox `stat` in `docker-desktop` does not print `cgroup2fs` magic) | **UNKNOWN** (confirmed `cgroup2` via `mount` & `docker info`) |
| `isolate` binary & version | Not installed (no Judge0 container present) | **NOT TESTED** |
| `isolate` cgroup v2 compatibility | Official Judge0 CE (`v1.13.x`) uses `isolate` 1.x (cgroup v1 only) | **FAILED** (incompatible with WSL2 cgroup v2) |

- **Technical Inference:** Because WSL2 exposes only `cgroup2` and does not use GRUB, `systemd.unified_cgroup_hierarchy=0` cannot be applied to force cgroup v1. Official Judge0 CE (`v1.13.x`) will fail to initialize `/sys/fs/cgroup/memory/box-N` on this host, producing Status 13 (`No such file or directory @ rb_sysopen - /box/script.*`).

---

## 6. Existing Judge0 Deployment

| Component | Status | Notes |
|---|---|---|
| Judge0 API Container | **FAILED (Not Deployed)** | `docker ps -a` shows `0` containers |
| Judge0 Worker Container | **FAILED (Not Deployed)** | `0` containers |
| PostgreSQL | **FAILED (Not Deployed)** | Port `5432` not listening; `0` containers |
| Redis | **FAILED (Not Deployed)** | Port `6379` not listening; `0` containers |
| Judge0 Port (`2358`) | **FAILED (Not Listening)** | `Get-NetTCPConnection` returned empty |
| Image Names / Tags / Digests | **NOT TESTED** | `docker images` returned `0` images |

---

## 7. Actual Worker Execution Results

All 8 execution tests (JavaScript, Python, C++, Java, invalid code/CE, infinite loop/TLE, sequential, concurrent) are **NOT TESTED** because no Judge0 API or worker container exists on the machine, and deploying/starting containers was prohibited during this audit.

---

## 8. Security Verification

| Control | Status | Notes |
|---|---|---|
| Sandbox network isolation (`ENABLE_NETWORK=false`) | **NOT TESTED** | No Judge0 deployment present |
| CPU / memory / process / timeout limits | **NOT TESTED** | No Judge0 deployment present |
| Filesystem isolation & `/box/` cleanup | **NOT TESTED** | No Judge0 deployment present |
| Worker concurrency bounds & privilege audit | **NOT TESTED** | No Judge0 deployment present |

---

## 9. Identified Issues

1. **No Judge0 Deployment Exists (**VERIFIED**):** `0` containers, `0` images, `0` Judge0 networks/volumes.
2. **Ubuntu WSL2 Distribution Missing (**VERIFIED**):** `wsl --list --verbose` shows only `docker-desktop`; no `Ubuntu` distro is installed.
3. **cgroup v2 vs. Official Judge0 CE Incompatibility (**VERIFIED**):** Host WSL2 + Docker Desktop uses `cgroup2` exclusively, which breaks official Judge0 CE (`v1.13.x` / `isolate` 1.x).
4. **Tight WSL2 Memory Budget (**VERIFIED**):** `3.7G` total WSL2 RAM may bottleneck concurrent compilation/execution.

---

## 10. Recommended Deployment Approach

**Selected Recommendation:** **An alternative Judge0/Isolate version is required** for WSL2 local development (or **a dedicated local Linux VM** with cgroup v1 if strict official Judge0 CE parity is desired).

- **Option A (WSL2 Local Dev):** Install Ubuntu in WSL2, then deploy a **reviewed, pinned-digest cgroup v2 / Isolate 2.x Judge0 build** (never `:latest`) as a disposable standalone stack and pass Gate 1 + Gate 2 before CodeX integration.
- **Option B (Higher Fidelity / Official CE):** Run official pinned Judge0 CE inside a **dedicated local Linux VM** (VirtualBox/Hyper-V Ubuntu with GRUB `systemd.unified_cgroup_hierarchy=0` for cgroup v1).

---

## 11. Required Changes (Not Executed)

| Change | Why Needed | Impact & Risk | Restart / Migration |
|---|---|---|---|
| Install Ubuntu WSL2 (`wsl --install -d Ubuntu`) | Required by `WSL2 + Ubuntu + Docker` target | Enables Linux userland/tooling; low risk | WSL distro install (no data migration) |
| Increase WSL2 memory in `.wslconfig` (e.g. `6GB`–`8GB` if host RAM permits) | `3.7G` total RAM is tight for Judge0 + DB + Redis + compilers | Prevents OOM kills under concurrent runs | Requires `wsl --shutdown` (WSL restart) |
| Deploy standalone pinned-digest cgroup v2 Judge0 stack (or cgroup v1 Linux VM) | Official Judge0 CE fails on WSL2 cgroup v2 | Experimental cgroup v2 images carry supply-chain/sandbox risks; must pass Gate 1 & Gate 2 | Container deployment only (no CodeX code change) |

---

## 12. Evidence and Command Outputs

<details>
<summary>Windows PowerShell & Docker Host Outputs (Verified)</summary>

```text
> wsl --status
Default Distribution: docker-desktop
Default Version: 2

> wsl --list --verbose
  NAME              STATE           VERSION
* docker-desktop    Running         2

> wsl --version
WSL version: 2.6.1.0
Kernel version: 6.6.87.2-1
WSLg version: 1.0.66
Windows version: 10.0.26300.10251

> docker version / docker info / docker compose version (highlights)
Client: 29.8.1 (windows/amd64, context: desktop-linux)
Server: Docker Desktop 4.93.0 (240920), Engine: 29.8.1 (linux/amd64)
Docker Compose version v5.5.1
Containers: 0 (Running: 0, Paused: 0, Stopped: 0)
Images: 0
Cgroup Driver: cgroupfs
Cgroup Version: 2
Kernel Version: 6.6.87.2-microsoft-standard-WSL2
CPUs: 8
Total Memory: 3.666GiB

> docker ps -a
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES

> docker images
IMAGE   ID   DISK USAGE   CONTENT SIZE   EXTRA

> docker network ls
cbd02125e592   bridge    bridge    local
fe6786dedeb8   host      host      local
8499bb3e660f   none      null      local

> docker volume ls
DRIVER    VOLUME NAME
```

</details>

<details>
<summary>WSL2 VM (`docker-desktop`) Outputs (Verified)</summary>

```text
$ cat /etc/os-release
PRETTY_NAME="Docker Desktop"

$ uname -a
Linux docker-desktop 6.6.87.2-microsoft-standard-WSL2 #1 SMP PREEMPT_DYNAMIC Thu Jun  5 18:30:46 UTC 2025 x86_64 Linux

$ systemd --version
sh: systemd: not found

$ stat -fc %T /sys/fs/cgroup
UNKNOWN

$ mount | grep cgroup
cgroup2 on /sys/fs/cgroup type cgroup2 (rw,nosuid,nodev,noexec,relatime)

$ free -h
              total        used        free      shared  buff/cache   available
Mem:           3.7G      441.1M        3.0G       25.7M      279.9M        3.1G
Swap:          1.0G           0        1.0G

$ nproc
8
```

</details>
