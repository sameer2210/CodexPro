# CODEX — UI Redesign Implementation Roadmap

**Status:** **Plan Ready (Milestones 4–18 gated on Milestone 1 Reference Inspection)**

---

## Milestone Sequence (18 Milestones)

| # | Milestone | Objective | Key Files Likely to Change | Dependencies | Acceptance Criteria |
|---|---|---|---|---|---|
| 1 | **Reference Analysis** | Inspect `loopsii.com` & `awwwards.com` via Chrome DevTools MCP | `CODEX_REFERENCE_WEBSITE_ANALYSIS.md` | Chrome remote debugging | Screenshots at desktop/tablet/mobile + exact font, color, spacing, & motion tokens recorded |
| 2 | **Existing Architecture Validation** | Confirm clean baseline & passing test suite | None (read-only) | None | `lint`, `build`, and `vitest run` baseline recorded |
| 3 | **Screen Mapping** | Lock Loopsii pattern → CodeX screen mapping | `CODEX_UI_SCREEN_MAPPING.md` | M1, M2 | Zero `[PENDING]` placeholders in mapping table |
| 4 | **Design Tokens** | Centralize semantic CSS variables (light & dark) | `Frontend/src/index.css` | M1, M3 | All color, spacing, radius, shadow tokens defined; `--study-*` aliased |
| 5 | **Typography & Theme** | Load reference fonts & align `ThemeContext` | `Frontend/index.html`, `ThemeContext.jsx`, `index.css` | M4 | Fonts load with `0` 404s; `.dark` and `:root` switch cleanly |
| 6 | **Shared Components** | Update/add `ui/*` (`Button`, `Card`, `Input`, `Select`, `Tabs`, `Badge`) | `Frontend/src/components/ui/*` | M4, M5 | Keyboard accessible, focus-visible rings, light/dark parity |
| 7 | **Animation Infrastructure** | Centralize Framer Motion variants & `MotionConfig` | `Frontend/src/lib/motion.js`, `App.jsx` | M1, M4 | `reducedMotion="user"` active; GPU-only transforms |
| 8 | **Public & Auth Screens** | Redesign `Landing`, `Layout`, `Navigation`, `Login`, `Register`, `Forgot/ResetPassword`, `AcceptInvite` | `views/Landing.jsx`, `components/layout/{Layout,Navigation}.jsx`, `views/Auth/*`, `components/auth/*` | M6, M7 | Matches Loopsii landing/motion; `Login`/`Register`/`authTokens` tests pass |
| 9 | **Main Dashboard** | Redesign `MainDashboard` & `Sidebar` shell | `views/MainDashboard.jsx`, `components/layout/Sidebar.jsx` | M6, M7 | Real projects/rooms/invites render; `Sidebar.test.jsx` & `ThreeDashboards.test.jsx` pass |
| 10 | **Study Workspace** | Align `StudyLayout`, `StudyPrimitives`, & all `/study/*` pages | `components/study/**`, `views/Study/**` | M6, M7 | Light/dark parity; `StudyExperience.test.jsx` passes |
| 11 | **Arena & Contests** | Align `ArenaDashboard`, `Arena*`, `ContestWorkspace`, `ContestLeaderboard` | `views/Arena/*`, `components/arena/*`, `components/contest/*` | M6, M7 | Countdown sync & Judge0 submit intact; `ArenaDashboard.test.jsx`, `ContestPage.test.jsx` pass |
| 12 | **Collaboration** | Align `CollabLobby`, `CollabRoom`, `ChatPage`, `Meeting` | `views/Collab/*`, `views/Chat/*`, `components/chat/*`, `components/connections/Meeting.jsx` | M6, M7 | OT sync, Socket.IO, WebRTC intact; `CollabExperience.test.jsx`, `ChatExperience.test.jsx` pass |
| 13 | **Project & Editor Screens** | Align `CreateProject`, `Project`, `CodeEditor`, `OutputPanel`, `ReviewPanel`, `ProblemSolve` | `components/project/*`, `components/academy/ProblemSolve.jsx` | M6 | Monaco + Judge0 + AI review intact; `CodeEditor.test.jsx` passes |
| 14 | **Remaining Screens** | Align `DashboardPage` (`/stats`), `UserProfile`, `Settings`, `DiscussPage`, `Premium`, `AdminPage`, `NotFound` | `components/dashboards/*`, `components/user/*`, `components/page/*`, `components/connections/*`, `components/admin/*`, `views/Admin/*` | M6 | All routes functional; `DashboardPage.test.jsx`, `Routes.test.jsx` pass |
| 15 | **Responsive Refinement** | Audit & fix `320`–`1920px` layouts & mobile drawers | Affected views & layouts | M8–M14 | Zero horizontal overflow across all 9 target widths |
| 16 | **Visual Regression** | Side-by-side comparison vs Loopsii & baseline screenshots | Playwright visual specs | M1, M15 | Visual parity verified via screenshots |
| 17 | **Functional Regression** | Full Vitest + Playwright E2E + Judge0/auth smoke checks | Test suite | M15 | 100% test pass, 0 console/network errors |
| 18 | **Final Quality Verification** | Update `CodeX_OS/` permanent docs & final report | `CodeX_OS/docs/*`, `CodeX_OS/ai/Memory.md` | M16, M17 | Lint, build, tests, and docs all verified |
