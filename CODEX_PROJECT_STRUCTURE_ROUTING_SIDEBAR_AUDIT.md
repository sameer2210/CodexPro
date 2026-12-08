# CodeX — Project Structure, Routing & Sidebar Audit & Implementation Plan

**Date:** 2026-12-09  
**Mode:** Read-Only Audit & Implementation Plan (`create a plan do not code` — no source, test, or doc files modified yet).

---

## 1. Current Architecture & Folder Audit

### Backend (`Backend/src/`)
- **Active canonical layers:** `routes/`, `controllers/`, `services/`, `models/`, `middlewares/`, `config/`, `common/` (`errorHandler.js`, `sessionStore.js`), `db/` (`db.js`), `utils/`.
- **Modular / Deferred folders:** `src/modules/` (`academy`, `identity`, `projects`, `teams`) contains models (`EmailVerification`, `OtpVerification`, `OtpRateLimit`, `RevokedToken`, `TeamInvitation`) that are actively imported by controllers, while `database/connection.js`, `routes/user.js`, and `unifiedAuth` remain unwired/deferred per `CodeX_OS/docs/CurrentState.md`.
- **Assessment:** Backend separation of concerns is intact; no file moves needed (preserve existing imports and API contracts).

### Frontend (`Frontend/src/`)
- **Active structure:** `api/` (`config.jsx`, `authTokens.js`), `components/` (`academy/`, `admin/`, `Ai/`, `auth/`, `background/`, `common/`, `connections/`, `contest/`, `dashboards/`, `layout/`, `page/`, `project/`, `ui/`, `user/`), `context/` (`AuthContext.jsx`, `ContestContext.jsx`, `ThemeContext.jsx`), `hooks/`, `lib/`, `routes/` (`Routes.jsx`, `Routes.test.jsx`), `services/`, `store/`, `utils/`, `views/` (`Admin/`, `Arena/`, `Auth/`, `Study/`, `Homepage.jsx`, `Landing.jsx`, `MainDashboard.jsx`).
- **Assessment:** `MainDashboard.jsx`, `Study/StudyDashboard.jsx`, and `Arena/ArenaDashboard.jsx` are already cleanly named. No broken imports or circular dependencies observed; Vite build and 11 Vitest files pass.

---

## 2. Confirmed Issues to Fix

### A. Authentication-Aware Routing & Browser Back Navigation
1. **`/` does not redirect authenticated users (`Frontend/src/routes/Routes.jsx:117-129`):** `PublicRoute` only checks `path === "/login" || path === "/register"`. Opening `/` while authenticated or pressing browser **Back** into `/` renders the public `<Landing />` page instead of `/dashboard`.
2. **History stack retains `/login` and `/register` (`Login.jsx`, `Register.jsx`):** Auth success callbacks call `navigate("/dashboard")` without `{ replace: true }`, leaving `/login` / `/register` in history so browser Back bounces out of the authenticated app.
3. **Logout destination (`Sidebar.jsx:42-54`):** Currently calls `navigate("/login")` instead of navigating to the public landing page `/` (`navigate("/", { replace: true })`).

### B. Sidebar UI, Hover Expansion & Scrolling
1. **Upgrade to Pro CTA (`Frontend/src/components/layout/Sidebar.jsx:323-377`):** Still renders `"Upgrade Pro"` / `"Upgrade Now"` CTA card when expanded (`!isCollapsedView`), shifting vertical layout on hover.
2. **Hover Expansion Compressing Main Content (`Frontend/src/views/MainDashboard.jsx:304-306`):** `<motion.main>` animates `marginLeft` from `80px` to `256px` when `isSidebarCollapsed` toggles on hover, shrinking the top header/search/tabs width by `176px` on every sidebar hover.
3. **Fixed Bottom Actions & Independent Middle Scroll (`Frontend/src/components/layout/Sidebar.jsx:181-321`):** Bottom section (`Settings`, `Help`, `Logout`) lacks `flex-shrink-0` (`shrink-0`), and the `"Upgrade Pro"` card sits below it. Expanding on hover also changes bottom section visibility/spacing.

