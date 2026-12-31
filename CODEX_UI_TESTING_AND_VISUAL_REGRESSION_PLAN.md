# CODEX — UI Testing & Visual Regression Plan

**Status:** **Plan Ready**  
**Existing Tooling (Verified):** Vitest `4.0.18`, Testing Library, Playwright `1.65.1`, ESLint `9.21.0`, Vite `6.2.0` (`npm run build`).

---

## 1. Automated Unit & Integration Tests (Vitest)

Run after every milestone:
```bash
cd Frontend && npm run lint && npm run build && npm run test:run
```
Critical regression suites to keep 100% passing:
- **Auth Isolation:** `src/api/authTokens.test.js`, `authTokens.isolation.test.js`, `authTokens.security.test.js`, `views/Auth/Login.test.jsx`, `Login.loop.test.jsx`, `Register.test.jsx`.
- **Routing & Shell:** `src/routes/Routes.test.jsx`, `src/components/layout/Sidebar.test.jsx`.
- **Core Workspaces:** `views/ThreeDashboards.test.jsx`, `views/Study/StudyExperience.test.jsx`, `views/Arena/ArenaDashboard.test.jsx`, `views/Arena/ContestPage.test.jsx`, `views/Collab/CollabExperience.test.jsx`, `views/Chat/ChatExperience.test.jsx`.
- **Editor & Visualizers:** `components/project/CodeEditor.test.jsx`, `components/academy/DSAVisualizer.test.jsx`, `components/visualizers/engine/algorithms.test.js`.

---

## 2. Browser & E2E Tests (Playwright)

- **Viewports:** Test `320×568`, `375×812`, `390×844`, `430×932`, `768×1024`, `1024×768`, `1280×800`, `1440×900`, `1920×1080`.
- **Flows:**
  1. Landing scroll, nav links, and CTA navigation to `/login` / `/register`.
  2. Team vs Individual tab switching and auth isolation.
  3. Theme toggle (`dark` ↔ `light`) persistence across reload via `ThemeContext`.
  4. Mobile sidebar/drawer open, navigation, and close without horizontal overflow (`scrollWidth <= innerWidth`).
  5. Reduced-motion emulation (`reducedMotion: 'reduce'`) verifying zero blocking transitions.
  6. Console error & failed network asset check (`0` uncaught errors, `0` 404s for fonts/styles).

---

## 3. Visual Regression & Performance

- **Visual Comparison:** Capture before/after CodeX screenshots at `1440×900`, `768×1024`, and `390×844`, and compare Landing/Auth/Dashboard against `loopsii.com` reference screenshots (once Phase 1 unblocks).
- **Performance:** Check Lighthouse (Performance, Accessibility, Best Practices), CLS (`< 0.1`), lazy chunk splitting (`Routes.jsx` `React.lazy`), and bundle size delta after `npm run build`.
