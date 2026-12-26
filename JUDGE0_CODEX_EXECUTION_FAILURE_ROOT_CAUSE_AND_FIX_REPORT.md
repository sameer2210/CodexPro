# CodeX — Judge0 Execution Failure: Root-Cause Investigation, Fix & Runtime Verification Report

**Date:** 2026-12-26  
**Repository:** `C:\Users\Sam\Desktop\codexpro` (Branch: `main`, HEAD: `eb0457e`)  
**Scope:** Investigation and fix of `POST /api/collab/rooms/:roomId/execute` returning `503 Service Unavailable` (`Code execution provider is temporarily unavailable`).

---

## 1. Initial Observed Failure
- Browser request `POST /api/collab/rooms/:roomId/execute` returned HTTP `503` with `Code execution provider is temporarily unavailable`.
- Stack trace: `Backend/src/services/execution/execution.service.js:91` → `Backend/src/services/collab.service.js:949` → `Backend/src/controllers/collab.controller.js:116`.

## 2. Exact Root Cause
1. **Primary Root Cause (`Backend/.env` missing `JUDGE0_AUTH_TOKEN`):**
   - `infra/judge0/judge0.conf` enables fail-closed API authentication (`AUTHN_HEADER=X-Auth-Token`, `AUTHN_TOKEN=<64-char-token>`).
   - `Backend/.env` had `JUDGE0_URL=http://127.0.0.1:2358` and `JUDGE0_AUTH_HEADER=X-Auth-Token`, **but `JUDGE0_AUTH_TOKEN` was unset (`JUDGE0_AUTH_TOKEN_SET=False`, `TOKENS_MATCH=False`)**.
   - `resolveJudge0Config()` (`Backend/src/services/execution/judge0.provider.js`) omitted the `X-Auth-Token` header when `JUDGE0_AUTH_TOKEN` was empty, so Judge0 rejected `POST /submissions/batch` with HTTP `401 Unauthorized`.
2. **Diagnostic Masking (`Backend/src/services/execution/execution.service.js:91`):**
   - `executeSingle()` caught the Axios `401` error (`err.response.status === 401`, `err.statusCode === undefined`) and converted it into a generic `503 EXECUTION_UNAVAILABLE` without logging `upstreamStatus`.
3. **Secondary Proxy Safeguard (`Backend/src/services/execution/judge0.provider.js`):**
   - `axios` automatically routes requests through `HTTP_PROXY` if set in an environment; added `proxy: false` for loopback `JUDGE0_URL` (`127.0.0.1`, `localhost`, `[::1]`).

## 3. Evidence Proving the Root Cause
- **Config Audit:** `Backend/.env` check showed `JUDGE0_AUTH_TOKEN_SET=False` while `infra/judge0/judge0.conf` had `AUTHN_TOKEN_SET=True` (`TOKENS_MATCH=False`).
- **Live Direct Judge0 Check:** Unauthenticated `GET http://127.0.0.1:2358/system_info` returns `401`; authenticated `GET /system_info` returns `200`.
- **Post-Fix Live CodeX API Check:** After syncing `JUDGE0_AUTH_TOKEN` in `Backend/.env` and restarting Backend (`PID 19124` via `nodemon`), `POST /api/collab/rooms/:roomId/execute` immediately returned `200` with real Judge0 output.

## 4. Old vs. Fixed Request Flow
- **Old Flow:** `CollabRoom.jsx` → `POST /api/collab/rooms/:roomId/execute` → `execution.service.js` → `judge0.provider.js` (`POST http://127.0.0.1:2358/submissions/batch` **without `X-Auth-Token`**) → Judge0 `401` → `execution.service.js:91` swallowed `401` and returned `503`.
- **Fixed Flow:** `CollabRoom.jsx` → `POST /api/collab/rooms/:roomId/execute` → `execution.service.js` → `judge0.provider.js` (`POST` with `X-Auth-Token`, `base64_encoded=true`, `proxy: false`) → Judge0 `201` token → Poll `GET /submissions/batch` → `resultSerializer.js` → `200` `{ stdout, stderr, compileOutput, statusId, status, exitCode, time, memory }`.

