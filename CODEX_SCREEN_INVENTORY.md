# CODEX — Existing Screen Inventory

**Status:** **Verified** against `Frontend/src/` (`main` @ `1ce7182`, clean working tree)

---

## 1. Baseline Summary

- **Entry:** `Frontend/src/main.jsx` → Redux `Provider` + `PersistGate` → `ThemeProvider` → `AuthProvider` → `ContestProvider` → `App.jsx` → `routes/Routes.jsx`.
- **Auth Domains (Must Remain Isolated):**
  - **Team:** `codex_token` → Redux `authSlice` → `/api/auth`
  - **Academy / Individual:** `academy_token` → `AuthContext` → `/api/user`
- **Current Visual Fragmentation (Verified):**
  1. **Landing / Public (`#10120F`, `#C2CABB`, `#17E1FF`):** `Layout.jsx`, `Navigation.jsx`, `Landing.jsx`, `Button.jsx`.
  2. **Study Workspace (`#0A0A0B`, `#141416`, `#232326`, `#2563EB`):** `StudyLayout.jsx`, `StudyPrimitives.jsx`, `index.css` (`--study-*`).
  3. **Legacy Form Primitives (`slate-800`, `orange-400`):** `components/ui/input.jsx`, `components/ui/select.jsx`.
  4. **ThemeContext:** Toggles `.dark` on `<html>` (`codex_theme`, default `true`), but most surfaces hardcode dark hex values without light-mode semantic tokens.

---

## 2. Screen Inventory by Category

### 1. Public & Authentication
| Screen | Route | Component Path | Layout | Auth | API & State Dependencies | Visual Problems & Redesign Needs |
|---|---|---|---|---|---|---|
| Landing | `/` | `views/Landing.jsx` | `Layout.jsx` + `Navigation.jsx` | Public (`PublicRoute`) | None (navigation to `/login`, `/register`) | Hardcoded `#10120F`/`#17E1FF`; needs Loopsii hero, scroll storytelling, & tokens |
| Login | `/login` (`/academy/login` redirects) | `views/Auth/Login.jsx` | Standalone | Public (`PublicRoute`) | `/api/auth/login`, `/api/auth/google`, `/api/user/login`, `/api/user/googleLogin`, `/api/otp/*`; Redux `authSlice` + `AuthContext` | Separate styling from Study/Landing; preserve Team vs Individual tabs |
| Register | `/register` (`/academy/register` redirects) | `views/Auth/Register.jsx` | Standalone | Public (`PublicRoute`) | `/api/auth/register`, `/api/user/register`, `/api/otp/*`; Redux + `AuthContext` | Same as Login; preserve OTP & Google GIS flows |
| Accept Invite | `/invite/:token` | `views/Auth/AcceptInvite.jsx` | Standalone | Public | `/api/auth/invite/*`, Redux `authSlice` | Needs unified auth card & token styling |
| Forgot / Reset Password | `/forgot-password`, `/reset-password` | `components/auth/ForgotPassword.jsx`, `ResetPassword.jsx` | Standalone | Public | `/api/user/*` / `/api/auth/*` | Needs unified form primitives & feedback states |

### 2. Main Dashboard & 4. Team Workspace
| Screen | Route | Component Path | Layout | Auth | API & State Dependencies | Visual Problems & Redesign Needs |
|---|---|---|---|---|---|---|
| Main Dashboard / Team / Activity | `/dashboard`, `/team`, `/activity` (`/practice`, `/projects` redirect) | `views/MainDashboard.jsx` | `Sidebar.jsx` | `PrivateRoute` (Team or Academy) | `collabApi.listRooms`, `collabApi.listPendingInvitations`, `GET /projects/get-all`, team/friendships APIs; Redux `auth` + `ThemeContext` | Uses `@heroicons` + bespoke cards; align with centralized design system & responsive grid |

### 3. Project Management & 9. Code Editor
| Screen | Route | Component Path | Layout | Auth | API & State Dependencies | Visual Problems & Redesign Needs |
|---|---|---|---|---|---|---|
| Create Project | `/create-project` | `components/project/CreateProject.jsx` | Standalone / Sidebar | `PrivateRoute` | `POST /projects/create`, Redux `projectSlice` | Uses legacy form styles; unify inputs/buttons |
| Project Workspace & Editor | `/project/:id` | `components/project/Project.jsx`, `CodeEditor.jsx`, `OutputPanel.jsx`, `ReviewPanel.jsx` | IDE Split Layout | `PrivateRoute` | `/projects/*`, Judge0 execution, Gemini AI review, Socket.IO (`socketSlice`), WebRTC (`callSlice`) | Preserve Monaco + Judge0 + Socket.IO; unify toolbar, panels, and tokens |

### 5. Study Workspace
| Screen | Route | Component Path | Layout | Auth | API & State Dependencies | Visual Problems & Redesign Needs |
|---|---|---|---|---|---|---|
| Study Dashboard | `/study` | `views/Study/StudyDashboard.jsx` | `StudyLayout.jsx` (`StudySidebar`, `StudyTopbar`, `NoteSpaceDrawer`) | `PrivateRoute` | `studyApi.getCategories`, `studyApi.getTodayTasks`, `GET /arena/daily`, `studyApi.getTeamAssignments` | Hardcoded `#141416`/`#232326`; no light-mode parity |
| Prep Hub | `/study/prep-hub` | `views/Study/PrepHubPage.jsx` | `StudyLayout.jsx` | `PrivateRoute` | `studyApi` | Same Study token isolation |
| System Design Hub | `/study/system-design` | `views/Study/SystemDesignHub.jsx` | `StudyLayout.jsx` | `PrivateRoute` | `studyApi` | Same Study token isolation |
| Planly | `/study/planly` | `views/Study/PlanlyPage.jsx` | `StudyLayout.jsx` | `PrivateRoute` | `studyApi` | Same Study token isolation |
| Study Visualizer | `/study/visualizer` | `views/Study/StudyVisualizerPage.jsx` | `StudyLayout.jsx` | `PrivateRoute` | `components/visualizers/*` | Preserve visualizer controls & accessibility |

