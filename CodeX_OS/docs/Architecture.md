# CodeX Architecture

**Status:** Distinguishes **Verified current** shape from **Proposed** targets.

## 1. Product architecture

CodeX combines Academy/DSA practice, collaborative IDE projects, contests, AI assistance, discussions, WebRTC, dashboards, and premium/payment UI.

Target student workflow (Proposed):
**Learn → Try → Practice → Guidance → Collaborate → Submit/compete → Review → Next.**

## 2. Current technical shape (Verified)

### Frontend

- React 19 + Vite 6 under `Frontend/src`
- React Router lazy routes in `routes/Routes.jsx`
- Redux Toolkit (`store/slices/*`) + Context (`context/*`)
- Canonical HTTP: `api/config.jsx` (axios). `utils/axiosClient.js` re-exports the same instance. SSE uses `apiFetch` / `getAuthToken` from the same module.
- Socket.IO client via `services/socket/socketClient.js` (`utils/socketMiddleware.js` adapts Project/Call Redux actions to `socketClient.js`; `services/chat/*` powers `/chat`; `webrtc/collabSocket.js` stays isolated for Collab Room OT); WebRTC under `webrtc/`
- Shared UI: `components/ui/*` only

### Folder responsibilities (Frontend)

| Folder | Responsibility |
|--------|----------------|
| `views/` | Top-level pages (Landing, IDE Dashboard, Auth, Admin shell) |
| `components/<domain>/` | Feature UI (academy, contest, project, Ai, …) |
| `components/ui/` | Reusable primitives |
| `components/layout/` | Shell chrome |
| `api/` | Axios instance + shared fetch helpers |
| `utils/apis/` | Domain API helpers |
| `services/` | Thin service wrappers |
| `store/` | Redux |
| `context/` | Theme / contest / auth facade |
| `hooks/`, `lib/` | Shared hooks / notify-sounds |

### Backend

- `server.js`: HTTP server, `src/socket/index.js` Socket.IO server (`socketAuth.middleware.js`, `socketRooms.js`, `handlers/{chat,project,call}.handler.js`, `collabSocket.service.js`), DB connect (`src/db/db.js`), Redis (optional), cron, gracefulShutdown
- `src/app.js`: Express middleware, CORS, route mounts, 404, errorHandler
- Layers: `routes/` → `controllers/` → `services/` / models; `middlewares/` for auth

### Dual auth boundaries (Verified)

| System | UI Mode | Mounts | Token | Frontend |
|--------|---------|--------|-------|----------|
| Team | `/login`, `/register` (`Team Workspace` tab) | `/api/auth`, projects, messages, webrtc, sockets | `codex_token` | `authSlice` + Team Google OAuth (`/auth/google`) |
| Academy / Individual | `/login`, `/register` (`Individual Account` tab; `/academy/login` & `/academy/register` redirect here) | `/api/user` + academy APIs | `academy_token` | `AuthContext` + Password / Email OTP / Mobile OTP / Google GIS (`/user/googleLogin`) |

**Decision:** Preserve both isolated token domains and backends; unify only the `/login` and `/register` entry pages via explicit mode tabs. See ADR-001, ADR-006, ADR-007.

### AI router ownership (Implemented)

| Routes | Owner file |
|--------|------------|
| `POST /api/ai/chat`, `POST /api/ai/assistant`, health/capabilities | `routes/AiChat.js` |
| Interview create/continue/end/session/feedback/resume/recording | `routes/aiInterview.js` |

### Dashboard split & Sidebar layout (Implemented)

