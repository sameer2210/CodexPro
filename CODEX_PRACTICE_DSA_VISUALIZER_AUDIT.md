# CodeX — Practice Dashboard Runtime Fix & DSA Visualizer Audit Report

**Date:** 2026-12-17  
**Status:** Diagnosed, Fixed & Verified

---

## 1. Practice Dashboard (`/practice`) Root Cause & Fix

### Root Cause
1. **Team Login Crash (`TypeError: teamMembers.filter is not a function`):**
   - `Backend/src/controllers/auth.controllers.js` (`getTeamMembers`) returns `{ success: true, teamName, adminName, members: [...], totalMembers }`.
   - `Frontend/src/services/dashboardService.js` returned `res.data?.data || res.data || []`. Because `res.data.data` was `undefined`, `res.data` (an **object**) was stored into `state.teamMembers` by `projectSlice.js`.
   - `PracticeDashboard.jsx` then called `(teamMembers || []).filter(...)`, crashing React rendering immediately after Team login.
2. **Individual Session Skipped & Errors Swallowed:**
   - `projectSlice.js` (`fetchDashboardData`) had `condition: () => !!getTeamToken()`, preventing Individual (`academy_token`) users from fetching projects on `/practice`.
   - `fetchDashboardData` also had `.catch(() => [])` on `/projects/get-all`, hiding 401/network errors instead of surfacing the error banner and Retry button.

### Fixes Applied
- `Frontend/src/services/dashboardService.js`: Extract `res.data?.members ?? res.data?.data ?? res.data` and guarantee an `Array` return.
- `Frontend/src/store/slices/projectSlice.js`: Allow both `getTeamToken()` and `getAcademyToken()` in `fetchDashboardData` `condition`, only fetch team members when `getTeamToken() && teamName`, surface `/projects/get-all` errors via `rejectWithValue`, and enforce `Array.isArray(...)` guards in the reducer.
- `Frontend/src/views/Practice/PracticeDashboard.jsx`: Added `Array.isArray` guards on `teamMembers` and `projects` plus safe `window.matchMedia` listener handling.

---

## 2. DSA Visualizer (`/study/dsa`) Audit & Upgrade

### Root Cause
- `Frontend/src/routes/Routes.jsx` lazy-loads `DSAVisualizer` with `React.lazy(() => import("../components/academy/DSAVisualizer"))`, which requires a `default` export. `DSAVisualizer.jsx` only had a named export `export const DSAVisualizer`, causing a runtime crash when opening `/study/dsa`.
- Existing visualizers (`ArrayVisualizer`, `StackVisualizer`, `QueueVisualizer`, `LinkedListVisualizer`, `TreeVisualizer`, `GraphVisualizer`) lacked a unified deterministic step engine, playback controls across structures, complexity/edge-case panels, and 5 entire required categories (Strings, Recursion & Backtracking, Heaps & Tries, Searching, Dynamic Programming).

### Implemented Engine & Categories
- Added `export default DSAVisualizer` in `Frontend/src/components/academy/DSAVisualizer.jsx` alongside `export const DSAVisualizer`.
- Built pure deterministic step-generator modules under `Frontend/src/components/visualizers/engine/`:
  - `arrayStringAlgorithms.js`, `linearStructureAlgorithms.js`, `treeHeapGraphAlgorithms.js`, `recursionDpAlgorithms.js`, `catalog.js`.
- **Supported Categories (All 11 Covered):**
  1. **Arrays:** Traversal, Insert, Delete, Linear Search, Binary Search, Two Pointers, Sliding Window, Prefix Sum.
  2. **Strings:** Traversal, Reverse String, Palindrome, Character Frequency, Anagram, Pattern Matching.
  3. **Linked Lists:** Singly Linked List, Doubly Linked List, Reverse Linked List, Cycle Detection (Floyd).
  4. **Stacks:** Push/Pop/Peek, Balanced Parentheses, Next Greater Element.
  5. **Queues:** Enqueue/Dequeue, Circular Queue, Deque.
  6. **Recursion & Backtracking:** Recursion Tree (Fibonacci), Factorial, Subsets, Permutations, N-Queens.
  7. **Searching & Sorting:** Linear Search, Binary Search, Bubble Sort, Selection Sort, Insertion Sort, Merge Sort, Quick Sort, Heap Sort.
  8. **Trees:** BST Insert & Search, Inorder, Preorder, Postorder, Level Order, Tree Height.
  9. **Heaps & Tries:** Min Heap, Max Heap, Trie Insert & Prefix Search.
  10. **Graphs:** BFS, DFS, Connected Components, Dijkstra, Cycle Detection, Topological Sort (Kahn's), Minimum Spanning Tree (Kruskal's).
  11. **Dynamic Programming:** Fibonacci Memoization, Fibonacci Tabulation, Climbing Stairs, 0/1 Knapsack, Longest Common Subsequence, Coin Change.
- **Playback & Learning UI:** Play, Pause, Previous Step, Next Step, Reset, Speed Control (`0.5x`/`1x`/`2x`), Progress Bar, Step Counter, custom input validation, timer cleanup on unmount/switch, and accurate Best/Avg/Worst Time & Space Complexity + Example + Edge Cases per algorithm.

---

## 3. Verification Results

- **Backend Jest (`cd Backend; npm test`):** `12` suites passed, `114` tests passed (`0` failures).
- **Backend ESLint (`cd Backend; npm run lint`):** Exited `0`.
- **Frontend Vitest (`cd Frontend; npm run test:run`):** `17` test files passed, `71` tests passed (`0` failures), including `PracticeDashboard.test.jsx`, `algorithms.test.js`, and `DSAVisualizer.test.jsx`.
- **Frontend ESLint & Production Build (`cd Frontend; npm run lint; npm run build`):** Exited `0` (`vite build` built in `14.98s`).
- **`git diff --check`:** Exited `0`.
- **Browser Runtime Note:** Live Chrome DevTools verification was not performed in this session because Chrome remote debugging (`DevToolsActivePort`) was unavailable; all behavior is verified via Vitest/RTL, Jest/Supertest, ESLint, and Vite production build.
