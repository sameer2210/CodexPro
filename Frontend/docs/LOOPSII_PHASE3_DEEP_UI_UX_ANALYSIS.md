# Loopsii Phase 3 Deep UI/UX Reference Analysis

**Reference URL:** `https://codex-pro.loopsii.com/`  
**Inspection Method:** Live authenticated Chrome session via `chrome_devtools` MCP  
**Viewports Tested:** `1440×900` (`1397×641`), `1280×800`, `768×1024`, `390×844`

---

## 1. Sidebar Search (`Search ⌘K`)
- **Trigger:** `<button class="search-trigger">` inside `<aside class="sidebar">`: `194×34px`, `padding: 0 7px`, `borderRadius: 8px`, `border: 0.727px solid rgb(77, 77, 77)`, `backgroundColor: transparent`.
- **Opened UI:** Centered `<dialog>` Command Palette (`640×577.5px`, `maxWidth: 640px`, `max-h-[min(640px,calc(100vh-4rem))]`, `margin-top: max(2rem, 12vh)`, `borderRadius: 16px`, `boxShadow: 0 4px 10px rgba(0,0,0,0.1)`). Full-screen on `<lg` (`max-lg:h-full max-lg:max-w-full max-lg:rounded-none`).
- **Input:** Auto-focused `<input type="text">` (`16px`, `Saans`, transparent background) with inline `esc` badge.
- **Footer & Interactions:** Keyboard hints `↑↓ navigate`, `↵ open`, `/ filters`, `esc close`. Typing `/` switches to category/filter mode; non-matching queries show an `Ask AI: "<query>"` fallback option. Pressing `Escape` closes the dialog.

## 2. Bottom-Right Ask AI Floating Button & Panel
- **Closed FAB (`button.ask-fab`):**
  - `position: fixed; bottom: 24px; right: 24px; z-index: 40`
  - `54×44px` pill (`borderRadius: 9999px`), `padding: 0 16px`, `fontSize: 14px`, `fontWeight: 500`, `lineHeight: 18px`, `.ring-conic` accent border, shortcut `⌘J`.
- **Opened Panel (`aside.ask-window`):**
  - Floating bottom-right `<aside>` (`bottom: 16px; right: 16px; z-index: 40`, **no backdrop blur or dimming**).
  - Desktop size: `404×409.3px` (horizontally resizable from `320px`), `max-w-[calc(100%-32px)]`, `max-h-[calc(100%-32px)]`, `borderRadius: 16px`, `border: 0.727px solid rgb(77, 77, 77)`, `boxShadow: 0 4px 20px rgba(0,0,0,0.08)`.
  - Mobile (`<640px`): Full-screen takeover (`max-sm:fixed max-sm:inset-0 max-sm:rounded-none max-sm:border-0`).
  - Header toolbar: `New chat`, `Hide chat` (close).
  - Empty state: `"How can Loopsii help?"` + 3 quick-prompt buttons.
  - Input area: Multiline `<textarea>` (`16px`), context/action controls, and `Send` button (disabled when empty).

## 3. Invitation Experience
- **Invite Modal:** `max-w-[461px]` (`461×476px`), `max-sm:max-w-[calc(100vw-2rem)]`, `borderRadius: 16px`, `boxShadow: 0 4px 10px rgba(0,0,0,0.1)`.
- **Controls:** Comma-separated `Email addresses` input (`14px`), `Role` selector (`Admin`, `Member`, `Guest`), `Project` combobox, `Add message` toggle, `Cancel` and `Invite` footer buttons.
- **People Management:** Segmented `Team` / `Requests` tabs, search input (`185×36px`), status & role filter dropdowns, and clean table (`Name`, `Role`, `Status`, `Joined`).

## 4. Dashboard Cards & Containers
- **Main Container:** `padding: 0 32px 32px` (desktop) / `0 16px 16px` (mobile), inner wrapper `maxWidth: 1400px`, `gap: 32px`.
- **Cards:** `borderRadius: 16px`, hairline `0.727px` (`1px`) border, `boxShadow: none`.
- **Grids:**
  - Onboarding row: `grid-cols-4` → `2-col` (`@max-[720px]`) → `1-col` (`@max-[400px]`), active/completed tiles use `bg-accent-sky`, pending tiles use dashed hairline border.
  - 3-card dashboard row: `grid md:grid-cols-[301fr_356fr] xl:grid-cols-[301fr_450fr_356fr]`.

## 5. Settings & User Profile
- **Settings Layout:** Grouped left navigation (`Account`: My account, Personalization, Connections, Notifications; `Workspace`: General, People, Business details, Billing, etc.) + `Search settings` input.
- **Controls:** Appearance (`System` / `Light` / `Dark` radios), Language & region comboboxes, switches/toggles, inline name/workspace edits, Danger zone (`Delete account`), and `Billing` plan comparison.
- **User Profile:** Triggered from sidebar profile menu (`Account` menu with workspace info, `Settings`, `Invite your team`, `Theme`, `Log out`), with photo, name, email, password, 2FA, and OAuth connections under `My account`.

## 6. Typography & Color System
- **Font Family:** `Saans, ui-sans-serif, system-ui, -apple-system, sans-serif` across `body`, `h1`, `h2`, `button`, `input`.
- **Type Scale:** `body` `16px/24px (400)`, `h1` `36px/40px (600)`, `h2` `24px/28px (600)`, `button` `14px–16px (400–500)`, `input` `14px–16px`.
- **Dark Theme Surface Tokens Observed:** Sidebar `rgb(34, 34, 34)` (`#222222`), nested modal `rgb(42, 42, 42)` (`#2A2A2A`), cards/palette/Ask AI `rgb(50, 50, 50)` (`#323232`), hairline border `rgb(77, 77, 77)` (`#4D4D4D`), primary text `rgb(255, 255, 255)`, secondary text `rgb(214, 214, 214)`, accent sky `rgb(119, 140, 150)`.
- **Light Theme Foundation (Existing CodeX `--cx-*`):** Shell `#EFEFEF`, Main surface `#FFFFFF`, Active nav `#E2E2E2`, Soft sky `#DCF2FD`, Lime accent `#D4F35A`.