| Route | Owner | Purpose |
|-------|-------|---------|
| `/dashboard`, `/team`, `/activity` | `views/MainDashboard.jsx` | Redesigned dark Main Workspace Dashboard (Collab Rooms, Recent Projects, Friends/Team Activity, Pending Invitations, Study/Arena shortcuts); `/practice` and `/projects` redirect here |
| `/collab`, `/collab/create`, `/collab/:roomId`, `/collab/invite/:token` | `views/Collab/{CollabLobby,CollabRoom,CollabInviteAccept}.jsx` | Dedicated Collab Room experience: OT code sync, ephemeral cursors/presence, room chat, multi-peer WebRTC audio/video, RBAC invitations |
| `/chat` | `views/Chat/ChatPage.jsx` (`components/chat/*`) | WhatsApp-inspired two-panel Individual DM, Individual Group, and Team Group messaging (`/api/chat/*` + `chat:*` socket events) |
| `/study`, `/stats` | `views/Study/StudyDashboard.jsx` (`dashboards/DashboardPage.jsx`) | Learning workspace hub: DSA progress, Today's Tasks, POTD, Pinned Subjects, Planly, Team Assignments |
| `/study/dsa`, `/study/dsa/:problemId` | `views/Study/DSAPracticePage.jsx`, `views/Study/StudyCodingWorkspace.jsx` | DSA Practice Set & Split-Pane Coding Workspace (reuses `CodeEditor.jsx` with `contestMode={true}`) |
| `/study/prep-hub`, `/study/system-design`, `/study/planly` | `views/Study/PrepHubPage.jsx`, `SystemDesignHub.jsx`, `PlanlyPage.jsx` | Prephub Roadmap, System Design Hub, and Planly Planner |
| `/study/visualizer`, `/visualizer` | `views/Study/StudyVisualizerPage.jsx`, `components/academy/DSAVisualizer.jsx` | Interactive DSA visualizer (inside Study shell + standalone `/visualizer`) |
| `/arena`, `/contests` | `views/Arena/ArenaDashboard.jsx` (`views/Arena/ContestPage.jsx`) | Coding competitions & arena |

- **Authenticated routing & back-navigation:** `PublicRoute` redirects authenticated sessions (`codex_token` or `academy_token`) from `/`, `/login`, and `/register` to `/dashboard` (`replace`); `Login.jsx`/`Register.jsx` navigate with `{ replace: true }`; `Sidebar` logout clears only the active session(s) and navigates to `/`.
- **Sidebar layout (`components/layout/Sidebar.jsx`):** Flex-column shell (`shrink-0` logo header, `flex-1 min-h-0 overflow-y-auto` grouped middle nav, `shrink-0` 3 fixed bottom actions: Settings, Help, Logout). Desktop hover expansion overlays (`z-50`) while `MainDashboard` retains a stable `80px` left offset so top tabs/content never compress.

## 3. Socket.IO / WebRTC (Verified intent; preserve contracts)

- Socket handshake expects team credentials today.
- Project rooms, chat, code sync, call signaling live in `server.js` + services.
- Do not redesign event names in casual fixes.

## 4. Proposed logical domain boundaries

Identity, Learning, Problems, Submissions/judge, Progress, Competition, Collaboration, Communication, AI mentor, Community, Billing, Platform infra — **logical**, not a mandate to microservice or rename folders.

## 5. Safe execution boundary (Implemented — Judge0 Primary)

CodeX executes all untrusted user code through an isolated Judge0 execution pipeline (`Backend/src/services/execution/`). In-process `eval`, `new Function`, `node:vm`, and unsandboxed `child_process` execution are prohibited; `project.service.js`'s former `executeLocalJavaScript` stub has been replaced by `executeProjectCode`.

