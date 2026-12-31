# CODEX — Reference Website Analysis

**Status:** **Verified via Playwright Chrome Inspection** (2026-12-31)  
**Primary Reference:** `https://loopsii.com/`  
**Secondary Reference:** `https://tympanus.net/codrops/2026/11/28/loopsii/` (Cloudflare anti-bot gate encountered; not bypassed per policy)

---

## 1. Inspected Screenshots (Saved in Conversation Scratch)

- `loopsii_1440_hero.png` — Desktop `1440×900` Hero & Bauhaus Geometric Tile Matrix
- `loopsii_1440_25.png` — Floating Pill Navbar, Dual-Pill CTA, Caveat Eyebrow (`the copy-paste tax`)
- `loopsii_1440_50.png` — Sticky Left Category Rail + Pastel Bento Feature Cards (`#features`)
- `loopsii_1440_why-loopsii.png` — Stacked Sticky Cards (`#why-loopsii`: 50/50 white + pastel split)
- `loopsii_1440_75.png` — Curved Radial Roadmap Arc (`01`, `02`, `03` rotating cards)
- `loopsii_1440_testimonials.png` — Grid-framed Testimonial Carousel with `01 / 05` counter & arrow pills
- `loopsii_1440_pricing.png` — Monthly/Yearly Toggle + Split Lime/White Pricing Card (`One Plan. Everything included.`)
- `loopsii_1440_92.png` — Two-column FAQ Accordion + Oversized Editorial Footer Typography
- `loopsii_768_hero.png` — Tablet `768×1024`
- `loopsii_390_hero.png` — Mobile `390×844`

---

## 2. Measured Design Specification (Verified Computed Styles)

### A. Colors
- **Canvas Background:** `#F0F0F0` (`rgb(240, 240, 240)`)
- **Primary Ink:** `#000000` (`rgb(0, 0, 0)`)
- **Surface / Card:** `#FFFFFF` (`rgb(255, 255, 255)`)
- **Architectural Grid Lines:** `1px` subtle gray (`rgba(0,0,0,0.08)`–`0.12`) with `4px × 4px` `#000000` square node markers at intersections; subtle blush-tinted micro-grid (`~rgba(250,142,102,0.10)`) in hero bottom, testimonials, and roadmap.
- **5-Tone Pastel Accent System:**
  - Sky Light: `#BCE6FA` (`rgb(188, 230, 250)`)
  - Sky Muted: `#9EC3D5` (`rgb(158, 195, 213)`)
  - Coral / Terracotta: `#FA8E66` (`rgb(250, 142, 102)`)
  - Lime Vivid: `#C4F041` (`rgb(196, 240, 65)`)
  - Lime Soft: `#E0F661` (`rgb(224, 246, 97)`)
  - Warm Amber (cards/roadmap): `#F4BF76`
  - Sage Green (cards/roadmap): `#B2C5AE`

### B. Typography
- **Primary Display & Body:** `Saans VF` (`300–900` variable). *Note: Saans is a commercial typeface; CodeX will load Google Fonts `Plus Jakarta Sans` (`300–800`) as the closest geometric-grotesque fallback while declaring `Saans VF` first in the font stack.*
- **Editorial Script Accent:** `Caveat VF` (`400–700`) — used for eyebrows (`the copy-paste tax`, `The roadmap`, `FAQ`), card indices (`2/6`), and `Save 17%` / `Live` badges. Available on Google Fonts (`Caveat`).
- **Monospace / Technical Labels:** `Geist Mono` (`400–600`) — used for `10px–11px` uppercase grid labels (`EDITS`, `TIME MANAGEMENT`, `INVOICES`, `COMMUNICATION`). Available on Google Fonts (`Geist Mono`).
- **Tracking & Proportions:** Tight negative tracking on display headings (`-0.03em` to `-0.04em`), nav links `16px` (`letter-spacing: -0.48px`), category pill labels `10.5px` (`padding: 3px 7.5px`, `1px solid #000`).

### C. Components & Motion Patterns
- **Floating Pill Navbar:** Centered floating pill (`rgba(255,255,255,0.85)`, `backdrop-blur`, `1px solid rgba(0,0,0,0.1)`, `rounded-full`) with logo, 3 nav links, and dual-pill CTA (`↗` circle + black `rounded-full` button). Collapses links on mobile (`390px`) while keeping logo + CTA.
- **Hero Geometric Tile Grid:** Multi-column grid of square pastel tiles containing Bauhaus SVG primitives (circles, quarter-circles, triangles, diamonds) that morph/animate on scroll.
- **Stacked Sticky Cards (`#why-loopsii`):** 50% white left (Caveat step counter `2/6`, bold title, hairline-separated square-bullet list) + 50% pastel right (embedded interactive UI preview), `rounded-[15px]`–`rounded-[24px]`.
- **Sticky Category Bento (`#features`):** Left sticky column with bordered pill tag (`WORKING`, `CLOSURE`, `PLANNING`) + heading; right grid of `rounded-[15px]` pastel cards (`padding: 15px`–`24px`) with bold title and large bottom-left black geometric SVG mark.
- **Roadmap Arc:** Radial tick-mark arc with tilted numbered cards (`01`, `02`, `03`).
- **FAQ Accordion:** 2-column layout with hairline `1px` row dividers and `+` toggle icons.
