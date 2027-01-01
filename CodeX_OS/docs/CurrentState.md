# CodeX Current-State Inventory

**Status:** Updated after Loopsii UI/UX Redesign, Communication Unification & Light/Dark Theme Audit (2027-01-01).
Labels: **Verified** (inspected/changed against current checkout) | **Implemented** (changed this pass) | **Deferred** | **Reported** (older claims).

## Confidence rule

Directory names show intended organization, not that every feature works. Prefer source and command evidence.

## Frontend (`Frontend/src/`) — Verified

| Area | Path | Status |
|------|------|--------|
| Entry | `main.jsx` → providers → `App.jsx` → `routes/Routes.jsx` | Verified |
| IDE / Main dashboard | `views/MainDashboard.jsx` (wrapped in `AppShell`), `components/dashboard/{DashboardFeatureCards,DashboardMeetingSection}.jsx`, `components/layout/{SidebarFooter,ProfilePopover,NotificationsPopover,useAnchoredPopover}.*`, `views/Admin/AdminPage.jsx`, `components/admin/AdminStatCard.jsx` → `/dashboard`, `/projects`, `/team`, `/activity`, `/admin/*` | **Implemented** (Loopsii `--cx-*` Light/Dark studio shell, `CommandSearchModal` `⌘K`, floating `AskAIChatWidget` `⌘J`, top 2-column Study/Arena showcase, separate 3-card Meetings/Interview/Chat section, cleaned `Sidebar` without Notifications item, role-based `Admin` tab & `AdminRoute` guard, mutually exclusive anchored Profile & Notifications footer popovers, and redesigned `AdminPage` with live `/user/platform-stats`, `/user/activeuser`, and `/user/users` metrics) |
| Communication (`/chat`, `/meeting`, Calling, `/notifications`) | `views/Chat/ChatPage.jsx`, `components/chat/*`, `components/connections/{Meeting,ChatSection,CallingPage}.jsx`, `features/communication/components/*`, `context/NotificationContext.jsx`, `components/page/Notification.jsx`, `Backend/src/{models/notification.model.js,services/notification.service.js,routes/notification.routes.js}` | **Implemented** (shared `MessageBubble`, `MessageComposer`, `ConnectionPill`, `TypingIndicator`, `CallControlBar`; `chatStore` + `socketClient.js` for `/chat`, Redux `projectSlice`/`callSlice` + `callManager.js` for `/meeting`; persistent user-scoped Notifications API + real-time `notification:new`/`notification:updated`/`notification:read_all` Socket.IO delivery for friend requests, collab invitations, and chat messages) |
| Collab Rooms & Friendships | `views/Collab/{CollabLobby,CollabRoom,CollabInviteAccept}.jsx`, `services/{collab,collabOt,collabSocket,collabAuth,friend}.service.js`, `models/{collabRoom,collabInvitation,collabMessage,friendship}.model.js` → `/collab/*` | **Implemented** |
| Study experience | `views/Study/{StudyDashboard,DSAPracticePage,StudyCodingWorkspace,PrepHubPage,StudyVisualizerPage,SystemDesignHub,PlanlyPage}.jsx` (`components/study/*`) → `/study`, `/study/dsa`, `/study/dsa/:problemId`, `/study/prep-hub`, `/study/visualizer`, `/study/system-design`, `/study/planly` | **Implemented** |
| Arena dashboard | `views/Arena/ArenaDashboard.jsx` (`views/Arena/ContestPage.jsx`), `Backend/scripts/seed-dsa-problems.js` (`npm run seed:dsa`), `Backend/src/services/problemInitialization.service.js`, `Backend/src/services/arena.service.js` (`getDailyProblem`) → `/arena`, `/contests` | **Implemented** (automatic startup initialization in `server.js` after `connectToDb` via atomic `$setOnInsert` upserts for 5 DSA problems, `ArenaDailyProblem` POTD fallback in `Asia/Kolkata` timezone avoiding consecutive-day repeats, and verified retrieval on `/api/problem/getAllProblems`, `/api/arena/problems`, and `/api/arena/daily`) |
| Premium checkout UI | `components/common/Premium.jsx` → `/premium` | **Implemented** (route only; no payment logic change) |
| PremiumDashboard | `Frontend/src/deferred/PremiumDashboard.jsx` | **Deferred** (expects auth.profile fields absent from authSlice) |
| Doubt AI | `components/Ai/DoubtAi.jsx` → ProblemSolve + `/doubt-ai` | **Implemented** |
| AI Assistant | `components/Ai/AiAssistant.jsx` on Homepage | **Implemented** (POST `/ai/assistant` + shared token) |
| Context | `context/` (Auth, Contest, Theme) — lowercase | Verified; casing imports fixed |
| API client | `api/config.jsx` canonical; `utils/axiosClient.js` re-export; `apiFetch` for SSE | **Implemented** |
| UI primitives | `components/ui/*` | Reuse; do not add a second library |
| Orphans / Deferred | Moved 11 unmounted drafts (`AnimatedBackground`, `AudioPlayer`, `MicInput`, `PaymentHistory`, `PlaylistCreate`, `PremiumDashboard`, `RecentSubmissions`, `ResumeUpload`, `speechToText`, `StatsPieChart`, `SubmitCard`) to `Frontend/src/deferred/`; deleted duplicates (`Heatmap.jsx`, `Loader.jsx`, `ProfileCard.jsx`) | **Deferred** |

