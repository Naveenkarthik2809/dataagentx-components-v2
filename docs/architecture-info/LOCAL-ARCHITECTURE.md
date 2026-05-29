# DataAgentX — Local Development Architecture (Docker Compose)

## Overview

Local development runs the full stack via `docker compose up --build -d` on a single machine (WSL2 Ubuntu + Docker Desktop). All 7 services share a bridge network and communicate via Docker DNS.

---

## Docker Compose Architecture

```
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│                              HOST MACHINE (Windows + WSL2 Ubuntu)                             │
│                                                                                              │
│   Browser Access:                                                                            │
│     http://localhost:3000  → Frontend                                                        │
│     http://localhost:8000  → Backend API (/api/docs for Swagger)                             │
│     http://localhost:8080  → Keycloak Admin (admin/admin)                                    │
│     http://localhost:8088  → Temporal UI                                                     │
│     localhost:5432         → PostgreSQL (direct DB access)                                   │
│                                                                                              │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                              │
│   Docker Engine (WSL2)                                                                       │
│   Network: dataagentx-network (bridge)                                                       │
│                                                                                              │
│  ┌────────────────────────────────────────────────────────────────────────────────────────┐  │
│  │                                                                                        │  │
│  │  ┌─────────────────────────────────────────────────────────────────────────────────┐   │  │
│  │  │                         APPLICATION TIER                                         │   │  │
│  │  │                                                                                  │   │  │
│  │  │   ┌──────────────────────┐          ┌──────────────────────────────────────┐    │   │  │
│  │  │   │     FRONTEND         │          │           FASTAPI                     │    │   │  │
│  │  │   │                      │          │                                      │    │   │  │
│  │  │   │  Image: custom build │   HTTP   │  Image: custom build                 │    │   │  │
│  │  │   │  (./frontend)        │─────────▶│  (./backend)                         │    │   │  │
│  │  │   │                      │          │                                      │    │   │  │
│  │  │   │  Next.js 16 (dev)    │          │  uvicorn app.main:app --reload       │    │   │  │
│  │  │   │  Hot Reload (polling)│          │  Hot Reload (volume mount)           │    │   │  │
│  │  │   │                      │          │                                      │    │   │  │
│  │  │   │  Port: 3000:3000     │          │  Port: 8000:8000                     │    │   │  │
│  │  │   │                      │          │                                      │    │   │  │
│  │  │   │  Volumes:            │          │  Volumes:                            │    │   │  │
│  │  │   │   ./frontend → /app  │          │   ./backend → /app                   │    │   │  │
│  │  │   │                      │          │                                      │    │   │  │
│  │  │   │  Depends on:         │          │  Depends on:                         │    │   │  │
│  │  │   │   fastapi (healthy)  │          │   keycloak (healthy)                 │    │   │  │
│  │  │   └──────────────────────┘          │   temporal (healthy)                 │    │   │  │
│  │  │                                     └──────────────┬───────────────────────┘    │   │  │
│  │  └─────────────────────────────────────────────────────┼────────────────────────────┘   │  │
│  │                                                        │                                │  │
│  │                              ┌─────────────────────────┼──────────────────────┐         │  │
│  │                              │                         │                      │         │  │
│  │                              ▼                         ▼                      ▼         │  │
│  │  ┌─────────────────────────────────────────────────────────────────────────────────┐   │  │
│  │  │                         INFRASTRUCTURE TIER                                      │   │  │
│  │  │                                                                                  │   │  │
│  │  │  ┌────────────────────┐  ┌────────────────────┐  ┌────────────────────────────┐ │   │  │
│  │  │  │    KEYCLOAK        │  │    TEMPORAL         │  │    TEMPORAL WORKER         │ │   │  │
│  │  │  │                    │  │                    │  │                            │ │   │  │
│  │  │  │  keycloak:24.0     │  │  auto-setup:1.24  │  │  custom build (./backend)  │ │   │  │
│  │  │  │  start-dev mode    │  │                    │  │                            │ │   │  │
│  │  │  │  --import-realm    │  │  DB: postgres12    │  │  python -m watchfiles      │ │   │  │
│  │  │  │                    │  │  gRPC: 7233        │  │    app.temporal.worker      │ │   │  │
│  │  │  │  Realm:            │  │                    │  │                            │ │   │  │
│  │  │  │   dataagentx       │  │  Port: 7233:7233  │  │  Hot Reload (watchfiles)   │ │   │  │
│  │  │  │                    │  │                    │  │                            │ │   │  │
│  │  │  │  Port: 8080:8080   │  │  Depends on:      │  │  Volumes:                  │ │   │  │
│  │  │  │                    │  │   postgres         │  │   ./backend → /app         │ │   │  │
│  │  │  │  Depends on:       │  │   (healthy)       │  │                            │ │   │  │
│  │  │  │   postgres         │  │                    │  │  Depends on:               │ │   │  │
│  │  │  │   (healthy)        │  │                    │  │   fastapi (healthy)        │ │   │  │
│  │  │  │                    │  │                    │  │   temporal (healthy)        │ │   │  │
│  │  │  └────────┬───────────┘  └─────────┬──────────┘  │   postgres (healthy)       │ │   │  │
│  │  │           │                        │             └─────────────┬──────────────┘ │   │  │
│  │  │           │                        │                           │                │   │  │
│  │  │  ┌────────────────────┐            │                           │                │   │  │
│  │  │  │   TEMPORAL UI      │            │                           │                │   │  │
│  │  │  │                    │            │                           │                │   │  │
│  │  │  │  temporalio/ui     │────────────┘ (connects to temporal)    │                │   │  │
│  │  │  │  Port: 8088:8080   │                                        │                │   │  │
│  │  │  └────────────────────┘                                        │                │   │  │
│  │  └────────────────────────────────────────────────────────────────┼────────────────┘   │  │
│  │                                                                   │                    │  │
│  │                              ┌────────────────────────────────────┘                    │  │
│  │                              │                                                         │  │
│  │                              ▼                                                         │  │
│  │  ┌─────────────────────────────────────────────────────────────────────────────────┐   │  │
│  │  │                           DATA TIER                                              │   │  │
│  │  │                                                                                  │   │  │
│  │  │   ┌──────────────────────────────────────────────────────────────────────────┐   │   │  │
│  │  │   │                    POSTGRESQL 16                                          │   │   │  │
│  │  │   │                                                                          │   │   │  │
│  │  │   │   Port: 5432:5432                                                        │   │   │  │
│  │  │   │                                                                          │   │   │  │
│  │  │   │   Databases (created by init-databases.sh):                              │   │   │  │
│  │  │   │   ┌──────────────┐  ┌──────────────┐  ┌──────────────┐                  │   │   │  │
│  │  │   │   │ dataagentx   │  │  keycloak    │  │  temporal     │                  │   │   │  │
│  │  │   │   │ (app data)   │  │  (auth data) │  │  (workflows)  │                  │   │   │  │
│  │  │   │   └──────────────┘  └──────────────┘  └──────────────┘                  │   │   │  │
│  │  │   │                                                                          │   │   │  │
│  │  │   │   Volume: postgres_data → /var/lib/postgresql/data                       │   │   │  │
│  │  │   │   Healthcheck: pg_isready                                                │   │   │  │
│  │  │   └──────────────────────────────────────────────────────────────────────────┘   │   │  │
│  │  └─────────────────────────────────────────────────────────────────────────────────┘   │  │
│  │                                                                                        │  │
│  └────────────────────────────────────────────────────────────────────────────────────────┘  │
│                                                                                              │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## Service Startup Order (Dependency Chain)

```
                    ┌────────────┐
                    │ PostgreSQL │  ← Starts FIRST (no dependencies)
                    └─────┬──────┘
                          │ healthy
            ┌─────────────┼─────────────┐
            │             │             │
            ▼             ▼             │
    ┌────────────┐  ┌──────────┐       │
    │  Keycloak  │  │ Temporal │       │
    └─────┬──────┘  └────┬─────┘       │
          │ healthy       │ healthy     │
          │               │             │
          ▼               ▼             │
    ┌─────────────────────────┐        │
    │        FastAPI           │◀───────┘
    └────────────┬────────────┘
                 │ healthy
       ┌─────────┼──────────┐
       │         │           │
       ▼         ▼           ▼
