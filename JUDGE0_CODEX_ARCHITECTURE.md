# CodeX — Judge0 Execution Architecture & Language Registry

**Purpose:** Authoritative technical reference for CodeX's Judge0 code execution architecture, module responsibilities, asynchronous lifecycle, language registry, and verdict mapping.  
**Last Verified Date:** 2026-12-26  
**Relevant Source Files:**
- `Backend/src/services/execution/execution.service.js`
- `Backend/src/services/execution/judge0.provider.js`
- `Backend/src/services/execution/languageRegistry.js`
- `Backend/src/services/execution/resultSerializer.js`
- `Backend/src/services/problemUtility.js`
- `Backend/src/config/config.js`

---

## 1. End-to-End Architecture

```mermaid
flowchart LR
  FE["Frontend (CodeEditor / CollabRoom / Study / Contest)"] -->|"JWT Bearer / Cookie"| RT["Express Route + rateLimiter"]
  RT -->|"AuthZ Middleware"| CTRL["Controller (project / collab / userSubmission / contest / problem)"]
  CTRL -->|"Single or Batch"| EXEC["execution.service.js (validate + orchestrate)"]
  EXEC -->|"Resolve ID"| LANG["languageRegistry.js (11 canonical keys + /languages cache)"]
  EXEC -->|"Submit + Poll"| PROV["judge0.provider.js (JUDGE0_URL + X-Auth-Token / RapidAPI)"]
  PROV -->|"POST /submissions/batch?base64_encoded=true"| J0API["Judge0 Server (:2358)"]
  J0API -->|"Enqueue (noeviction)"| REDIS["Redis (:6379)"]
  J0API -->|"Persist"| PG["PostgreSQL (:5432)"]
  REDIS -->|"COUNT=1 Resque"| WORKER["Judge0 Worker (Isolate 2.2.1, cgroup: private)"]
  PROV -->|"GET /submissions/batch?tokens=..."| J0API
  PROV -->|"Decode base64"| SER["resultSerializer.js"]
  SER -->|"Normalized Result"| FE
```

### Module Responsibilities (Actual Implementation)

| Module | Key Exports / Functions | Responsibility |
|---|---|---|
| `Backend/src/services/execution/execution.service.js` | `validateExecutionPayload`, `executeSingle`, `executeBatch`, `getSupportedLanguages`, `getExecutionHealth` | Enforces 64 KB `code`/`stdin` caps and 25-item batch limit; orchestrates submission and polling; logs sanitized diagnostics (`upstreamStatus`, `errCode`) via `logger.error` without leaking tokens or source code. |
| `Backend/src/services/execution/judge0.provider.js` | `resolveJudge0Config`, `isJudge0Configured`, `fetchJudge0Languages`, `checkJudge0Health`, `submitJudge0Batch`, `pollJudge0Tokens` | Selects `self_hosted` (`JUDGE0_URL` + optional `JUDGE0_AUTH_HEADER`/`JUDGE0_AUTH_TOKEN`, `proxy: false` for loopback) or `rapidapi` (`JUDGE_0_API_KEY` + `JUDGE_0_HOST_API`). Uses `base64_encoded=true` in `self_hosted` mode. |
| `Backend/src/services/execution/languageRegistry.js` | `normalizeLanguageKey`, `getLanguageById`, `updateDiscoveredLanguages`, `getSupportedLanguageKeys`, `getDiscoveredLanguageSummary` | Normalizes aliases (`c++` → `cpp`, `js` → `javascript`, `c#` → `csharp`, etc.), caches `GET /languages` for 5 minutes, and falls back to verified local Judge0 CE IDs. |
| `Backend/src/services/execution/resultSerializer.js` | `safeDecodeBase64`, `decodeSubmissionFields`, `serializeExecutionResult` | Decodes base64 `stdout`, `stderr`, `compile_output`, and `message` (preserving plain non-base64 mock strings in tests), truncates outputs at 64 KB, and normalizes `{ stdout, stderr, compileOutput, message, statusId, status, exitCode, time, memory, provider }`. |
| `Backend/src/services/problemUtility.js` | `isJudge0Configured`, `getLanguageById`, `SubmitBatch`, `submitToken` | Thin compatibility facade delegating to `Backend/src/services/execution/` for `userSubmission.js`, `contestSubmissionController.js`, and `userProblems.js`. |

### Synchronous HTTP Request vs. Asynchronous Judge0 Lifecycle
- **Client → CodeX Backend:** Synchronous HTTP `POST` (waits for execution to finish before responding).
- **CodeX Backend → Judge0:** **Asynchronous submission + polling** (`ENABLE_WAIT_RESULT=false`).
  1. `submitJudge0Batch` sends `POST /submissions/batch` (15s HTTP timeout, **no** blind retry on failure to avoid duplicate execution).
  2. Judge0 returns `[{ token }]` (`201 Created`).
  3. `pollJudge0Tokens` polls `GET /submissions/batch?tokens=...&fields=*` every `EXECUTION_POLL_INTERVAL_MS` (default `1000ms`) up to `EXECUTION_POLL_TIMEOUT_MS` (default `30000ms`), with exponential backoff on HTTP `429` (up to 5 retries).
  4. Status IDs `1` (`In Queue`) and `2` (`Processing`) continue polling; status ID `> 2` completes polling.

