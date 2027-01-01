# CodeX OS — Design System & Global UI Rules

**Status:** Canonical & Mandatory (Updated for Phases 2–4 & Light/Dark Studio Tokens — 2027-01-01)  
**Single Source of Truth:** Loopsii-inspired CodeX Studio System (`Landing`, `Login`, `Register`, `AppShell`, `Chat`, `Meeting`)
**Companion Rules:** [CODEX_UI_UX_DEVELOPMENT_RULES.md](./CODEX_UI_UX_DEVELOPMENT_RULES.md) · [CODEX_THEME_DEVELOPMENT_RULES.md](./CODEX_THEME_DEVELOPMENT_RULES.md)

---

## 1. Design Philosophy
CodeX uses a crisp, tactile, architectural studio aesthetic inspired by Loopsii:
- **Light Studio Canvas (`#EFEFEF` shell, `#FFFFFF` canvas, `#F7F7F8` tinted cards)** with `#000000` ink, `#E2E2E2` active navigation pills, `#DCF2FD` soft sky accents, and `#D4F35A` lime CTAs.
- **Coherent Dark Studio Theme (`#222222` shell, `#2A2A2A` canvas, `#323232` cards, `#4D4D4D` hairline borders)** toggled via `ThemeContext.jsx` (`codex_theme` in `localStorage`, `.dark` on `<html>`).
- **Editorial Contrast:** Tightly tracked geometric grotesque display typography (`Plus Jakarta Sans` / `Saans VF`) paired with `Caveat` handwritten script eyebrows on public sections and `Geist Mono` technical labels.
- **No generic AI-SaaS styling:** Never introduce `#17E1FF`, `#0B0E11`, `#2563EB` blue primary buttons, arbitrary purple/blue gradients, or unstyled Tailwind dark-only utilities.

---

## 2. Source-of-Truth Screens
Every new screen, modal, or component must align visually with:
- **Landing & Public Chrome:** `Frontend/src/views/Landing.jsx`, `Frontend/src/components/layout/Layout.jsx`, `Frontend/src/components/layout/Navigation.jsx`
- **Authentication:** `Frontend/src/views/Auth/Login.jsx`, `Frontend/src/views/Auth/Register.jsx`, `Frontend/src/components/auth/AuthLayout.jsx`, `Frontend/src/components/auth/AuthPrimitives.jsx`, `Frontend/src/components/auth/HalftoneBackground.jsx`
- **Authenticated App Shell & Global Overlays:** `Frontend/src/components/layout/AppShell.jsx`, `Sidebar.jsx`, `CommandSearchModal.jsx`, `Frontend/src/components/Ai/AskAIChatWidget.jsx`, `Frontend/src/components/ui/Modal.jsx`

---

## 3. Color Tokens (`Frontend/src/index.css`)
Always use `--cx-*` CSS variables (or `--study-*` aliases inside Study workspace). Never hardcode hex/RGB values in components.

