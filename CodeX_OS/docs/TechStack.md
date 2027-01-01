# CodeX Technology Stack

**Rule:** distinguish user-reported inventory from verified package/runtime facts. Read the current manifests and lockfiles before upgrading or installing dependencies.

## Verified Frontend Stack (`Frontend/package.json`)
| Area | Verified Package & Version | Notes |
|---|---|---|
| UI & Styling | `react` `^19.0.0`, `react-dom` `^19.0.0`, `tailwindcss` `^4.1.13`, `@tailwindcss/vite` `^4.1.13` | `--cx-*` & `--study-*` CSS variables in `Frontend/src/index.css` |
| Build & Lint | `vite`, `eslint`, `@eslint/js` `^9.21.0` | `npm run lint`, `npm run build` |
| Routing | `react-router-dom` `^7.5.0` | Lazy route boundaries in `Frontend/src/routes/Routes.jsx` |
| State | `@reduxjs/toolkit` `^2.11.2`, `react-redux` `^9.2.0`, `redux-persist` `^6.0.0`, `zustand` `^5.0.0` | Redux for team/project/call/socket; Zustand (`chatStore`) + Context (`AuthContext`, `ContestContext`, `ThemeContext`) |
| Editor | `@monaco-editor/react` `^4.7.0` | Project, ProblemSolve, Contest, Collab OT |
| HTTP & Realtime | `axios` `^1.11.0`, `socket.io-client` `^4.8.1` | `services/socket/socketClient.js` (`sharedSocket`) + room-scoped `utils/collabSocket.js` |
| Motion & Icons | `framer-motion` `^12.23.12`, `lucide-react` `^0.462.0`, `@heroicons/react` `^2.2.0`, `sonner` `^2.0.7` | `<MotionConfig reducedMotion="user">` at root |
| Testing | `vitest`, `@testing-library/jest-dom` `^6.9.1`, `@playwright/test` `^1.65.1` | `npm run test:run` (31 files / 117 tests), Playwright E2E |

## Verified Backend Stack (`Backend/package.json`)
| Area | Verified Package & Version | Notes |
|---|---|---|
| Runtime/API | `express` `^4.21.2`, `cors` `^2.8.5`, `helmet` `^8.0.0`, `pino` `^10.4.0` | Node.js ESM (`"type": "module"`) |
| Persistence | `mongoose` `^8.18.1` | MongoDB schemas, partial unique indexes |
| Realtime | `socket.io` (`Backend/src/socket/index.js`) | `chat.handler.js`, `project.handler.js`, `call.handler.js`, `collabSocket.service.js` |
| Identity & Payments | `jsonwebtoken` `^9.0.2`, `bcryptjs` `^3.0.2`, `google-auth-library` `^9.15.0`, `razorpay` `^2.9.5` | Dual auth (`codex_token` vs `academy_token`) |
| AI | `@google/generative-ai` `^0.24.1` | `/api/ai/chat` plain-text SSE & `/api/ai/assistant` |
| Code execution | `Backend/src/services/execution/` (`execution.service.js`, `judge0.provider.js`, `languageRegistry.js`, `resultSerializer.js`) | Self-hosted Judge0 CE or RapidAPI Judge0; `eval`/`node:vm`/unsandboxed `child_process` prohibited |

## Repository facts to verify
- Frontend manifest and lockfile versions; supplied directory tree does not include them.
- Backend `package.json`, lockfile, Node engine, scripts, and package versions.
- Whether both `server.js` and `src/app.js` are intentional bootstrap/config separation.
- Whether Redis is active or unused.
- Whether payment/premium is production functionality or incomplete scaffolding.
- Actual test frameworks and executable scripts. Do not infer coverage from config-file presence.
- Hosting, deployment variables, domain, and production service configuration.

## Dependency policy
Do not upgrade merely to modernize. Check compatibility, security support, official changelogs, hosting constraints, migration cost, and rollback strategy. Add dependencies only for a concrete requirement and document why existing tools are insufficient.
