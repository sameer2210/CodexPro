# Loopsii Authenticated App — UI/UX Reference Specification

**Source:** Direct authenticated browser inspection of `https://codex-pro.loopsii.com/` (`app.loopsii.com`) on 2026-12-31.  
**Reference Screenshots:** `Frontend/docs/loopsii-reference/*.png` + `loopsii_auth_inspection.json`.

---

## 1. Shell & Navigation Architecture (Measured)

- **Outer Frame:** Warm light neutral `#EFEFEF` (`rgb(239, 239, 239)`) housing the sidebar and a floating white rounded content sheet (`#FFFFFF`, `rounded-[16px]`).
- **Sidebar (`<aside>`):**
  - Expanded width: **`210px`**; Collapsed width: **`48px`** (`0px` right border).
  - Top row: Loopsii wordmark/mark on left + `Collapse sidebar` icon button (`32×34px`, `rounded-lg`) on right.
  - Search trigger: `34px` height, `rounded-lg`, hairline border `0.73px solid #E7E7E7`, `Search` + `⌘K`.
  - Primary nav items: `Home`, `Activity`, `Tasks`, `Projects`, `Clients`, `Recordings`, `Documents`.
  - Active item state: `bg: rgb(226, 226, 226)` (`#E2E2E2`), `color: #000000`, `height: 34px`, `borderRadius: 8px`, `fontSize: 14px`, `fontWeight: 400`, `padding: 0 8px`.
  - Bottom sidebar stack: White `rounded-lg` (`8px`) info/action cards (`padding: 12px`) for workspace status & `Invite your team`, plus compact profile row (`SK` avatar + name + Notifications bell button `34×34px`).
- **Top Header Bar:** `height: 66px`, page title on left (`14px–16px`), primary **Lime (`#D4F35A`)** pill CTA (`Start Timer`) + outline white `+ New` pill button (`rounded-full`) on right.
- **Responsive (`1280×800`, `768×1024`, `390×844`):**
  - On `390×844` mobile, sidebar collapses into a top-left hamburger menu (`≡`) with page title and compact circular icon CTAs (`▶`, `+`), and dashboard cards stack vertically with `0px` horizontal overflow.

---

## 2. Dashboard & Projects Layout (Measured)

- **Dashboard (`01_dashboard_1440.png`):**
  - Centered greeting `<h1>`: `36px` (`fontWeight: 600`, `lineHeight: 40px`).
  - Quick-start container (`rounded-[16px]`, hairline border): 4 sub-cards mixing dashed-border pending cards (with `#D4F35A` lime pill CTAs) and `#DCF2FD` sky-tinted completed cards with Bauhaus geometric marks.
  - 3-column widget row: `Time tracker` (soft lime radial glow + `▶ Start`), `Upcoming meetings` (large date `31 Dec Thu` + dashed empty box), `Total this month` (`0 activities` + 7-column dot calendar grid).
  - Floating bottom-right `Ask` pill (`rounded-full`, `bg-white`, subtle shadow).
- **Projects (`route_projects_1440.png`):**
  - 6 horizontal stage summary cards (`All projects` solid `#000000` with white text, stage cards with hairline/sky borders, bold count bottom-left, Bauhaus SVG mark bottom-right).
  - Search input + view-mode segmented control + clean hairline table (`Project | Client | Stage | Time tracked | Due date`).

---

## 3. Modal & Frosted Backdrop Blur Specification (`modal_invite.png`)

- **Settings / Workspace Modal:** `980×698px`, `bg: #EFEFEF`, `borderRadius: 16px`, `boxShadow: 0 4px 10px rgba(0,0,0,0.1)`, left sub-navigation + right content pane.
- **Stacked Action Modal (`Invite people`):** `max-w-[440px]`, `bg: #FFFFFF`, `borderRadius: 16px`, `boxShadow: 0 12px 36px rgba(0,0,0,0.12)`, `padding: 24px`, clean close `×` button, labeled inputs/selects (`rounded-[10px]`), `Cancel` outline pill + soft-lime `Invite` pill.
- **Backdrop Overlay (Observed in `modal_invite.png`):** Full-viewport `fixed inset-0` overlay with **frosted backdrop blur** (`backdrop-filter: blur(12px)`) and soft neutral/dark dimming (`rgba(0, 0, 0, 0.25)`), visibly blurring and subduing the entire application + sidebar behind the centered dialog. *(Exact CSS blur radius `12px` is visually estimated from `modal_invite.png` since overlay `div` was unmounted/nested outside `[class*='overlay']` selector.)*

---

## 4. Typography, Palette & Motion

- **Font:** `Saans` (`Plus Jakarta Sans` open-source fallback in CodeX), `16px` base, `36px` (`600`) page headings, `14px` nav & table copy.
- **Palette:** `#EFEFEF` shell, `#FFFFFF` sheet & cards, `#E2E2E2` active nav pill, `#000000` primary ink & active filter card, `#DCF2FD` / `#BCE6FA` sky highlight, `#D4F35A` / `#C4F041` lime CTA.
- **Motion:** Crisp `150ms–250ms` cubic-bezier transitions on sidebar collapse (`210px ↔ 48px`), modal scale/opacity entrance, and backdrop blur fade.
