# CodeX — Judge0 Execution System: Reliability-First Audit & Implementation Plan

**Planning status: UPDATED — IMPLEMENTATION NOT STARTED**  
**Date:** 2026-12-26  
**Repository:** `C:\Users\Sam\Desktop\codexpro`  
**Scope:** Standalone Judge0 deployment validation, Windows 11/WSL2/cgroup v2 compatibility, unified backend execution provider, migration of all 5 execution flows, and frontend integration.

---

## 1. Executive Summary

CodeX code execution is currently non-functional across all user-facing surfaces (HTTP `503 EXECUTION_UNAVAILABLE`). Previous attempts assumed that setting `JUDGE0_URL=http://127.0.0.1:2358` in `Backend/.env` and running Docker would enable execution. Repository and environment inspection (**Verified**) shows two compounding blockers:

1. **Application mismatch:** `Backend/src/services/problemUtility.js` only checks `JUDGE_0_API_KEY` and `JUDGE_0_HOST_API`, hardcodes RapidAPI URLs, and ignores `JUDGE0_URL`. Meanwhile, `Backend/src/services/project.service.js:executeLocalJavaScript()` is a 503 stub, not a working JavaScript runner.
2. **Infrastructure & OS compatibility:** No Judge0, PostgreSQL, or Redis containers are running on the host (Docker daemon is stopped; `docker compose` is unavailable in the current shell), and official Judge0 CE (`v1.13.x`) uses `isolate` v1.x, which fails on Windows 11 + Docker Desktop + WSL2 hosts running **cgroup v2**.

**Core Principle:** Judge0 must be deployed independently and pass **two hard verification gates** (infrastructure health + real multi-language compilation, execution, and sandbox security tests) **before** any CodeX application integration begins.

---

## 2. Existing Execution Architecture (Verified)

CodeX has **five** separate execution entry points with duplicated validation and inconsistent error handling:

| # | Flow | Frontend Trigger | Route | Backend Controller / Service | Current Behavior |
|---|---|---|---|---|---|
| 1 | **Project IDE** | `Frontend/src/components/project/CodeEditor.jsx:283-320` → `projectSlice.js:144-160` | `POST /api/projects/:id/execute` | `project.controllers.js:164-203` → `project.service.js:106-111` | Rejects non-JS (`400`), calls stub `executeLocalJavaScript`, returns `503 EXECUTION_UNAVAILABLE`. No `rateLimiter`. |
| 2 | **Collab Room** | `Frontend/src/views/Collab/CollabRoom.jsx:469-484` → `collabApi.js:16-17` | `POST /api/collab/rooms/:roomId/execute` | `collab.controller.js:114-125` → `collab.service.js:948-1003` | Calls `isJudge0Configured()` → throws `503 EXECUTION_UNAVAILABLE`. No `stdin` support. |
| 3 | **DSA Practice** | `Frontend/src/views/Study/StudyCodingWorkspace.jsx:163-214` | `POST /api/submission/run/:id`, `POST /api/submission/submit/:id` | `userSubmission.js:16-349` | Calls `isJudge0Configured()` → returns `503`. Wraps `referenceSolution`/`startCode`. |
| 4 | **Contests** | `Frontend/src/components/contest/ContestProblemSolve.jsx:184-220` | `POST /api/contest/:contestId/problem/:problemId/run`, `.../submit` | `contestSubmissionController.js:120-440` | Checks registration, calls `isJudge0Configured()` → returns `503`. |
| 5 | **Admin Problem Authoring** | Admin problem create/update | `POST /api/problem/create`, `PUT /api/problem/update/:id` | `userProblems.js:17-140` | Calls `SubmitBatch`/`submitToken` without `isJudge0Configured()`; catches errors and returns `401`. |

---

## 3. Verified Root Causes of Previous Failures

All items below are **Verified** against the current checkout:

