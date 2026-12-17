# CodeX — Arena UI Redesign, Security Hardening & Architecture Plan

**Date:** 2026-12-17  
**Mode:** Read-Only Deep Architecture Audit & Implementation Plan (No source code, dependencies, or database records modified)  
**Reference Screenshots:**
- **Screenshot 1:** Arena Hub / Problem & Contest Discovery (`media_1797517441891_37f14ff0.jpg`)
- **Screenshot 2:** Split-Pane Coding Workspace (`media_1797517485752_129ddf79.png`)

---

## 1. Verified vs. Assumed Architecture Findings

### Verified Existing Frontend
- **`Frontend/src/views/Arena/ArenaDashboard.jsx`:** Fetches `/contest/overview`, `/contest/:id/participants`, `/contest/:id/leaderboard`, and embeds `<Problem embedded={true} />` (lines 323–329).
- **`Frontend/src/components/academy/Problem.jsx` (1,589 lines):** Standalone `/problems` route; couples `/problem/getAllProblems`, `/playlists/user`, `fetchSolvedProblems` Redux thunk, filtering/sorting, and heavy glassmorphic Academy UI.
- **`Frontend/src/components/contest/ContestWorkspace.jsx` (419 lines):** Renders header + timer, left problem list/description, right `h-[420px]` `CodeEditor`, and plain `output | submissions | leaderboard` tabs. Uses `s._id` (line 373) even though backend `getUserContestSubmissions` returns `id` (line 458). Ignores `runOutput.testCases` returned by `/run`.
- **`Frontend/src/components/project/CodeEditor.jsx` (692 lines):** Authoritative Monaco editor for `/project/:id`. Has `contestMode` prop, **but** its mount `useEffect` (lines 176–205) does **not** check `isContestMode`, so mounting it in `ContestWorkspace` dispatches `setLanguage({ projectId: undefined, ... })`, `updateProjectCode({ projectId: undefined, ... })`, and `socket/codeChange` when `code` is empty.
- **`Frontend/src/context/ContestContext.jsx`:** Simple local state wrapper (`contest`, `participants`, `hasEntered`, `hasCompleted`), not wired into `ArenaDashboard` or `ContestWorkspace`.
- **`Frontend/src/routes/Routes.jsx`:** Protects `/arena`, `/problems`, `/contest/:contestId`, `/contest/:contestId/problem/:problemId`, `/contest/:contestId/leaderboard` via `PrivateRoute` (accepts valid `codex_token` or `academy_token`).

### Verified Existing Backend
- **`Backend/src/models/contest.js`:** Has `name`, `description`, `problems[]`, `startTime`, `endTime`, `createdBy`, `participants[]`, `teamRegistrations[]`, `date`, `isPublic`. Lacks `status` lifecycle enum, `registrationOpenAt`/`registrationCloseAt`, `pausedAt`, `cancelledAt`, and per-problem points.
- **`Backend/src/routes/contestRoute.js`:** Mounts `/today`, `/overview`, `/create`, `/problems` (admin), `/`, `/user/history`, `/:id`, `/update/:id`, `/delete/:id`, `/:contestId/problems`, `/:contestId/problem/:problemId`, `/:contestId/participants`, `/:contestId/register`, `/:contestId/status`, `/:contestId/leaderboard`, `/:contestId/finalize`, `/:contestId/problem/:problemId/submit`, `/:contestId/problem/:problemId/run`, `/:contestId/problem/:problemId/submissions`.
- **`Backend/src/middlewares/userMiddleware.js`:** Verifies JWT (`cookies.token` or `Bearer` header), checks revocation (`sessionStore.isTokenRevoked` fail-closed 503), and for `codex_token` (`teamName` + `username`), validates live team membership via `authService.validateTeamAccess` and attaches `req.teamContext`.
- **Unverified at Runtime:** Live Judge0 execution behavior and live MongoDB `contests` / `problems` production indexes were not queried (read-only code inspection only).

---

## 2. Critical Security & Logic Issues Discovered

