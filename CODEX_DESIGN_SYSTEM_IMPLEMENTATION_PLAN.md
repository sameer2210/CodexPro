# CODEX — Centralized Design System Implementation Plan

**Status:** **Plan Ready (Token Values Pending Reference Inspection)**  
**Target Styling Stack:** Tailwind CSS v4 (`Frontend/src/index.css`), CSS Custom Properties, `ThemeContext.jsx`, Framer Motion v12.

---

## 1. Architecture & Consolidation Goal

CodeX currently has three disconnected visual dialects (`#10120F`/`#17E1FF` on Landing, `#0A0A0B`/`#2563EB` in Study, `slate-800`/`orange-400` in `components/ui/input.jsx` & `select.jsx`). The centralized design system will replace all three with a single semantic token layer in `Frontend/src/index.css` (using Tailwind v4 `@theme` + `:root` / `.dark` CSS variables).

---

## 2. Token Categories

### A. Typography
- **Font Loading:** Load verified Loopsii primary display/body font(s) + monospace coding font in `Frontend/index.html` (or self-hosted `@font-face` if licensed/available; document fallback if proprietary).
- **Scale Tokens:** `--text-display`, `--text-h1`..`--text-h4`, `--text-body`, `--text-sm`, `--text-label`, `--font-mono` (for Monaco, code snippets, timers, and HUD labels).
- **Weights & Tracking:** `[PENDING: Reference Inspection]`

### B. Color System (Light & Dark via `ThemeContext.jsx`)
Preserve `ThemeContext.jsx` (`codex_theme` in `localStorage`, `.dark` class on `<html>`). Define semantic tokens for both `:root` (light) and `.dark` (dark):
- `--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--bg-overlay`
- `--text-primary`, `--text-secondary`, `--text-muted`, `--text-inverse`
- `--border-subtle`, `--border-default`, `--border-strong`, `--border-focus`
- `--accent-primary`, `--accent-primary-hover`, `--accent-secondary`
- **Semantic Status:** `--status-success` (`#22C55E`), `--status-warning` (`#F59E0B`), `--status-error` (`#EF4444`), `--status-info`
- *Rule:* Derive light/dark variants systematically from the reference palette; never use raw `invert()` filters.

### C. Layout, Spacing, Radii & Elevation
- **Containers:** `--container-max` (e.g., `1280px` / `1440px` per reference), `--sidebar-width-expanded: 256px`, `--sidebar-width-collapsed: 80px`, `--topbar-height`.
- **Breakpoints:** Align with responsive audit (`320`, `375`, `390`, `430`, `768`, `1024`, `1280`, `1440`, `1920`).
- **Radii & Shadows:** `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-xl`, `--radius-pill`, `--shadow-card`, `--shadow-elevated`, `--shadow-glow`.

### D. Component Tokens
Standardize states (`default`, `hover`, `focus-visible`, `active`, `disabled`, `loading`, `error`) for:
- `Button`, `Input`, `Select`, `Card`, `Badge`, `Tabs`, `Modal`/`Drawer`, `Tooltip`, `Navigation`/`Sidebar`, `LoadingSpinner`, `EmptyState`, `ErrorState`.

### E. Animation Tokens (`Frontend/src/lib/motion.js` — planned)
- `--duration-fast`, `--duration-normal`, `--duration-slow`, `--duration-hero`
- `--ease-primary` (`[PENDING: Reference Inspection]`, currently `[0.22, 1, 0.36, 1]` on Landing)
- Global `<MotionConfig reducedMotion="user">` wrapper in `App.jsx`.

---

## 3. Migration Strategy

1. Define semantic CSS variables in `Frontend/src/index.css` while keeping `--study-*` aliases mapped to the new tokens during transition so zero screens break mid-migration.
2. Update `components/ui/*` (`Button`, `input`, `select`, etc.) to consume semantic tokens.
3. Migrate screens milestone-by-milestone without altering API calls or state management.