1. **RapidAPI-only `problemUtility.js`:** `isJudge0Configured()` (`Backend/src/services/problemUtility.js:3-4`) checks only `JUDGE_0_API_KEY && JUDGE_0_HOST_API`. `SubmitBatch` (line 37) and `submitToken` (line 69) hardcode `https://judge0-ce.p.rapidapi.com/submissions/batch`.
2. **Unused `JUDGE0_URL`:** `Backend/.env.example:65` and `Backend/.env` define `JUDGE0_URL=http://127.0.0.1:2358`, which is never read by any file in `Backend/src/`.
3. **Stubbed Project JS Runner:** `executeLocalJavaScript(code)` (`Backend/src/services/project.service.js:106-111`) contains `void code; throw new Error("Project code execution is temporarily unavailable until an isolated runner is configured")`. No `eval`, `Function`, `node:vm`, or `child_process` runner exists.
4. **No Running Local Judge0 Stack:** `docker ps -a` fails (`open //./pipe/docker_engine: The system cannot find the file specified`), `docker compose` is unavailable (`unknown command: docker compose`), no `docker-compose.yml` exists in the repo, and ports `2358`, `5432`, and `6379` are not listening.
5. **Hardcoded Language Mismatch:** `problemUtility.js:6-16` maps only 5 keys (`c++`, `cpp`, `java`, `javascript`, `python`), while `CodeEditor.jsx:90-142` offers 10 languages (`javascript`, `typescript`, `python`, `java`, `cpp`, `c`, `go`, `rust`, `php`, `ruby`).

---

## 4. Windows 11 / Docker Desktop / WSL2 / cgroup v2 Compatibility Analysis

