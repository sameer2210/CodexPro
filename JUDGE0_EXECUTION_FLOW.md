# CodeX — Execution Flows (Project, Collab Room & Arena)

**Purpose:** End-to-end documentation of every code execution path in CodeX, verifying exact routes, middleware, services, and frontend state updates.  
**Last Verified Date:** 2026-12-26  
**Relevant Source Files:**
- Project: `Frontend/src/components/project/{CodeEditor,OutputPanel}.jsx`, `Frontend/src/store/slices/projectSlice.js`, `Backend/src/routes/project.routes.js`, `Backend/src/controllers/project.controllers.js`, `Backend/src/services/project.service.js`
- Collab: `Frontend/src/views/Collab/CollabRoom.jsx`, `Frontend/src/services/collabApi.js`, `Backend/src/routes/collab.routes.js`, `Backend/src/controllers/collab.controller.js`, `Backend/src/services/collab.service.js`
- Arena / DSA / Contest / Admin: `Backend/src/routes/{submit,contestRoute,problemRoutes}.js`, `Backend/src/controllers/{userSubmission,contestSubmissionController,userProblems}.js`, `Backend/src/services/problemUtility.js`

---

## A. Project Code Execution

1. **Frontend Trigger:** `CodeEditor.jsx` (`executeCode`) dispatches `executeProjectCode({ projectId, code, language })` (`projectSlice.js`) and navigates to `/project/:projectId?tab=output`. All 11 supported languages are enabled in `CodeEditor.jsx`.
2. **Route & AuthZ:** `POST /api/projects/:id/execute` (`project.routes.js`) enforces `authenticateProjectAccess` (accepts Team `codex_token` or Individual `academy_token`/cookie) and `rateLimiter`.
3. **Controller & Ownership:** `executeProjectCodeController` (`project.controllers.js`) calls `getProjectWithAccess(id, req.user)`, allowing project owners, team members, or active collaborators on a linked `CollabRoom` (`404` otherwise).
4. **Execution:** Calls `executeProjectCode({ code, language, stdin })` (`project.service.js`) → `executionService.executeSingle(...)`.
5. **Response & State:** Returns `200 { success: true, data: { stdout, stderr, compileOutput, statusId, status, exitCode, time, memory, provider } }`. `projectSlice.js` combines `compileOutput`, `stdout`, and `stderr` into `state.execution.output` (and stores `state.execution.meta`), rendered by `OutputPanel.jsx`. Errors (`503`, `400`, `413`, `502`, `504`) populate `state.execution.error`.

---

## B. Collab Room Execution

1. **Frontend Trigger:** `CollabRoom.jsx` (`handleRunCode`) calls `collabApi.executeCode(roomId, { code, language })` (`POST /api/collab/rooms/:roomId/execute`).
2. **Route & AuthZ:** `collab.routes.js` enforces `authenticateCollabAccess` (dual-auth `codex_token` or `academy_token`, live DB check) and `rateLimiter`.
3. **Service:** `collab.service.js:executeRoomCode` calls `assertRoomAccess(roomId, actor)` (verifies active room + active participant), then calls `executionService.executeSingle({ code, language, stdin })`.
4. **Code Sync & Result Behavior:** Code is synchronized across participants via Socket.IO OT (`collabOt.service.js`), **but execution results are returned via HTTP solely to the participant who clicked Run** (execution results are **not** broadcast over Socket.IO).
5. **Frontend Rendering:** `CollabRoom.jsx` renders `execResult.status`, `execResult.time`, `execResult.memory`, `execResult.compileOutput`, `execResult.stdout`, and `execResult.stderr` in the bottom output drawer without crashing the room on errors.

---

## C. Arena / DSA Practice & Contest Execution

> **Architecture Verification:** `userSubmission.js`, `contestSubmissionController.js`, and `userProblems.js` do **not** bypass the unified provider—they call `problemUtility.js` (`isJudge0Configured`, `getLanguageById`, `SubmitBatch`, `submitToken`), which is a thin facade over `Backend/src/services/execution/`.

### 1. DSA Practice (`Backend/src/controllers/userSubmission.js`)
- **Routes:** `POST /api/submission/run/:id` (`runCode`) and `POST /api/submission/submit/:id` (`submitCode`), protected by `rateLimiter` + `userMiddleware`.
- **Code Wrapping:** Merges user `code` into `problem.referenceSolution` by replacing `startCode.initialCode` when both exist.
- **Public Run (`runCode`):** Evaluates `problem.visibleTestCases` via `SubmitBatch`/`submitToken`; returns `{ success, testCases, runtime, memory, errorMessage }` (`hiddenTestCases` are never touched).
- **Private Submit (`submitCode`):** Creates `Submission` (`Pending` → `Running`), evaluates `problem.hiddenTestCases`, compares trimmed `stdout` vs expected output, persists verdict (`Accepted`, `Wrong Answer`, `Compilation Error`, `Time Limit Exceeded`, `Runtime Error`, or `Internal Execution Error` + `503` on Judge0 failure), updates `User.problemSolved` and `TeamArenaAssignment`, and returns aggregate verdict without exposing hidden test inputs/outputs.

### 2. Contests (`Backend/src/controllers/contestSubmissionController.js`)
- **Routes:** `POST /api/contest/:contestId/problem/:problemId/run` (`runContestCode`) and `.../submit` (`submitContestCode`), protected by `rateLimiter` + `userMiddleware`.
- **Authorization:** Verifies contest is active (`live`), user is registered (`isUserRegistered`), and problem belongs to the contest.
- **Public Run vs. Private Submit:** `runContestCode` evaluates `visibleTestCases` and returns per-case results; `submitContestCode` evaluates `hiddenTestCases`, calculates `score`, updates leaderboard (`updateAndEmitLeaderboard`), and returns **only** aggregate `{ id, status, testCasesPassed, totalTestCases, runtime, memory, errorMessage, score }` (zero hidden test inputs, expected outputs, or raw `stdout`).

### 3. Admin Problem Authoring (`Backend/src/controllers/userProblems.js`)
- `createProblem` and `updateProblem` validate `referenceSolution` against `visibleTestCases` via `problemUtility.js` (`SubmitBatch`/`submitToken`) and return `503 EXECUTION_UNAVAILABLE` if Judge0 is unconfigured or `400` if a language is unsupported.

---

## D. Known Limitations & Testing Evidence
- **Limitations:** `CollabRoom.jsx` and `CodeEditor.jsx` do not yet expose a UI `stdin` text box (though backend `executeRoomCode` and `executeProjectCodeController` already accept optional `stdin`). `OutputPanel.jsx` displays `state.execution.output` (which includes `compileOutput`, `stdout`, `stderr`) and `error`, while `state.execution.meta` (`time`/`memory`) is stored in Redux for future UI display.
- **Testing Evidence:** Live `POST /api/collab/rooms/:roomId/execute` (JS, Python, C++, C++ CE) and `POST /api/projects/:id/execute` (Python) verified `200` against `http://127.0.0.1:8000`; `contestSecurityHardening.test.js`, `arena.test.js`, `collabRoom.test.js`, and `executionService.test.js` pass under Jest.
