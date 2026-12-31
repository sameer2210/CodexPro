# Frontend Agent Instructions — CodeX OS

All developers and AI agents working inside `Frontend/` **must** follow these rules:

1. **Read First:** Read `Frontend/docs/CODEX_DESIGN_SYSTEM.md` before creating or modifying any UI screen, layout, modal, form, or component.
2. **Reuse Existing Primitives:** Inspect `Frontend/src/components/ui/`, `Frontend/src/components/auth/AuthPrimitives.jsx`, `Frontend/src/components/study/shared/StudyPrimitives.jsx`, and `Frontend/src/lib/motion.js` before creating new components. Do not duplicate existing primitives.
3. **Use Centralized Tokens:** Consume `--cx-*` (and `--study-*` in Study) CSS variables from `Frontend/src/index.css`. Do not introduce arbitrary hex/RGB colors, generic blue/purple gradients, or competing styling systems.
4. **Typography & Theme:** Use `Plus Jakarta Sans` (`font-sans`), `Caveat` (`.font-script`), and `Geist Mono` (`font-mono`). Support both light (`:root`) and dark (`.dark`) themes via `ThemeContext.jsx`.
5. **Motion:** Use `Frontend/src/lib/motion.js` presets, animate `transform`/`opacity` only, respect `<MotionConfig reducedMotion="user">`, and avoid decorative motion in Monaco/IDE workspaces.
6. **Preserve Functionality:** Never alter dual-auth token isolation (`codex_token` vs `academy_token`), API contracts, Judge0 execution, Socket.IO/OT/WebRTC, Study, or Arena logic for visual work.
7. **Verify:** Run `npm run lint`, `npm run build`, relevant Vitest tests, and check responsive behavior (`320px`, `390px`, `768px`, `1024px`, `1440px`).