```mermaid
flowchart LR
  Frontend["Frontend (Render Static Site: CodeEditor / CollabRoom / Study / Contest)"] -->|"HTTPS / Socket.IO"| RT["Backend Express + Socket.IO (Render Web Service)"]
  RT -->|"AuthZ + RateLimiter"| CTRL["Controller (project / collab / userSubmission / contest / problem)"]
  CTRL -->|"Single or Batch"| EXEC["execution.service.js (validate + orchestrate)"]
  EXEC -->|"Resolve ID"| LANG["languageRegistry.js (11 keys + /languages cache)"]
  EXEC -->|"Submit + Poll (HTTPS + X-Auth-Token)"| PROV["judge0.provider.js (External VPS or RapidAPI)"]
  PROV -->|"POST /submissions/batch?base64_encoded=true"| J0API["Judge0 Server (:2358)"]
  J0API -->|"Enqueue (noeviction)"| REDIS["Redis (:6379)"]
  J0API -->|"Persist"| PG["PostgreSQL (:5432)"]
  REDIS -->|"COUNT=1 Resque"| WORKER["Judge0 Worker (Isolate 2.2.1, cgroup: private)"]
  PROV -->|"GET /submissions/batch?tokens=..."| J0API
  PROV -->|"Decode base64"| SER["resultSerializer.js"]
  SER -->|"Normalized Result"| FE
```

- **Unified Backend Pipeline (`Backend/src/services/execution/`):**
  - `execution.service.js`: `validateExecutionPayload`, `executeSingle`, `executeBatch`, `getSupportedLanguages`, `getExecutionHealth`. Enforces 64 KB `code`/`stdin` caps and 25-item batch limit, and logs sanitized diagnostics (`upstreamStatus`, `errCode`) without secrets.
  - `judge0.provider.js`: `resolveJudge0Config`, `isJudge0Configured`, `fetchJudge0Languages`, `checkJudge0Health`, `submitJudge0Batch` (no blind `POST` retry), `pollJudge0Tokens` (bounded 30s polling, `429` backoff). Uses `base64_encoded=true` in `self_hosted` mode (`proxy: false` for loopback URLs).
  - `languageRegistry.js`: Normalizes aliases (`c++` → `cpp`, `js` → `javascript`, `c#` → `csharp`), caches `GET /languages` for 5 min, and maps 11 verified languages: `javascript` (`63`), `python` (`71`), `java` (`62`), `cpp` (`54`), `c` (`50`), `csharp` (`51`), `typescript` (`74`), `go` (`60`), `rust` (`73`), `php` (`68`), `ruby` (`72`).
  - `resultSerializer.js`: Safely decodes base64 fields (`stdout`, `stderr`, `compile_output`, `message`), truncates at 64 KB, and returns `{ stdout, stderr, compileOutput, message, statusId, status, exitCode, time, memory, provider }`.
  - `problemUtility.js`: Thin compatibility facade delegating `isJudge0Configured`, `getLanguageById`, `SubmitBatch`, and `submitToken` to `Backend/src/services/execution/`.
- **Feature Execution Flows:**
  - **Project IDE:** `CodeEditor.jsx` → `projectSlice.js:executeProjectCode` → `POST /api/projects/:id/execute` (`authenticateProjectAccess` + `rateLimiter`) → `project.controllers.js:executeProjectCodeController` → `project.service.js:executeProjectCode` → `executionService.executeSingle`.
  - **Collab Room:** `CollabRoom.jsx` → `collabApi.executeCode` → `POST /api/collab/rooms/:roomId/execute` (`authenticateCollabAccess` + `rateLimiter`) → `collab.service.js:executeRoomCode` (`assertRoomAccess`) → `executionService.executeSingle`. Execution results are returned via HTTP to the caller (not broadcast over Socket.IO).
  - **Arena / DSA & Contests:** `userSubmission.js` (`runCode`/`submitCode`), `contestSubmissionController.js` (`runContestCode`/`submitContestCode`), and `userProblems.js` (`createProblem`/`updateProblem`) all call `problemUtility.js` (`SubmitBatch`/`submitToken`), which delegates to `execution/` with hidden test cases stripped from public responses.

## 6. Verified Module Ownership, Conventions & Future Feature Rules

