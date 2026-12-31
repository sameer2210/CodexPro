# CodeX Design System

**Status:** Implemented (Loopsii-inspired Studio Design Language — 2026-12-31)

## Product feel
Clean, tactile, architectural studio aesthetic (`#F0F0F0` light canvas / `#0C0D10` dark canvas) with crisp black/white ink, 1px architectural grid lines with `4px–5px` square intersection nodes, `Caveat` handwritten editorial accents, and a 5-tone pastel highlight system (`#BCE6FA` sky, `#9EC3D5` muted sky, `#FA8E66` coral, `#C4F041` lime, `#E0F661` soft lime, `#F4BF76` amber, `#B2C5AE` sage).

## Principles
- One clear primary task per screen.
- Connect code, visualization, and explanation.
- Make participant presence, connectivity, edit permissions, and shared state visible.
- Accessibility: keyboard support, visible `:focus-visible` rings, readable contrast, semantic labels, and `<MotionConfig reducedMotion="user">` at the app root (`Frontend/src/App.jsx`).
- Responsive layouts that remain useful from `320px` to `1920px` rather than shrinking desktop UI.

## Centralized Tokens (`Frontend/src/index.css`)
All future UI work **must** consume `--cx-*` semantic tokens (and `--study-*` aliases) rather than hardcoding hex colors:
- **Typography:** `Plus Jakarta Sans` (open-source geometric grotesque fallback for `Saans VF`), `Caveat` (`.font-script`), `Geist Mono` (`font-mono`).
- **Surfaces:** `--cx-bg-canvas`, `--cx-bg-surface`, `--cx-bg-elevated`, `--cx-bg-muted`, `--cx-bg-pill`.
- **Ink & Borders:** `--cx-text-primary`, `--cx-text-secondary`, `--cx-text-muted`, `--cx-border-subtle`, `--cx-border-default`, `--cx-border-strong`.
- **Accents & Status:** `--cx-accent-sky`, `--cx-accent-coral`, `--cx-accent-lime`, `--cx-accent-amber`, `--cx-accent-sage`, `--cx-status-{success,warning,error,info}`.
- **Themes:** `:root` (light studio default) and `.dark` (dark studio) toggled via `ThemeContext.jsx` (`codex_theme`).

## Shared Components & Motion
- **Primitives (`Frontend/src/components/ui/`):** `Button` (`primary`, `dual`, `outline`, `ghost`), `Card` (`surface` + pastel tones), `Badge`, `Input`, `Select`, `ErrorBoundary`, `LoadingSpinner`, `NotFound`, `ResizableContainer`.
- **Motion (`Frontend/src/lib/motion.js`):** Centralized `MOTION_EASE`, `MOTION_DURATION`, `VIEWPORT_CONFIG`, `fadeUpVariant`, `staggerContainerVariant`, `cardHoverProps`, `pillButtonMotion`. Animate `transform` and `opacity` only; keep IDE/editor workspaces free of distracting continuous motion.
