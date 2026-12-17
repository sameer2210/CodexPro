# CodeX Study Experience — Comprehensive Feature Audit & Implementation Plan

**Date:** 2026-12-17  
**Mode:** Read-Only Repository Audit & Planning Document (No application code, routes, CSS, dependencies, or database models modified)

---

## 1. Executive Summary

This plan defines the end-to-end architecture for the **CodeX Study Experience** under `/study/*`, unifying:
1. The four `takeuforward.org` dark-mode reference screens (`/study`, `/study/dsa`, `/study/dsa/:problemId`, `/study/prep-hub`).
2. Existing CodeX Study capabilities (`StudyDashboard` categories, `StudyFolder`/`StudyFile` notes tree, `StudyProgress`, `TeamStudyAssignment`, `DSAVisualizer` + `visualizers/engine/*`, `DoubtAi`, `/api/arena/daily` POTD, `CodeEditor.jsx`).
3. New production-grade learning capabilities: dedicated **System Design** (`/study/system-design`), **AI-Powered Today Task** (persisted daily workflow with deterministic fallback), **Planly** daily/weekly planner, and **DSA Visualization** integration under `/study/visualizer`.

---

## 2. Repository Instructions & Architecture Constraints

- **Root Governance (`AGENTS.md`, `CodeX_OS/docs/`):**
  - Preserve dual auth (`codex_token` for Team `/api/auth`, `academy_token` for Individual `/api/user`, with single-login compatibility via `userMiddleware`).
  - Reuse canonical `Frontend/src/api/config.jsx` (`api` / `apiFetch`), `Frontend/src/api/authTokens.js`, `Frontend/src/components/ui/*`, and `Frontend/src/components/project/CodeEditor.jsx`.
  - Derive user/team identity exclusively from server-verified JWT + `authService.validateTeamAccess`; never trust client-supplied `userId`, `teamId`, or `isPremium`.
  - Keep business logic in `Backend/src/services/*` and thin controllers in `Backend/src/controllers/*`; validate all ObjectIds and bound inputs/AI outputs.
  - Zero fabricated business metrics, zero `any` types (JS/ESM codebase), no unnecessary npm dependencies.

---

## 3. Existing Feature Inventory

| Existing Feature | Current Route | Existing Component | Backend / API | Current Status | Required Action |
|---|---|---|---|---|---|
| Main Hub | `/dashboard` | `MainDashboard.jsx` | `/api/projects/*` | Active & Verified | **Preserve unchanged** |
| Practice Hub | `/practice`, `/projects` | `PracticeDashboard.jsx` | `/api/projects/*` | Active & Verified | **Preserve unchanged** |
| Arena Hub & Contests | `/arena`, `/contest/:id` | `ArenaDashboard.jsx`, `ContestWorkspace.jsx` | `/api/contest/*`, `/api/arena/*` | Active & Verified | **Preserve unchanged** |
| Global Problems | `/problems`, `/problem/:id` | `Problem.jsx`, `ProblemSolve.jsx` | `/api/problem/*`, `/api/submission/*` | Active & Verified | **Preserve unchanged** |
| Study Workspace | `/study` | `StudyDashboard.jsx` (717 lines) | `/api/study/*` | Active | **Refactor** into Screen 1 + preserve Notes & Team Assignments |
| DSA Visualizer | `/study/dsa`, `/visualizer` | `DSAVisualizer.jsx`, `visualizers/engine/*` | Client-side deterministic engine | Active | **Move/keep** at `/study/visualizer` + integrate into Study Shell (freeing `/study/dsa` for Screen 2, with route alias check) |
| Doubt AI | `/doubt-ai` | `DoubtAi.jsx` | `/api/ai/chat` | Active | **Reuse** as `Guide Me` in Coding Workspace & Study |
| Project IDE | `/project/:id` | `Project.jsx`, `CodeEditor.jsx` | `/api/projects/*`, Socket.IO | Active & Verified | **Strictly reuse `CodeEditor.jsx`** (`contestMode`) without Project regressions |
| Entitlement / Upgrade | `/premium` | `Premium.jsx` | `/api/payments/*`, `User.isPremium` | Active | **Reuse** for Upgrade CTAs |