Based on upstream Judge0 issues (**#543, #549, #583, #600, #603**), pull requests (**PR #606, PR #608**), `ioi/isolate` release notes/manual, and community fork `mrkushalsm/judge0`:

### Why Isolate Initialization Fails on cgroup v2 Hosts
- Official Judge0 CE releases (`v1.13.x`) bundle **Isolate 1.x**, which expects **cgroup v1** controller mounts (e.g., `/sys/fs/cgroup/memory/box-N/`).
- Modern Linux distributions (Ubuntu 22.04+, Fedora) and **Windows 11 + Docker Desktop + WSL2** default exclusively to the unified **cgroup v2** hierarchy (`/sys/fs/cgroup`).
- Unlike bare-metal Linux or VirtualBox VMs, **WSL2 does not use GRUB**, so `GRUB_CMDLINE_LINUX="systemd.unified_cgroup_hierarchy=0"` cannot be used to force cgroup v1 on WSL2. Changing `.wslconfig` alone does not fix Isolate 1.x incompatibility with cgroup v2.

### Why `/box/script.js` and `/box/script.py` Errors Are Downstream Symptoms
- When Judge0's worker executes a job, it invokes `isolate` to initialize a sandbox directory (`/box/`).
- On cgroup v2 hosts, `isolate` fails to create its control group (`Failed to create control group /sys/fs/cgroup/memory/box-N/: No such file or directory` or `Cannot write .../tasks`).
- Because sandbox initialization aborts, the `/box/` working directory is never mounted/populated, causing Judge0's Ruby worker to throw `Errno::ENOENT: No such file or directory @ rb_sysopen - /box/script.js` (or `/box/script.py`) and return **Status 13 (Internal Error)**.
- Therefore, `/box/script.js` is a **downstream symptom** of Isolate/cgroup initialization failure—not a Node.js or Python path bug.

### Official Images vs. Isolate 2.x vs. Community Forks
- **Do Not Assume Bundled Isolate Version:** Never assume which `isolate` version is bundled in any Judge0 image. Before testing, inspect the actual worker image and record: exact Judge0 version, `isolate --version` output, image SHA-256 digest, CPU architecture, and worker startup configuration.
- **Isolate 2.x (`ioi/isolate` NEWS & manual):** Introduces native cgroup v2 support via the unified `/sys/fs/cgroup` mount, `isolate.service` / `isolate-cg-keeper` for systemd cgroup subtree delegation (`memory.max`, `pids.max`), and updated cgroup configuration flags (replacing/removing legacy cgroup v1 assumptions).
- **Official vs. Experimental Distinction:** Unmerged PRs (**#606**, **#608**) and community forks (**`mrkushalsm/judge0`**) are **experimental candidates**, not officially supported or approved production deployments. Do not assume an image works based on community reports (e.g., claims that it executed C++ successfully). Any experimental candidate requires a pinned SHA-256 image digest, verified source/build provenance, independent inspection, and full Gate 1 + Gate 2 testing.
- **Privileged Worker Risks:** Judge0 workers require `privileged: true` (or broad cgroup/namespace capabilities) so `isolate` can create namespaces and cgroups. A compromised or misconfigured privileged worker container risks container escape to the host; therefore, workers must run on an isolated network (`ENABLE_NETWORK=false` in `isolate`), bind API ports to `127.0.0.1` (or behind authenticated TLS), and never share the host with sensitive application databases or secrets.

---

## 5. Deployment Option Comparison

| Criterion | 1. Official Judge0 CE on Supported Linux (cgroup v1) | 2. Reviewed cgroup v2 Build (e.g., Isolate 2.x / PR #606/#608) | 3. Community cgroup v2 Image (e.g., `mrkushalsm/judge0`) | 4. Dedicated Linux VM / VPS Deployment |
|---|---|---|---|---|
| **Compatibility** | Requires cgroup v1 (`systemd.unified_cgroup_hierarchy=0`); **fails on WSL2** | Targets cgroup v2 hosts (WSL2 + modern Linux) | Targets cgroup v2 / WSL2 via community patches | Full control over kernel/cgroup v1 or Isolate 2.x |
| **Setup Complexity** | Low on cgroup v1 Linux; impossible on WSL2 | High (custom Dockerfile, `isolate-cg-keeper` / cgroup delegation) | Low (drop-in Docker Compose) | Medium (VM/VPS provisioning + Docker + firewall) |
| **Security Implications** | Upstream-audited `isolate` 1.x; requires `privileged: true` | Unmerged upstream; requires careful cgroup delegation audit | **Third-party trust risk**; unverified supply chain; not production-safe | **Strongest isolation** (separates untrusted code execution from app host) |
| **Maintenance & Upgrades** | Official releases, predictable | Must rebase patches against upstream | Dependent on single community maintainer | Standard OS + Docker maintenance |
| **Reproducibility** | High when pinned by version + digest | High if built from pinned commit/Dockerfile | Low if using `:latest`; requires digest pinning | High |
| **Local Dev Suitability** | **Unsuitable** on Windows 11/WSL2 | Experimental (only if Gate 1 & Gate 2 pass) | Acceptable for **disposable local dev only** (pinned digest) | Good (local VirtualBox/VMware Linux VM) |
| **Production Suitability** | **Yes** (on cgroup v1 Linux host) | **Not yet** (unmerged upstream) | **No** (unverified supply chain) | **Yes (Recommended)** |

---

## 6. Selected Deployment Recommendation & Rationale

1. **Architecture Independence:** CodeX must remain completely decoupled from how Judge0 is hosted. Backend services will communicate only through a configurable `ExecutionService` / `Judge0Provider` interface (`JUDGE0_URL` + optional auth headers).
2. **Recommended Production Target:** **Option 4 + Option 1** — A dedicated Linux VM or Linux VPS running official pinned `judge0/judge0` CE (pinned by exact version tag and SHA-256 image digest) on a cgroup v1-configured kernel (or a future official cgroup v2 release once merged and verified).
3. **Recommended Local Dev Target (Windows 11):** Either a **local Linux VM** (Option 4) running official pinned Judge0 CE, or a **pinned-digest** community/reviewed cgroup v2 build (Option 2/3) strictly for disposable local development—**never** using `:latest` and **never** proceeding to CodeX integration until **Gate 1** and **Gate 2** pass.

---

## 7. Exact Standalone Deployment Verification Checklist

### Gate 1 — Infrastructure & Worker Health Checks (Must All Pass)
> **Critical Distinction:** `GET /system_info` (or `/about`) only reports that the Judge0 API/web host is reachable — it does **not** prove worker health or sandbox readiness. API health and worker health must be verified separately.

- [ ] Docker daemon and Docker Compose are running and healthy.
- [ ] **API Health:** Judge0 API (`GET /system_info` or `/about`) returns HTTP `200`.
- [ ] PostgreSQL container is healthy and accepting connections.
- [ ] Redis container is healthy and accepting connections.
- [ ] **Worker Health:** Worker container is registered, actively polling the Redis queue, and processing real jobs.
- [ ] Worker container logs contain **zero** `isolate` initialization or `cgroup` errors (`/box/script.*`, `tasks`, `memory/box-*`).
- [ ] Actual cgroup configuration (`cgroup v1` vs. `cgroup v2` delegation / `isolate-cg-keeper`) is inspected inside the running worker container.
- [ ] Sandbox `/box/` directories initialize and clean up cleanly across multiple sequential jobs.

### Gate 2 — Real Execution Behavior & Repeatability Checks (Must All Pass)
- [ ] `GET /languages` returns valid language IDs and compiler/runtime versions.
- [ ] `stdout`, `stderr`, `stdin`, `compile_output`, exit codes, `time`, and `memory` are accurately reported.
- [ ] Compilation errors, runtime errors, Time Limit Exceeded (Status 5), Memory Limit Exceeded, output-size limits, and process limits behave as expected.
- [ ] UTF-8 `stdin`/`stdout`, empty input, and multi-test-case batches succeed.
- [ ] **Repeatability:** Full language matrix and critical security tests pass across **multiple sequential runs** and **concurrent submissions**, with the worker remaining healthy afterward.

### Mandatory Gate Evidence Package
Every Gate 1 and Gate 2 verification run must record:
1. Exact image SHA-256 digest and architecture.
2. Judge0 version and `isolate --version` output.
3. Worker startup configuration and environment flags.
4. Host kernel version and cgroup version (`v1` vs. `v2` + delegation).
5. Exact test commands and submission payloads.
6. Expected vs. actual results for every test case.
7. Raw worker container logs during execution.
8. Sequential and concurrent execution test results.
9. Security and sandbox isolation test outcomes.

---

## 8. Language Support Matrix & Lifecycle States

Languages currently listed in `Frontend/src/components/project/CodeEditor.jsx:90-142` must be **discovered dynamically from Judge0 `GET /languages`** and verified with real submissions during Phase 2. Frontend presence does **not** imply support.

### Language Lifecycle States
Every language in CodeX must progress through four distinct states:
1. **Discovered:** Returned by Judge0 `GET /languages` with a valid `id` and version string.
2. **Smoke-tested:** Passed a basic hello-world compilation/execution test on the real Judge0 worker.
3. **Fully verified:** Passed `stdin`/`stdout`, compile/runtime error, TLE/MLE, and repeatability checks.
4. **Enabled:** Explicitly approved and exposed to CodeX users. **Only `Fully verified` and approved languages may be `Enabled` in CodeX.**

| Canonical Key | Aliases | Initial State | Required Phase 2 Verification Test |
|---|---|---|---|
| `javascript` | `js`, `node` | Not yet verified | Execute and return expected `stdout` |
| `typescript` | `ts` | Not yet verified | Compile and execute |
| `python` | `py`, `python3` | Not yet verified | Execute and return expected `stdout` |
| `java` | `java` | Not yet verified | Compile (`Main.java`) and execute |
| `cpp` | `c++` | Not yet verified | Compile and execute |
| `c` | `c` | Not yet verified | Compile and execute |
| `go` | `golang` | Not yet verified | Compile and execute |
| `rust` | `rs` | Not yet verified | Compile and execute |
| `php` | `php` | Not yet verified | Execute and return expected `stdout` |
| `ruby` | `rb` | Not yet verified | Execute and return expected `stdout` |

If any language fails Gate 2 in the selected Judge0 image, document the exact reason and keep it disabled (`Discovered` or `Smoke-tested` only) until resolved.

---

## 9. Security & Sandbox Validation Checklist

All checks below must pass during **Gate 2** before CodeX integration:
- [ ] Untrusted code executes strictly inside `isolate` (never in the Node/Express process).
- [ ] Network access is disabled inside the sandbox (`ENABLE_NETWORK=false` / blocked outbound TCP/UDP).
- [ ] CPU time, wall time, memory, process/fork-bomb, and file-size limits terminate abusive jobs cleanly.
- [ ] Host filesystem, `/proc` secrets, and Judge0/CodeX environment variables are inaccessible from user code.
- [ ] Concurrent jobs cannot read or overwrite another submission's `/box/` files.
- [ ] Sandbox cleanup runs after both successful and failed/killed executions.
- [ ] **Fallback Policy:** `eval`, `new Function()`, `node:vm`, and unsandboxed `child_process` are **strictly prohibited**. JavaScript executes through Judge0. No fallback is permitted after Judge0 accepts a submission or issues a token.
- [ ] **Result Isolation & Infrastructure Errors:**
  - Hidden test inputs and expected outputs must **never** reach frontend responses.
  - Separate **public run results** (visible test cases, per-case `stdout`/`stderr`/expected) from **private judge results** (aggregate pass count, verdict, runtime, memory — zero hidden test case data).
  - Execution infrastructure failures (timeouts, `502`/`503`, malformed Judge0 responses) must **never** be recorded as user `Wrong Answer` verdicts; record as `Internal Execution Error` / `Error` and return `503 EXECUTION_UNAVAILABLE`.
  - An ambiguous submission `POST` (e.g., network drop after request sent) must **never** trigger a duplicate retry or fallback execution.
- [ ] Judge0 credentials and internal URLs are never exposed to clients or logs.

### Execution Capacity & Abuse Protection
- **Quotas & Rate Limiting:** Enforce per-user and per-team execution quotas alongside route-level `rateLimiter` middleware (including `POST /api/projects/:id/execute`).
- **Concurrency & Queue Bounds:** Enforce global concurrency limits and bounded queue waiting time (`EXECUTION_POLL_TIMEOUT_MS`); reject excess load cleanly with backpressure (`429 Too Many Requests` or `503 EXECUTION_UNAVAILABLE`).
- **Payload & Batch Limits:** Enforce strict caps on `source_code` size (`64 KB`), `stdin` size (`64 KB`), `stdout`/`stderr` output size, and maximum batch size (`<= 25` test cases).
- **Cancellation & Deduplication:** Support request cancellation/timeouts on client disconnect and prevent duplicate rapid submissions from exhausting worker capacity.

*If any mandatory sandbox check fails, the deployment must be marked **NOT READY**.*

---

## 10. Unified Execution Architecture

Create `Backend/src/services/execution/`:
- `execution.service.js`: Single entry point (`executeSingle`, `executeBatch`, `getSupportedLanguages`, `getHealth`). Enforces payload bounds, provider selection, and strict no-duplicate-retry rules.
- `judge0.provider.js`: HTTP client supporting self-hosted `JUDGE0_URL` + optional `JUDGE0_AUTH_HEADER`/`JUDGE0_AUTH_TOKEN`, plus explicit `rapidapi` mode. Bounded `POST /submissions/batch` (no blind retry on ambiguous network failure) and bounded `GET /submissions/batch` polling (with `429` backoff).
- `languageRegistry.js`: Fetches and caches `GET /languages` with TTL, maps canonical keys/aliases to verified Judge0 `language_id`s, and rejects unverified languages (`400 UNSUPPORTED_LANGUAGE`).
- `resultSerializer.js`: Normalizes Judge0 responses into `{ stdout, stderr, compileOutput, statusId, status, exitCode, time, memory, provider }`.

---

## 11. Affected Backend & Frontend Files

- **Backend (New):** `Backend/src/services/execution/{execution.service,judge0.provider,languageRegistry,resultSerializer}.js`
- **Backend (Modified):** `Backend/src/services/problemUtility.js` (deprecated/facade), `Backend/src/services/collab.service.js`, `Backend/src/services/project.service.js`, `Backend/src/controllers/project.controllers.js`, `Backend/src/routes/project.routes.js` (add `rateLimiter`), `Backend/src/controllers/userSubmission.js`, `Backend/src/controllers/contestSubmissionController.js`, `Backend/src/controllers/userProblems.js`, `Backend/src/config/config.js`, `Backend/.env.example`
- **Frontend (Modified):** `Frontend/src/components/project/CodeEditor.jsx`, `Frontend/src/components/project/OutputPanel.jsx`, `Frontend/src/store/slices/projectSlice.js`, `Frontend/src/views/Collab/CollabRoom.jsx`, `Frontend/src/views/Study/StudyCodingWorkspace.jsx`, `Frontend/src/components/contest/ContestProblemSolve.jsx`

---

## 12. Migration Plan

1. **Project IDE (`/api/projects/:id/execute`):** Replace `executeLocalJavaScript` stub with `ExecutionService.executeSingle`; remove JS-only 400 block; add `rateLimiter`; preserve `authenticateProjectAccess`.
2. **Collab Room (`/api/collab/rooms/:roomId/execute`):** Migrate `executeRoomCode` to `ExecutionService.executeSingle` with `stdin` support; preserve `authenticateCollabAccess` + `assertRoomAccess`.
3. **DSA Practice (`/api/submission/{run,submit}/:id`):** Migrate `userSubmission.js` to `ExecutionService.executeBatch`; preserve `userMiddleware` and hidden test isolation.
4. **Contests (`/api/contest/:contestId/problem/:problemId/{run,submit}`):** Migrate `contestSubmissionController.js` to `ExecutionService.executeBatch`; preserve registration, timing, and leaderboard rules.
5. **Admin Problem Authoring (`/api/problem/{create,update}`):** Migrate `userProblems.js` to `ExecutionService.executeBatch` and return `503`/`400` instead of `401` on execution errors.
6. **Frontend:** Fetch available languages from backend, remove JS-only restriction in `CodeEditor.jsx`, add `stdin` input, and render `compileOutput`, `stdout`, `stderr`, `status`, `time`, and `memory` cleanly without masking errors.

---

## 13. Testing Strategy

1. **Unit Tests (Jest):** Provider config, `languageRegistry` alias/cache logic, `resultSerializer` status mapping, polling timeout/backoff, and no-retry-after-token guarantees.
2. **Integration Tests (Jest + Supertest, Mocked Judge0):** All 5 execution endpoints, Team vs. Individual auth, cross-team/removed-participant isolation, hidden test protection, `503` provider unavailable, and malformed response handling.
3. **Live Deployment Tests (`RUN_LIVE_JUDGE0_TESTS=true`):** Executed against the real Judge0 worker for all 10 languages, resource limits, sandbox isolation, sequential/concurrent runs, and worker recovery. *Mocked tests must never be reported as proof that Judge0 works.*

---

## 14. Implementation Phases & Hard Gates

| Phase | Scope | Exit / Gate |
|---|---|---|
| **Phase 0** | Repository & host Docker/WSL2/cgroup audit; select pinned deployment candidate | Unresolved risks documented |
| **Phase 1** | Standalone disposable Judge0 deployment (API, Postgres, Redis, Worker) | **Gate 1:** All Infrastructure checks pass; zero `isolate`/cgroup errors |
| **Phase 2** | Real multi-language execution, I/O, limits, security, and concurrency tests | **Gate 2:** All Language, Behavior, Security, and Repeatability checks pass |
| **Phase 3** | Build `Backend/src/services/execution/` unified provider | Unit tests pass |
| **Phase 4** | Migrate all 5 CodeX backend execution flows | Integration tests pass |
| **Phase 5** | Frontend integration (languages, `stdin`, output/status/resource UI) | Frontend lint, build, and Vitest pass |
| **Phase 6** | Full regression, live Judge0 smoke tests, auth/hidden-test audit, docs | Release sign-off |

---

## 15. Risks, Rollback Strategy & Unresolved Questions

- **Risks:** Windows 11/WSL2 cgroup v2 incompatibility with official Judge0 1.13.x; supply-chain risk of community images; privileged worker container escape if misconfigured; duplicate execution on ambiguous HTTP timeouts.
- **Rollback:** Default failure behavior when Judge0 is unavailable or unhealthy is a clean `503 EXECUTION_UNAVAILABLE` response (never silently falling back to an unverified provider or unsafe in-process runner). RapidAPI is **not** a default rollback target because its credentials and live execution are unverified; any alternative provider must be explicitly configured and independently validated through Gate 1 and Gate 2 before activation.
- **Unresolved Questions:**
  1. For local Windows 11 dev, do you prefer a **local Linux VM (cgroup v1)** running official pinned Judge0 CE, or a **disposable pinned-digest cgroup v2 community image** strictly for dev?
  2. For production, confirm target Linux VPS/VM specs (minimum 4 vCPU, 4–8 GB RAM).
  3. Confirm whether all 10 `CodeEditor.jsx` languages should be enabled (if supported by Gate 2 `/languages`) or scoped to the core 5 (`javascript`, `python`, `java`, `c`, `cpp`).

---

## 16. Explicit Completion Criteria

> **Proof Standard:** Mocked tests, API health checks (`/system_info`), and container startup do **not** prove successful code execution. Only actual submissions processed end-to-end by the real Judge0 worker can satisfy the live execution gate.

1. Standalone Judge0 deployment passes **Gate 1** and **Gate 2** with the full Mandatory Gate Evidence Package recorded.
2. All 5 CodeX execution flows use `Backend/src/services/execution/` with Judge0 as primary, zero unsafe in-process JS execution, and only `Fully verified` + `Enabled` languages exposed.
3. Authorization, capacity/abuse controls, input/output bounds, infrastructure-error handling, and public/private result isolation are verified by automated tests.
4. Mocked Jest/Vitest suites and live Judge0 smoke tests pass and are reported separately.
5. `API.md`, `Deployment.md`, `CurrentState.md`, and `.env.example` accurately reflect the verified implementation.
