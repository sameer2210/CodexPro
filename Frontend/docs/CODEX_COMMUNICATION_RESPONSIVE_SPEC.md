> **Superseded:** This document has been consolidated into the authoritative Phase 4.1 master plan: [CODEX_COMMUNICATION_MASTER_IMPLEMENTATION_PLAN.md](./CODEX_COMMUNICATION_MASTER_IMPLEMENTATION_PLAN.md).

# CodeX Communication Responsive Specification (Phase 4)

**Breakpoints Verified:** `1440×900` (Desktop), `1280×800` (Laptop), `768×1024` (Tablet), `390×844` (Mobile)

---

## 1. `/chat` Responsive Behavior

| Viewport | Sidebar (`AppShell`) | Conversation List | Active Conversation & Info Drawer | Composer & Keyboard |
|---|---|---|---|---|
| **1440×900 & 1280×800** | Fixed `80px` collapsed (hover expands `256px`) | `300px`–`320px` left column, always visible | Flex-1 main pane; `GroupInfoDrawer` (`320px`) pushes or overlays cleanly inside canvas | `16px` input font-size, sticky bottom, `Enter` sends |
| **768×1024 (Tablet)** | Mobile drawer trigger (`Menu` button) | `260px`–`280px` left column when wide, or single-pane toggle `<768px` | `GroupInfoDrawer` renders as overlay sheet inside canvas | Safe-area bottom padding |
| **390×844 (Mobile)** | Off-canvas mobile drawer | **List-first view:** Full width when `selectedId === null` | **Detail view:** Full width when `selectedId !== null`, with `←` Back button in header | `100dvh` container prevents virtual-keyboard clipping; `pb-[env(safe-area-inset-bottom)]` |

---

## 2. `/meeting/:projectId` Responsive Behavior

| Viewport | Video Stage & Grid (Active Call) | Meeting Chat & Presence | Call Controls |
|---|---|---|---|
| **1440×900 & 1280×800** | 2-column grid (`1fr` stage + `320px` Chat/Presence panel); local PiP `180×120px` bottom-right | Side-by-side right rail (`Team Presence` / `Project Chat` tabs) | Centered bottom floating pill bar (`Mic`, `Camera`, `Chat`, `Leave`) |
| **768×1024 (Tablet)** | Full-width stage; Chat/Presence toggles as slide-over drawer | Slide-over drawer (`max-w-[340px]`) | Centered bottom pill bar with `44×44px` touch targets |
| **390×844 (Mobile)** | Portrait: stacked stage (`16:9` remote + `96×128px` local PiP); Landscape: side-by-side tiles | Full-height bottom sheet / tab toggle (`Chat` vs `Participants`) | Sticky bottom bar with `pb-[calc(12px+env(safe-area-inset-bottom))]`, zero clipped controls |

---

## 3. Overflow & Safe-Area Rules
- Use `h-[100dvh]` instead of `h-screen` on mobile full-viewport communication views so mobile browser toolbars and soft keyboards do not push composers off-screen.
- Keep `min-w-0` and `truncate` on all peer names, project titles, and message rows to guarantee `scrollWidth <= innerWidth` across all 4 viewports.
