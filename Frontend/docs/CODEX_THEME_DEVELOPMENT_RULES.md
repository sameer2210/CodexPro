# CodeX Theme Development Rules (Light & Dark)

**Status:** Mandatory for all developers & AI coding agents  
**Theme Owner:** `Frontend/src/context/ThemeContext.jsx` (`codex_theme` in `localStorage`, `.dark` class on `document.documentElement`)  
**Token Source:** `Frontend/src/index.css` (`:root` for Light Theme, `.dark` for Dark Theme)

---

## 1. Golden Rule: Semantic Tokens Only
Every component **must** use CSS custom properties (`--cx-*` or `--study-*` aliases) rather than hardcoded hex colors or fixed dark/light Tailwind utilities (`bg-gray-900`, `bg-slate-800`, `text-white` on page surfaces).

### Core Token Pairing (`:root` Light vs `.dark` Dark)
| Semantic Role | Token | Light (`:root`) | Dark (`.dark`) |
|---|---|---|---|
| Shell Frame | `--cx-bg-shell` | `#EFEFEF` | `#222222` |
| Main Canvas | `--cx-bg-canvas` | `#FFFFFF` | `#2A2A2A` |
| Tinted Inner Card | `--cx-bg-canvas-muted` | `#F7F7F8` | `#323232` |
| Elevated Surface | `--cx-bg-elevated` | `#FAFAFA` | `#2A2A2A` |
| Active Nav Pill | `--cx-bg-nav-active` | `#E2E2E2` | `#3A3A3D` |
| Primary Ink | `--cx-text-primary` / `--cx-ink-primary` | `#000000` / `#0E0E10` | `#FFFFFF` / `#F4F4F5` |
| Secondary / Muted Ink | `--cx-text-secondary` / `--cx-text-muted` | `#3F3F46` / `#71717A` | `#D6D6D6` / `#9CA3AF` |
| Borders | `--cx-border-subtle` / `--cx-border-default` | `rgba(0,0,0,0.08)` / `0.14` | `#4D4D4D` / `rgba(255,255,255,0.18)` |
| Primary / Lime CTA | `--cx-cta-bg` / `--cx-accent-lime` | `#000000` / `#D4F35A` | `#F4F4F5` / `#C4F041` |
| Soft Sky Accent | `--cx-accent-sky-soft` | `#DCF2FD` | `rgba(119,140,150,0.28)` |

---

## 2. Mandatory Dual-Theme Rules
1. **Never use `text-white` outside dark-inked semantic containers** (e.g. `bg-red-600`, `bg-[#18181B]` video stage, or `text-[var(--cx-cta-text)]` on `bg-[var(--cx-cta-bg)]`).
2. **Dark Video Stage Exception:** Active WebRTC video stages (`CallingPage.jsx`, `CollabRoom.jsx`) and Monaco IDE panes may use `#18181B` / `#0E0E10` for video/syntax contrast, but surrounding headers, drawers, and modals must still consume `--cx-*` tokens.
3. **Lime CTA Text Rule:** Always pair `bg-[var(--cx-accent-lime)]` with dark ink (`text-[#0E0E10]`), never white text, in both Light and Dark themes.
4. **No Duplicate Theme Providers:** Use `useTheme()` from `Frontend/src/context/ThemeContext.jsx` (returns safe `{ isDarkMode: false, toggleTheme: () => {} }` fallback when rendered outside `ThemeProvider` in isolated unit tests).
5. **No `!important` Overrides:** Fix specificity or hardcoded utilities at the component level instead of using `!important`.

## 3. Dual-Theme Testing Requirement
Before completing any UI task, verify:
1. Dark → Light → Dark → Light toggling updates all visible surfaces immediately.
2. `codex_theme` persists across page reloads.
3. Screenshots or DOM checks pass in both `light` and `dark` at `1440×900` and `390×844`.
