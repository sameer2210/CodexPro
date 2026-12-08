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
- Socket.IO client via `utils/socket.js` + middleware; WebRTC under `webrtc/`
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

- `server.js`: HTTP server, Socket.IO, DB connect (`src/db/db.js`), Redis, cron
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
| `/dashboard`, `/projects`, `/team`, `/activity` | `views/MainDashboard.jsx` | Default authenticated Main Workspace Dashboard (projects, team, analytics, timer); gates Team API calls on `codex_token` |
| `/study`, `/stats` | `views/Study/StudyDashboard.jsx` (`dashboards/DashboardPage.jsx`) | Learning & coding practice analytics (`academy_token`) |
| `/study/dsa`, `/visualizer` | `components/academy/DSAVisualizer.jsx` | Interactive DSA visualizer |
| `/arena`, `/contests` | `views/Arena/ArenaDashboard.jsx` (`views/Arena/ContestPage.jsx`) | Coding competitions & arena |

- **Authenticated routing & back-navigation:** `PublicRoute` redirects authenticated sessions (`codex_token` or `academy_token`) from `/`, `/login`, and `/register` to `/dashboard` (`replace`); `Login.jsx`/`Register.jsx` navigate with `{ replace: true }`; `Sidebar` logout clears only the active session(s) and navigates to `/`.
- **Sidebar layout (`components/layout/Sidebar.jsx`):** Flex-column shell (`shrink-0` logo header, `flex-1 min-h-0 overflow-y-auto` grouped middle nav, `shrink-0` 3 fixed bottom actions: Settings, Help, Logout). Desktop hover expansion overlays (`z-50`) while `MainDashboard` retains a stable `80px` left offset so top tabs/content never compress.

## 3. Socket.IO / WebRTC (Verified intent; preserve contracts)

- Socket handshake expects team credentials today.
- Project rooms, chat, code sync, call signaling live in `server.js` + services.
- Do not redesign event names in casual fixes.

## 4. Proposed logical domain boundaries

Identity, Learning, Problems, Submissions/judge, Progress, Competition, Collaboration, Communication, AI mentor, Community, Billing, Platform infra — **logical**, not a mandate to microservice or rename folders.

## 5. Safe execution boundary (Proposed / security)

Do not execute hostile user code in the Express process. Prefer isolated judge workers/providers.
