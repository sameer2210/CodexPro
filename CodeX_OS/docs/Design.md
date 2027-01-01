# CodeX Design System

**Status:** Implemented (Loopsii-inspired Light & Dark Studio Design Language — Updated 2027-01-01)  
**Authoritative Rules:** [CODEX_DESIGN_SYSTEM.md](../../Frontend/docs/CODEX_DESIGN_SYSTEM.md) · [CODEX_UI_UX_DEVELOPMENT_RULES.md](../../Frontend/docs/CODEX_UI_UX_DEVELOPMENT_RULES.md) · [CODEX_THEME_DEVELOPMENT_RULES.md](../../Frontend/docs/CODEX_THEME_DEVELOPMENT_RULES.md)

## Product feel
Clean, tactile, architectural studio aesthetic (`#EFEFEF` shell / `#FFFFFF` canvas / `#F7F7F8` tinted inner cards in Light Theme; `#222222` shell / `#2A2A2A` canvas / `#323232` cards in Dark Theme) with crisp ink, `1px` architectural grid lines on public sections, `Caveat` handwritten editorial accents, and a 5-tone pastel highlight system (`#BCE6FA` / `#DCF2FD` sky, `#FA8E66` coral, `#D4F35A` / `#C4F041` lime, `#F4BF76` amber, `#B2C5AE` sage).

## Principles
- One clear primary task per screen inside `AppShell` (`Sidebar` + `CommandSearchModal` `⌘K` + `AskAIChatWidget` `⌘J`).
- Connect code, visualization, and explanation.
- Make participant presence, connectivity (`ConnectionPill`), edit permissions, and shared state visible.
- Dual-Theme First: every component must use `--cx-*` (or `--study-*`) semantic tokens and render legibly in both Light (`:root`) and Dark (`.dark`) themes via `ThemeContext.jsx`.
- Accessibility: keyboard support, visible `:focus-visible` rings, readable contrast, semantic labels, and `<MotionConfig reducedMotion="user">` at the app root (`Frontend/src/App.jsx`).
- Responsive layouts that remain useful across `390×844` (down to `320px`), `768×1024`, `1280×800`, and `1440×900`.

## Shared Components & Motion
- **Core UI (`Frontend/src/components/ui/`):** `Button`, `Card`, `Badge`, `Modal`, `ConfirmModal`, `Tabs`, `EmptyState`, `Skeleton`, `input`, `select`, `ErrorBoundary`, `LoadingSpinner`, `NotFound`, `ResizableContainer`.
- **Communication (`Frontend/src/features/communication/components/`):** `ConnectionPill`, `MessageBubble`, `MessageComposer`, `TypingIndicator`, `CallControlBar`.
- **Motion (`Frontend/src/lib/motion.js`):** Centralized `MOTION_EASE`, `MOTION_DURATION`, `VIEWPORT_CONFIG`, `fadeUpVariant`, `staggerContainerVariant`, `cardHoverProps`, `pillButtonMotion`. Animate `transform` and `opacity` only; never animate `<video>` dimensions during WebRTC calls.
