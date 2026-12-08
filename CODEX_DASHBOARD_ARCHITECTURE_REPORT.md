# CodeX — Dashboard Architecture, Routing & File Structure Report

**Date:** 2026-12-09  
**Audit Baseline:** `CODEX_DASHBOARD_ROUTING_AUDIT.md`

---

## 1. Root Cause of Wrong Dashboard at `/dashboard`
1. `Frontend/src/routes/Routes.jsx` previously used `DashboardRoute` on `/dashboard` to render `StatsDashboard` (`DashboardPage.jsx`) instead of `Dashboard` (`views/Dashboard.jsx`) whenever `codex_token` / Redux `isAuthenticated` was absent.
2. `Frontend/src/views/Dashboard.jsx` also had a blocking `if (!hasTeamSession)` early return that hid the entire Main Dashboard behind a `"Team Workspace Sign In Required"` screen.

## 2. Original Main Dashboard Identified & Restored
- **Restored Component:** `Frontend/src/views/MainDashboard.jsx` (renamed from `Frontend/src/views/Dashboard.jsx`).
- **Preserved Features:** Sidebar, Header, Total/Active Projects, Pending Reviews, Team Members, Create Project CTA (`/create-project`), Recent Projects (`/project/:id`), Active Team Members, Team Invitations Modal, Join Meeting (`/meeting`), Weekly Analytics, and Time Tracker.
- **Individual Session Compatibility:** Replaced the blocking wall with a non-blocking banner when `!hasTeamSession`, while keeping `fetchDashboardData()` and `socket` gated on `hasTeamSession` so Individual-only (`academy_token`) sessions never fire Team `/api/projects/get-all` requests.

## 3. Old File Names → New File Names
| Old Path | New Path | Purpose |
|---|---|---|
| `Frontend/src/views/Dashboard.jsx` | `Frontend/src/views/MainDashboard.jsx` | Default Main Workspace Dashboard (`/dashboard`) |
| *(inline `/stats` only)* | `Frontend/src/views/Study/StudyDashboard.jsx` | Study Dashboard (`/study`), wrapping `components/dashboards/DashboardPage.jsx` |
| *(inline `/contests` only)* | `Frontend/src/views/Arena/ArenaDashboard.jsx` | Arena Dashboard (`/arena`), wrapping `views/Arena/ContestPage.jsx` |

## 4. Old Route Mapping → New Route Mapping
| Route | Old Component | New Component |
|---|---|---|
| `/dashboard` | `DashboardRoute` (`DashboardPage` for Individual, `Dashboard` for Team) | `MainDashboard` |
| `/projects`, `/team`, `/activity` | `Dashboard` | `MainDashboard` |
| `/create-project`, `/project/:id`, `/settings`, `/help` | `CreateProject`, `Project`, `Settings`, `Help` | Preserved |
| `/study` | *(not mounted)* | `StudyDashboard` |
| `/study/dsa` | *(not mounted)* | `DSAVisualizer` (`/visualizer` preserved) |
| `/stats` | `DashboardPage` | `StudyDashboard` (alias preserved) |
| `/arena` | *(not mounted)* | `ArenaDashboard` |
| `/contests` | `ContestPage` | `ArenaDashboard` (alias preserved) |
| `*` (unknown) | `/not-found` | `UnknownRouteFallback` (`/dashboard` if authenticated, `/` if unauthenticated) |

*(Note: No `/study/system-design` route was added because no System Design implementation exists in the codebase.)*

## 5. Login Redirect & Navigation Behavior
- Successful login/registration/OTP/Google flows in `Login.jsx`, `Register.jsx`, and `PublicRoute` redirect to `/dashboard`, which now always renders `MainDashboard`.
- `Frontend/src/components/layout/Sidebar.jsx` now organizes navigation into **Main Workspace** (`/dashboard`, `/projects`, `/create-project`, `/team`, `/activity`, `/settings`, `/help`), **Learning** (`/study`, `/study/dsa`, `/problems`, `/interview`), **Competition** (`/arena`, `/discuss`), and **Account** (`/premium`, `/profile`, `/admin`), and safely logs out whichever session (`codex_token` / `academy_token`) is active.

## 6. Verification Results
- **Frontend Vitest (`cd Frontend; npm run test:run`):** **11/11 files passed, 40/40 tests passed** (29.55s), including [Routes.test.jsx](file:///c:/Users/Sam/Desktop/codexpro/Frontend/src/routes/Routes.test.jsx).
- **Frontend ESLint (`cd Frontend; npm run lint`):** **0 errors** (88 pre-existing warnings).
- **Frontend Vite Build (`cd Frontend; npm run build`):** Verified separately in command output.

## 7. Remaining Limitations
- No System Design page exists in `Frontend/src/` to back `/study/system-design`.
- Playwright E2E tests (`Frontend/e2e/`) were not run in this pass.