---

## 3. Existing Features to Preserve
- Dual auth token isolation (`codex_token` for Team Workspace `/api/auth`, `academy_token` for Individual `/api/user`), scoped 401 handling, and independent logout.
- All Workspace routes (`/dashboard`, `/projects`, `/create-project`, `/project/:id`, `/team`, `/activity`, `/settings`, `/help`), Study routes (`/study`, `/study/dsa`, `/stats`, `/problems`, `/visualizer`, `/interview`), and Arena routes (`/arena`, `/contests`, `/contest/:contestId/*`).
- All Pro/subscription pages (`/premium`) outside the Sidebar.

---

## 4. Exact Implementation Plan (Awaiting Approval)

### Step 1 — Authentication-Aware Routing & Back Navigation
1. Update `PublicRoute` in `Frontend/src/routes/Routes.jsx`:
   - Redirect authenticated users (`reduxIsAuth || !!teamToken || !!academyToken`) from `/`, `/login`, `/register`, `/academy/login`, `/academy/register` to `<Navigate to="/dashboard" replace />`.
2. Update `Login.jsx` and `Register.jsx`:
   - Use `navigate("/dashboard", { replace: true })` on all successful login, registration, OTP verification, and Google Sign-In callbacks so `/login` and `/register` are not left behind in browser history.
   - Internal navigation (`/dashboard` → `/project/:id` → `/settings`) continues pushing history normally so internal Back works.
3. Update `Sidebar.jsx` `handleLogout`:
   - Clear only the active session(s) (`codex_token` / `academy_token`) and `navigate("/", { replace: true })`.

### Step 2 — Sidebar Layout, Hover Overlay & Fixed Bottom Actions
1. Remove the `"Upgrade Pro"` CTA card and its unused SVG/markup from `Frontend/src/components/layout/Sidebar.jsx` (keep `/premium` route untouched).
2. Enforce proper flex-column structure in `Sidebar.jsx`:
   - Outer `<motion.aside>`: `fixed left-0 top-0 h-screen z-50 flex flex-col overflow-hidden`.
   - Top logo header: `shrink-0`.
   - Middle `<nav>`: `flex-1 min-h-0 overflow-y-auto` (independently scrollable).
   - Bottom section (`Settings`, `Help`, `Logout`): `shrink-0` so the 3 bottom actions remain fixed and never scroll away or overlap.
3. Fix hover expansion compression in `Frontend/src/views/MainDashboard.jsx` (and any other layout using `Sidebar`):
   - Keep `<motion.main>` at a stable `lg:ml-[80px]` (matching the collapsed rail width) while allowing the desktop `Sidebar` to expand on hover (`80px` → `256px`) as an overlay (`z-50`, subtle shadow), eliminating horizontal content/top-tab compression.

### Step 3 — Update `CodeX_OS` Documentation
- Update `CodeX_OS/docs/Architecture.md`, `CodeX_OS/docs/API.md`, `CodeX_OS/docs/CurrentState.md`, and `CodeX_OS/planning/Decisions.md` with the authenticated `/` redirect, `{ replace: true }` back-navigation policy, logout-to-`/` behavior, and Sidebar flex/overlay architecture.

### Step 4 — Regression Testing & Verification
- Extend `Frontend/src/routes/Routes.test.jsx` (authenticated `/` → `/dashboard`, logout → `/`, internal back navigation preserved).
- Add `Frontend/src/components/layout/Sidebar.test.jsx` (no `Upgrade Pro`, 3 fixed bottom actions, scrollable middle nav, logout clears active token and navigates to `/`).
- Run `cd Backend; npm test; npm run lint`, `cd Frontend; npm run test:run; npm run lint; npm run build`, and produce `CODEX_PROJECT_STRUCTURE_ROUTING_SIDEBAR_IMPLEMENTATION_REPORT.md` and `CODEX_OS_PROJECT_ARCHITECTURE_ROUTING_UPDATE_REPORT.md`.