---

## 4. Current Architecture Audit

- **Verified Reusable Assets:**
  - `Frontend/src/utils/problemFilters.js` & `Frontend/src/hooks/useProblemsCatalog.js` already centralize `/problem/getAllProblems` + `fetchSolvedProblems` + search/difficulty/tag/sort/stats.
  - `Frontend/src/components/visualizers/engine/` (`catalog.js`, `arrayStringAlgorithms.js`, `linearStructureAlgorithms.js`, `recursionDpAlgorithms.js`, `treeHeapGraphAlgorithms.js`) already provides deterministic step generation for arrays, strings, stacks, queues, linked lists, trees, heaps, graphs, recursion, and DP.
  - `Backend/src/services/study.service.js:12-55` already defines `STUDY_CATEGORIES` (`languages`, `dsa`, `system-design`), `StudyFolder`, `StudyFile`, `StudyProgress`, `StudyRecommendation`, and `TeamStudyAssignment`.
  - `Backend/src/services/arena.service.js:31-107` already implements deterministic `Asia/Kolkata` POTD (`getDailyProblem`).
- **Identified Architectural Gaps:**
  1. `Routes.jsx:184` currently maps `/study/dsa` to `DSAVisualizer`, which conflicts with Reference Image 2 (`/study/dsa` as DSA Practice Set). **Resolution:** Move `DSAVisualizer` to `/study/visualizer` (keeping `/visualizer` intact) and map `/study/dsa` to `DSAPracticePage`.
  2. `Problem.jsx` (`/problems`) and `ProblemSolve.jsx` (`/problem/:problemId`) use inline filter state and raw `<Editor>` instead of `CodeEditor.jsx`.
  3. `Problem` schema (`Backend/src/models/problem.js`) lacks `companies`, `hints`, `constraints`, `likes`/`dislikes`, `bookmarks`, and `peerSolutions`.
  4. `Study` lacks a persisted **Today Task** model, a **Planly** multi-day schedule model, and structured **System Design** content/quizzes.

---

## 5. Four Reference Screenshot Analysis

- **Image 1 (`media_1797523786553_085d1f81.jpg` → `/study`):** `StudySidebar` (`~248px`) + `StudyTopbar` (`~56px`) + `68%/32%` grid. Left: Greeting, Recap Hero Banner, 2-col Pinned Subjects (`Manage`), Planly Card. Right: Basic/Core/Pro Donut (`39/1480` style), Upgrade Card, POTD Card.
- **Image 2 (`media_1797523818660_e3ca6733.png` → `/study/dsa`):** Breadcrumb + `Your Progress` card, 3-tab quick filters (`Company Asked`, `Pattern Based`, `Asked Frequency`), Search/Shuffle toolbar, hairline-bordered Problem Table (`Problem`, `Difficulty`, `Companies`, `Topics`, `Resources`), `300px` `Top Companies` rail (`Global | Indian`).
- **Image 3 (`media_1797523895328_7253b565.png` → `/study/dsa/:problemId`):** **Sidebar hidden**, `StudyTopbar` kept, `100vh` 50/50 split; Left `Problem | Solution | Submissions | Peer Solutions` + sticky bottom action bar (`Like`, `Dislike`, `Hint`, `Notes`, `Timer`); Right `CodeEditor` (minimap off, `Guide Me` floating button) + bottom `Test Case` (`Sample | Hidden`) drawer.
- **Image 4 (`media_1797523972288_f853af2b.png` → `/study/prep-hub`):** `DSA | Core CS | System Design` tabs, hero header, vertical `1px` milestone timeline (`Write your first program`, `Learn DSA`, `Revise with FAQs`, `Revise concepts`), right rail (`Live Stats`, `Certificate`, `What PLUS adds`).

---

## 6. Target Route Architecture