┌──────────┐ ┌──────────┐ ┌─────────────┐
│ Frontend │ │Temp. UI  │ │Temp. Worker │
└──────────┘ └──────────┘ └─────────────┘
```

---

## Network Communication Map

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    dataagentx-network (bridge)                           │
│                                                                         │
│   Service DNS Names (internal):                                         │
│   ─────────────────────────────                                         │
│   postgres        ──▶  :5432                                            │
│   keycloak        ──▶  :8080                                            │
│   temporal        ──▶  :7233 (gRPC)                                     │
│   temporal-ui     ──▶  :8080                                            │
│   fastapi         ──▶  :8000                                            │
│   frontend        ──▶  :3000                                            │
│   temporal-worker ──▶  (no exposed port, connects outbound only)        │
│                                                                         │
│   Communication Flows:                                                  │
│   ────────────────────                                                  │
│   frontend        ─── HTTP ───▶  fastapi:8000                           │
│   fastapi         ─── SQL  ───▶  postgres:5432                          │
│   fastapi         ─── HTTP ───▶  keycloak:8080 (JWT validation)         │
│   fastapi         ─── gRPC ───▶  temporal:7233 (start workflows)        │
│   temporal        ─── SQL  ───▶  postgres:5432 (workflow persistence)    │
│   temporal-worker ─── gRPC ───▶  temporal:7233 (poll for tasks)          │
│   temporal-worker ─── SQL  ───▶  postgres:5432 (app data access)         │
│   temporal-ui     ─── gRPC ───▶  temporal:7233 (read workflow state)     │
│   keycloak        ─── SQL  ───▶  postgres:5432 (auth persistence)        │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Volume Mounts & Hot Reload

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        VOLUME STRATEGY                                   │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │  PERSISTENT DATA (Docker named volumes)                          │    │
│  │                                                                  │    │
│  │  postgres_data  →  /var/lib/postgresql/data                      │    │
│  │  (survives container restarts, removed with `docker compose      │    │
│  │   down -v` for fresh start)                                      │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │  BIND MOUNTS (live code → hot reload)                            │    │
│  │                                                                  │    │
│  │  ./backend  →  /app  (fastapi + temporal-worker)                 │    │
│  │     └── uvicorn --reload watches for Python file changes         │    │
│  │                                                                  │    │
│  │  ./frontend →  /app  (frontend)                                  │    │
│  │     └── Next.js dev server with WATCHPACK_POLLING=true           │    │
│  │     └── /app/node_modules (anonymous volume, not overwritten)    │    │
│  │     └── /app/.next (anonymous volume, build cache)               │    │
│  │                                                                  │    │
│  │  temporal-worker uses `watchfiles` for auto-restart on changes   │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │  CONFIG MOUNTS (read-only configs)                               │    │
│  │                                                                  │    │
│  │  ./docker/init-databases.sh         → postgres init script       │    │
│  │  ./docker/keycloak/entrypoint.sh    → keycloak custom entrypoint │    │
│  │  ./docker/keycloak/*.json.tpl       → realm import template      │    │
│  │  ./docker/keycloak/themes/          → custom login theme         │    │
│  │  ./docker/temporal-config/          → temporal dynamic config     │    │
│  └─────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Port Mapping Summary

| Host Port | Container | Service | Protocol | Purpose |
|-----------|-----------|---------|----------|---------|
| 3000 | frontend:3000 | Next.js | HTTP | App UI |
| 5432 | postgres:5432 | PostgreSQL | TCP | Database |
| 7233 | temporal:7233 | Temporal | gRPC | Workflow engine |
| 8000 | fastapi:8000 | FastAPI | HTTP | REST API + Swagger |
| 8080 | keycloak:8080 | Keycloak | HTTP | Auth admin console |
| 8088 | temporal-ui:8080 | Temporal UI | HTTP | Workflow dashboard |

---

## Environment Configuration

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     env/local.env                                        │
│                                                                         │
│  Shared by: postgres, keycloak, fastapi, frontend, temporal-worker      │
│                                                                         │
│  Key Variables:                                                          │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │  DB_NAME=dataagentx          DB_HOST=postgres                     │  │
│  │  DB_USER=dataagentx          DB_PORT=5432                         │  │
│  │  DB_PASSWORD=dataagentx      KEYCLOAK_SERVER_URL=http://keycloak  │  │
│  │  ENCRYPTION_KEY=<generated>  KEYCLOAK_REALM=dataagentx            │  │
│  │  FRONTEND_URL=http://localhost:3000                                │  │
│  └───────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  Service-specific overrides (docker-compose environment:):               │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │  fastapi:         TEMPORAL_HOST=temporal:7233                      │  │
│  │  temporal-worker:  TEMPORAL_HOST=temporal:7233                      │  │
│  │  frontend:        WATCHPACK_POLLING=true                           │  │
│  │  temporal:        POSTGRES_SEEDS=postgres (uses postgres for DB)   │  │
│  └───────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Optional: Running Services Outside Docker

```
┌─────────────────────────────────────────────────────────────────────────┐
│  For faster development iteration, run frontend or backend natively:    │
│                                                                         │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │  OPTION A: Frontend outside Docker (faster HMR)                   │  │
│  │                                                                   │  │
│  │    docker compose stop frontend                                   │  │
│  │    cd frontend && npm install && npm run dev                       │  │
│  │    (connects to fastapi at localhost:8000)                         │  │
│  └───────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │  OPTION B: Backend outside Docker (faster debugging)              │  │
│  │                                                                   │  │
│  │    docker compose stop fastapi                                    │  │
│  │    cd backend && source .venv/bin/activate                        │  │
│  │    uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload      │  │
│  │    (connects to postgres/keycloak/temporal at localhost:*)         │  │
│  └───────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  Infrastructure services (postgres, keycloak, temporal) always          │
│  remain in Docker.                                                      │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Planned Services (Commented Out, Ready to Activate)

