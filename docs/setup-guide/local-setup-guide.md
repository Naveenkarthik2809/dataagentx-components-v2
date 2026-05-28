# Local Development Setup (Developer Guide)

Quick setup for developers on Windows. Get the full DataAgentX stack running in under 10 minutes.

---

## Step 1 — Install Ubuntu (WSL) on Windows

Open PowerShell as Administrator and run:

```powershell
wsl --install -d Ubuntu
```

Restart your PC when prompted. After restart, Ubuntu will open and ask you to create a username and password.

**Verify:**

```powershell
wsl --list --verbose
```

You should see `Ubuntu` with state `Running`.

---

## Step 2 — Install Docker Desktop on Windows

1. Download Docker Desktop from: https://www.docker.com/products/docker-desktop/
2. Run the installer
3. During setup, ensure **"Use WSL 2 based engine"** is checked
4. After install, open Docker Desktop
5. Go to **Settings → Resources → WSL Integration**
6. Enable integration with your Ubuntu distro
7. Click **Apply & Restart**

**Verify (inside Ubuntu terminal):**

```bash
docker --version
docker compose version
```

Both should return version numbers. If `docker` command not found, close and reopen your Ubuntu terminal.

---

## Step 3 — Clone the Project Inside Ubuntu

Open Ubuntu terminal (search "Ubuntu" in Start menu) and run:

```bash
cd ~
mkdir -p projects && cd projects
git clone <your-repo-url> dataagentx-backend
cd dataagentx-backend
```

> **Important:** Always work inside the Ubuntu filesystem (`/home/your-user/...`), NOT in `/mnt/c/...`. The WSL filesystem is significantly faster for Docker and Node.js.

---

## Step 4 — Create Your Environment File

```bash
cp env/example.env env/local.env
```

Edit `env/local.env` and fill in required values:

```bash
nano env/local.env
```

The only values you MUST set for local dev:

| Variable | What to Put |
|----------|-------------|
| `DJANGO_SECRET_KEY` | Any random string (e.g. `dev-secret-key-local`) |
| `DB_PASSWORD` | `dataagentx` (matches docker-compose default) |
| `KEYCLOAK_CLIENT_SECRET` | `backend-secret` (matches local Keycloak config) |
| `ENCRYPTION_KEY` | Generate with: `python3 -c "import secrets; print(secrets.token_urlsafe(32))"` |

Everything else has working defaults for local development.

---

## Step 5 — Start the Application

One command to build and run everything:

```bash
docker compose up --build -d
```

This starts:
- **PostgreSQL** (port 5432) — database
- **Keycloak** (port 8080) — authentication
- **FastAPI** (port 8000) — backend API
- **Frontend** (port 3000) — Next.js app
- **Temporal** (port 7233) — workflow orchestration
- **Temporal UI** (port 8088) — workflow monitoring
- **Temporal Worker** — background job processor

First run takes 3-5 minutes (downloading images + building). Subsequent starts are fast.

---

## Step 6 — Verify Everything is Running

```bash
docker compose ps
```

All services should show `healthy` or `running` status.

**Access the app:**

| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:8000/api/docs |
| Keycloak Admin | http://localhost:8080 (admin/admin) |
| Temporal UI | http://localhost:8088 |

---

## Daily Workflow

### Start the stack

```bash
cd ~/projects/dataagentx-backend
docker compose up -d
```

### Stop the stack

```bash
docker compose down
```

### View logs

```bash
# All services
docker compose logs -f

# Specific service
docker compose logs -f fastapi
docker compose logs -f frontend
```

### Rebuild after code changes

Backend and frontend have volume mounts with hot-reload, so most changes are picked up automatically. If you change `requirements.txt`, `package.json`, or `Dockerfile`:

```bash
docker compose up --build -d
```

### Reset database (fresh start)

```bash
docker compose down -v
docker compose up --build -d
```

The `-v` flag removes volumes (deletes all data).

---

## Running Frontend Outside Docker (Optional — Faster HMR)

If you want faster hot-module-replacement for frontend development:

```bash
# Install Node.js 20 in Ubuntu
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Stop the Docker frontend container
docker compose stop frontend

# Run frontend locally
cd frontend
npm install
npm run dev
```

Frontend will be at http://localhost:3000 with faster refresh. Backend still runs in Docker.

---

## Running Backend Outside Docker (Optional — Faster Debugging)

```bash
# Install Python 3.12 in Ubuntu
sudo add-apt-repository ppa:deadsnakes/ppa
sudo apt-get update
sudo apt-get install -y python3.12 python3.12-venv

# Stop the Docker backend container
docker compose stop fastapi

# Run backend locally
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

---

## Troubleshooting

### Docker not found in Ubuntu

Ensure Docker Desktop WSL integration is enabled:
Docker Desktop → Settings → Resources → WSL Integration → Enable Ubuntu

### Ports already in use

```bash
# Find what's using a port
sudo lsof -i :8000

# Kill it
sudo kill -9 <PID>
```

### Keycloak takes too long to start

First boot can take 30-60 seconds. Check health:

```bash
docker compose logs keycloak | tail -20
```

Wait for `Running the server in development mode` message.

### Database connection errors

Ensure PostgreSQL is healthy before other services:

```bash
docker compose up -d postgres
docker compose exec postgres pg_isready -U dataagentx
# Then start the rest
docker compose up -d
```

### Permission denied errors

```bash
# Fix Docker socket permissions
sudo chmod 666 /var/run/docker.sock
```

### Slow file system performance

Make sure your project is in the Ubuntu filesystem (`~/projects/...`), NOT in `/mnt/c/Users/...`. The Windows filesystem through WSL is 10-50x slower.

---

## Port Reference

| Port | Service | Notes |
|------|---------|-------|
| 3000 | Next.js Frontend | Main app UI |
| 5432 | PostgreSQL | Database |
| 7233 | Temporal Server | gRPC (internal) |
| 8000 | FastAPI Backend | API + Swagger docs at /api/docs |
| 8080 | Keycloak | Auth admin at /admin |
| 8088 | Temporal UI | Workflow monitoring |