| Route | Component | Shell | Auth |
|---|---|---|---|
| `/study` | `StudyDashboard` (Screen 1) | `StudySidebar` + `StudyTopbar` | `PrivateRoute` |
| `/study/dsa` | `DSAPracticePage` (Screen 2) | `StudySidebar` + `StudyTopbar` | `PrivateRoute` |
| `/study/dsa/:problemId` | `StudyCodingWorkspace` (Screen 3) | **`StudyTopbar` only (Sidebar hidden)** | `PrivateRoute` |
| `/study/prep-hub` | `PrepHubPage` (Screen 4) | `StudySidebar` + `StudyTopbar` | `PrivateRoute` |
| `/study/visualizer` | `DSAVisualizer` (upgraded to Study theme) | `StudySidebar` + `StudyTopbar` | `PrivateRoute` |
| `/study/system-design` | `SystemDesignHub` (Dedicated feature) | `StudySidebar` + `StudyTopbar` | `PrivateRoute` |
| `/dashboard` | `MainDashboard` (Bottom Sidebar target) | Main `Sidebar` | `PrivateRoute` |

---

## 7. Complete Feature Scope

- **A. Study Dashboard (`/study`):** Greeting, Recap banner (only when user has activity), Pinned Subjects (`/api/study/categories`), **AI-Powered Today Task** widget, **POTD** (`/api/arena/daily`), **DSA Progress** (`Basic`/`Core`/`Pro` donut), Planly summary, Team Study Assignments (when `codex_token` active), Upgrade card (`/premium` via `User.isPremium`).
- **B. DSA Practice (`/study/dsa`):** Reuses `useProblemsCatalog.js` + `problemFilters.js`; adds pagination/slice controls, difficulty (`Basic`/`Core`/`Pro`) & pattern filters, bookmarks (once backend model added), and `Top Companies` rail (explicitly marked `Coming Soon` / locked until company tags are populated — never fabricated).
- **C. DSA Coding Workspace (`/study/dsa/:problemId`):** Reuses `CodeEditor.jsx` (`contestMode={true}`, `showMinimap={false}`, `hideActionButtons={true}`), `/api/problem/getProblemById/:id`, `/api/submission/run/:id` (visible cases), `/api/submission/submit/:id` (hidden cases, `$addToSet` on `User.problemSolved`), `Guide Me` AI (`DoubtAi` context), and `Sample | Hidden` drawer (never leaking hidden inputs/expected outputs).

---

## 8. DSA Visualization Architecture

- **Existing Engine Reuse:** `Frontend/src/components/visualizers/engine/catalog.js` & algorithm modules remain the deterministic client-side execution engine (zero backend execution calls, bounded input sizes, no `eval`/arbitrary code execution).
- **Enhancements:**
  - Integrate into `StudyLayout` at `/study/visualizer` with Study dark tokens (`#0A0A0B`, `#141416`, `#232326`).
  - Keep Play, Pause, Next Step, Previous Step, Reset, Speed control, Custom Input, Step counter, Complexity (`Time`/`Space`), and Explanation panel.
  - Persist completed/bookmarked visualizations via existing `PUT /api/study/progress` (`category: "dsa"`, `topicKey: "viz:<algorithmId>"`) so user progress survives refresh without adding a redundant model.

---

## 9. System Design Architecture (Dedicated Feature)

- **Route:** `/study/system-design` (plus sub-navigation from `StudySidebar` and `PrepHubPage`).
- **Backend Content & Progress:**
  - Extend `STUDY_CATEGORIES` (`study.service.js`) and introduce a `SystemDesignModule` model (`slug`, `title`, `category` [Fundamentals, Scalability, Caching, Databases, Messaging, Case Studies, HLD/LLD], `sections[]`, `diagramSpec` [Mermaid/JSON node-edge], `quiz[]`, `version`).
  - Reuse `StudyProgress` for topic completion and store quiz attempts/bookmarks per `ownerId`.
- **Reusable UI Components:** `TopicNavigation`, `ConceptCard`, `ArchitectureDiagram` (lightweight SVG/Mermaid renderer without heavy canvas dependencies), `CaseStudyCard`, `QuizComponent`, `BookmarkButton`.