```
┌─────────────────────────────────────────────────────────────────────────┐
│  Uncomment in docker-compose.yml when needed:                           │
│                                                                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐                  │
│  │ Redis 7      │  │ Kafka 7.6    │  │ MinIO        │                  │
│  │ :6379        │  │ :9092        │  │ :9000/:9001  │                  │
│  │ Cache/Queue  │  │ CDC/Events   │  │ Object Store │                  │
│  └──────────────┘  └──────────────┘  └──────────────┘                  │
│                                                                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌───────────┐  │
│  │ Prometheus   │  │ Loki         │  │ Tempo        │  │ Grafana   │  │
│  │ :9090        │  │ :3100        │  │ :3200        │  │ :3001     │  │
│  │ Metrics      │  │ Logs         │  │ Traces       │  │ Dashboard │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  └───────────┘  │
│                                                                         │
│  ┌──────────────┐                                                       │
│  │ etcd 3       │                                                       │
│  │ :2379        │                                                       │
│  │ Config Store │                                                       │
│  └──────────────┘                                                       │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Quick Commands

```bash
# Start everything
docker compose up --build -d

# Check status
docker compose ps

# View logs (all / specific)
docker compose logs -f
docker compose logs -f fastapi

# Stop
docker compose down

# Full reset (delete all data)
docker compose down -v && docker compose up --build -d
```
