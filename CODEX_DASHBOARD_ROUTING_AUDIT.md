# CodeX — Dashboard Routing & Architecture Audit (Phase 0)

**Date:** 2026-12-09  
**Mode:** Read-Only Audit prior to refactoring.

---

## 1. Root Cause of Wrong Dashboard at `/dashboard`
1. In `Frontend/src/routes/Routes.jsx:131-138`, `DashboardRoute` was previously added to render `<StatsDashboard />` (`Frontend/src/components/dashboards/DashboardPage.jsx`) instead of `<Dashboard />` (`Frontend/src/views/Dashboard.jsx`) whenever `reduxIsAuth || localStorage.getItem("codex_token")` is falsy (i.e., for Individual `academy_token` logins).
2. Additionally, inside `Frontend/src/views/Dashboard.jsx:192-239`, when `!hasTeamSession` is true, the component short-circuited to a blocking `"Team Workspace Sign In Required"` screen with a button pointing to `/stats` instead of rendering the Main Dashboard workspace shell.

## 2. Original Main Dashboard Identified
- **File:** `Frontend/src/views/Dashboard.jsx` (912 lines).
- **Capabilities:** Sidebar, Header, Total/Active Projects, Pending Reviews, Team Members, Create Project CTA (`/create-project`), Recent Projects list (`/project/:id`), Active Team Members, Team Invitations Modal, Join Meeting (`/meeting`), Weekly Analytics chart, and Time Tracker.

## 3. Existing Study & Arena Components Identified
- **Study / DSA Learning Dashboard:** `Frontend/src/components/dashboards/DashboardPage.jsx` (previously mounted as `StatsDashboard` at `/stats` and `/dashboard` for Individual sessions). Displays profile card, problem stats overview, heatmap calendar, submissions tabs, and problem list.
- **DSA Visualizer:** `Frontend/src/components/academy/DSAVisualizer.jsx` (mounted at `/visualizer`).
- **System Design:** No System Design page/component exists in `Frontend/src/` (confirmed via codebase search); no placeholder route will be invented.
- **Arena / Coding Competitions:** `Frontend/src/views/Arena/ContestPage.jsx` (mounted at `/contests`), plus `ContestDetails.jsx`, `ContestLeaderboard.jsx`, `ContestProblemSolve.jsx`.

## 4. Current vs Target Route Mapping
| Route | Current Component | Target Component |
|---|---|---|
| `/dashboard` | `DashboardRoute` (`Dashboard` for Team, `DashboardPage` for Individual) | `MainDashboard` (`Frontend/src/views/MainDashboard.jsx`) |
| `/projects`, `/team`, `/activity` | `Dashboard.jsx` | `MainDashboard` |
| `/create-project`, `/project/:id`, `/settings`, `/help` | `CreateProject`, `Project`, `Settings`, `Help` | Preserved |
| `/study` | *(missing)* | `StudyDashboard` (`Frontend/src/views/Study/StudyDashboard.jsx`) |
| `/study/dsa` | *(missing; `/visualizer` only)* | `DSAVisualizer` (keep `/visualizer` too) |
| `/stats` | `DashboardPage.jsx` | `StudyDashboard` (backward-compatible alias) |
| `/arena` | *(missing; `/contests` only)* | `ArenaDashboard` (`Frontend/src/views/Arena/ArenaDashboard.jsx`) |
| `/contests` | `ContestPage.jsx` | `ArenaDashboard` (backward-compatible alias) |
| `*` (unknown routes) | `/not-found` | Unknown authenticated routes → `/dashboard`; unknown unauthenticated routes → `/` (existing public landing page) |

## 5. Sidebar & Navigation Findings
- `Frontend/src/components/layout/Sidebar.jsx` currently lists flat items (`Dashboard`, `Explore`, `Stats`, `Projects`, `Problems`, `Contests`, `Discuss`, `Visualizer`, `AI Mock`, `Premium`, `Profile`, `Admin`, `Settings`, `Help`).
- It lacks grouped sections (**Main Workspace**, **Learning**, **Competition**) and does not link to `/study`, `/study/dsa`, `/arena`, `/create-project`, `/team`, or `/activity`.
- `Sidebar.jsx` `handleLogout` currently dispatches Redux `logout()` (Team) without clearing `academy_token` when an Individual user logs out via Sidebar; we should preserve both isolated logout paths cleanly (`useAuth().logout()` if `academy_token` is present, `dispatch(logout())` if `codex_token` is present — or keep domain-specific).
