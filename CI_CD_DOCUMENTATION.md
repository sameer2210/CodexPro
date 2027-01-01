# CodeX CI/CD Documentation

## 1. Workflows

### `.github/workflows/ci.yml` (Pull Request & Branch Gate)
- **Triggers:** `pull_request` and `push` on `main` and `develop`.
- **Permissions:** `contents: read` (least privilege).
- **Actions:** All third-party actions pinned to verified commit SHAs.
- **Jobs:**
  1. `backend-ci`: `npm ci`, `node --check server.js && node --check src/app.js`, `npm run lint`, `npm test`, `npm audit --audit-level=high`.
  2. `frontend-ci`: `npm ci`, `npm run lint`, `npm run test:run`, `npm run build`, `npm audit --audit-level=high`.
  3. `security-scan`: Checks for tracked `.env` files, regex secret scan (`AIza...`, private keys, `mongodb+srv://` credentials), static SAST check for `eval`/`new Function`/`node:vm`, and `.env.example` validation.

### `.github/workflows/deploy.yml` (Staging & Production Deployment)
- **Triggers:** `push` to `main` (deploys to `staging`) and `workflow_dispatch` with `environment=production` (deploys to `production`).
- **Concurrency:** `cancel-in-progress: false` per environment to prevent conflicting deployments.
- **Gate:** `verify-release` job must pass all Backend & Frontend lint, tests, and builds before deployment jobs execute.
- **Environments & Secrets:** Uses GitHub Actions `staging` and `production` environments with `STAGING_*` / `PROD_*` secrets (`DEPLOY_WEBHOOK_URL`, `DEPLOY_TOKEN`, `HEALTHCHECK_URL`, `ROLLBACK_WEBHOOK_URL`).
- **Verification & Rollback:** Polls `/health` and `/ready` after deployment; automatically invokes `PROD_ROLLBACK_WEBHOOK_URL` if production health checks fail.
