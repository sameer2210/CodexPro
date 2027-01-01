# CodeX UI/UX Development Rules

**Status:** Mandatory for all developers & AI coding agents working in `Frontend/`  
**Design Baseline:** Loopsii-inspired CodeX Studio System (`Frontend/docs/CODEX_DESIGN_SYSTEM.md`)

---

## 1. Layout & Shell Architecture
- **Authenticated Screens:** Wrap all standard authenticated pages in `AppShell` (`Frontend/src/components/layout/AppShell.jsx`), which provides the `#EFEFEF` (`#222222` dark) borderless sidebar, floating `#FFFFFF` (`#2A2A2A` dark) `rounded-[16px]` content sheet, `CommandSearchModal` (`Search ⌘K`), and bottom-right `AskAIChatWidget` (`⌘J`).
- **Study Screens:** Use `StudyLayout` + `StudySidebar` + `StudyTopbar`.
- **IDE / Split Workspaces (`ProblemSolve`, `ContestWorkspace`, `CollabRoom`, `Project`):** Keep dedicated split-pane layouts while aligning topbars, tabs, and modals to `--cx-*` tokens.
- **No Duplicate Sidebars:** Never mount a custom sidebar or duplicate mobile drawer inside individual pages.

## 2. Reusable Component Hierarchy
Always inspect and reuse existing primitives before creating new components:
- **Core UI (`Frontend/src/components/ui/`):** `Button`, `Card`, `Badge`, `Input`, `Select`, `Modal` (frosted `backdrop-blur-[12px]`), `ConfirmModal`, `Tabs`, `EmptyState`, `Skeleton`, `LoadingSpinner`, `ErrorBoundary`, `NotFound`.
- **Communication (`Frontend/src/features/communication/components/`):** `ConnectionPill`, `MessageBubble`, `MessageComposer`, `TypingIndicator`, `CallControlBar`.
- **Auth (`Frontend/src/components/auth/`):** `AuthLayout`, `AuthPrimitives`, `HalftoneBackground`, `GoogleSignInButton`.
- **Study (`Frontend/src/components/study/shared/`):** `StudyPrimitives` (`DifficultyBadge`, `StudyCard`, `StudyEmptyState`, `StudyErrorState`).

## 3. Typography & Spacing
- **Font Family:** Use `--font-sans` (`"Saans VF", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`) for UI copy, headings, inputs, and buttons.
- **Script & Monospace:** Reserve `.font-script` (`Caveat`) for Landing/editorial eyebrows and `font-mono` (`Geist Mono`) for code, timers, and uppercase metadata badges. Never mix arbitrary fonts.
- **Inputs:** Minimum `16px` font-size on mobile composers/search inputs to prevent iOS Safari auto-zoom.

## 4. Prohibited Patterns
- **No Legacy Neon/Blue Overrides:** Do not use `#17E1FF`, `#0B0E11`, `#0B0E12`, `#E6E8E5`, `#2563EB` primary buttons, or unrequested purple/orange gradients.
- **No Fake UI / Mock Data:** Never add non-functional buttons or mock production API responses.

## 5. Animation & Accessibility
- Root `<MotionConfig reducedMotion="user">` (`Frontend/src/App.jsx`) and `Frontend/src/lib/motion.js` presets only (`transform` and `opacity`).
- **Never animate `<video>` width/height during active WebRTC calls.**
- Every interactive control must support keyboard navigation, visible `:focus-visible` states, `Escape` dismissal for modals/drawers, and WCAG AA contrast.

## 6. Responsive Verification Gate
Every UI change must have **0 horizontal overflow** (`scrollWidth <= innerWidth`) and **0 uncaught page errors** across:
- `1440×900` (Desktop)
- `1280×800` (Laptop)
- `768×1024` (Tablet)
- `390×844` (Mobile, with `100dvh` & `env(safe-area-inset-bottom)` on full-height composers/call bars)
