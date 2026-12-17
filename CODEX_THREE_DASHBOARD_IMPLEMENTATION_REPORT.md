# CodeX — Three Dashboard Architecture Implementation Report

**Date:** 2026-12-17  
**Status:** Implemented & Verified

---

## 1. Architecture & Data Ownership

- **Main Dashboard (`/dashboard` — `Frontend/src/views/MainDashboard.jsx`):** Refactored into a clean 3-container navigation hub linking to `/study`, `/practice`, and `/arena`; `Recent Projects` removed.
- **Practice Dashboard (`/practice`, `/projects` — `Frontend/src/views/Practice/PracticeDashboard.jsx`):** Houses `Recent Projects`, `Initialize Project`, project search, KPI cards, `ActiveMember`, `TeamInvitationsModal`, and `fetchDashboardData` (`projectSlice.js`).
- **Study Dashboard (`/study` — `Frontend/src/views/Study/StudyDashboard.jsx`):**
  - Supports Coding Languages, DSA, and System Design categories with persistent private folders/files/notes (`StudyFolder`, `StudyFile` 256 KB cap + optimistic `version` concurrency, `StudyProgress`), AI-generated roadmap (`StudyRecommendation`), and Team Admin study assignments (`TeamStudyAssignment`, `TeamStudyAssignmentStatus`) keyed by `(teamId, memberId)`.
  - Personal notes remain strictly private (`ownerId === req.result._id`); Team Admins cannot access members' private `StudyFile` documents.
- **Arena Dashboard (`/arena` — `Frontend/src/views/Arena/ArenaDashboard.jsx`):**
  - Global **Problem of the Day** (`ArenaDailyProblem`, server-side `Asia/Kolkata` `YYYY-MM-DD`, atomic upsert, `toPublicProblem` stripping `hiddenTestCases`).
  - Difficulty-filtered problem discovery, Monaco Editor, Judge0 sample run (`/api/submission/run/:id`) and hidden-test submission (`/api/submission/submit/:id`) with 64 KB limit, `Running` / `Internal Execution Error` statuses, and graceful `503` degradation when Judge0 keys are unset.
  - AI weak-topic & problem recommendations (`ArenaRecommendation`) kept separate from Team Admin problem assignments (`TeamArenaAssignment`, `TeamArenaAssignmentStatus` keyed by `(teamId, memberId)`).
  - Existing `/stats` (`DashboardPage`) and `/contests` (`ContestPage`) routes preserved.

---

## 2. Verification Results

- **Backend Full Jest Suite (`cd Backend; npm test`):** `12` suites passed, `114` tests passed (`0` failures), including `tests/study/study.test.js` and `tests/arena/arena.test.js`.
- **Backend ESLint (`cd Backend; npm run lint`):** Exited `0`.
- **Frontend Full Vitest Suite (`cd Frontend; npm run test:run`):** `14` test files passed, `61` tests passed (`0` failures), including `src/views/ThreeDashboards.test.jsx`, `Routes.test.jsx`, and `Sidebar.test.jsx`.
- **Frontend ESLint & Production Build (`cd Frontend; npm run lint; npm run build`):** Exited `0` (`vite build` built in `18.51s`).
- **`git diff --check`:** Exited `0`.

---

## 3. Known Limitations / External Requirements

- **Judge0 Live Execution:** Requires `JUDGE_0_API_KEY` and `JUDGE_0_HOST_API` in `Backend/.env`; automated tests verify `503` / `Internal Execution Error` fallback when unconfigured.
- **Gemini AI Recommendations:** Requires `GOOGLE_API_KEY` in `Backend/.env`; when unconfigured or rate-limited, Study/Arena core workflows remain accessible with a fallback message.
