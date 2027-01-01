# CodeX Production Deployment Checklist

- [ ] **Rotate Historical Secrets:** If any credentials were ever committed in early Git history (`88a57fc` or earlier), rotate all Gemini API keys, MongoDB credentials, JWT secrets, Razorpay keys, and SMTP/Resend keys before production launch.
- [ ] **Environment Variables:** Configure all required variables from `Backend/.env.example` and `Frontend/.env.example`:
  - `NODE_ENV=production`
  - `JWT_SECRET` (random >= 32 chars, non-default)
  - `MONGODB_URI` (least-privilege DB user, TLS enabled)
  - `FRONTEND_URLS` (explicit HTTPS origin allowlist, no `*` or `localhost`)
  - `REDIS_STRING`, `REDIS_PORT_NO`, `REDIS_PASSWORD` (required for distributed rate limiting & session revocation)
  - `GOOGLE_API_KEY` / `GEMINI_API_KEY` (server-side only)
  - `RAZORPAY_KEY`, `RAZORPAY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
  - `JUDGE0_URL`, `JUDGE0_AUTH_TOKEN` (dedicated Linux VM/VPS, not local Docker Desktop)
  - `OTP_HASH_PEPPER`, `APITXT_AUTH_KEY`, `ENABLE_TEST_OTP=false`
- [ ] **Database Indexes:** Because `autoIndex` is disabled in production (`Backend/src/db/db.js`), run `node Backend/scripts/sync-indexes.js` during deployment to synchronize all unique and query indexes (including `PaymentOrder.orderId` and `PaymentOrder.paymentId`).
- [ ] **Reverse Proxy:** Set `TRUST_PROXY=1` (or exact hop count) behind Nginx/Cloudflare/ALB so `req.ip` and rate limiting use the real client IP.
- [ ] **CI/CD Secrets:** Configure GitHub Environment secrets for `staging` and `production` (`DEPLOY_WEBHOOK_URL`, `DEPLOY_TOKEN`, `HEALTHCHECK_URL`, `ROLLBACK_WEBHOOK_URL`).
- [ ] **Verification:** Confirm `GET /health` returns `200` and `GET /ready` returns `200` with both MongoDB and Redis `"connected"`.