### Backend (`Backend/src/`)
- **Active canonical layers:** `app.js` (Express mounts, including public `/api/otp` via `smsOtp.routes.js`), `config/` (env/Redis/Socket/Razorpay/`smsOtpConfig.js`), `db/db.js`, `routes/` (HTTP route definitions only, no business logic), `controllers/` (HTTP request/response & validation), `services/` (business logic, external providers: Resend `email.service.js`, canonical APITxT SMS `otp/apitxtOtp.service.js` + `otp/smsOtp.service.js`, `auth.service.js`, `project.service.js`, `ai.service.js`; legacy `sms.service.js` removed), `middlewares/` (`authMiddleware.js`, `userMiddleware.js`, `adminMiddleware.js`), `models/` (`15` active flat Mongoose models, including `smsOtp.model.js` and `smsOtpSendQuota.model.js`) + `5` active `modules/` models (`emailVerification`, `otpRateLimit`, `otpVerification`, `revokedToken`, `teamInvitation`), `common/` (`errorHandler.js`, `sessionStore.js`, `AppError.js`), `scripts/` (manual dry-run-first migrations), `tests/` (`tests/**/*.test.js`, including `tests/otp/smsOtp.test.js`; `smsSsrf.test.js` removed) + `src/__tests__/googleLogin*.test.js` (`9` active Jest suites via `jest.config.cjs`; obsolete `src/__tests__/auth.integration.test.js` excluded).
- **Deferred / unwired:** `Backend/src/deferred/` (`4` isolated files: `unifiedAuth.js`, `discussionSocketController.js`, `participation.js`, `geminiManager.js`) and `10` future/unwired domain models in `modules/**` (`academy/models/subject.model.js`, `identity/models/{passwordResetToken,user,userSession}.model.js`, `projects/models/{project,projectActivity,projectFile,projectMember}.model.js`, `teams/models/{team,teamMembership}.model.js`) — preserved without wiring; mixed flat + `modules/` boundary remains until a future migration ADR. Obsolete duplicates (`routes/user.js`, `middlewares/rateLimiter.js`, `database/connection.js`) were removed.
- **ESM convention:** Always include explicit `.js` extensions on relative imports.

### Frontend (`Frontend/src/`)
- **Page & layout ownership:** `views/` (`Landing.jsx`, `MainDashboard.jsx`, `Homepage.jsx`, `Auth/*`, `Study/StudyDashboard.jsx`, `Arena/{ArenaDashboard,ContestPage}.jsx`, `Admin/AdminPage.jsx`), `components/layout/` (`Layout.jsx`, `Navigation.jsx`, `Navbar.jsx`, `Sidebar.jsx`), `routes/Routes.jsx` (validates JWT structure/expiry via `isTokenValid` before auth redirects; `Sidebar.jsx` isolates logout to the active auth context via `resolveActiveAuthContext`).
- **Feature & shared ownership:** `components/{academy,admin,Ai,auth,common,connections,contest,dashboards,discuss,page,project,ui,user,visualizers}/` and `Frontend/src/deferred/` (`11` isolated unmounted UI/helper drafts). Always reuse `components/ui/*` primitives and `api/config.jsx` (`axiosClient.js` re-export) + `api/authTokens.js`.
- **Naming & verified source counts:** PascalCase for React components (`MainDashboard.jsx`, `StudyDashboard.jsx`, `ArenaDashboard.jsx`), camelCase for utilities/hooks/slices, no TypeScript `any`, and `0` circular dependencies / `0` broken imports verified across `96` `.js` files under `Backend/src/` (includes `src/deferred/` and `src/__tests__/`; excludes `server.js`, `scripts/`, `tests/`, config) and `144` `.js`/`.jsx` source files under `Frontend/src/` (includes `src/deferred/` and `12` Vitest files; excludes `e2e/`, CSS, config).

### Adding Future Features
1. Place new Backend endpoints in `routes/` → `controllers/` → `services/` → `models/`, enforcing either `verifyToken` (Team) or `userMiddleware` (Individual) explicitly.
2. Place new Frontend pages under `views/<Domain>/` and lazy-load them in `routes/Routes.jsx`; reuse `components/ui/*` and `api/config.jsx`.
3. Add Jest (`Backend/tests/`) and Vitest (`Frontend/src/**/*.test.*`) tests and update `CodeX_OS` docs before completion.