### 6. DSA & Problem Solving
| Screen | Route | Component Path | Layout | Auth | API & State Dependencies | Visual Problems & Redesign Needs |
|---|---|---|---|---|---|---|
| DSA Practice Set | `/study/dsa` | `views/Study/DSAPracticePage.jsx` | `StudyLayout.jsx` | `PrivateRoute` | `useProblemsCatalog`, `studyApi` | Align table/filter/badge tokens |
| Study Coding Workspace | `/study/dsa/:problemId` | `views/Study/StudyCodingWorkspace.jsx` | `StudyLayout.jsx` | `PrivateRoute` | Problem API, Monaco, Judge0 execution | Preserve split-pane editor & test runner |
| Academy Problems | `/problems`, `/problem/:problemId`, `/problems/:problemId` | `components/academy/Problem.jsx`, `ProblemSolve.jsx` | Academy / Standalone | `PrivateRoute` | `useProblemsCatalog`, Judge0, `DoubtAi.jsx` | Align with unified coding workspace tokens |
| Playlists, Explore, Interview, Visualizer | `/playlists/:id`, `/explore`, `/interview`, `/visualizer` | `components/academy/{PlaylistDetail,Explore,Interview,DSAVisualizer}.jsx` | Academy | `PrivateRoute` | `interviewAPI.js`, academy APIs | Unify cards, modals, and AI feedback UI |

### 7. Arena & 8. Contests
| Screen | Route | Component Path | Layout | Auth | API & State Dependencies | Visual Problems & Redesign Needs |
|---|---|---|---|---|---|---|
| Arena Dashboard | `/arena`, `/contests` | `views/Arena/ArenaDashboard.jsx` | `Sidebar.jsx` + `Arena*` components | `PrivateRoute` | `GET /contest/overview`, `GET /contest/user/history`, `useProblemsCatalog` | Align banner, topic bar, table, right rail with design system |
| Contest Workspace & Leaderboard | `/contest/:contestId`, `/contest/:contestId/problem/:problemId`, `/contest/:contestId/leaderboard` | `components/contest/ContestWorkspace.jsx`, `ContestLeaderboard.jsx` | `ContestTopBar` + Split Workspace | `PrivateRoute` | `contestApi`, `ContestContext`, Judge0 | Preserve authoritative countdown & submission states |

### 10. Collaboration
| Screen | Route | Component Path | Layout | Auth | API & State Dependencies | Visual Problems & Redesign Needs |
|---|---|---|---|---|---|---|
| Collab Lobby & Room | `/collab`, `/collab/create`, `/collab/:roomId`, `/collab/invite/:token` | `views/Collab/{CollabLobby,CollabRouteEntry,CollabRoom,CollabInviteAccept}.jsx` | `Sidebar.jsx` / Room Split | `PrivateRoute` | `collabApi.js`, `collabSocket.js`, `collabOtClient.js`, `collabMeshManager.js` (WebRTC) | Preserve OT sync, presence, and WebRTC; unify room chrome |
| Chat | `/chat` | `views/Chat/ChatPage.jsx` (`ChatLayout`, `ConversationListPanel`, `ActiveConversationPanel`) | Two-panel Chat | `PrivateRoute` | `chatApi.js`, `chatSocket.js`, `chatStore.js` (Zustand) | Preserve `seq` & watermark logic; align message bubbles & drawers |
| Meeting | `/meeting`, `/meeting/:projectId` | `components/connections/Meeting.jsx` | Fullscreen Call | `PrivateRoute` | `webrtc/*`, `callSlice` | Unify call controls & participant tiles |

### 11. Statistics, 12. Profile & Settings, 13. Community, 14. Admin, 15. Other
| Category | Routes | Component Paths | Auth | Notes |
|---|---|---|---|---|
| Statistics | `/stats` | `components/dashboards/DashboardPage.jsx` | `PrivateRoute` | Uses `recharts` + `HeatmapCalendar.jsx`; align chart colors to tokens |
| Profile & Settings | `/profile`, `/settings`, `/help`, `/notifications`, `/homepage` | `components/user/UserProfile.jsx`, `components/page/{Settings,Help,Notification}.jsx`, `views/Homepage.jsx` | `PrivateRoute` | Preserve `ThemeContext` toggle in Settings & `AiAssistant.jsx` on Homepage |
| Community | `/discuss`, `/discussion/:discussionId`, `/active-members` | `components/connections/{DiscussPage,DiscussionDetail,ActiveMemberPage}.jsx` | `PrivateRoute` | Unify cards, comment threads, and modals |
| AI & Premium | `/doubt-ai`, `/premium` | `components/Ai/DoubtAi.jsx`, `components/common/Premium.jsx` | `PrivateRoute` | Preserve Gemini AI & Razorpay checkout contracts |
| Admin | `/admin`, `/admin/create`, `/admin/update`, `/admin/delete`, `/admin/video`, `/admin/upload/:problemId`, `/admin/users`, `/admin/analytics`, `/admin/user-analytics`, `/admin/contest/*` | `views/Admin/AdminPage.jsx`, `components/admin/**` | `PrivateRoute` (Admin) | Preserve admin CRUD & analytics; apply shared table/form tokens |
| Fallback | `/not-found`, `*` | `components/ui/NotFound.jsx` | Public | Align 404 screen with new design system |
