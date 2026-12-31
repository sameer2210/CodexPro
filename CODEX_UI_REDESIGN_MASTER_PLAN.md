# CODEX OS — UI/UX Redesign Master Plan

**Mode:** Planning & Audit Only (Zero source code edits made)  
**Git Baseline:** Branch `main` @ `1ce7182` (clean working tree)  
**Primary Reference:** `https://loopsii.com/`  
**Secondary Reference:** `https://www.awwwards.com/sites/loopsii#typography`

---

## 1. Executive Overview

This master plan defines the end-to-end architecture, design system, component strategy, animation rules, preservation guardrails, testing strategy, and 18-milestone roadmap to redesign CodeX OS's React 19 + Vite 6 frontend around the visual language and motion behavior of `loopsii.com`, while preserving 100% of CodeX OS's dual-auth boundaries, Monaco/Judge0 execution, Socket.IO collaboration, Study/DSA workflows, and Arena/Contest functionality.

---

## 2. Reference Inspection Status

- **Status:** **Blocked**
- **Cause:** Chrome DevTools MCP could not attach to Chrome (`DevToolsActivePort` not found at `C:\Users\Sam\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`).
- **Action Required:** Enable Chrome remote debugging (`chrome://inspect/#remote-debugging`) and execute Milestone 1 (`CODEX_REFERENCE_WEBSITE_ANALYSIS.md`) before starting any token or UI implementation.

---

## 3. Existing Architecture Findings (Verified)

- **Stack (`Frontend/package.json`):** React `19.0.0`, Vite `6.2.0`, React Router `7.5.0`, Tailwind CSS `4.1.13`, Framer Motion `12.23.12`, Redux Toolkit `2.11.2`, Zustand `5.0.0`, Socket.IO `4.8.1`, Monaco Editor `4.7.0`, Recharts `3.7.0`, Sonner `2.0.7`, Vitest `4.0.18`, Playwright `1.65.1`. No TypeScript.
- **Visual Fragmentation:** Three separate styling dialects currently exist:
  1. Landing/Public (`#10120F`, `#C2CABB`, `#17E1FF`).
  2. Study Workspace (`#0A0A0B`, `#141416`, `#232326`, `#2563EB` in `index.css` & `StudyPrimitives.jsx`).
  3. Legacy Form Primitives (`slate-800`, `orange-400` in `components/ui/input.jsx` & `select.jsx`).
- **Missing Accessibility Wrapper:** Framer Motion animations are not yet wrapped in `<MotionConfig reducedMotion="user">`.

---

## 4. Screen Inventory

