# Frontend Agent Instructions — CodeX OS

All developers and AI agents working inside `Frontend/` **must** follow these rules:

1. **Read First:** Read `Frontend/docs/CODEX_DESIGN_SYSTEM.md`, `Frontend/docs/CODEX_UI_UX_DEVELOPMENT_RULES.md`, and `Frontend/docs/CODEX_THEME_DEVELOPMENT_RULES.md` before creating or modifying any UI screen, layout, modal, form, or component.
2. **Reuse Existing Primitives:** Inspect `Frontend/src/components/ui/`, `Frontend/src/features/communication/components/`, `Frontend/src/components/layout/AppShell.jsx`, `Frontend/src/components/auth/AuthPrimitives.jsx`, `Frontend/src/components/study/shared/StudyPrimitives.jsx`, and `Frontend/src/lib/motion.js` before creating new components. Do not duplicate existing primitives.
3. **Use Centralized Tokens (Dual-Theme):** Consume `--cx-*` (and `--study-*` in Study) CSS variables from `Frontend/src/index.css`. Never introduce `#17E1FF`, `#0B0E11`, `#2563EB` blue primary buttons, dark-only hardcoded surfaces (`bg-gray-900`, `bg-[#141416]`), or unguarded `text-white`. Every component must support both Light (`:root`) and Dark (`.dark`) themes via `ThemeContext.jsx`.
4. **Typography & Theme:** Use `Plus Jakarta Sans` (`font-sans`), `Caveat` (`.font-script` on editorial sections), and `Geist Mono` (`font-mono` for code/timers/badges).
5. **Motion:** Use `Frontend/src/lib/motion.js` presets, animate `transform`/`opacity` only (never animate `<video>` dimensions), and respect `<MotionConfig reducedMotion="user">`.
6. **Preserve Functionality:** Never alter dual-auth token isolation (`codex_token` vs `academy_token`), API contracts, Judge0 execution, Socket.IO/OT/WebRTC, `/ai/chat` SSE, Study, or Arena logic for visual work.
7. **Verify:** Run `npm run lint`, `npm run build`, `npm run test:run`, and verify Light & Dark responsive behavior (`1440px`, `1280px`, `768px`, `390px`).