### Frontend scripts (Verified)

- `dev`, `build`, `lint`, `preview`, `format`, `test` (`vitest --passWithNoTests`), `test:run` (`vitest run`, 31 files / 117 tests passing), `test:e2e` (`playwright test`)
- No TypeScript / no path aliases
- `publicDir`: `Frontend/public` (serves `/logo.png`). `/og-image.png` still missing → Deferred

## Backend (`Backend/`) — Verified

| Area | Path | Status |
|------|------|--------|
| HTTP entry | `server.js` (listen + Socket.IO) | Verified |
| Express app | `src/app.js` (middleware + mounts) | Verified |
| Team auth | `/api/auth` → `auth.routes.js` + team JWT | Active — preserve |
| User auth | `/api/user` → `userAuth.js` + user JWT | Active — preserve |
| AI chat/assistant | `/api/ai` → `AiChat.js` only | **Implemented** ownership |
| AI interview | `/api/ai` → `aiInterview.js` (session/continue/feedback/resume) | Verified; duplicates removed |
| Contests | `contestRoute.js`; `/user/history` before `/:id` | **Implemented** |
| Error handler | `common/middleware/errorHandler.js` mounted | **Implemented** |
| `src/modules/**` (future models) & `src/deferred/*` (`unifiedAuth`, `discussionSocketController`, `participation`, `geminiManager`) | Unwired | **Deferred** (obsolete `routes/user.js`, `rateLimiter.js`, `database/connection.js` removed) |
| `infra/judge0/` & `render.yaml` | `compose.yaml`, `judge0.conf.example`, `README.md`, root `render.yaml` | **Implemented** (`render.yaml` deploys Frontend + Backend on Render; Judge0 requires external Linux VM/VPS or RapidAPI — incompatible with Render unprivileged containers) |

## Dual identity (Verified — do not unify tokens)

1. **Team/collab:** `/login`, `/register` (`Team Workspace` tab) → Redux `authSlice` → `codex_token` → `/api/auth` (including `/auth/google` and team invitations), projects, messages, webrtc, Socket.IO.
2. **User/academy:** `/login`, `/register` (`Individual Account` tab; `/academy/login` & `/academy/register` redirect here) → `AuthContext` → `academy_token` → `/api/user` (Password, Email OTP via Resend, Mobile OTP via APITxT `/api/otp/{send,resend}` + `/api/user/verifyMobileOTP`, Google GIS, identity linking) and academy APIs.

**Implemented (2026-12-09 auth hardening pass):** Unified entry tabs with strict token isolation; `/dashboard` `DashboardRoute` isolation; `OtpRateLimit` atomic reservation & independent cooldown/abuse counters; atomic OTP `$inc` attempts; Resend email service & SSRF-hardened SMS webhook interface; `E11000` -> `409` handling; partial unique `emailId`/`phoneNumber` schema & migration script (`migrate-email-partial-index.js`, pending live execution).

## Reconnected routes (Implemented)

| Path | Component |
|------|-----------|
| `/stats` | `StudyDashboard` (`DashboardPage`) |
| `/premium` | `Premium` |
| `/doubt-ai` | `DoubtAi` |

## Not production-ready solely because builds pass

Socket auth supports both Team (`codex_token`) and Individual (`academy_token`) actors via `resolveActorFromToken`; academy user JWT may join `chat:*` and individual `collab:*` rooms, while project/call rooms remain Team-scoped (`socket.user`). Payments require Razorpay env. AI needs backend Gemini keys. Judge0 execution (`Backend/src/services/execution/`, delegated by `problemUtility.js`, `project.service.js`, and `collab.service.js`) supports self-hosted `JUDGE0_URL` + `JUDGE0_AUTH_HEADER`/`JUDGE0_AUTH_TOKEN` (verified locally with `Mountok/judge0@a1caf55d` / Isolate `2.2.1` across 11 languages) or RapidAPI (`JUDGE_0_API_KEY` + `JUDGE_0_HOST_API`), returning `503 EXECUTION_UNAVAILABLE` gracefully when unconfigured. `/chat` provides two-panel Individual DM/Group and Team Group messaging with monotonic `seq`, `clientMessageId` idempotency, participant receipt watermarks, and `afterSeq` reconnect recovery.

