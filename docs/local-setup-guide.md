# DataAgentX — Local Setup Guide

## Prerequisites

- [Docker](https://docs.docker.com/get-docker/) and Docker Compose v2+
- [Node.js](https://nodejs.org/) v20+ (only needed for frontend-only development)
- [Python](https://www.python.org/) 3.12+ (only needed for backend-only development)
- Git

## Quick Start (Docker Compose)

This is the fastest way to get the full stack running locally.

```bash
# 1. Clone the repo
git clone <repo-url> && cd dataagentx

# 2. Create environment files from examples
cp env/postgres.example.env env/postgres.env
cp env/keycloak.example.env env/keycloak.env
cp env/django.example.env env/django.env
cp env/frontend.example.env env/frontend.env

# 3. Review and update the env files (see Environment Files below)

# 4. Start all services
docker compose up --build
```

### Environment Files

Docker Compose expects four `env/` files. Example templates are provided — copy them and update the placeholder values before starting.

| File                  | Example Template              | Key Variables                                                  |
|-----------------------|-------------------------------|----------------------------------------------------------------|
| `env/postgres.env`    | `env/postgres.example.env`    | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`            |
| `env/keycloak.env`    | `env/keycloak.example.env`    | `KEYCLOAK_ADMIN_PASSWORD`, `KC_DB_PASSWORD`, secrets           |
| `env/django.env`      | `env/django.example.env`      | `DJANGO_SECRET_KEY`, `DB_PASSWORD`, `KEYCLOAK_CLIENT_SECRET`   |
| `env/frontend.env`    | `env/frontend.example.env`    | `NEXT_PUBLIC_KEYCLOAK_URL`, `NEXT_PUBLIC_APP_URL`              |

At minimum, replace every `change-me` value in the copied files. Make sure `DB_PASSWORD` / `POSTGRES_PASSWORD` and `KEYCLOAK_CLIENT_SECRET` / `KC_BACKEND_CLIENT_SECRET` are consistent across files.

This spins up four services:

| Service    | URL                        | Description                  |
|------------|----------------------------|------------------------------|
| Frontend   | http://localhost:3000       | Next.js app (Turbopack HMR) |
| Backend    | http://localhost:8000       | Django REST API              |
| Keycloak   | http://localhost:8080       | OIDC identity provider       |
| PostgreSQL | localhost:5432              | Database                     |

Startup order is managed automatically — Postgres → Keycloak → Django → Frontend.

Keycloak takes ~30-60 seconds on first boot. The frontend waits for Django, which waits for Keycloak.

## Keycloak Setup

After the first boot you need to create a realm and client for the frontend.

1. Open http://localhost:8080 and log in with `admin` / `admin`
2. Create a new realm called `dataagentx`
3. Inside the realm, create a client:
   - Client ID: `dataagentx-frontend`
   - Client type: OpenID Connect
   - Root URL: `http://localhost:3000`
   - Valid redirect URIs: `http://localhost:3000/*`
   - Web origins: `http://localhost:3000`
   - Client authentication: Off (public client)
4. Create a test user in the realm and set a password
5. (Optional) Add client roles under `dataagentx-frontend` following the `{resource}:{action}` convention (e.g. `data.sources:view`, `*:*` for superadmin)

## Frontend-Only Development

If you only need the frontend with mock data (no backend/Keycloak required):

```bash
cd frontend

# 1. Install dependencies
npm install

# 2. Copy environment file
cp .env.example .env.local

# 3. Start dev server
npm run dev
```

The app runs at http://localhost:3000 with Turbopack hot reload.

All API data is served by the built-in mock data layer — no backend connection needed. Auth redirects will fail without Keycloak, but you can navigate directly to any page route for UI development.

### Environment Variables

| Variable                          | Default                    | Description                |
|-----------------------------------|----------------------------|----------------------------|
| `NEXT_PUBLIC_KEYCLOAK_URL`        | `http://localhost:8080`    | Keycloak server URL        |
| `NEXT_PUBLIC_KEYCLOAK_REALM`      | `dataagentx`               | Keycloak realm name        |
| `NEXT_PUBLIC_KEYCLOAK_CLIENT_ID`  | `dataagentx-frontend`      | Keycloak public client ID  |
| `NEXT_PUBLIC_APP_URL`             | `http://localhost:3000`    | App URL for OIDC redirects |

## Backend-Only Development

```bash
cd backend

# 1. Create a virtual environment
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. Set environment variables (or use a .env file)
export DB_HOST=localhost DB_NAME=dataagentx DB_USER=dataagentx DB_PASSWORD=dataagentx

# 4. Run migrations
python manage.py migrate

# 5. Start dev server
python manage.py runserver
```

The API runs at http://localhost:8000. Requires a running PostgreSQL instance (use `docker compose up postgres` if needed).

## Useful Commands

```bash
# Start only infrastructure (Postgres + Keycloak)
docker compose up postgres keycloak

# Rebuild a single service
docker compose up --build frontend

# View logs for a service
docker compose logs -f frontend

# Stop everything and remove volumes
docker compose down -v

# Run frontend linting
cd frontend && npm run lint

# Run frontend production build
cd frontend && npm run build
```

## Project Structure

```
dataagentx/
├── backend/              # Django REST API
│   ├── config/           # Django settings, URLs, WSGI
│   ├── core/             # Auth, middleware, providers
│   ├── agents/           # Agents module
│   ├── data/             # Data module
│   ├── pipelines/        # Pipelines module
│   └── ...               # Other domain modules
├── frontend/             # Next.js 16 App Router
│   ├── app/              # Route pages
│   │   ├── (auth)/       # Login, callback, error pages
│   │   └── (authenticated)/ # All 65 section pages
│   ├── components/       # UI and layout components
│   │   ├── layout/       # AppShell, SideNav, TopBar, etc.
│   │   ├── providers/    # Auth, Theme, Toast providers
│   │   └── ui/           # Shared components (DataTable, etc.)
│   ├── hooks/            # Custom React hooks
│   ├── lib/              # Utilities, schemas, mock data
│   │   ├── api/          # API client and types
│   │   ├── auth/         # Auth types and Keycloak config
│   │   ├── mock/         # Mock data service and generators
│   │   ├── rbac/         # Permission utilities
│   │   └── schemas/      # Zod validation schemas
│   └── stores/           # Zustand state stores
├── docs/                 # Documentation
└── docker-compose.yml    # Full stack orchestration
```

## Troubleshooting

**Keycloak won't start:** It needs the Postgres healthcheck to pass first. Wait ~15 seconds after Postgres is ready, or check logs with `docker compose logs keycloak`.

**Frontend can't reach Keycloak:** When running via Docker Compose, the frontend container uses `http://keycloak:8080` (internal network). Your browser needs `http://localhost:8080`. For local dev outside Docker, use `http://localhost:8080` in `.env.local`.

**Port conflicts:** If ports 3000, 5432, 8000, or 8080 are in use, stop the conflicting process or change the port mapping in `docker-compose.yml`.

**Node modules issues:** If you see dependency errors after pulling, delete `node_modules` and `package-lock.json` in `frontend/`, then run `npm install` again.
