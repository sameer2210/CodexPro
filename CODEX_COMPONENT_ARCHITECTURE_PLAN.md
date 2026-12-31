# CODEX — Component Architecture Plan

**Status:** **Plan Ready**  
**Rule:** Reuse `Frontend/src/components/ui/*` and `StudyPrimitives.jsx`; do not introduce a second UI library or duplicate primitives.

---

## 1. Component Classification

### A. Reuse Without Functional Modification (Style/Token Alignment Only)
- `components/ui/ErrorBoundary.jsx`
- `components/ui/ResizableContainer.jsx`
- `components/auth/GoogleSignInButton.jsx`
- `components/project/CodeEditor.jsx` (Monaco wrapper — preserve editor lifecycle & OT hooks)
- `components/common/HeatmapCalendar.jsx`
- `components/visualizers/*` (preserve algorithm engines in `components/visualizers/engine/*`)

### B. Visual Update Required (Consume Centralized Tokens)
- `components/ui/Button.jsx` — support `variant` (`primary`, `secondary`, `ghost`, `danger`), `size`, and light/dark tokens instead of hardcoded `#17E1FF`/`border-white/20`.
- `components/ui/input.jsx` — replace `bg-slate-800/60` & `orange-400` with semantic surface/border/focus tokens.
- `components/ui/select.jsx` — replace `slate-800` & `orange-400` with semantic tokens and keyboard `aria-*` support.
- `components/ui/LoadingSpinner.jsx` & `components/ui/NotFound.jsx`.
- `components/study/shared/StudyPrimitives.jsx` (`StudyCard`, `DifficultyBadge`, `StudyEmptyState`, `StudyErrorState`) — alias to centralized design tokens so Study supports both themes.
- `components/layout/Navigation.jsx` & `components/layout/Sidebar.jsx` — align spacing, active states, and mobile drawer transitions.

### C. Refactor / Consolidate (Keep Single Canonical Implementation)
- **Iconography:** CodeX mixes `lucide-react`, `@heroicons/react`, and Remixicon CDN. Standardize new/updated shared UI on `lucide-react` (already used across `Landing`, `Study`, `Arena`, `Button`), while keeping existing `@heroicons/react` usages in `Sidebar`/`MainDashboard` intact until each screen's milestone.
- **Notifications:** Keep `sonner` via `lib/notify.js` as the single toast system.
- **Cards & Badges:** Gradually unify `GlassCard` (in `Landing.jsx`) and `StudyCard` (in `StudyPrimitives.jsx`) onto a shared `Card` primitive in `components/ui/Card.jsx` without breaking existing imports.

### D. New Shared Components (Genuinely Required Only)
- `Frontend/src/lib/motion.js` — centralized Framer Motion variants, easing curves, and viewport config.
- `Frontend/src/components/ui/Card.jsx` — unified surface/card primitive with optional hover/reveal props.
- `Frontend/src/components/ui/Tabs.jsx` & `Badge.jsx` — reusable accessible tabs and status badges matching the reference design.

### E. Feature-Specific Components (Remain Feature-Owned)
- `components/arena/*`, `components/contest/*`, `components/chat/*`, `components/collab/*`, `components/project/*`, `components/admin/*`, `components/Ai/*`, `components/academy/*`.

---

## 2. Target Directory Structure

```text
Frontend/src/
├── lib/
│   ├── motion.js          # Centralized Framer Motion tokens & variants
│   ├── notify.js          # Existing Sonner wrapper
│   └── sounds.js          # Existing sound utilities
├── components/
│   ├── ui/                # Canonical shared primitives (Button, Card, Input, Select, Tabs, Badge, ...)
│   ├── layout/            # Layout, Navigation, Sidebar
│   └── <feature>/         # Feature-owned components consuming ui/* and lib/motion.js
└── index.css              # Centralized @theme + :root / .dark semantic tokens
```