---

## 2. Language Registry (Verified Against Live Judge0)

| Canonical Key | Accepted Aliases | Verified Judge0 ID | Live Judge0 Version (`GET /languages`) | Frontend (`CodeEditor.jsx`) |
|---|---|---|---|---|
| `javascript` | `js`, `node` | `63` | `JavaScript (Node.js 12.14.0)` | Yes |
| `python` | `py`, `python3` | `71` | `Python (3.8.1)` | Yes |
| `java` | `java` | `62` | `Java (OpenJDK 13.0.1)` | Yes |
| `cpp` | `c++` | `54` | `C++ (GCC 9.2.0)` | Yes |
| `c` | `c` | `50` | `C (GCC 9.2.0)` | Yes |
| `csharp` | `c#`, `cs` | `51` | `C# (Mono 6.6.0.161)` | Yes |
| `typescript` | `ts` | `74` | `TypeScript (3.7.4)` | Yes |
| `go` | `golang` | `60` | `Go (1.13.5)` | Yes |
| `rust` | `rs` | `73` | `Rust (1.40.0)` | Yes |
| `php` | `php` | `68` | `PHP (7.4.1)` | Yes |
| `ruby` | `rb` | `72` | `Ruby (2.7.0)` | Yes |

- **Unsupported Language Behavior:** `validateExecutionPayload` throws `AppError("Language '...' is not supported by the execution sandbox", 400, "UNSUPPORTED_LANGUAGE")`.
- **Adding a New Language Safely:**
  1. Verify the language exists in Judge0 `GET /languages` and passes compilation/execution smoke tests on the live worker.
  2. Add the canonical key, aliases, fallback ID, and `/languages` regex to `VERIFIED_FALLBACK_IDS`, `LANGUAGE_PATTERNS`, and `ALIAS_TO_CANONICAL` in `Backend/src/services/execution/languageRegistry.js`.
  3. Add the language option and starter template to `Frontend/src/components/project/CodeEditor.jsx`.
  4. Add unit tests in `Backend/tests/execution/executionService.test.js`.

---

## 3. Error & Verdict Mapping

| Outcome | Judge0 `status.id` / Condition | Backend HTTP & Behavior | Never Misclassified As |
|---|---|---|---|
| **Accepted** | `3` | `200`/`201`, `exitCode: 0` (or `Accepted` verdict if output matches) | — |
| **Wrong Answer** | `3` (stdout != expected) or `4` | `200`/`201` with `Wrong Answer` verdict (no hidden test leak) | — |
| **Compilation Error** | `6` | `200` (IDE/Collab) with `compileOutput`; `200`/`201` `Compilation Error` (DSA/Contest) | Not retried; no fallback |
| **Runtime Error** | `7`–`12` (SIGSEGV, NZEC, etc.) | `200` (IDE/Collab) with `stderr`/`exitCode`; `Runtime Error` verdict (DSA/Contest) | Not retried |
| **Time Limit Exceeded** | `5` | `200` (IDE/Collab) with `status: "Time Limit Exceeded"`; `Time Limit Exceeded` verdict | Not retried |
| **Memory / Output Limit** | `11` (`Killed` at `--cg-mem`) / `13` | `200` with `stderr`/status (IDE/Collab) or `Runtime Error` | — |
| **Judge0 Unconfigured / Down / `401`** | Missing config, `ECONNREFUSED`, `401`, `5xx` on `POST` | **`503 EXECUTION_UNAVAILABLE`** (`Internal Execution Error` in DB) | **Never `Wrong Answer`** |
| **Polling Timeout** | `Date.now() >= deadline` (30s) | **`504 EXECUTION_TIMEOUT`** (no duplicate `POST` retry) | **Never `Wrong Answer`** |
| **Malformed Judge0 Response** | Missing `token` or non-array `submissions` | **`502 EXECUTION_FAILED`** | **Never `Wrong Answer`** |

---

## 4. Known Limitations & Testing Evidence
- **Limitations:** Local self-hosted Judge0 uses `Mountok/judge0@a1caf55d` (PR `#606`, Isolate `2.2.1`) with `COUNT=1` for 8 GB RAM hosts; **local dev/testing only, not production-safe**.
- **Testing Evidence:** All 11 languages, `CE`, `RE`, `TLE`, `MLE`, `stdin`, and batch execution verified live against `http://127.0.0.1:2358`; `executionService.test.js` + `collabRoom.test.js` (`2/2` suites, `14/14` tests) passed; full Backend Jest (`19/19` suites, `156/156` tests) passed prior to the final `logger.error` + `proxy: false` polish.