1. **[CRITICAL] Hidden Testcase Leak in `submitContestCode` (`Backend/src/controllers/contestSubmissionController.js:176-178, 262`):**
   - On hidden testcase mismatch, `submitContestCode` sets `errorMessage = "Expected: ${normalizedExpected.substring(0, 50)}, Got: ${normalizedActual.substring(0, 50)}"` and returns `errorMessage` in the JSON response (`line 262`). This directly leaks hidden testcase expected outputs and stdout.
   - **Resolution:** Separate `Run` and `Submit` response contracts strictly. `Submit` must return sanitized aggregate verdicts (`status`, `testCasesPassed`, `totalTestCases`, `runtime`, `memory`, `score`, `compilationError` only for `Compilation Error`) and **never** include hidden `input`, `expectedOutput`, or `actualOutput`.
2. **[CRITICAL] Cross-Team & User Data Leak in `toPublicContest` (`Backend/src/services/problemSerializer.js:29-39`):**
   - `toPublicContest` spreads `...source`, exposing raw `participants[]` (all user ObjectIds) and `teamRegistrations[]` (`teamId`, `memberId`, `userId`, `username` of every team) in `GET /api/contest/overview`.
   - **Resolution:** Allowlist only public contest summary fields in `toPublicContest` (`_id`, `name`, `description`, `startTime`, `endTime`, `status`, `isPublic`, `problems`, `participantCount`, `isRegistered`, `registrationOpenAt`, `registrationCloseAt`), stripping `participants` and `teamRegistrations`.
3. **[HIGH] Unprotected Contest Problem Endpoints (`Backend/src/controllers/contestController.js:326-396`):**
   - `getContestProblems` and `getContestProblem` do not check `contest.isPublic` or whether the caller is registered (`participants` / `teamRegistrations`) once a contest goes live.
   - **Resolution:** Enforce `contest.isPublic` (or admin) and verified registration before returning contest problem statements during `live` contests.
4. **[HIGH] Leaderboard Email Leak & Wrong Field (`Backend/src/controllers/leaderboardController.js:244-247`):**
   - Populates `rankings.userId` with `"name email profileImage"` — exposing participant email addresses and referencing `name` instead of `firstName lastName`.
   - **Resolution:** Select only `"firstName lastName avatar"` (never `email`).
5. **[HIGH] Stuck `"Processing"` Submissions on Judge0 Error (`Backend/src/controllers/contestSubmissionController.js:109-153, 266-273`):**
   - If `SubmitBatch` or `submitToken` throws or times out, the `catch` block returns `500` without updating the `ContestSubmission` created at line 109, leaving it stuck in `"Processing"`.
   - **Resolution:** Wrap Judge0 calls in `try/catch` to mark `submission.status = "Error"` and `errorMessage = "Execution service failed"` (sanitized) and return `503`/`500`.
6. **[HIGH] Non-Atomic Team Registration (`Backend/src/controllers/contestController.js:93-137`):**
   - Concurrent `POST /:contestId/register` requests from the same team member can pass the in-memory `alreadyInTeamRegs` check and `$push` duplicate entries into `teamRegistrations`.
   - **Resolution:** Use an atomic conditional `findOneAndUpdate` filter (`"teamRegistrations.memberId": { $ne: teamCtx.memberId }`) or unique compound registration guard.
7. **[MEDIUM] `CodeEditor.jsx` Mount Side-Effect in `contestMode` (`Frontend/src/components/project/CodeEditor.jsx:176-205`):**
   - Mount `useEffect` dispatches Redux `setLanguage`, `updateProjectCode`, and `socket/codeChange` with `projectId: undefined` when `contestMode={true}` and `code` is empty.
   - **Resolution:** Guard `if (isContestMode) return;` in the mount `useEffect` and keyboard shortcut (`Ctrl+S`), or extract a pure `MonacoEditorCore` shared by thin `ProjectCodeEditor` and `ContestCodeEditor` wrappers.
8. **[MEDIUM] `getUserContestSubmissions` Missing Validation & Field Mismatch (`contestSubmissionController.js:439-478`):**
   - Does not validate `ObjectId.isValid(contestId/problemId)` or contest-problem membership, and returns `id` while `ContestWorkspace.jsx` reads `_id`.

---

## 3. Screenshot UI Specification (Preserved & Corrected)

