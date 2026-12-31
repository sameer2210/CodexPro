# CODEX — Animation Implementation Plan

**Status:** **Plan Ready (Reference Motion Curves Pending Live Inspection)**  
**Library:** `framer-motion` `^12.23.12` (already installed; no new animation packages needed).

---

## 1. Core Principles

1. **Accessibility First:** Wrap the application root in `<MotionConfig reducedMotion="user">` in `App.jsx` so all Framer Motion animations automatically respect OS `prefers-reduced-motion`.
2. **GPU-Only Properties:** Animate `transform` (`x`, `y`, `scale`, `rotate`) and `opacity` only. Never animate `width`, `height`, `top`, `left`, or `margin` in scroll/hover loops to prevent layout shifts (CLS = 0).
3. **Scroll Observation:** Use `viewport={{ once: true, amount: 0.2 }}` for entrance reveals so elements do not re-trigger jitterily on scroll-back.
4. **Restrained IDE Motion:** Coding workspaces (`/project/:id`, `/study/dsa/:problemId`, `/contest/:contestId`) must avoid continuous background animations or heavy parallax that compete with Monaco editor typing.

---

## 2. Animation Specification Matrix

*(Durations and easing curves marked `[PENDING]` will be locked to exact observed Loopsii values after Phase 1 unblocks.)*

| Animation | Trigger | Initial State | Final State | Duration | Easing | Reduced Motion |
|---|---|---|---|---|---|---|
| **Preloader / Initial Mount** | App / Landing load | `[PENDING: Loopsii preloader]` | Content visible, `opacity: 1` | `[PENDING]` | `[PENDING]` | Instant mount (`opacity: 1`) |
| **Hero Text / Stagger Reveal** | Landing mount | `opacity: 0, y: 20` | `opacity: 1, y: 0` | `[PENDING]` (currently `0.8s–1.5s`) | `[PENDING]` (currently `[0.22, 1, 0.36, 1]`) | `opacity: 0 → 1` (`0.15s`, no `y` shift) |
| **Scroll Section Reveal** | `whileInView` (`once: true`) | `opacity: 0, y: 24` | `opacity: 1, y: 0` | `[PENDING]` | `[PENDING]` | `opacity` only |
| **Sticky / Parallax Layers** | `useScroll` + `useTransform` | Scroll `0` | Scroll `range` | Continuous (scroll-linked) | Linear transform | Disabled (`y: 0`) |
| **Card Hover** | Pointer hover / focus | `y: 0, scale: 1` | `[PENDING: Loopsii hover lift/border]` | `[PENDING]` (`~0.25s–0.4s`) | `[PENDING]` | Border/color change only, no lift |
| **Button Micro-interaction** | Hover / Tap | `scale: 1` | Hover `1.02–1.05`, Tap `0.97` | `0.2s` | `[PENDING]` | Color/opacity feedback only |
| **Nav / Tab Indicator** | Active route / tab change | Previous tab | `layoutId` spring/ease | `0.25s–0.35s` | `[PENDING]` | Instant switch |
| **Drawer / Modal** | Open / Close (`AnimatePresence`) | `opacity: 0, scale: 0.98` (or slide `x`) | `opacity: 1, scale: 1` | `0.2s–0.3s` | `[PENDING]` | Fade only |
| **Loading Indicator** | Suspense / Async fetch | `rotate: 0` / skeleton pulse | Continuous | `1s` linear | `linear` | Static or subtle opacity |

---

## 3. Centralized Implementation (`Frontend/src/lib/motion.js`)

Define:
- `MOTION_EASE`: named cubic-bezier curves from Loopsii.
- `MOTION_DURATION`: `fast`, `normal`, `slow`, `hero`.
- Reusable variants: `fadeUpVariant`, `staggerContainerVariant`, `cardHoverProps`, `drawerVariant`, `VIEWPORT_CONFIG = { once: true, amount: 0.15 }`.
- Clean up scroll listeners via Framer Motion's `useScroll` (never raw unthrottled `window.addEventListener("scroll")` without cleanup).
