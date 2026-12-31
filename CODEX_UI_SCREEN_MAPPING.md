# CODEX — Reference to CodeX Screen Mapping

**Status:** **Partially Blocked** (CodeX screens **Verified**; Loopsii reference patterns **Blocked** pending Chrome DevTools MCP)

---

## 1. Mapping Methodology

Per project rules, **only patterns directly observed on `https://loopsii.com/` may be mapped**. Because live browser inspection is currently blocked, the table below locks down the CodeX side of the mapping and marks Loopsii reference patterns as `[PENDING: Reference Inspection]`.

---

## 2. Screen-to-Pattern Mapping

| CodeX Screen(s) | Current Route(s) | Reference Design Pattern (Loopsii) | Required Adaptation for CodeX OS |
|---|---|---|---|
| **Landing** (`Landing.jsx`, `Layout.jsx`, `Navigation.jsx`) | `/` | `[PENDING: Hero, Scroll Storytelling, Feature Showcase, Footer]` | Recreate hero entrance, typography scale, scroll reveals, and navigation bar while routing CTAs to `/login` and `/register`. |
| **Auth** (`Login.jsx`, `Register.jsx`, `ForgotPassword.jsx`, `ResetPassword.jsx`, `AcceptInvite.jsx`) | `/login`, `/register`, `/forgot-password`, `/reset-password`, `/invite/:token` | `[PENDING: Form/Card/Tab & Button States]` | Apply reference card, input, tab, and button styling while strictly preserving Team (`codex_token`) vs Individual (`academy_token`) tab isolation, OTP, and Google Sign-In. |
| **Main Dashboard** (`MainDashboard.jsx`) | `/dashboard`, `/team`, `/activity` | `[PENDING: Product Dashboard / Bento Grid / Card Hover]` | Display real projects, collab rooms, pending invitations, friendships, and Study/Arena shortcuts using reference card elevation and spacing. |
| **Study Workspace** (`StudyDashboard.jsx`, `PrepHubPage.jsx`, `SystemDesignHub.jsx`, `PlanlyPage.jsx`, `DSAPracticePage.jsx`) | `/study`, `/study/*` | `[PENDING: Feature Sections, Tabs, Progress & Interactive Cards]` | Unify `StudyLayout` and `StudyPrimitives` onto centralized tokens with light/dark parity; preserve `studyApi` and daily tasks. |
| **Coding & Problem Workspaces** (`Project.jsx`, `StudyCodingWorkspace.jsx`, `ProblemSolve.jsx`) | `/project/:id`, `/study/dsa/:problemId`, `/problem/:problemId` | **No direct reference counterpart (IDE)** — *Adapt using reference surface, border, typography, and button tokens* | Keep high-density Monaco split-pane ergonomics and Judge0 output panels; apply reference surfaces, subtle borders, and focus rings without distracting motion. |
| **Arena & Contests** (`ArenaDashboard.jsx`, `ContestWorkspace.jsx`, `ContestLeaderboard.jsx`) | `/arena`, `/contests`, `/contest/:contestId*` | `[PENDING: Interactive Showcase / Table / Badge Treatments]` | Preserve authoritative countdown, server time sync, and leaderboard accuracy; apply reference typography, badges, and table hover states. |
| **Collaboration & Chat** (`CollabLobby.jsx`, `CollabRoom.jsx`, `ChatPage.jsx`, `Meeting.jsx`) | `/collab*`, `/chat`, `/meeting*` | `[PENDING: Interactive Controls / Drawer / Surface Hierarchy]` | Preserve Socket.IO, OT sync, Zustand chat store, and WebRTC; apply reference panel surfaces, presence pills, and drawer transitions. |
| **Stats, Profile, Settings, Community, Premium, Admin** | `/stats`, `/profile`, `/settings`, `/discuss*`, `/premium`, `/admin*` | **No direct reference counterpart for Admin/Stats** — *Adapt using centralized Design System* | Apply shared `Card`, `Button`, `Input`, `Select`, `Tabs`, and `ThemeContext` tokens across all secondary and admin screens. |

---

## 3. Unblock Gate

Before Phase 4 (Centralized Design System) implementation begins, `CODEX_REFERENCE_WEBSITE_ANALYSIS.md` must be completed and every `[PENDING: ...]` cell above must be replaced with verified Loopsii layout, component, and motion observations.
