# CodeX OS — Full Application UI Audit & Redesign Plan

**Date:** 2026-12-31  
**Design Reference:** Redesigned `Landing.jsx`, `Login.jsx`, `Register.jsx`, and `Frontend/docs/CODEX_DESIGN_SYSTEM.md` (`--cx-*` tokens).  
**Git Baseline:** Clean on `main` @ `1ce7182` (plus design system & auth/landing updates).

---

## 1. Complete Authenticated Route Inventory (`Frontend/src/routes/Routes.jsx`)

| Category | Routes | Component(s) | Auth | API & State Dependencies |
|---|---|---|---|---|
| **Main Hub & Team** | `/dashboard`, `/team`, `/activity` (`/practice`, `/projects` redirect) | `views/MainDashboard.jsx` | `PrivateRoute` | `collabApi`, `/projects/get-all`, `/auth/team/*`, Redux `authSlice` |
| **Projects & IDE** | `/create-project`, `/project/:id` | `components/project/CreateProject.jsx`, `Project.jsx`, `CodeEditor.jsx`, `OutputPanel.jsx`, `ReviewPanel.jsx` | `PrivateRoute` | `projectSlice`, `/projects/*`, Judge0, Gemini AI, Socket.IO, WebRTC |
| **Collaboration & Chat** | `/collab`, `/collab/create`, `/collab/:roomId`, `/collab/invite/:token`, `/chat`, `/meeting`, `/meeting/:projectId` | `views/Collab/*`, `views/Chat/*`, `components/connections/Meeting.jsx`, `ChatSection.jsx` | `PrivateRoute` | `collabApi`, `collabSocket`, `collabOtClient`, `chatApi`, `chatStore` (Zustand), WebRTC |
| **Study & DSA** | `/study`, `/study/dsa`, `/study/dsa/:problemId`, `/study/prep-hub`, `/study/visualizer`, `/study/system-design`, `/study/planly`, `/stats`, `/premium` | `views/Study/*`, `components/dashboards/DashboardPage.jsx`, `components/common/Premium.jsx` | `PrivateRoute` | `studyApi`, `/arena/daily`, `useProblemsCatalog`, Razorpay |
| **Academy & AI** | `/problems`, `/problem/:problemId`, `/problems/:problemId`, `/playlists/:id`, `/visualizer`, `/explore`, `/interview`, `/doubt-ai` | `components/academy/*`, `components/Ai/DoubtAi.jsx` | `PrivateRoute` | `useProblemsCatalog`, `interviewAPI`, `/ai/*`, Judge0 |
| **Arena & Contests** | `/arena`, `/contests`, `/contest/:contestId`, `/contest/:contestId/problem/:problemId`, `/contest/:contestId/leaderboard` | `views/Arena/ArenaDashboard.jsx`, `components/contest/*` | `PrivateRoute` | `/contest/*`, `/arena/daily`, `ContestContext`, Judge0 |
| **Core, Profile & Community** | `/profile`, `/homepage`, `/settings`, `/help`, `/notifications`, `/discuss`, `/discussion/:discussionId`, `/active-members` | `components/user/UserProfile.jsx`, `views/Homepage.jsx`, `components/page/{Settings,Help,Notification}.jsx`, `components/connections/*` | `PrivateRoute` | `/user/*`, `/discuss/*`, `ThemeContext`, `getSocket()` |
| **Admin** | `/admin`, `/admin/create`, `/admin/update`, `/admin/delete`, `/admin/video`, `/admin/upload/:problemId`, `/admin/users`, `/admin/analytics`, `/admin/user-analytics`, `/admin/contest*` | `views/Admin/AdminPage.jsx`, `components/admin/**` | `PrivateRoute` (Admin) | `adminApi`, `/contest/*`, `/problem/*` |

---

## 2. UI Inconsistencies & Regression Risks Identified

1. **Fragmented Palettes:** `MainDashboard`, `CreateProject`, `Notification`, `Meeting`, `Settings`, `Help`, `UserProfile`, `ArenaDashboard`, `ChatPage`, and `AdminPage` still use legacy `#0B0E11` / `#17E1FF` / `/noise.svg` / `slate-800` styles instead of `--cx-*` light/dark studio tokens.
2. **Duplicated Sidebar Shell Boilerplate:** `MainDashboard`, `Settings`, and `Help` each duplicate `isLargeScreen` / `isSidebarCollapsed` / `isMobileSidebarOpen` state and `<Sidebar />` wiring.
3. **Missing Shared App Shell:** A reusable `AppShell` (`Frontend/src/components/layout/AppShell.jsx`) wrapping `<Sidebar />`, mobile topbar, and `--cx-bg-canvas` content area eliminates duplication and guarantees consistent spacing, typography, and mobile drawer behavior.
4. **Test Selectors to Preserve:** `Sidebar.test.jsx`, `ThreeDashboards.test.jsx`, `StudyExperience.test.jsx`, `ArenaDashboard.test.jsx`, `CollabExperience.test.jsx`, `ChatExperience.test.jsx`, `DashboardPage.test.jsx`, and `Routes.test.jsx`.

---

## 3. Phased Implementation Order

1. **Phase 2 — Global Application Shell:** Create `AppShell.jsx` and ensure `Sidebar.jsx` includes clean, non-duplicate navigation (`Dashboard`, `Chat`, `Collab`, `Create Project`, `Study`, `DSA`, `Arena`, `Notifications`, `Meetings`, `Profile`, `Settings`, `Help`, `Logout`).
2. **Phase 3 — Core Dashboard & Project Workflows:** Redesign `MainDashboard.jsx`, `CreateProject.jsx`, and align `Project.jsx` / `TeamInvitationsModal.jsx` to `--cx-*` tokens and `ui/*` primitives.
3. **Phase 4 — Communication & Collaboration:** Redesign `Notification.jsx`, `Meeting.jsx`, and align `CollabLobby.jsx`, `ChatPage.jsx`, `DiscussPage.jsx`.
4. **Phase 5 — Remaining Screens:** Align `ArenaDashboard.jsx`, `StudyDashboard.jsx`, `Settings.jsx`, `Help.jsx`, `UserProfile.jsx`, `DashboardPage.jsx`, `Premium.jsx`, and `AdminPage.jsx` to `--cx-*` tokens.
5. **Phase 6 — Verification:** Run Vitest, ESLint, `vite build`, and Playwright responsive screenshots at `1440×900`, `1280×800`, `768×1024`, `390×844`, and `320×568`.
