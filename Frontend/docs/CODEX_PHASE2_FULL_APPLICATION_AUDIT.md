# CodeX OS — Phase 2 Full Application UI Audit

**Date:** 2026-12-31  
**Design System Source:** `Frontend/docs/CODEX_DESIGN_SYSTEM.md`, `Frontend/docs/LOOPSII_REFERENCE_UI_UX_ANALYSIS.md`, `Frontend/src/index.css` (`--cx-*` tokens).

---

## 1. Implementation Status Inventory

### Already Aligned to Loopsii `--cx-*` Design System
- Public & Auth: `Landing.jsx`, `Layout.jsx`, `Navigation.jsx`, `AuthLayout.jsx`, `AuthPrimitives.jsx`, `HalftoneBackground.jsx`, `Login.jsx`, `Register.jsx`.
- Global Shell & Modals: `AppShell.jsx`, `Sidebar.jsx`, `Modal.jsx`, `Button.jsx`, `Card.jsx`, `Badge.jsx`, `input.jsx`, `select.jsx`.
- Core & Communication: `MainDashboard.jsx`, `CreateProject.jsx`, `TeamInvitationsModal.jsx`, `Notification.jsx`, `Meeting.jsx`, `ArenaDashboard.jsx`, `Settings.jsx`, `StudyLayout.jsx`, `StudySidebar.jsx`, `StudyTopbar.jsx`, `StudyPrimitives.jsx`.

### Remaining Screens Requiring Phase 2 Redesign / Alignment
| Screen | Route(s) | Auth Context | Current Visual Debt |
|---|---|---|---|
| `CollabLobby.jsx` | `/collab`, `/collab/create` | Team or Academy | Hardcoded `#0A0A0B`/`#141416`/`#2563EB`; duplicates Sidebar boilerplate; unstyled create modal |
| `ChatPage.jsx` | `/chat` | Team or Academy | Hardcoded `#0A0A0B`/`#232326` shell; duplicates Sidebar boilerplate |
| `DashboardPage.jsx` | `/stats` | Academy (`academy_token`) | Uses legacy `Navbar` + hardcoded dark/slate classes |
| `AdminPage.jsx` | `/admin` | Admin | Generic Tailwind rainbow gradients (`from-emerald-500`, `from-purple-500`, etc.) |
| `Premium.jsx` | `/premium` | Team or Academy | Generic rainbow plan gradients (`from-blue-500`, `from-purple-500`, `from-orange-500`) |
| `UserProfile.jsx` | `/profile` | Academy | Legacy inline styles + unstyled delete confirmation modal |
| `Help.jsx` | `/help` | Team or Academy | Legacy `#0B0E11`/`#17E1FF` + duplicated Sidebar boilerplate |
| `DiscussPage.jsx` | `/discuss` | Team or Academy | Legacy dark/slate wrapper |
| `CollabRoom.jsx`, `Project.jsx`, `ProblemSolve.jsx` | `/collab/:roomId`, `/project/:id`, `/problem/:problemId` | Team / Academy | IDE split workspaces — align outer chrome & headers to `--cx-*` while preserving Monaco & Judge0 |

---

## 2. Missing Shared UI Primitives to Add Once
1. `Frontend/src/components/ui/Tabs.jsx` — pill & underline tab bar consuming `--cx-*`.
2. `Frontend/src/components/ui/EmptyState.jsx` — unified empty-state card with icon, title, description, and CTA.
3. `Frontend/src/components/ui/Skeleton.jsx` — loading skeleton blocks consuming `--cx-bg-muted`.
4. `Frontend/src/components/ui/ConfirmModal.jsx` — built on `Modal.jsx` with frosted backdrop blur for destructive/delete confirmations.
