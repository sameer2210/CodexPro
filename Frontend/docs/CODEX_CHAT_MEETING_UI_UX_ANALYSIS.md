> **Superseded:** This document has been consolidated into the authoritative Phase 4.1 master plan: [CODEX_COMMUNICATION_MASTER_IMPLEMENTATION_PLAN.md](./CODEX_COMMUNICATION_MASTER_IMPLEMENTATION_PLAN.md).

# CodeX Chat & Meeting UI/UX Redesign Analysis (Phase 4)

**Design System Baseline:** CodeX Loopsii-inspired `--cx-*` tokens (`#EFEFEF` shell, `#FFFFFF` canvas, `#E2E2E2` active nav, `#DCF2FD` soft sky, `#D4F35A` lime CTA, `#222222`/`#2A2A2A`/`#323232` dark equivalents, `Saans` / `Plus Jakarta Sans` typography).

---

## 1. `/chat` UI/UX Redesign Analysis

### Current Visual Gaps
- `ChatPage.jsx` uses the Loopsii `--cx-bg-shell` + floating `--cx-bg-canvas` frame, **but** `ChatLayout.jsx` hardcodes `bg-[#0A0A0B] text-[#F4F4F5]`, creating a stark dark-box mismatch inside the light studio canvas.
- `ConversationListPanel.jsx`, `ActiveConversationPanel.jsx`, `GroupInfoDrawer.jsx`, and `NewChatModal.jsx` use `#141416`, `#232326`, and `#2563EB` blue accents instead of `--cx-*` tokens and `Modal.jsx`.

### Target Chat Interface
- **Left Pane (`ConversationListPanel`, `300px–320px` desktop):**
  - Surface: `--cx-bg-elevated` with `1px solid var(--cx-border-subtle)` right divider.
  - Header: `Messages` (`18px` semibold), `+ New Chat` pill (`--cx-accent-lime`), and `Search` input (`34px`–`36px`, `rounded-[8px]`).
  - Segmented filter pills (`All`, `Unread`, `Groups`): active pill uses `bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]`.
  - Conversation rows: `rounded-[10px]`, active row `bg-[var(--cx-bg-nav-active)]`, unread badge in `--cx-accent-lime` (`#0E0E10` text), subtle online dot (`--cx-status-success`).
- **Main Pane (`ActiveConversationPanel`):**
  - Header (`56px`): Back button on mobile, avatar + title + connection status pill (`Synced` / `Reconnecting`), `Info` drawer toggle.
  - Message Stream: Date dividers (`Today`, `Yesterday`), grouped bubbles (`--cx-accent-lime` for self, `--cx-bg-elevated` with hairline border for peer), delivery/read ticks, inline failed-message `Retry` button.
  - Typing indicator: Subtle 3-dot pulse above composer.
  - Composer: Clean `rounded-[14px]` `--cx-bg-canvas` box with `border-[var(--cx-border-default)]`, multiline textarea, and dark/lime `Send` button (`rounded-[10px]`).
- **Modals & Drawers:** `NewChatModal` migrated onto `Modal.jsx` (frosted `backdrop-blur-[12px]`); `GroupInfoDrawer` styled with `--cx-bg-canvas` + hairline border.

---

## 2. `/meeting/:projectId` UI/UX Redesign Analysis

### Current Visual Gaps
- `Meeting.jsx` renders a generic header + `ChatSection` + `ActiveMember` side-by-side, while active calls (`CallingPage.jsx`) pop over as an unrelated dark overlay.
- Video/audio call controls are disconnected from the meeting header and lack a unified stage-first layout when a call is active.

### Target Meeting Experience
- **Shell Integration:** Wrap `Meeting.jsx` in `AppShell` (or clean full-height `--cx-bg-shell` + floating `--cx-bg-canvas` workspace) with project selector/breadcrumb, connection status pill, and contextual **Start Audio / Video Call** actions in the topbar.
- **Stage-First Layout (When Call Active vs Idle):**
  - **Idle / Pre-call:** Clean 2-column workspace: Project Meeting Chat (left, using shared `MessageBubble` + `MessageComposer` primitives) + Team Presence rail (`320px` right, showing online members with 1-click Audio/Video call buttons).
  - **Active Call (`CallingPage.jsx` integrated):** Prioritizes the **Video Stage** (dark studio `#18181B` stage surface for video contrast, rounded `16px` tiles, PiP local preview in bottom-right, floating bottom pill control bar with Mic, Camera, Screen Share where supported, and red Leave/End pill), with collapsible side-drawer for Meeting Chat & Participants.
- **Permission & Device Errors:** Clear inline banner with browser permission recovery guidance and retry action (preserving `MediaManager` error messages).
