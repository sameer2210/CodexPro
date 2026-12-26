# Judge0 Phase 2.2 — Configuration, Network Topology & Readiness Audit

**Audited Source:** `Mountok/judge0` @ `a1caf55d9432d4c98aa80be4406bfc66f8059dac` (PR `#606`)  
**Date:** 2026-12-26  
**Mode:** Read-only source & configuration audit (no images pulled/built, no containers started, no deployment approved)

---

## Decision: **`INSUFFICIENT EVIDENCE`**

The deployment configuration and network topology are now **source-verified and complete**, but **no deployment approval is granted yet** because:
1. The `2304 MB` container memory budget is **arithmetic only** — actual PostgreSQL, Rails, Redis, and Java/Rust compilation behavior inside Docker Desktop's `3.5 GB` WSL2 VM has not been measured under runtime load.
2. Runtime egress isolation (`internal: true`), `mem_limit` enforcement, `COUNT=1` effectiveness, and Isolate cgroup v2 initialization under `cgroup: private` can only be proven by executing the standalone runtime gates after an explicitly approved deployment.

---

## 1. Source-Verified Configuration & Env Defaults (`a1caf55d`)

| Setting | Source File & Verified Behavior | Required Value in `judge0.conf` |
|---|---|---|
| `REDIS_HOST` | `scripts/load-config`: `export REDIS_HOST=${REDIS_HOST:-localhost}` | **`REDIS_HOST=redis`** (must match Compose service) |
| `POSTGRES_HOST` | `scripts/load-config`: `export POSTGRES_HOST=${POSTGRES_HOST:-localhost}` | **`POSTGRES_HOST=db`** (must match Compose service) |
| `POSTGRES_DB` / `POSTGRES_USER` | `scripts/load-config`: defaults to `postgres` / `postgres` | Explicit non-default `POSTGRES_USER=judge0`, `POSTGRES_DB=judge0` |
| `REDIS_PASSWORD` / `POSTGRES_PASSWORD` | Required by `compose.yaml` healthchecks & `redis-server --requirepass` | Strong local random secrets |
| `COUNT` | `scripts/load-config`: `export COUNT=${COUNT:-$(( $(nproc) * 2 ))}` | **`COUNT=1`** (verified override) |
| `MAX_QUEUE_SIZE` | `app/helpers/config.rb`: defaults `100`; enforced in `app/controllers/submissions_controller.rb` (`check_queue_size` → HTTP `503`) | **`MAX_QUEUE_SIZE=20`** (verified supported) |
| `ENABLE_CALLBACKS` | `app/helpers/config.rb`: `ENV["ENABLE_CALLBACKS"] != "false"` (defaults `true`) | **`ENABLE_CALLBACKS=false`** |
| `ALLOW_ENABLE_NETWORK` | `app/helpers/config.rb`: `ENV["ALLOW_ENABLE_NETWORK"] != "false"` (defaults `true`) | **`ALLOW_ENABLE_NETWORK=false`** |
| `ENABLE_NETWORK` | `app/helpers/config.rb`: `ENV["ENABLE_NETWORK"] == "true"` (defaults `false`) | **`ENABLE_NETWORK=false`** |
| `AUTHN_HEADER` / `AUTHN_TOKEN` | Judge0 API header authentication | `AUTHN_HEADER=X-Auth-Token`, `AUTHN_TOKEN=<32-byte-secret>` |

---

## 2. Complete Compose Network & Resource Configuration (Proposed)

**Topology:** `workers`, `db`, and `redis` attach **only** to `judge0-internal` (`internal: true`, no default gateway/internet route). `server` joins both `judge0-internal` (to reach `db` and `redis`) and `judge0-edge` (solely to bind `127.0.0.1:2358:2358`).