## Centralized Logging & Process Lifecycle
- **Backend:** `Backend/src/utils/logger.js` exports `logger`, `securityLogger`, `fatalLogger`, `validateRequestId`, `buildSerializers`, and `flushLogs()`. `Backend/src/app.js` mounts independent `X-Request-Id` propagation before `pino-http` (`LOG_ENABLED && LOG_HTTP_ENABLED` gating, `res.locals.errorLogged` deduplication with `Backend/src/common/middleware/errorHandler.js`). `Backend/server.js` handles `unhandledRejection`, `uncaughtException`, `SIGINT`, and `SIGTERM` via idempotent `gracefulShutdown` (10s bounded timeout).
- **Frontend:** `Frontend/src/utils/logger.js` provides `createBrowserLogger` / `sanitizeMeta`, used by `ErrorBoundary.jsx`, `api/config.jsx`, and `utils/socketMiddleware.js`.
- **Arena & Contest UI:** `ArenaDashboard.jsx` renders `ArenaContestBannerStrip`, `ArenaTopicBar`, `ArenaProblemTable`, and `ArenaRightRail` using shared `useProblemsCatalog.js` / `problemFilters.js` (keeping `/problems` `Problem.jsx` playlists separate). `ContestWorkspace.jsx` renders `ContestTopBar`, `ContestProblemPane`, `ContestTestDrawer`, and reuses `CodeEditor.jsx` (`contestMode={true}` with isolated Redux/Socket/autosave side effects).

## Three-Dashboard Architecture
- **Hub (`/dashboard` & `/collab/*`):** `MainDashboard.jsx` presents live Collab Rooms, Recent Projects, Friends/Team Activity, Pending Invitations, and shortcuts to `/study` and `/arena` (legacy `PracticeDashboard` at `/practice` removed; `/practice` and `/projects` redirect to `/dashboard`, while `/create-project` and `/project/:id` remain active). `CollabLobby.jsx` + `CollabRoom.jsx` + `CollabInviteAccept.jsx` reuse `CodeEditor.jsx` (`contestMode={true}`) and `webrtc/collabMeshManager.js` over dual-auth Socket.IO (`collabSocket.service.js` + `collabOt.service.js` server-authoritative OT) and REST (`/api/collab/*`, `/api/friends/*`).
- **Study (`/study/*`, `/api/study/*`):** `StudyLayout` (`StudySidebar` with fixed `/dashboard` return link, sticky profile footer, `NoteSpaceDrawer`) wraps `StudyDashboard.jsx`, `DSAPracticePage.jsx`, `PrepHubPage.jsx`, `StudyVisualizerPage.jsx`, `SystemDesignHub.jsx`, `PlanlyPage.jsx`, and `StudyCodingWorkspace.jsx` (sidebar hidden, reuses `CodeEditor.jsx` with `contestMode={true}`, `showMinimap={false}`). Backend `study.routes.js` / `study.controller.js` / `study.service.js` / `studyDailyTask.service.js` / `studyPlan.service.js` / `systemDesign.service.js` manage `StudyFolder`, `StudyFile`, `StudyProgress`, `StudyDailyTask` (atomic `PENDING`/`GENERATING`/`READY`/`FALLBACK_READY` with 45s lease recovery), `StudyPlan`, `SystemDesignModule`, `SystemDesignProgress`, `StudyRecommendation`, and `TeamStudyAssignment`.
- **Arena (`/arena`, `/api/arena/*`):** `ArenaDashboard.jsx` + `arena.routes.js` / `arena.controller.js` / `arena.service.js` manage `ArenaDailyProblem` (`Asia/Kolkata`), `ArenaRecommendation`, `TeamArenaAssignment`, and hardened Judge0 `/api/submission/*` execution (`hiddenTestCases` stripped via `toPublicProblem`).