Complete route-by-route inventory across all 15 categories is documented in [CODEX_SCREEN_INVENTORY.md](file:///c:/Users/Sam/Desktop/codexpro/CODEX_SCREEN_INVENTORY.md).

---

## 5. Screen Mapping

Reference-to-CodeX screen mapping (with IDE/Admin fallback adaptations and `[PENDING]` slots awaiting Milestone 1) is documented in [CODEX_UI_SCREEN_MAPPING.md](file:///c:/Users/Sam/Desktop/codexpro/CODEX_UI_SCREEN_MAPPING.md).

---

## 6. Design System Proposal

Centralized semantic tokens (typography, light/dark color system via `ThemeContext.jsx`, layout/spacing, component tokens, and animation tokens) are specified in [CODEX_DESIGN_SYSTEM_IMPLEMENTATION_PLAN.md](file:///c:/Users/Sam/Desktop/codexpro/CODEX_DESIGN_SYSTEM_IMPLEMENTATION_PLAN.md).

---

## 7. Component Architecture

Reuse, visual-update, consolidation, and new-shared-component boundaries (`lib/motion.js`, `ui/Card.jsx`, `ui/Tabs.jsx`, `ui/Badge.jsx`) are specified in [CODEX_COMPONENT_ARCHITECTURE_PLAN.md](file:///c:/Users/Sam/Desktop/codexpro/CODEX_COMPONENT_ARCHITECTURE_PLAN.md).

---

## 8. Animation Specification

Framer Motion v12 variants, GPU-only property rules, scroll observation (`once: true`), IDE motion restraint, and `reducedMotion="user"` behavior are specified in [CODEX_ANIMATION_IMPLEMENTATION_PLAN.md](file:///c:/Users/Sam/Desktop/codexpro/CODEX_ANIMATION_IMPLEMENTATION_PLAN.md).

---

## 9. Functionality Preservation Matrix

All dual-auth (`codex_token` vs `academy_token`), Judge0, Monaco, Socket.IO/OT, WebRTC, Study, Arena/Contest, and Admin preservation rules are specified in [CODEX_FUNCTIONALITY_PRESERVATION_PLAN.md](file:///c:/Users/Sam/Desktop/codexpro/CODEX_FUNCTIONALITY_PRESERVATION_PLAN.md).

---

## 10. Responsive & Accessibility Strategy (Phase 8)

- **Target Viewports:** `320px`, `375px`, `390px`, `430px` (mobile), `768px` (tablet), `1024px`, `1280px`, `1440px`, `1920px` (desktop).
- **Navigation:** Collapsible desktop `Sidebar` (`256px` / `80px`) and slide-over mobile drawer with backdrop, focus trap, and `Escape` close.
- **IDE & Tables:** Stacked/tabbed panes below `1024px` for Monaco + Output/Problem panes; horizontal scroll wrappers for dense Arena/Admin tables (`overflow-x-auto`).
- **Accessibility:** Semantic landmarks (`<header>`, `<nav>`, `<main>`), visible `:focus-visible` rings, WCAG AA contrast in both light and dark modes, `44×44px` minimum touch targets on mobile, and `<MotionConfig reducedMotion="user">`.

---

## 11. Testing Strategy

Automated Vitest suites, Playwright multi-viewport E2E, visual regression screenshots, and Lighthouse/CLS checks are specified in [CODEX_UI_TESTING_AND_VISUAL_REGRESSION_PLAN.md](file:///c:/Users/Sam/Desktop/codexpro/CODEX_UI_TESTING_AND_VISUAL_REGRESSION_PLAN.md).

---

## 12. Implementation Roadmap

18 independently reviewable milestones are specified in [CODEX_UI_REDESIGN_IMPLEMENTATION_ROADMAP.md](file:///c:/Users/Sam/Desktop/codexpro/CODEX_UI_REDESIGN_IMPLEMENTATION_ROADMAP.md).

---

## 13. Permanent Project Rules & Documentation Updates (Phase 11)

Upon completion of implementation, update existing `CodeX_OS/` documents (without creating duplicate docs):
- `CodeX_OS/docs/Design.md` — record the finalized centralized token system, typography, light/dark rules, shared `ui/*` primitives, and `lib/motion.js` conventions.
- `CodeX_OS/docs/TechStack.md` — record verified font loading and `MotionConfig` usage.
- `CodeX_OS/docs/CurrentState.md` — update screen/component status after each milestone.
- `CodeX_OS/README.md` & root `AGENTS.md` — add permanent rule requiring all future UI work to consume `index.css` semantic tokens, `components/ui/*`, and `lib/motion.js` instead of hardcoding hex colors or ad-hoc animations.
- `CodeX_OS/ai/Memory.md` — record handoff notes and verified test results.

---

## 14. Risks & Dependencies

1. **Chrome DevTools MCP Blocker:** Must be resolved to capture `loopsii.com` and `awwwards.com` before Milestone 4.
2. **Proprietary/Commercial Fonts:** Loopsii may use a licensed font not available on Google Fonts; if so, document the license constraint and map the closest open-source/system alternative.
3. **Dual-Auth Regression:** Redesigning `Login.jsx` / `Register.jsx` / `Sidebar.jsx` must never alter `codex_token` / `academy_token` isolation.
4. **IDE Performance:** Heavy blur/parallax effects must not degrade Monaco editor typing latency or WebRTC/Socket.IO responsiveness.

---

## 15. Open Questions Requiring Approval

1. **Chrome Remote Debugging:** Can you enable Chrome remote debugging (`chrome://inspect/#remote-debugging`) so I can complete Phase 1 (`CODEX_REFERENCE_WEBSITE_ANALYSIS.md`)?
2. **Light vs. Dark Theme Scope:** `loopsii.com` may primarily use a single theme (light or dark). Should the non-reference theme variant in `ThemeContext` be derived as a clean semantic counterpart, or should specific public screens (e.g., `/`) stay fixed to the reference theme while app workspaces support toggling?
3. **Font Licensing:** If `loopsii.com` uses a paid/proprietary typeface, do you prefer a Google Fonts closest-match alternative or do you have font files to self-host?
4. **Approval to Proceed:** Once Phase 1 is complete, do you approve starting implementation with Milestone 4 (Design Tokens) through Milestone 8 (Public & Auth Screens) first?
