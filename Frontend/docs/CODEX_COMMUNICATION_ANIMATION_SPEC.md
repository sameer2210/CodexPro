> **Superseded:** This document has been consolidated into the authoritative Phase 4.1 master plan: [CODEX_COMMUNICATION_MASTER_IMPLEMENTATION_PLAN.md](./CODEX_COMMUNICATION_MASTER_IMPLEMENTATION_PLAN.md).

# CodeX Communication Animation Specification (Phase 4)

**Motion Infrastructure:** Framer Motion 12 (`<MotionConfig reducedMotion="user">` already configured in `App.jsx`) + `--cx-ease-primary: cubic-bezier(0.22, 1, 0.36, 1)`.

---

## 1. Animation Inventory & Timing Tokens

| Interaction | Trigger | Initial -> Final State | Duration & Easing | Reduced Motion Fallback |
|---|---|---|---|---|
| **Route / View Entrance** | Mount `/chat`, `/meeting/:id` | `opacity: 0, y: 6` -> `opacity: 1, y: 0` | `200ms`, `[0.22, 1, 0.36, 1]` | `opacity: 0 -> 1` (`120ms`, no `y`) |
| **Conversation Switch** | Select conversation in `/chat` | List panel slides out on `<768px`; message list fades in `opacity: 0.7 -> 1` | `150ms`, `easeOut` | Instant swap |
| **Message Entry** | New message sent/received | `opacity: 0, y: 6, scale: 0.98` -> `opacity: 1, y: 0, scale: 1` (only for newly appended messages, not initial history load) | `160ms`, `[0.22, 1, 0.36, 1]` | `opacity: 0 -> 1` (`0ms` transform) |
| **Typing Indicator** | `chat:typing` / `socket/typingStart` | 3 dots staggered `y: [0, -3, 0]` (`opacity: 0.4 -> 1`) | `900ms` infinite loop | Static `"typing…"` text, no bounce |
| **Group Info / Chat Drawer** | Toggle Info or Meeting Chat drawer | Desktop width/slide `x: 24, opacity: 0` -> `x: 0, opacity: 1` | `200ms`, `[0.22, 1, 0.36, 1]` | Instant visibility |
| **Participant Tile Join/Leave** | WebRTC peer stream added/removed | `opacity: 0, scale: 0.96` -> `opacity: 1, scale: 1` (GPU-only `transform`/`opacity`; never animate `<video>` width/height continuously) | `200ms`, `easeOut` | Instant mount/unmount |
| **Call Control Buttons** | Hover / Press Mic, Cam, End | `scale: 0.96` on active tap; color transition `150ms` | `150ms`, `easeOut` | Color change only |
| **Modals (`NewChatModal`, Invite)** | Open / Close | `Modal.jsx` backdrop `opacity: 0 -> 1` + panel `scale: 0.97, y: 8` -> `1, 0` | `180ms`, `[0.22, 1, 0.36, 1]` | `opacity` only |

---

## 2. Performance Guardrails
- **Never animate `<video>` dimensions or `box-shadow` during active WebRTC calls** — animate only `opacity` and `transform` on wrapper containers to prevent dropped video frames.
- **Keep `<MotionConfig reducedMotion="user">` at the app root** (`App.jsx`) and gate infinite typing dot loops behind `useReducedMotion()`.