```yaml
name: judge0-cgroups-v2

networks:
  judge0-internal:
    driver: bridge
    internal: true
  judge0-edge:
    driver: bridge

services:
  server:
    image: judge0:cgroups-v2-experimental
    platform: linux/amd64
    build:
      context: ../..
      dockerfile: contrib/cgroups-v2/Dockerfile
    env_file: judge0.conf
    mem_limit: 384m
    ports:
      - '127.0.0.1:2358:2358'
    networks:
      - judge0-internal
      - judge0-edge
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: unless-stopped

  workers:
    image: judge0:cgroups-v2-experimental
    platform: linux/amd64
    env_file: judge0.conf
    environment:
      JUDGE0_CGROUPS_WORKER: '1'
    command: ['/api/scripts/workers']
    privileged: true
    cgroup: private
    mem_limit: 1536m
    networks:
      - judge0-internal
    depends_on:
      - server
    restart: unless-stopped

  db:
    image: postgres:16.2
    env_file: judge0.conf
    mem_limit: 256m
    networks:
      - judge0-internal
    volumes:
      - data:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U "$${POSTGRES_USER}" -d "$${POSTGRES_DB}"']
      interval: 5s
      retries: 20
    restart: unless-stopped

  redis:
    image: redis:7.2.4
    env_file: judge0.conf
    mem_limit: 128m
    command: ['sh', '-c', 'exec redis-server --appendonly no --maxmemory 96mb --maxmemory-policy allkeys-lru --requirepass "$${REDIS_PASSWORD}"']
    networks:
      - judge0-internal
    healthcheck:
      test: ['CMD-SHELL', 'REDISCLI_AUTH="$${REDIS_PASSWORD}" redis-cli ping | grep -q PONG']
      interval: 5s
      retries: 20
    restart: unless-stopped

volumes:
  data:
```

**Permitted Worker Destinations:** Only `db:5432` (PostgreSQL) and `redis:6379` (Redis) on `judge0-internal`. Outbound public internet, LAN, host-gateway, and cloud metadata IPs have no route.

---

## 3. Corrected Security & Resource Caveats

1. **Privileged Worker Risk:** `privileged: true` remains the largest security concern. `cgroup: private` and the `isolate` setuid-root binary do **not** neutralize the capabilities granted to the `workers` container. If a submitted program escapes `isolate` and gains control of the `workers` container, privileged access creates a serious risk to the **Docker Desktop Linux VM** and resources accessible from it (`db`/`redis` credentials and sibling containers). **Direct Windows host compromise is an additional, unproven attack path** (requiring a further WSL2/Hyper-V escape or exposed integration path); it must not be described as impossible.
2. **Shell-Backtick Execution (`app/jobs/isolate_job.rb`):** Remaining backtick paths (file init, archive extraction, compilation, execution, cleanup) invoke `/bin/sh -c` with passwordless `sudo`. Current filtering of `compiler_options` and `command_line_arguments` does not prove every command input is safe. **Do not expose this local deployment to untrusted users or forward arbitrary project-controlled compiler scripts/arguments without a separate review.**
3. **Disposable Local Dev Only:** This architecture is **disposable local development infrastructure**, not a production execution service.
4. **Unmeasured 8 GB Memory Budget:** Total container limits (`2304 MB`: `1536 + 384 + 256 + 128`) plus Docker Desktop VM overhead are arithmetic estimates only—not measured runtime capacity on this 8 GB Windows 11 host.

---

## 4. Mandatory Post-Deployment Runtime Gates (When Separately Approved)

> Note: `GET /languages` is only an API health check; it does **not** prove worker compilation or execution.

1. `docker inspect` confirms `mem_limit` (`1536m`/`384m`/`256m`/`128m`), `CgroupnsMode: private` on `workers`, and `Internal: true` on `judge0-internal`.
2. Worker logs confirm `bootstrap-cgroup2` (`0::/`, `+cpu +memory +pids` on `sandboxes`) and **`COUNT=1`** active Resque worker process.
3. Server-to-Redis, Server-to-Postgres, Worker-to-Redis, and Worker-to-Postgres connectivity succeed with authentication.
4. **Egress Isolation Tests:** Verify neither submitted programs nor the `workers` container itself can reach public IPs, LAN, host-gateway, or metadata endpoints (`169.254.169.254`).
5. **10-Language Real Execution Matrix:** JS, TS, Python, Java, C, C++, Go, Rust, PHP, Ruby + CE, RE, TLE, MLE, FS isolation, process limits, and repeated submissions.
6. **Memory-Pressure Monitoring:** Monitor Windows 11 RAM, WSL2 VM RAM/swap, and `docker stats` during Java and Rust compilation.

---

## 5. Rollback & Cleanup Safety

- **Warning:** `docker compose down -v` is **destructive to Compose-managed volumes** and will delete the `judge0-cgroups-v2_data` PostgreSQL volume.
- Before running any teardown, verify the exact Compose project name (`judge0-cgroups-v2`) and volume name (`docker volume ls`). Use `docker compose stop` / `docker compose down` (without `-v`) to preserve data, and **never** run broad cleanup commands (`docker system prune`, `docker volume prune`).
