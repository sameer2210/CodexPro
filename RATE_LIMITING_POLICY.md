# CodeX Rate Limiting Policy

## 1. Architecture
Rate limiting is implemented in `Backend/src/middlewares/rateLimiter.js` using Redis atomic `INCR` + `PEXPIRE` (`redisWrapper.incrWindow`) with per-endpoint policies, burst windows, concurrency guards for AI endpoints, and `Retry-After` + `X-RateLimit-*` headers.

## 2. Policies & Default Thresholds

| Policy | Window | Max Requests | Burst Window / Max | Key Scope | Redis Unavailable Behavior |
|---|---|---|---|---|---|
| `login` | 15 min | 10 | 1 min / 5 | IP + identifier | Fail closed (`503`) in prod |
| `register` | 15 min | 5 | 1 min / 3 | IP | Fail closed (`503`) in prod |
| `authVerify` | 15 min | 30 | 1 min / 10 | IP or user | Strict 25% emergency cap |
| `general` | 1 min | 120 | 10 sec / 40 | User or IP | Strict 25% emergency cap |
| `aiChat` | 1 min | 15 | 10 sec / 4 (Team: 120/hr, Conc: 2) | User + IP + Team | Fail closed (`503`) in prod |
| `aiReview` | 5 min | 10 | 1 min / 3 (Team: 60/hr, Conc: 2) | User + IP + Team | Fail closed (`503`) in prod |
| `aiStudy` | 5 min | 15 | 1 min / 5 (Conc: 2) | User + IP | Fail closed (`503`) in prod |
| `projectWrite` | 15 min | 30 | 1 min / 10 | User or IP | Strict 25% emergency cap |
| `codeExecution` | 5 min | 25 | 15 sec / 5 | User or IP | Strict 25% emergency cap |
| `expensiveDb` | 1 min | 30 | 10 sec / 10 | User or IP | Strict 25% emergency cap |

## 3. Socket.IO Rate Limits (`Backend/src/socket/socketRateLimit.js`)
- Handshake connections: 30 / min per IP.
- `proj-chat`: 20 / 10 sec per socket.
- `proj-code`: 80 / 5 sec per socket (max 200 KB code, 32 KB delta).
- `proj-review`: 5 / 5 min per team member.
- `call-init`: 10 / min per team member.
- `call-ice`: 150 / 10 sec per socket.

## 4. Redis Failure Behavior
There is **no unlimited fallback** when Redis is unavailable. Critical brute-force and cost-bearing endpoints (`login`, `register`, `aiChat`, `aiReview`, `aiStudy`) fail closed with HTTP `503` and `Retry-After: 30` in production. Other endpoints drop to a strict 25% per-instance bounded cap.