| Token | Light (`:root`) | Dark (`.dark`) | Intended Usage |
|---|---|---|---|
| `--cx-bg-shell` | `#EFEFEF` | `#222222` | Borderless sidebar & outer app frame |
| `--cx-bg-canvas` | `#FFFFFF` | `#2A2A2A` | Primary floating canvas sheet |
| `--cx-bg-canvas-muted` | `#F7F7F8` | `#323232` | Subtle tinted cards inside canvas |
| `--cx-bg-surface` | `#FFFFFF` | `#323232` | Primary cards, inputs, panels |
| `--cx-bg-elevated` | `#FAFAFA` | `#2A2A2A` | Nested items, sidebars, drawers |
| `--cx-bg-muted` | `#EFEFEF` | `#323232` | Segmented controls, subtle wells |
| `--cx-bg-nav-active` | `#E2E2E2` | `#3A3A3D` | Active navigation & filter pills |
| `--cx-bg-nav-hover` | `rgba(0,0,0,0.05)` | `rgba(255,255,255,0.08)` | Hover state for navigation items |
| `--cx-bg-pill` | `rgba(255,255,255,0.86)` | `rgba(42,42,42,0.88)` | Floating pill navigation |
| `--cx-text-primary` / `--cx-ink-primary` | `#000000` / `#0E0E10` | `#FFFFFF` / `#F4F4F5` | Headings, primary copy, active tab pills |
| `--cx-text-secondary` | `#3F3F46` | `#D6D6D6` | Subtitles, descriptions |
| `--cx-text-muted` | `#71717A` | `#9CA3AF` | Captions, legal/meta text |
| `--cx-text-inverse` | `#FFFFFF` | `#000000` | Text on `--cx-cta-bg` / `--cx-ink-primary` |
| `--cx-border-subtle` | `rgba(0,0,0,0.08)` | `#4D4D4D` | Card borders, dividers |
| `--cx-border-default` | `rgba(0,0,0,0.14)` | `rgba(255,255,255,0.18)` | Inputs, interactive outlines |
| `--cx-border-strong` | `#000000` | `rgba(255,255,255,0.42)` | Focus borders, pill badges |
| `--cx-cta-bg` / `--cx-cta-text` | `#000000` / `#FFFFFF` | `#F4F4F5` / `#000000` | Primary pill CTAs, active tabs |
| `--cx-accent-sky` / `--cx-accent-sky-soft` | `#BCE6FA` / `#DCF2FD` | `#778C96` / `rgba(119,140,150,0.28)` | Pastel feature/card accents |
| `--cx-accent-coral` | `#FA8E66` | `#FA8E66` | Pastel highlight / warning accent |
| `--cx-accent-lime` / `--cx-accent-lime-soft` | `#D4F35A` / `#E0F661` | `#C4F041` / `#E0F661` | Primary lime CTAs & self chat bubbles (always dark `#0E0E10` ink) |
| `--cx-accent-amber` / `--cx-accent-sage` | `#F4BF76` / `#B2C5AE` | `#F4BF76` / `#B2C5AE` | Workflow & feature card accents |
| `--cx-status-{success,warning,error,info}` | `#16A34A` / `#D97706` / `#DC2626` / `#0284C7` | `#22C55E` / `#F59E0B` / `#EF4444` / `#38BDF8` | Semantic feedback states |
| `--cx-auth-{periwinkle,dot,sage,peach,cream}` | `#B2CCF6`, `#9CBBF0`, `#8AA88E`, `#F5B59C`, `#EEF2F0` | Same | Halftone auth background |

---

## 4. Font Families & Typography Scale (`Frontend/index.html` & `index.css`)
- **Primary (`font-sans`):** `"Saans VF", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`
- **Editorial Script (`.font-script`):** `"Caveat", cursive` — reserved for section eyebrows (`the fragmented stack`, `FAQ`) and card index counters (`1/3`).
- **Monospace (`font-mono`):** `"Geist Mono", ui-monospace, ...` — reserved for uppercase `10px–11px` technical labels, OTP codes, timers, and code blocks.
- **Scale:**
  - Hero Display: `text-4xl sm:text-6xl lg:text-[76px]`, `font-medium`, `tracking-[-0.04em]`, `leading-[0.98]`
  - Section Heading: `text-3xl sm:text-5xl`, `font-medium`, `tracking-[-0.04em]`
  - Card Heading: `text-lg`–`text-2xl`, `font-medium`, `tracking-[-0.02em]`
  - Body: `text-sm`–`text-base` (`14px–16px`), `leading-relaxed`
  - Labels: `text-xs` (`12px`, `font-medium`) or `text-[10px]` `font-mono uppercase tracking-[0.12em]`

---

## 5. Spacing & Layout Rules
- **Containers:** `--cx-container-max` (`1280px`) for landing/grids, `--cx-container-narrow` (`1120px`) for editorial/FAQ, `--cx-auth-card-max` (`440px`) for auth cards.
- **Page Gutters:** `px-4 sm:px-8` on mobile/desktop sections; `p-6 sm:p-8` inside auth/feature cards.
- **Breakpoints:** Mobile `<640px` (`320px–430px`), Tablet `640px–1023px` (`768px`), Desktop `>=1024px` (`1024px`, `1280px`, `1440px`, `1920px`).

---

## 6. Border Radius & Shadows
- **Radii:** `--cx-radius-sm` (`8px`), `--cx-radius-md` (`15px` feature cards), `--cx-radius-lg` (`24px` showcase/auth cards), `--cx-radius-pill` (`9999px` buttons, navbars, badges, mode tabs).
- **Elevation:** Restrained shadows (`--cx-shadow-card`, `--cx-shadow-float`) paired with `1px` `--cx-border-subtle` / `--cx-border-default` borders.

