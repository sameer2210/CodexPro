# CodeX Phase 3 — Frontend Color & Typography Audit

**Scope:** Complete `Frontend/src/` audit for legacy `#17E1FF`, `#0B0E11`, hardcoded blue/cyan/indigo gradients, neon glows, and conflicting font declarations.

## 1. Legacy Color Findings

| File | Legacy Values Found | Status | Replacement / Exception |
|---|---|---|---|
| `Frontend/src/index.css` | Dark mode tokens (`--cx-bg-shell`, `--cx-bg-canvas`, `--cx-border-subtle`, `--cx-accent-sky-soft`) | **Aligned** | Align `.dark` surface tokens with Loopsii measured `#222222` / `#2A2A2A` / `#323232` / `#4D4D4D` / `#778C96`. |
| `Frontend/src/views/Homepage.jsx` | 7× legacy blue/cyan classes (`from-blue-*`, `text-blue-*`, `bg-blue-*`) | **Pending / Legacy** | Check usage in `Routes.jsx` (active vs legacy); replace if routed. |
| `Frontend/src/routes/Routes.jsx` | 2× loading fallback / suspense styling (`border-cyan-*` / `font-mono`) | **To Replace** | Replace with `--cx-border-strong` / `--cx-text-muted` and `--font-sans`. |
| `Frontend/src/components/ui/Modal.jsx` & `ConfirmModal.jsx` | Uses `--cx-bg-canvas` and `backdrop-blur-[12px]` | **Verified** | Matches Loopsii dialog tokens. |
| `Frontend/src/deferred/*` (`PremiumDashboard.jsx`, `AnimatedBackground.jsx`, `PaymentHistory.jsx`) | Legacy neon/blue/font declarations inside `src/deferred/` | **Exception (Deferred)** | Unused/deferred archive components not mounted in active routes. |
| Semantic status badges (`text-emerald-*`, `text-rose-*`, `text-amber-*`, `status-info`) | Success / warning / error / info semantic indicators | **Justified Exception** | Preserved for accessibility and judge/execution verdicts. |

## 2. Typography Audit

- **Global `--font-sans` (`index.css`):** `"Saans VF", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` — matches Loopsii's `Saans` primary sans-serif stack with `Plus Jakarta Sans` Google Font fallback.
- **Conflicting Declarations:** `Routes.jsx` (1× `font-mono` in loader), `Landing.jsx` (3× intentional architectural eyebrow labels), `MainDashboard.jsx` (2× intentional monospace metadata counts). Active dashboards, settings, profile, search, and Ask AI must inherit `--font-sans` consistently.