---

## 10. AI-Powered Today Task Architecture

- **Atomic Generation Lifecycle (`StudyDailyTask`):**
  - States: `PENDING` → `GENERATING` (with `leaseExpiresAt = now + 45_000`) → `READY` | `FALLBACK_READY` | `FAILED`.
  - Atomic reservation uses `findOneAndUpdate` with `{ ownerId, dateKey, mode }` + lease recovery (`$or: [{ status: { $in: ["PENDING", "FAILED"] } }, { status: "GENERATING", leaseExpiresAt: { $lte: now } }]`). Concurrent requests either receive the existing `READY`/`FALLBACK_READY` record or wait/return `202` in-flight state without spawning duplicate AI calls.
  - **Persistence & Rollover:** Unique compound index `{ ownerId: 1, dateKey: 1, mode: 1 }` (`Asia/Kolkata` `dateKey`). `PATCH /api/study/today-tasks/:taskId` atomically toggles completion (`completedAt`). `POST /api/study/today-tasks/regenerate` is rate-limited, preserves completed tasks, and only regenerates incomplete items.
  - **AI Failure Fallback:** If Gemini is unconfigured, times out, or returns invalid JSON, deterministic fallback selects real unsolved weak-topic problems + uncompleted `StudyProgress` topics and sets `status: "FALLBACK_READY"`, `source: "deterministic_fallback"`.

---

## 11. Problem of the Day (POTD) Integration

- **Shared Service Reuse:** Study consumes existing `GET /api/arena/daily` (`Backend/src/services/arena.service.js:31-107`), ensuring identical `Asia/Kolkata` daily problem selection, `solved`/`attempted` status, and zero drift between `/study`, `/study/dsa`, and `/arena`.

---

## 12. Planly Architecture

- **Clear Separation from `/api/study/recommendations`:** Preserve `/api/study/recommendations` as-is; add a `StudyPlan` model (`ownerId`, `title`, `goal`, `targetDate`, `items: [{ dateKey, title, type, targetId, durationMinutes, priority, completed }]`) + `/api/study/plans` CRUD so users can build, reschedule, and track multi-day study plans.

---

## 13. Prephub Architecture (`/study/prep-hub`)

- Uses `DSA | Core CS | System Design` tabs. Milestone cards bind to real `STUDY_CATEGORIES`, `StudyProgress`, and `/api/problem/*` counts. Unsupported tracks (`Java`/`Python` starter courses, `Core CS` quizzes, `Live Stats` counters) remain explicitly badged `Coming Soon` / omitted until real backend data exists.

---

## 14. NoteSpace Integration

- Reuses existing `/api/study/tree`, `/api/study/folders`, and `/api/study/files` (`StudyFolder` / `StudyFile`, scoped strictly to `req.result._id`) inside a `NoteSpace` drawer accessible from `StudySidebar` and Screen 3's sticky `Notes` button — preserving all existing user folders/notes with zero duplicate storage.

---

## 15. AI / Guide Me Integration

