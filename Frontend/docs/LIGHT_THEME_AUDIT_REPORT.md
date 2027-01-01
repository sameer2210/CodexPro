# CodeX Light Theme UI Consistency Audit Report

**Date:** 2027-01-01  
**Workspace:** `c:\Users\Sam\Desktop\codexpro\Frontend`  
**Theme Architecture:** `Frontend/src/context/ThemeContext.jsx` (`codex_theme` in `localStorage`, toggles `.dark` on `document.documentElement`) + `Frontend/src/index.css` (`:root` light tokens & `.dark` dark tokens).

---

## 1. Confirmed Root Causes

1. **Undefined `--cx-*` CSS Custom Properties in `index.css`:**
   Components across `Help.jsx`, `Premium.jsx`, `UserProfile.jsx`, `Project.jsx`, `DashboardPage.jsx`, and `MainDashboard.jsx` reference 5 `--cx-*` variables that are **not defined** in `:root` or `.dark` inside `Frontend/src/index.css`:
   - `--cx-bg-canvas-muted` (cards/containers render transparent)
   - `--cx-bg-nav-hover` (hover background missing)
   - `--cx-ink-primary` (`Project.jsx` active Workspace tab uses `bg-[var(--cx-ink-primary)] text-[var(--cx-text-inverse)]` -> **invisible white text on transparent background** in Light Theme; `UserProfile.jsx` loading spinner border becomes invisible)
   - `--cx-shadow-xs`
   - `--cx-shadow-md`
2. **Dark-Only Hardcoded Components Mounted Inside Light `AppShell`:**
   - **UserProfile (`Frontend/src/components/user/UserProfile.jsx`):** 9 remaining `text-white` headings/KPIs render white-on-light (`#FFFFFF` / `#FAFAFA`) inside `AppShell`.
   - **Discuss Subcomponents (`DiscussHeader.jsx`, `DiscussSidebar.jsx`, `DiscussionCard.jsx`):** 29 hardcoded `bg-gray-800` / `text-white` / `text-gray-300` classes render dark boxes or invisible white text inside `DiscussPage.jsx`'s light `AppShell`.
3. **Hardcoded Dark-Only Subsystems Ignoring Light Theme (`ThemeContext`):**
   - **Arena (`ArenaDashboard.jsx`, `ArenaProblemTable.jsx`, `ArenaRightRail.jsx`, `ArenaContestBannerStrip.jsx`):** Hardcodes `#1A1A1A`, `#262626`, `text-white`, and `border-white/10` regardless of light/dark mode.
   - **Study Hub (`StudySidebar.jsx`, `StudyDashboard.jsx`, `DSAPracticePage.jsx`, `PrepHubPage.jsx`, `NoteSpaceDrawer.jsx`):** `index.css` defines light/dark `--study-*` tokens, yet these views hardcode `#0A0A0B`, `#141416`, `#262626`, and `text-white`.
   - **Problems List (`Problem.jsx`):** Contains 35 `text-white` occurrences.
4. **Input / Select / Scrollbar Contrast:**
   - Light mode custom scrollbars in `index.css` hide scrollbars cleanly, while native `<select>` / `<option>` and dark-coded subpanels need explicit `--cx-bg-surface` and `--cx-text-primary` contrast.

---

## 2. Priority Fix Plan
1. **Phase 2 (`index.css`):** Define all missing semantic tokens (`--cx-bg-canvas-muted`, `--cx-bg-nav-hover`, `--cx-ink-primary`, `--cx-shadow-xs`, `--cx-shadow-md`) in both `:root` (Light) and `.dark` (Dark) so every existing component immediately gains proper surfaces, contrast, and shadows in both themes without breaking Dark Theme.
2. **Phase 3–4 (Component Fixes):**
   - Fix remaining 9 `text-white` contrast bugs in `UserProfile.jsx`.
   - Migrate `DiscussHeader.jsx`, `DiscussSidebar.jsx`, `DiscussionCard.jsx` onto `--cx-*` tokens so `/discuss` renders consistently in Light & Dark themes.
   - Migrate `ArenaDashboard.jsx`, `ArenaProblemTable.jsx`, `ArenaRightRail.jsx`, `ArenaContestBannerStrip.jsx` onto `--cx-*` semantic tokens so `/arena` supports both Light & Dark themes cleanly (preserving semantic `#00B8A3` / `#FFC01E` / `#FF375F` difficulty badges and test selectors!).
   - Migrate `StudySidebar.jsx`, `StudyDashboard.jsx`, `DSAPracticePage.jsx` onto `--study-*` / `--cx-*` tokens so `/study` supports Light & Dark themes!
3. **Phase 5–8:** Verify Dark → Light → Dark switching, persistence, Vitest (`31/31`), ESLint, Vite build, and dual-theme Playwright screenshots!