### Project vs. Collab Room Architecture & Unified Creation Flow
- `Project` (`Backend/src/models/project.model.js`, `/api/projects/*`) stores persistent workspace code and AI reviews, while `CollabRoom` (`Backend/src/models/collabRoom.model.js`, `/api/collab/*`) manages real-time OT editing, participants, WebRTC, and `CollabInvitation` records (`linkedProjectId` links a `CollabRoom` to its `Project`).
- `/create-project` (`Frontend/src/components/project/CreateProject.jsx`) now renders **Create Collaboration Space** as a centered backdrop-blurred `Modal` inside `AppShell` (`showHeaderUtilities={false}`), removing the unused `Stack Preset (Optional)` UI and adding real user search (`collabApi.searchUsers`), accepted-friend suggestions (`collabApi.listFriends`), email invites, multi-select chips, and partial-failure reporting.
- Submitting creates the `Project`, provisions its linked `CollabRoom` (`collabApi.ensureProjectRoom`), dispatches `collabApi.createInvitation` (which validates email format, rejects existing active members with `409 ALREADY_MEMBER`, and rejects duplicate pending email/user invitations with `409 DUPLICATE_INVITATION` while delivering `collab_invitation` notifications), and navigates to `/collab/:roomId` (or presents partial-failure details before entry).

### Profile, Interview & DSA Progress Redesign
- `/profile` (`Frontend/src/components/user/UserProfile.jsx`): Developer profile overview (`AppShell` + Light/Dark `--cx-*` tokens) with avatar, handle (`username`), `bio`, `skills`, social links, coding stats (`/user/getProfile`, `/user/streaks`, `/user/rank`, `/user/badges`), recent submissions, contest history, Edit Profile (`PUT /user/updateProfile` supporting optional `username`, `bio`, `skills`), and Account & Security (email verification, password change, account deletion).
- `/interview` (`Frontend/src/components/academy/Interview.jsx`): Interview Preparation Workspace inside `AppShell` with Overview & Prep (DSA readiness score, topic coverage, recommended next problems/topics, practice history), AI Mock Interview (`POST /ai/upload-resume`, `/ai/continue`, `/ai/end`, `/ai/feedback/:sessionId` / `/ai/generate-feedback/:sessionId`), and DSA Readiness breakdown.
- `/dsa-progress` (`Frontend/src/components/academy/Problem.jsx`, `Frontend/src/utils/dsaProgress.js`): Renamed from All Problems to **DSA Progress** (`/problems` redirects to `/dsa-progress` while `/problem/:problemId` and `/problems/:problemId` deep links remain intact). Aggregates real problem, submission (`tags` included via `getAllUserSubmissions`), streak, and heatmap data into Overall Progress, Difficulty Analysis, Topic-wise Learning Analysis, Weekly Activity, Remaining Learning Roadmap, and the preserved Problem Explorer & Playlists.

### Logo Standardization, Cross-Dashboard Navigation & Discuss Community Discovery
- **Circular HD Logo (`Frontend/public/logo-circle.png`, `Frontend/src/components/ui/BrandLogo.jsx`):** High-DPI `1024x1024` circular RGBA asset derived from `logo.png`, used in `Frontend/index.html` favicon/apple-touch-icon, `Sidebar.jsx`, `StudySidebar.jsx`, `AuthPrimitives.jsx`, `Navigation.jsx`, and `ProblemSolve.jsx`.
- **Login & Register Back Navigation (`Frontend/src/views/Auth/Login.jsx`, `Register.jsx`):** Added explicit `Back to Home` link (`to="/"`) inside `AuthCard`.
- **Cross-Dashboard Navigation:** `StudySidebar.jsx` includes `Arena Dashboard` (`/arena`) under `Main Dashboard`; `Sidebar.jsx` includes `Study Dashboard` (`/study`) under `Dashboard` in `Main Workspace`.
- **Discuss & Community Discovery (`Frontend/src/components/connections/DiscussPage.jsx`, `CommunityDiscovery.jsx`, `Backend/src/routes/friend.routes.js`):** Fixed `Start a Discussion` / `New Discussion` auth check to use `hasActiveAuthSession` + `AuthContext` (resolving the Individual-user `/login` → `/dashboard` redirect). Added `GET /api/friends/discover` (`discoverCommunityUsers`) returning paginated public profiles (`_id`, `firstName`, `lastName`, `username`, `bio`, `skills`, `profileImage`, `relation`) with search, connection request actions (`Connect`, `Request Sent`, `Accept Request`/`Reject`, `Connected`), and direct chat handoff via `POST /api/chat/conversations/direct`.