- Reuses `DoubtAi.jsx` / `POST /api/ai/chat` with bounded problem context (public `title`, `difficulty`, `description`, user's current editor code — never `hiddenTestCases` or `referenceSolution`), cancellation via `AbortController`, and rate-limit/timeout error states.

---

## 16. Frontend Component Architecture & 17. Shared/Base Component Reuse Matrix

| Component | Existing Location | Existing Props / Role | Reuse Decision | Required Changes |
|---|---|---|---|---|
| `Button`, `input`, `select`, `LoadingSpinner`, `ErrorBoundary`, `ResizableContainer` | `Frontend/src/components/ui/*` | Standard UI primitives | **Reuse** | Apply Study dark token variants via props/classes |
| `CodeEditor` | `Frontend/src/components/project/CodeEditor.jsx` | `contestMode`, `hideActionButtons`, `compactHeader`, `disabled`, `onRun`, `onSubmit` | **Reuse** | Add optional `showMinimap` & drawer action callbacks (`reset`/`copy`/`format`) |
| `DSAVisualizer` | `Frontend/src/components/academy/DSAVisualizer.jsx` | Step-by-step visualizer | **Refactor** | Restyle to `#0A0A0B`/`#141416`, embed in `StudyLayout` |
| `DoubtAi` | `Frontend/src/components/Ai/DoubtAi.jsx` | AI chat drawer | **Reuse** | Pass Study/Problem/SystemDesign context props |
| `StudySidebar`, `StudyTopbar`, `StudyLayout` | *(New)* `Frontend/src/components/study/layout/*` | Dedicated Study Shell | **New** | Fixed bottom `/dashboard` item, sticky profile footer, mobile drawer |
| `EmptyState`, `ErrorState`, `DifficultyBadge`, `ProgressCard`, `BookmarkButton` | *(New)* `Frontend/src/components/study/shared/*` | Shared Study primitives | **New** | Used across all 4 Study screens, Visualizer, and System Design |

---

## 18. Backend API Contract Matrix

- **Existing Reused:** `/api/study/categories`, `/api/study/tree`, `/api/study/folders|files`, `/api/study/progress`, `/api/study/recommendations`, `/api/study/team/assignments`, `/api/problem/getAllProblems`, `/api/problem/problemsSolvedByUser`, `/api/problem/getProblemById/:id`, `/api/submission/run/:id`, `/api/submission/submit/:id`, `/api/arena/daily`, `/api/arena/progress`, `/api/ai/chat`.
- **New Backend Endpoints Required:**
  - `GET /api/study/today-tasks`, `PATCH /api/study/today-tasks/:taskId`, `POST /api/study/today-tasks/regenerate` (`userMiddleware`, `rateLimiter`).
  - `GET /api/study/plans`, `POST /api/study/plans`, `PATCH /api/study/plans/:id`, `DELETE /api/study/plans/:id` (`userMiddleware`).
  - `GET /api/study/system-design`, `GET /api/study/system-design/:slug`, `POST /api/study/system-design/:slug/quiz` (`userMiddleware`).
  - `POST /api/problem/:id/bookmark`, `GET /api/problem/bookmarks` (`userMiddleware`).

---

## 19. Database & Migration Plan

- **New Additive Models (Zero breaking changes to existing user data):**
  - `StudyDailyTask`: `{ ownerId, dateKey, mode, tasks[], source, regeneratedCount }` + unique index `{ ownerId: 1, dateKey: 1, mode: 1 }`.
  - `StudyPlan`: `{ ownerId, title, goal, targetDate, items[] }` + index `{ ownerId: 1, updatedAt: -1 }`.
  - `SystemDesignModule`: `{ slug, title, category, sections[], diagramSpec, quiz[], version }` + unique index `{ slug: 1 }`.
- **Additive Optional Fields:** `User.bookmarkedProblems: [{ type: ObjectId, ref: "problem" }]`; `Problem.companies`, `Problem.hints`, `Problem.constraints` (all optional with `[]` default; existing problems remain valid with zero migration).

---

## 20. Authentication, Authorization & 21. Dynamic Data / Caching

- `academy_token` and `codex_token` remain isolated via `Frontend/src/api/authTokens.js`.
- Every Study personal endpoint uses `userMiddleware` (`req.result._id`); Team assignments use `verifyToken` + `requireAdmin` + `teamId`.
- Server state is owned by hooks/services with `AbortController` cancellation on unmount and explicit `Retry` handlers; local UI state (active tabs, filters, editor drafts scoped by `userId_problemId_language`) stays local and clears on logout.

---

## 22. Error, Loading & Empty States & 23. Edge-Case Matrix

- Every widget specifies skeleton loading, explicit empty state, and `Retry` error state (`401`, `403`, `404`, `409`, `429`, `500`, `503`).
- Covered edge cases: `Asia/Kolkata` midnight rollover for POTD & Today Tasks, concurrent Today Task generation (`E11000` upsert idempotency), AI timeout fallback, Judge0 `503`/timeout, hidden testcase non-leakage, `CodeEditor` `/project/:id` isolation, mobile/tablet drawers, and browser Back/Forward navigation.

---

## 24. Performance, Accessibility & 25. Security Review

- Route-level `React.lazy` code-splitting, memoized `problemFilters.js`, bounded visualizer step limits, keyboard-accessible tabs/drawers/modals, `aria-label` on icon buttons, strict `userId` ownership checks, and sanitized AI prompts (zero hidden testcases or secrets).

---

## 26. Testing & Regression Matrix

- **Backend Jest (`Backend/tests/study/`):** `StudyDailyTask` rollover/concurrency/AI fallback, `StudyPlan` CRUD ownership, `SystemDesignModule` read/quiz, Team vs. Individual isolation, hidden testcase non-leakage.
- **Frontend Vitest (`Frontend/src/`):** `StudySidebar` + bottom `/dashboard` link, `StudyDashboard`, `DSAPracticePage`, `StudyCodingWorkspace` + `CodeEditor` `/project/:id` regression, `DSAVisualizer`, `SystemDesignHub`, `PrepHubPage`, `NoteSpace` drawer, `/problems` & `/arena` regressions.
- **Gates:** `cd Backend; npm test; npm run lint` | `cd Frontend; npm run test:run; npm run lint; npm run build` | `git diff --check`.

---

## 27. Dependency-Ordered Implementation Phases

1. **Phase 1 — Preserved Foundations & Study Shell:** `StudyLayout`, `StudySidebar` (with bottom `/dashboard` link & `NoteSpace` drawer), `StudyTopbar`, shared Study primitives, route move `/study/dsa` vs `/study/visualizer`.
2. **Phase 2 — Core 4 Reference Screens:** `StudyDashboard` (`/study`), `DSAPracticePage` (`/study/dsa` via `useProblemsCatalog.js`), `StudyCodingWorkspace` (`/study/dsa/:problemId` reusing `CodeEditor.jsx`), `PrepHubPage` (`/study/prep-hub`).
3. **Phase 3 — DSA Visualization Integration:** Restyle `DSAVisualizer` to Study shell at `/study/visualizer` + persist completion via `/api/study/progress`.
4. **Phase 4 — System Design & AI Today Task & Planly Backend+Frontend:** Implement `StudyDailyTask`, `StudyPlan`, `SystemDesignModule` models/services/routes and wire UIs.
5. **Phase 5 — Optional Problem Metadata (`companies`, `hints`, `constraints`, `bookmarks`) & Full Regression Suite.**

---

## 28. Risks, Blockers & Open Decisions Requiring Approval

1. **Route Change for `DSAVisualizer`:** Confirm moving `DSAVisualizer` from `/study/dsa` to `/study/visualizer` (keeping `/visualizer` alias) so `/study/dsa` hosts Screen 2 (DSA Practice Set).
2. **Phase Scope & Metadata:** Confirm launching Phase 1–3 with `Top Companies`, `Hints`, `Constraints`, and `Peer Solutions` badged `Coming Soon` until Phase 5 backend metadata is populated, OR implementing Phase 5 schema extensions upfront.
3. **System Design Content Authoring:** Confirm whether initial `SystemDesignModule` seed content (for the 7 existing `STUDY_CATEGORIES` `system-design` topics) should be authored in a seed script as part of Phase 4.

---

## 29. Acceptance Criteria & Definition of Done

- All 4 reference screens + `DSAVisualizer` + `SystemDesignHub` + `TodayTask` + `NoteSpace` + `Guide Me` work against real backend APIs (zero hardcoded business data).
- Bottom `/dashboard` link routes to `MainDashboard`; Screen 3 hides `StudySidebar`.
- `/dashboard`, `/practice`, `/arena`, `/problems`, and `/project/:id` pass all regression tests.
- All Backend Jest, Frontend Vitest, ESLint, Vite build, and `git diff --check` checks pass.