---

## 7. Reusable Component Inventory
Always inspect and reuse before creating new components:
- `Frontend/src/components/ui/`: `Button.jsx` (`primary`, `lime`, `dual`, `outline`, `secondary`, `ghost`), `Card.jsx`, `Badge.jsx`, `Modal.jsx`, `ConfirmModal.jsx`, `Tabs.jsx`, `EmptyState.jsx`, `Skeleton.jsx`, `input.jsx`, `select.jsx`, `ErrorBoundary.jsx`, `LoadingSpinner.jsx`, `NotFound.jsx`, `ResizableContainer.jsx`.
- `Frontend/src/features/communication/components/`: `ConnectionPill.jsx`, `MessageBubble.jsx`, `MessageComposer.jsx`, `TypingIndicator.jsx`, `CallControlBar.jsx`.
- `Frontend/src/components/auth/`: `AuthLayout.jsx`, `AuthPrimitives.jsx` (`AuthCard`, `AuthHeader`, `AuthDivider`, `AuthInput`, `PasswordInput`, `AuthSubmitButton`, `AuthFooter`), `HalftoneBackground.jsx`, `GoogleSignInButton.jsx`.
- `Frontend/src/components/layout/`: `AppShell.jsx`, `Layout.jsx`, `Navigation.jsx`, `Sidebar.jsx`, `CommandSearchModal.jsx`.
- `Frontend/src/components/Ai/`: `AskAIChatWidget.jsx`, `DoubtAi.jsx`.
- `Frontend/src/components/study/shared/StudyPrimitives.jsx`: `DifficultyBadge`, `StudyCard`, `StudyEmptyState`, `StudyErrorState`.

---

## 8. Button & Form Conventions
- **Buttons:** Pill-shaped (`rounded-full`), `h-9` (`sm`), `h-10` (`md`), `h-12` (`lg`), `h-11` (`AuthSubmitButton`). Use `variant="dual"` for primary marketing CTAs and `variant="primary"` / `variant="outline"` for application actions.
- **Forms:** `12px` rounded inputs (`rounded-[12px]`), `1px` `--cx-border-default`, clear `<label htmlFor>`, inline validation errors, accessible password toggle (`aria-label`), and `disabled={isLoading}` states.

---

## 9. Animation Conventions (`Frontend/src/lib/motion.js`)
- Root `<MotionConfig reducedMotion="user">` is enforced in `Frontend/src/App.jsx`.
- Use `MOTION_EASE`, `MOTION_DURATION`, `VIEWPORT_CONFIG` (`once: true, amount: 0.15`), `fadeUpVariant`, `staggerContainerVariant`, `cardHoverProps`, `pillButtonMotion`.
- Animate `transform` and `opacity` only. Keep IDE/Monaco/Contest workspaces free of distracting decorative motion.

---

## 10. Responsive & Accessibility Rules
- Zero horizontal overflow down to `320px`. Stack split-pane layouts below `1024px` and collapse sidebars into accessible mobile drawers.
- Use semantic HTML (`<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`), `role="tablist"`/`role="tab"`, `aria-expanded`, visible focus rings, and WCAG AA contrast. Never convey status by color alone.

---

## 11. Examples: Correct vs. Incorrect

**Correct:**
```jsx
<Card tone="sky" interactive>
  <Badge tone="outline">DSA</Badge>
  <h3 className="text-lg font-medium tracking-[-0.02em]">Graph Traversal</h3>
  <Button variant="primary" size="sm">Open</Button>
</Card>
```

**Incorrect (Prohibited):**
```jsx
<div className="rounded-xl bg-gradient-to-r from-purple-600 to-blue-500 shadow-2xl border border-slate-700">
  <button className="bg-orange-400 px-3 py-2 rounded">Open</button>
</div>
```

---

## 12. Extending the Design System
1. Verify no existing `--cx-*` token or `components/ui/*` primitive already covers the need.
2. Add new semantic tokens to **both** `:root` and `.dark` in `Frontend/src/index.css`.
3. Document the new token or shared variant in `Frontend/docs/CODEX_DESIGN_SYSTEM.md`.
4. Run `npm run lint`, `npm run build`, and relevant Vitest + responsive checks.