### Screenshot 1 — Arena Hub (`/arena`)
- **Layout:** Left collapsed `Sidebar` + `lg:grid-cols-12` (8-col main + 4-col right rail; stacked `<1024px`).
- **Main Column:**
  1. Compact top utility bar (Arena title, Individual/Team mode badge, quick search, notifications, avatar).
  2. **3-Card Featured Contest Strip:** Up to 3 contests with lifecycle badge, server-synced countdown, participant count, `Register` / `Enter Contest` button (with skeleton/empty states).
  3. **Topic Tag Strip & Category Pills:** Dynamic tags with counts + `Expand`, category pills (`All Topics`, `Algorithms`, `DP`, `Graphs`, etc.).
  4. **Toolbar & Striped Problem Table:** Search input, sort, difficulty/status filter, solved ring (`X / Y Solved`), shuffle button, and clean dark striped rows (`#1A1A1A` / `#262626`) with status icon, numbered title, acceptance (`—` if unavailable), and difficulty (`Easy` `#00B8A3`, `Med.` `#FFC01E`, `Hard` `#FF375F`).
- **Right Rail:**
  1. Contest Schedule & Countdown Card.
  2. Contest Participants Card (Global in Individual mode; strictly user's team in Team mode).
  3. Live Leaderboard & Personal Contest History Card.

### Screenshot 2 — Split-Pane Coding Workspace (`/contest/:contestId` & `/contest/:contestId/problem/:problemId`)
- **Top Bar (`h-12`):** Left (Back, Problem List popover, Prev/Next), Center (`Reset`, `Run`, `Submit`), Right (Server-synced Contest Timer, Leaderboard drawer toggle, User avatar).
- **Left Pane (`~45%`):** `Description | Submissions | Leaderboard` tabs (`Editorial`/`Solutions` disabled during live contests), title + `Solved` badge, difficulty/topics/points pills, formatted description + inline code chips + Examples + Constraints.
- **Right Pane (`~55%`):** Top `</> Code` card reusing `CodeEditor` (`contestMode={true}` with isolated side effects) + Bottom `Testcase | Test Result` drawer (visible sample inputs/outputs in `Testcase`; sanitized `Run` per-case outputs or `Submit` aggregate verdict in `Test Result`).

---

## 4. Contest Lifecycle State Machine

Explicit server-authoritative states (replacing simplistic Upcoming/Live/Completed):
- **`draft`**: Admin-only; invisible to participants.
- **`scheduled`**: Visible in overview; registration not yet open (`now < registrationOpenAt`).
- **`registration_open`**: Users/teams can register (`registrationOpenAt <= now < registrationCloseAt && now < startTime`).
- **`registration_closed`**: Registration closed before start (`registrationCloseAt <= now < startTime`).
- **`live`**: Active solving (`startTime <= now <= endTime`, not paused/cancelled).
- **`paused`**: Admin-paused; timer frozen (`remainingMs` preserved), `run`/`submit` return `403`.
- **`completed`**: `now > endTime` or finalized; `submit` returns `410` (or `403`), `isFinalized` locks rankings.
- **`cancelled`**: Admin-cancelled; `register`/`run`/`submit` blocked (`410`).

**Allowed Transitions:** `draft → scheduled → registration_open → registration_closed → live → completed`; `live ↔ paused`; `{scheduled, registration_open, registration_closed, live, paused} → cancelled`.
**Deadline Policy:** Server captures `arrivalTime = new Date()` upon receiving `POST /submit`. If `arrivalTime <= contest.endTime` (and status is `live`), the submission is accepted for judging even if Judge0 completes a few seconds after `endTime`. Requests arriving after `endTime` are rejected (`403`/`410`). Pending `"Processing"` submissions at finalization are waited/resolved or marked `"Error"` before locking rankings.

---

## 5. Registration, Identity & Team Isolation Data Model

- **Identity Authority:** Server derives `userId` (`req.result._id`) and `req.teamContext` (`teamId`, `memberId`, `isAdmin`) **exclusively** from verified JWT + `authService.validateTeamAccess` in `userMiddleware`. Frontend never supplies `userId`, `teamId`, or `userType`.
- **Dual Mode Semantics:**
  - **Individual (`!req.teamContext`):** Registration belongs to `userId` (`$addToSet: { participants: userId }`). `participantCount` = `participants.length`. Leaderboard is global.
  - **Team (`req.teamContext`):** Individual team-member participation scoped to `teamId`. Atomic update adds `userId` to `participants` and conditionally inserts `{ teamId, memberId, userId, username, registeredAt }` into `teamRegistrations` only if `(teamId, memberId)` is not already present.
  - **Removed Team Members:** Because `userMiddleware` calls `authService.validateTeamAccess` on every request, removed members are immediately blocked (`401`). `getContestParticipants` and `getContestLeaderboard` filter strictly by `req.teamContext.teamId` (and active team membership), preventing cross-team leakage.
  - **Database Constraint Recommendation:** Add a compound partial/unique check or dedicated `ContestRegistration` index `{ contestId: 1, userId: 1, teamId: 1 }` if registration metadata grows, or enforce atomic `$ne` filter on `Contest.findOneAndUpdate`.

---

## 6. Authoritative Scoring & Leaderboard Rules (Product Decision Required)

Current codebase (`contestSubmissionController.js:15-35` & `leaderboardController.js:8-87`) implements:
- **Partial/Difficulty Scoring:** Easy = `10`, Medium = `20`, Hard = `30`, scaled by `(baseScore / hiddenTestCases.length) * testCasesPassed`, **but** `generateRankings` only sums `score` for `status === "Accepted"` submissions (picking lowest `runtime` per problem) and sorts by: `totalScore DESC → problemsSolved DESC → lastSubmissionTime ASC → totalRuntime ASC`.
- **Product Decision Required Before Implementation:**
  - Confirm whether to keep **Difficulty-based points (`10/20/30`) with fastest-AC tie-break** (existing behavior) OR adopt **ICPC/LeetCode time-penalty scoring** (`score` per problem + `wrongAttempts * 5m` penalty).
  - Confirm whether Team mode ranks **individual team members within the team** (current `teamRank` behavior) or **aggregates a single team score across teams**.

---

## 7. Global Problem Catalog vs. Contest Problems & Hook Extraction

- **Strict Separation:**
  - **Global Problem Catalog (`/problems` & Arena discovery table):** Uses `/problem/getAllProblems` + `/problem/problemsSolvedByUser`. Clicking a global problem navigates to `/problem/:id` (`ProblemSolve.jsx`).
  - **Contest Problems (`/contest/:contestId`):** Uses `/contest/:contestId/problems`. Ordered by `contest.problems`, validated for contest association, and clicking navigates within `/contest/:contestId/problem/:problemId`. A global problem never becomes a contest problem implicitly.
- **Safe Extraction from `Problem.jsx` (1,589 lines):**
  1. Add characterization tests for `/problems` (search, difficulty, tag, sort, playlist, pagination, solved status) first.
  2. Extract pure utilities (`Frontend/src/utils/problemFilters.js`) for search/difficulty/tag/sort filtering.
  3. Extract `Frontend/src/hooks/useProblemsCatalog.js` (fetches `/problem/getAllProblems` + `fetchSolvedProblems` only — **no** Academy playlist logic).
  4. Keep playlist fetching/modals inside `Problem.jsx` (`/problems`) untouched.

---

## 8. Shared CodeEditor Isolation & Draft Persistence Strategy

- **No Second Monaco Editor:** Reuse `Frontend/src/components/project/CodeEditor.jsx`.
- **Side-Effect Isolation:**
  - Guard lines 176–205 (`useEffect` mount init) and line 223 (`Ctrl+S` toast) with `if (isContestMode) return;` so Contest mode **never** dispatches `setLanguage`, `updateProjectCode`, `saveProjectCode`, or `socket/codeChange`.
  - Alternatively, if further decoupling is needed, extract `MonacoCore.jsx` inside `components/project/` and keep `CodeEditor.jsx` (Project) and `ContestCodeEditor` (Contest) as thin wrappers.
- **Contest Draft Persistence:**
  - Store drafts in `localStorage` keyed by `codex_contest_draft_${userId}_${contestId}_${problemId}_${language}` (isolated per user, contest, problem, and language).
  - Clear contest drafts on logout (`clearAcademySession` / `clearTeamSession`) or contest completion cleanup; handle `Reset` to restore `selectedProblem.startCode` for the active language.

---

## 9. Timer & Execution Edge Cases

- **Server-Time Sync:** Compute `serverOffsetMs = Date.parse(serverTime) - Date.now()` on `/overview` and `/problems` responses; resync every 60s and on `visibilitychange` (tab resume from browser suspension).
- **Client Clock Manipulation:** Display uses `Date.now() + serverOffsetMs` for UI only; Backend enforces `contest.startTime` / `contest.endTime` using server `new Date()`.
- **Judge0 Timeout/Failure:** Configure explicit Axios timeout on `SubmitBatch`/`submitToken`; on failure, mark `ContestSubmission` as `"Error"` (never leave `"Processing"`), return `503` without leaking Judge0 internals or hidden inputs.

---

## 10. Complete Backend API Contracts

| Endpoint | Method | Auth / Scope | Success Response | Error Codes |
|---|---|---|---|---|
| `/api/contest/overview` | `GET` | `userMiddleware` (Ind/Team) | `200 { serverTime, mode, contests[] }` (allowlisted `toPublicContest`, no raw `participants`/`teamRegistrations`) | `401`, `500` |
| `/api/contest/:contestId/register` | `POST` | `userMiddleware` (Ind/Team) | `200 { success, message, contest }` (atomic `$addToSet` / conditional `teamRegistrations`) | `400`, `401`, `403`, `404`, `409`, `410` |
| `/api/contest/:contestId/status` | `GET` | `userMiddleware` | `200 { status: { isRegistered, contestStatus } }` | `400`, `401`, `404` |
| `/api/contest/:contestId/participants` | `GET` | `userMiddleware` | `200 { mode, participants[] }` (team-filtered in Team mode) | `400`, `401`, `404` |
| `/api/contest/:contestId/problems` | `GET` | `userMiddleware` + Registered | `200 { serverTime, problems[] }` (`publicProblemSelect`) | `400`, `401`, `403`, `404` |
| `/api/contest/:contestId/problem/:problemId` | `GET` | `userMiddleware` + Registered | `200 { serverTime, problem }` | `400`, `401`, `403`, `404` |
| `/api/contest/:contestId/problem/:problemId/run` | `POST` | `rateLimiter` + `userMiddleware` + Reg + Live | `200 { success, testCases[], testCasesPassed, totalTestCases, runtime, memory, errorMessage }` (visible cases only) | `400`, `401`, `403`, `404`, `410`, `413`, `429`, `503` |
| `/api/contest/:contestId/problem/:problemId/submit` | `POST` | `rateLimiter` + `userMiddleware` + Reg + Live | `200 { success, submission: { id, status, testCasesPassed, totalTestCases, runtime, memory, score, errorMessage } }` (**NO hidden test inputs/outputs**) | `400`, `401`, `403`, `404`, `410`, `413`, `429`, `503` |
| `/api/contest/:contestId/problem/:problemId/submissions` | `GET` | `userMiddleware` (Owner only) | `200 { submissions[] }` (include `_id`) | `400`, `401`, `404` |
| `/api/contest/:contestId/leaderboard` | `GET` | `userMiddleware` | `200 { serverTime, mode, leaderboard: { rankings[] }, contest }` (`firstName lastName avatar`, no `email`) | `400`, `401`, `404` |
| `/api/contest/user/history` | `GET` | `userMiddleware` | `200 { history[] }` (personal user only) | `401`, `500` |
| `/api/problem/getAllProblems` | `GET` | `userMiddleware` | `200 { problems[] }` (global catalog) | `401`, `500` |

---

## 11. Expanded Test Matrix (Categories A–U)

| ID | Category | Precondition → Action → Expected Result | Level | Security / Regression Relevance |
|---|---|---|---|---|
| **A** | Arena Navigation & UI | Auth user opens `/arena` → renders 3-card contest strip, topic bar, striped table, right rail (no embedded Academy `Problem` glass UI) | Frontend Vitest | Prevents UI regression |
| **B** | Individual Auth | `academy_token` user loads `/arena` → `mode: "individual"`, global participants & leaderboard shown | Integration | Token isolation |
| **C** | Team Auth & Isolation | `codex_token` Team A user loads `/arena` & `/overview` → only Team A `teamRegistrations` & `teamRank`; Team B IDs/names absent | Backend Jest + Vitest | **Critical** cross-team isolation |
| **D** | Registration & Concurrency | Two concurrent `POST /register` requests by same Team member → atomic update prevents duplicate `teamRegistrations` | Backend Jest | Race-condition safety |
| **E** | Contest Lifecycle | `draft`/`scheduled`/`paused`/`cancelled`/`completed` contests → `run`/`submit` rejected with `403`/`410` | Backend Jest | Lifecycle enforcement |
| **F** | Contest Problem Assoc. | Request `/contest/:cId/problem/:otherProblemId` not in `contest.problems` → `404` | Backend Jest | Prevents solving non-contest problems |
| **G** | Problem Catalog & Academy | `/problems` route with extracted `useProblemsCatalog` → search, tags, difficulty, playlists, pagination unchanged | Frontend Vitest | Preserves `/problems` |
| **H** | Shared Editor & Project | `/project/:id` mount/edit/save/socket + `/contest/:id` mount → Contest mode never dispatches `projectSlice` or `socket/codeChange` | Frontend Vitest | **Critical** Project regression |
| **I** | Code Execution (`Run`) | `POST /run` with valid code → evaluates `visibleTestCases` only, returns per-case `testCases[]` | Backend Jest | Core IDE flow |
| **J** | Hidden Testcase Security | `POST /submit` failing on hidden case → `errorMessage` and JSON response contain **zero** hidden `input` or `expectedOutput` substrings | Backend Jest | **Critical** anti-cheat/security |
| **K** | Submission Deadline | Request arrives 100ms before `endTime` vs 100ms after `endTime` → pre-deadline accepted even if Judge0 finishes late; post-deadline `403`/`410` | Backend Jest | Authoritative deadline |
| **L** | Judge0 Failure/Timeout | `SubmitBatch` throws or times out → `ContestSubmission` updated to `"Error"` (not stuck `"Processing"`), returns `503` | Backend Jest | Reliability |
| **M** | Timer Synchronization | Client clock skewed +1hr + tab suspended/resumed → timer stays synced to `serverTime` | Frontend Vitest | Anti-tamper display |
| **N** | Leaderboard & Ties | Equal score & solved count → sorted by earlier `lastSubmissionTime` then lower `totalRuntime`; no `email` field in response | Backend Jest | Fair ranking & PII protection |
| **O** | Contest Finalization | Admin triggers `/finalize` → `isFinalized: true`, rankings locked | Backend Jest | Final standings |
| **P** | Refresh & Deep Linking | Hard refresh on `/contest/:cId/problem/:pId` → loads exact contest & problem without redirect loop | Frontend Vitest | Deep link stability |
| **Q** | Responsive Layouts | `<768px` & `768–1024px` viewports → Arena stacks right rail below table; ContestWorkspace switches cleanly between Problem & Editor | Frontend Vitest / Browser | Mobile usability |
| **R** | Accessibility | Keyboard navigation across tabs, problem list, `Testcase`/`Test Result`, ARIA labels on timer & status badges | Frontend Vitest | A11y compliance |
| **S** | API Loading/Error/Empty | `500`/network error or `[]` contests/problems → skeletons, explicit empty states, working `Retry` button | Frontend Vitest | Resilience |
| **T** | Memory Leaks & Listeners | Unmounting `ContestWorkspace` / `ArenaDashboard` / `CodeEditor` → clears `setInterval` timers, resize listeners, Monaco models | Frontend Vitest | Stability |
| **U** | DB Indexes & Concurrency | `Contest` & `ContestSubmission` queries use indexed `{ startTime, endTime }`, `{ teamRegistrations.teamId }`, `{ contestId, userId, problemId }` | Backend Jest | Query performance |

---

## 12. Dependency-Ordered Implementation Phases (11 Phases)

1. **Phase 1 — Architecture & Endpoint Verification:** Confirm product decisions (Section 13) and characterization baseline tests.
2. **Phase 2 — Lifecycle, Registration, Identity & Scoring Model:** Update `Contest` schema (`status`, registration window, pause/cancel timestamps) and atomic registration rules (`Backend/src/models/contest.js`, `contestController.js`).
3. **Phase 3 — Shared Problem Catalog Extraction:** Add `Problem.jsx` characterization tests, extract `problemFilters.js` & `useProblemsCatalog.js`, keep `/problems` intact.
4. **Phase 4 — Screenshot-Based Arena UI (`/arena`):** Build `ArenaContestBannerStrip`, `ArenaTopicBar`, `ArenaProblemTable`, `ArenaRightRail`, refactor `ArenaDashboard.jsx`.
5. **Phase 5 — Backend Contracts & Serialization Hardening:** Fix `toPublicContest` leak, fix `submitContestCode` hidden testcase leak & stuck `"Processing"` bug, fix `leaderboardController` email leak, enforce registration on `getContestProblems`/`getContestProblem`.
6. **Phase 6 — Existing Shared Editor Integration:** Isolate `CodeEditor.jsx` mount `useEffect` in `contestMode`, add `hideActionButtons`/`compactHeader` props, add contest draft persistence.
7. **Phase 7 — Contest Workspace (`/contest/:contestId`):** Build `ContestTopBar`, `ContestProblemPane`, `ContestTestDrawer`, refactor `ContestWorkspace.jsx`.
8. **Phase 8 — Timer & Submission Lifecycle:** Add 60s + `visibilitychange` `serverTime` resync, deadline lock, Judge0 failure handling.
9. **Phase 9 — Leaderboard & History:** Wire `ContestLeaderboard` / `ContestProblemPane` `Leaderboard` tab and `/contest/user/history` cleanly.
10. **Phase 10 — Security, Concurrency & Regression Tests:** Implement full Categories A–U test suites across Backend Jest and Frontend Vitest.
11. **Phase 11 — Responsive Polish & Browser Verification:** Verify desktop/tablet/mobile layouts, ESLint, Vite production build, and live browser DevTools check.

---

## 13. Final Approved Decisions, Migration & Acceptance Criteria

1. **Scoring Model (Approved):** Preserve difficulty-based scoring (Easy `10`, Medium `20`, Hard `30`) scaled by `(baseScore / hiddenTestCases.length) * testCasesPassed`, with `Accepted`-only leaderboard summation (`generateRankings` picks the best `Accepted` runtime per problem, preventing duplicate points on repeated `Accepted` submissions) and tie-breaking (`totalScore DESC → problemsSolved DESC → lastSubmissionTime ASC → totalRuntime ASC`).
2. **Team Leaderboard (Approved):** Rank individual team members within their own team (`teamRank`), strictly filtered by verified `req.teamContext.teamId`. No cross-team participant/submission/ranking exposure and no inter-team aggregate scoring in this pass.
3. **Contest Lifecycle (Approved):** Server-authoritative timestamp calculations (`scheduled`, `registration_open`, `registration_closed`, `live`, `completed`) combined with explicit admin overrides (`draft`, `paused`, `cancelled`) and pause/resume duration preservation (`pausedAt`, `pausedDurationMs` / shifted `endTime` on resume). No background job needed.
4. **Editorial / Solutions (Approved):** Unavailable during active contests; unlocked only after contest completion and authorization checks.
5. **Database Migration & Rollback:** Additive optional fields on `Contest` (`status`, `registrationOpenAt`, `registrationCloseAt`, `pausedAt`, `pausedDurationMs`, `cancelledAt`) default safely for existing contest documents (`isPublic: true` without `status` resolves dynamically from `startTime`/`endTime`). No destructive index drops or data migrations required; rollback is a safe code revert.
6. **Final Acceptance Criteria:** Arena matches Screenshots 1 & 2, `/problems` remains functional via shared `useProblemsCatalog.js`, `CodeEditor.jsx` is strictly reused with `contestMode` side-effect isolation and `/project/:id` regression coverage, hidden testcases and participant PII (`email`, cross-team `teamRegistrations`) never leak, and Backend Jest, Frontend Vitest, ESLint, Vite build, and `git diff --check` all pass.