## 5. Files Inspected & Modified
- **Inspected:** `Backend/src/services/execution/{execution.service,judge0.provider,languageRegistry,resultSerializer}.js`, `Backend/src/services/collab.service.js`, `Backend/src/controllers/collab.controller.js`, `Backend/src/config/config.js`, `Backend/.env`, `Backend/.env.example`, `infra/judge0/judge0.conf`, `Frontend/src/views/Collab/CollabRoom.jsx`, `Frontend/src/components/project/CodeEditor.jsx`.
- **Modified:**
  - `Backend/.env` (synced `JUDGE0_AUTH_TOKEN` from `infra/judge0/judge0.conf`; gitignored, no secrets printed).
  - `Backend/src/services/execution/execution.service.js` (added sanitized `logger.error` logging `upstreamStatus` and `errCode` without leaking tokens or source code).
  - `Backend/src/services/execution/judge0.provider.js` (added `proxy: false` for loopback `self_hosted` URLs).
  - `Backend/tests/execution/executionService.test.js` (updated `resolveJudge0Config` assertion for `disableProxy: true`).

## 6. Test Results

| Category | Check / Test | Result | Verification Type |
|---|---|---|---|
| **Backend Integration (Live)** | `POST /api/collab/rooms/:roomId/execute` JS (`console.log("CodeX + Judge0 working"); console.log(10 + 20);`) | `200`: `"CodeX + Judge0 working\n30\n"` (`statusId: 3`, `1.187s`) | **Direct runtime verification** |
| **Backend Integration (Live)** | `POST /api/collab/rooms/:roomId/execute` Python (`print(6 * 7)`) | `200`: `"42\n"` (`statusId: 3`, `0.13s`) | **Direct runtime verification** |
| **Backend Integration (Live)** | `POST /api/collab/rooms/:roomId/execute` C++ (`std::cout << "C++ OK"`) | `200`: `"C++ OK\n"` (`statusId: 3`, `0.032s`) | **Direct runtime verification** |
| **Backend Integration (Live)** | `POST /api/collab/rooms/:roomId/execute` C++ Compilation Error (`int main( {}`) | `200`: `statusId: 6`, `"Compilation Error"`, `compileOutput` populated | **Direct runtime verification** |
| **Backend Integration (Live)** | `POST /api/projects/:id/execute` Python (`print('Project OK')`) | `200`: `"Project OK\n"` (`statusId: 3`, `provider: "judge0"`) | **Direct runtime verification** |
| **Browser UI E2E** | Chrome DevTools MCP (`http://localhost:5173`) | **BLOCKED** (`DevToolsActivePort` not active on user's Chrome instance) | **Not verified in browser** |
| **Backend ESLint** | `cd Backend && npm run lint` | `0` errors | **Automated test** |
| **Backend Jest (Execution & Collab)** | `npm test -- tests/execution/executionService.test.js tests/collab/collabRoom.test.js` | `2/2` suites, `14/14` tests passed | **Automated test** |

## 7. Remaining Limitations & Startup Commands
- **Browser UI:** Chrome DevTools remote debugging was not enabled, so live browser UI clicking was not automated; however, the exact Collab Room API endpoint called by `CollabRoom.jsx` is verified live (`200`), and you can test directly in `http://localhost:5173`.
- **Commands to Start System Next Time:**
  1. Judge0: `docker compose -f infra/judge0/compose.yaml up -d`
  2. Backend: `cd Backend && npm run dev` (ensure `JUDGE0_URL=http://127.0.0.1:2358`, `JUDGE0_AUTH_HEADER=X-Auth-Token`, and `JUDGE0_AUTH_TOKEN` matches `infra/judge0/judge0.conf` `AUTHN_TOKEN`)
  3. Frontend: `cd Frontend && npm run dev`
