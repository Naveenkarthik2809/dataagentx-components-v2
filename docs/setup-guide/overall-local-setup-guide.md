# Local Development Setup Guide

This guide walks you through setting up the DataAgentX development environment on your local machine. By the end, you'll have all required tools installed, cluster access configured, and the full application stack running locally for development.

## Prerequisites

The following CLI tools are required to develop, build, and deploy the DataAgentX platform. Ensure each tool meets the minimum version listed below.

| Tool | Minimum Version | Purpose |
|------|----------------|---------|
| doctl | v1.100+ | DigitalOcean CLI for cluster and registry management |
| kubectl | v1.28+ | Kubernetes cluster management |
| Docker | v24+ | Container runtime for building and running images |
| Node.js | v20+ | JavaScript runtime for the frontend |
| Python | v3.12+ | Python runtime for the backend |

### Verify Installed Versions

Run these commands to check your current versions:

```bash
doctl version
kubectl version --client
docker --version
node --version
python3 --version
```

### Installation Commands

#### doctl (DigitalOcean CLI)

**macOS (Homebrew):**

```bash
brew install doctl
```

**Linux (snap):**

```bash
sudo snap install doctl
```

**Linux (manual download):**

```bash
cd /tmp
curl -sL https://github.com/digitalocean/doctl/releases/download/v1.104.0/doctl-1.104.0-linux-amd64.tar.gz | tar -xzv
sudo mv doctl /usr/local/bin/
```

---

#### kubectl

**macOS (Homebrew):**

```bash
brew install kubectl
```

**Linux (apt):**

```bash
sudo apt-get update
sudo apt-get install -y apt-transport-https ca-certificates curl
curl -fsSL https://pkgs.k8s.io/core:/stable:/v1.30/deb/Release.key | sudo gpg --dearmor -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg
echo 'deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/v1.30/deb/ /' | sudo tee /etc/apt/sources.list.d/kubernetes.list
sudo apt-get update
sudo apt-get install -y kubectl
```

---

#### Docker

**macOS (Homebrew):**

```bash
brew install --cask docker
```

After installation, open Docker Desktop from Applications to complete setup.

**Linux (apt — Ubuntu/Debian):**

```bash
# Remove old versions
sudo apt-get remove docker docker-engine docker.io containerd runc

# Install prerequisites
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg

# Add Docker GPG key and repository
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# Install Docker Engine
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Add your user to the docker group (avoids needing sudo)
sudo usermod -aG docker $USER
```

Log out and back in for the group change to take effect.

---

#### Node.js

**macOS (Homebrew):**

```bash
brew install node@20
```

**Linux (NodeSource):**

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

---

#### Python

**macOS (Homebrew):**

```bash
brew install python@3.12
```

**Linux (deadsnakes PPA — Ubuntu):**

```bash
sudo add-apt-repository ppa:deadsnakes/ppa
sudo apt-get update
sudo apt-get install -y python3.12 python3.12-venv python3.12-dev
```

---

### Upgrade Commands

If a tool is already installed but below the minimum version, use these commands to upgrade.

#### Upgrade doctl

**macOS:**

```bash
brew upgrade doctl
```

**Linux (snap):**

```bash
sudo snap refresh doctl
```

#### Upgrade kubectl

**macOS:**

```bash
brew upgrade kubectl
```

**Linux (apt):**

```bash
sudo apt-get update
sudo apt-get install -y kubectl
```

#### Upgrade Docker

**macOS:**

Update Docker Desktop via the application's built-in update mechanism, or:

```bash
brew upgrade --cask docker
```

**Linux (apt):**

```bash
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

#### Upgrade Node.js

**macOS:**

```bash
brew upgrade node@20
```

**Linux (NodeSource):**

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

#### Upgrade Python

**macOS:**

```bash
brew upgrade python@3.12
```

**Linux (deadsnakes PPA):**

```bash
sudo apt-get update
sudo apt-get install -y python3.12
```

---

> **Next:** Once all prerequisites are installed, proceed to [DigitalOcean Authentication and Cluster Access](#digitalocean-authentication-and-cluster-access) below.

## DigitalOcean Authentication and Cluster Access

After installing the prerequisites, configure access to the DigitalOcean platform, Kubernetes cluster, and container registry.

### Step 1: Authenticate to DigitalOcean

Run the following command to authenticate the `doctl` CLI with your DigitalOcean account:

```bash
doctl auth init
```

You will be prompted to enter a DigitalOcean API token. Obtain your personal access token from the [DigitalOcean API Tokens page](https://cloud.digitalocean.com/account/api/tokens). The token requires both read and write scopes.

**Verification:**

```bash
doctl account get
```

This should display your account email and status. If you see account details, authentication was successful.

---

### Step 2: Save Kubernetes Cluster Kubeconfig

Download and merge the kubeconfig for the DataAgentX Kubernetes cluster:

```bash
doctl kubernetes cluster kubeconfig save dataagentx-k8s
```

This adds the cluster credentials to your local `~/.kube/config` file and sets `dataagentx-k8s` as the current context.

**Verification:**

```bash
kubectl config current-context
```

Expected output:

```
do-nyc1-dataagentx-k8s
```

Additionally, confirm you can reach the cluster:

```bash
kubectl get namespaces
```

You should see the project namespaces listed: `dataagentx-dev`, `dataagentx-stage`, and `dataagentx`.

---

### Step 3: Log into the Container Registry

Authenticate Docker with the DigitalOcean container registry so you can pull and push images:

```bash
doctl registry login
```

This configures Docker credentials for `registry.digitalocean.com`.

**Verification:**

```bash
docker pull registry.digitalocean.com/msquare-container-registry/fastapi-backend:dev
```

If the pull succeeds (or shows "image is up to date"), your registry access is working correctly. You can also verify with:

```bash
doctl registry repository list-v2
```

This lists all repositories in the container registry.

---

> **Next:** Once authentication is configured, proceed to [Environment Configuration](#environment-configuration) below.

## Environment Configuration

The application uses environment files to configure services locally. Each developer maintains their own `env/local.env` file (git-ignored) based on the shared template.

### Creating Your Local Environment File

Copy the example template to create your local configuration:

```bash
cp env/example.env env/local.env
```

Open `env/local.env` in your editor and fill in the required values. The sections below describe each variable group and indicate which values you must supply versus which have sensible defaults.

### Variable Groups

#### LLM Configuration

Variables for connecting to AI model providers.

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `LLM_OPENAI_BASE_URL` | No | `https://api.openai.com/v1` | OpenAI API base URL |
| `LLM_ANTHROPIC_BASE_URL` | No | `https://api.anthropic.com` | Anthropic API base URL |
| `LLM_GOOGLE_BASE_URL` | No | `https://generativelanguage.googleapis.com` | Google Generative AI base URL |
| `ENCRYPTION_KEY` | Yes | — | Encryption key for storing API keys securely |

> **Note:** The base URLs have defaults that point to the official provider endpoints. You only need to change these if you're using a proxy or self-hosted model server. The `ENCRYPTION_KEY` must be generated — it is used to encrypt user-supplied API keys at rest.

---

#### DigitalOcean Spaces (Object Storage)

Credentials for DigitalOcean Spaces, used for file and object storage.

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DO_SPACES_KEY` | Yes | — | DigitalOcean Spaces access key |
| `DO_SPACES_SECRET` | Yes | — | DigitalOcean Spaces secret key |
| `DO_SPACES_REGION` | No | `blr1` | Spaces region (Bangalore) |

> **Note:** Obtain your Spaces access key and secret from the DigitalOcean control panel under **API → Spaces Keys**. The region defaults to `blr1` and typically does not need to change for local development.

---

#### Supabase / Database Connection

Connection settings for the PostgreSQL database (hosted on Supabase in deployed environments, or a local Docker container for development).

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DB_NAME` | No | `dataagentx` | PostgreSQL database name |
| `DB_USER` | No | `dataagentx` | Database user |
| `DB_PASSWORD` | Yes | — | Database password |
| `DB_HOST` | No | `postgres` | Database host (use `localhost` if running PostgreSQL outside Docker) |
| `DB_PORT` | No | `5432` | Database port |
| `KEYCLOAK_SERVER_URL` | No | `http://keycloak:8080` | Keycloak server URL for backend token validation |
| `KEYCLOAK_REALM` | No | `dataagentx` | Keycloak realm name |
| `KEYCLOAK_CLIENT_ID` | No | `dataagentx-backend` | Backend client ID in Keycloak |
| `KEYCLOAK_CLIENT_SECRET` | Yes | — | Backend client secret from Keycloak |

> **Note:** For local Docker Compose development, the defaults for `DB_HOST` and `KEYCLOAK_SERVER_URL` work as-is. If you run PostgreSQL or Keycloak directly on your host, update the host values to `localhost`.

---

#### FastAPI / Django Settings

Core application server configuration.

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DJANGO_SECRET_KEY` | Yes | — | Secret key for cryptographic signing (generate a random string) |
| `DJANGO_DEBUG` | No | `True` | Enable debug mode (set to `False` in production) |
| `DJANGO_ALLOWED_HOSTS` | No | `*` | Comma-separated list of allowed hostnames |
| `CORS_ALLOW_ALL_ORIGINS` | No | `True` | Allow all CORS origins in development |

> **Note:** For local development, the defaults for `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, and `CORS_ALLOW_ALL_ORIGINS` are appropriate. You must generate a unique `DJANGO_SECRET_KEY` — use `python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"` or any random string generator.

---

### Summary: What You Must Supply

Before starting the application, ensure these values are set in your `env/local.env`:

| Variable | Where to Get It |
|----------|----------------|
| `DJANGO_SECRET_KEY` | Generate locally (see command above) |
| `DB_PASSWORD` | From team lead or use a local password for Docker Compose |
| `KEYCLOAK_CLIENT_SECRET` | From Keycloak admin console (dev environment) |
| `ENCRYPTION_KEY` | Generate locally |
| `DO_SPACES_KEY` | DigitalOcean control panel → API → Spaces Keys |
| `DO_SPACES_SECRET` | DigitalOcean control panel → API → Spaces Keys |

All other variables have working defaults for local development.

---

> **Next:** Once your environment file is configured, proceed to [Running the FastAPI Backend](#running-the-fastapi-backend) below.

## Running the FastAPI Backend

This section covers running the FastAPI backend service directly on your machine for local development.

### Step 1: Create a Python Virtual Environment

From the repository root, create and activate a virtual environment using Python 3.12:

```bash
python3.12 -m venv .venv
source .venv/bin/activate
```

Your terminal prompt should now show `(.venv)` indicating the virtual environment is active.

> **Tip:** Always activate the virtual environment before installing packages or running the backend. If you open a new terminal session, run `source .venv/bin/activate` again.

---

### Step 2: Install Dependencies

Install the backend Python dependencies:

```bash
pip install -r backend/requirements.txt
```

This installs FastAPI, uvicorn, the Temporal SDK, database drivers, and all other backend dependencies.

---

### Step 3: Start the Development Server

Navigate to the `backend/` directory and start the FastAPI server with hot-reload enabled:

```bash
cd backend
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

The `--reload` flag enables automatic restart when source files change, which is ideal for development.

You should see output similar to:

```
INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)
INFO:     Started reloader process [xxxxx] using StatReload
```

---

### Step 4: Verify the Health Check

Confirm the backend is running correctly by hitting the liveness health endpoint:

```bash
curl http://localhost:8000/health/live
```

A successful response indicates the server is up and accepting requests:

```json
{"status": "ok"}
```

If you receive a connection error, verify that:
- The virtual environment is activated
- Dependencies installed without errors
- Port 8000 is not in use by another process
- Your `env/local.env` file is properly configured (see [Environment Configuration](#environment-configuration))

---

> **Next:** Once the backend is running, proceed to [Running the Next.js Frontend](#running-the-nextjs-frontend) below.

## Running the Next.js Frontend

### Step 1: Navigate to the Frontend Directory

From the repository root, change into the frontend project:

```bash
cd frontend
```

### Step 2: Install Dependencies

Install all Node.js dependencies:

```bash
npm install
```

This reads `package.json` and installs the required packages into `node_modules/`.

### Step 3: Start the Development Server

Launch the Next.js development server:

```bash
npm run dev
```

This starts the frontend with Turbopack enabled, serving on port 3000.

### Step 4: Verify the Frontend is Running

Open your browser and navigate to:

```
http://localhost:3000
```

You should see the DataAgentX frontend application load. If the page renders without errors, the frontend is running correctly.

---

> **Next:** Once the frontend is running, proceed to [Temporal Local Development Setup](#temporal-local-development-setup) below.

## Running Temporal Locally

Temporal provides durable workflow orchestration for background processing in DataAgentX. The services must be started in a specific order due to their dependencies.

### Startup Order

The following startup order **must** be followed — each service depends on the previous one being healthy before it can start.

#### Step 1: Start PostgreSQL (port 5432)

PostgreSQL stores Temporal's workflow state. Start it first via Docker Compose:

```bash
docker compose up -d postgres
```

Wait for the health check to pass before proceeding:

```bash
docker compose ps postgres
```

**Verification:**

```bash
docker compose exec postgres pg_isready -U dataagentx
```

Expected output:

```
/var/run/postgresql:5432 - accepting connections
```

You can also verify the port is accessible from your host:

```bash
psql -h localhost -p 5432 -U dataagentx -c "SELECT 1;"
```

---

#### Step 2: Start Temporal Server (port 7233)

The Temporal server handles workflow scheduling, task queues, and state management. It connects to PostgreSQL for persistence.

```bash
docker compose up -d temporal
```

The Temporal server uses the `temporalio/auto-setup` image which automatically creates the required database schema on first startup. This may take 20–30 seconds.

**Verification:**

Wait for the container to become healthy:

```bash
docker compose ps temporal
```

The status should show `healthy`. You can also verify gRPC connectivity on port 7233:

```bash
docker compose exec temporal temporal workflow list --namespace default
```

If the server is ready, this returns an empty workflow list (or lists existing workflows). An error indicates the server is still starting up — wait a few seconds and retry.

---

#### Step 3: Start the Temporal UI (port 8088)

The Temporal UI provides a web interface for monitoring workflow executions, viewing task queues, and inspecting workflow history.

```bash
docker compose up -d temporal-ui
```

**Verification:**

Open your browser and navigate to:

```
http://localhost:8088
```

You should see the Temporal Web UI with the default namespace selected. The UI allows you to browse workflows, view execution history, and inspect pending activities.

> **Note:** The Temporal UI runs on port **8088** locally (mapped from the container's internal port 8080) to avoid conflicts with Keycloak which uses port 8080.

---

#### Step 4: Start the Worker

The worker process polls the Temporal server for tasks and executes workflow and activity code. You can run it either via Docker Compose or directly from your local environment.

**Option A — Via Docker Compose:**

```bash
docker compose up -d temporal-worker
```

**Option B — Locally (recommended for development):**

Running the worker locally gives you faster iteration with hot-reload capabilities. From the `backend/` directory with your virtual environment activated:

```bash
cd backend
source venv/bin/activate  # or: . venv/bin/activate
python -m app.temporal.worker
```

When running locally, ensure the following environment variables are set (or present in your `env/local.env`):

```bash
export TEMPORAL_HOST=localhost:7233
export TEMPORAL_NAMESPACE=default
```

**Verification:**

When the worker starts successfully, you should see log output indicating it has connected to the Temporal server and is polling for tasks:

```
Worker started, listening on task queue: ...
```

You can also verify the worker is registered by checking the Temporal UI at `http://localhost:8088` — navigate to the task queue and confirm at least one worker is listed as a poller.

---

### Starting All Temporal Services at Once

If you want to bring up the entire Temporal stack in one command:

```bash
docker compose up -d postgres temporal temporal-ui temporal-worker
```

Docker Compose respects the `depends_on` declarations, so services will start in the correct order and wait for health checks to pass.

---

### Quick Reference

| Service | Port | Health Check |
|---------|------|-------------|
| PostgreSQL | 5432 | `pg_isready -U dataagentx` |
| Temporal Server | 7233 | `temporal workflow list --namespace default` |
| Temporal UI | 8088 | Browser: `http://localhost:8088` |
| Temporal Worker | — | Check logs or Temporal UI task queue pollers |

---

> **Next:** If you encounter issues, see the [Troubleshooting](#troubleshooting) section below.

## Troubleshooting

This section covers common issues you may encounter when running the DataAgentX stack locally, along with their solutions.

---

### FastAPI Backend Issues

#### Port 8000 Already in Use

**Symptom:** Uvicorn fails to start with `[Errno 98] Address already in use` or `[Errno 48] Address already in use`.

**Solution:**

Find and kill the process occupying port 8000:

```bash
# Linux
lsof -i :8000
kill -9 <PID>

# macOS
lsof -i :8000
kill -9 <PID>
```

Alternatively, start the backend on a different port:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
```

---

#### ModuleNotFoundError

**Symptom:** `ModuleNotFoundError: No module named 'fastapi'` (or any other dependency).

**Causes:**
1. Virtual environment is not activated
2. Dependencies were not installed

**Solution:**

Ensure your virtual environment is active and dependencies are installed:

```bash
# Activate the virtual environment
source .venv/bin/activate

# Verify you're using the correct Python
which python
# Should show: /path/to/project/.venv/bin/python

# Reinstall dependencies
pip install -r backend/requirements.txt
```

If you recently switched Python versions, recreate the virtual environment:

```bash
rm -rf .venv
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

---

#### Database Connection Refused

**Symptom:** `ConnectionRefusedError: [Errno 111] Connection refused` when the backend tries to connect to PostgreSQL.

**Causes:**
1. PostgreSQL is not running
2. `DB_HOST` in `env/local.env` is incorrect

**Solution:**

Check if PostgreSQL is running:

```bash
docker compose ps postgres
```

If it's not running, start it:

```bash
docker compose up -d postgres
```

If running PostgreSQL on your host (not Docker), ensure `DB_HOST=localhost` in your `env/local.env`. If using Docker Compose, ensure `DB_HOST=postgres` (the Docker service name).

Verify connectivity:

```bash
psql -h localhost -p 5432 -U dataagentx -c "SELECT 1;"
```

---

#### Keycloak Connection Timeout

**Symptom:** The backend hangs or times out when validating tokens, or the `/health/ready` endpoint reports Keycloak as unreachable.

**Causes:**
1. Keycloak is not running
2. `KEYCLOAK_SERVER_URL` in `env/local.env` points to the wrong host

**Solution:**

Check if Keycloak is running:

```bash
docker compose ps keycloak
```

If not running, start it:

```bash
docker compose up -d keycloak
```

Verify the Keycloak URL is reachable:

```bash
curl http://localhost:8080/realms/dataagentx/.well-known/openid-configuration
```

If running Keycloak in Docker, ensure `KEYCLOAK_SERVER_URL=http://keycloak:8080` in your `env/local.env`. If running the backend outside Docker but Keycloak inside Docker, use `KEYCLOAK_SERVER_URL=http://localhost:8080`.

---

### Next.js Frontend Issues

#### Port 3000 Already in Use

**Symptom:** `Error: listen EADDRINUSE: address already in use :::3000`

**Solution:**

Find and kill the process on port 3000:

```bash
lsof -i :3000
kill -9 <PID>
```

Or start the frontend on a different port:

```bash
PORT=3001 npm run dev
```

---

#### npm install Failures

**Symptom:** `npm install` fails with errors related to node version, native modules, or corrupted packages.

**Node version mismatch:**

Check your Node.js version:

```bash
node --version
```

If below v20, upgrade Node.js (see [Prerequisites](#prerequisites)). If you use `nvm`:

```bash
nvm install 20
nvm use 20
```

**Corrupted npm cache:**

Clear the npm cache and reinstall:

```bash
rm -rf frontend/node_modules
rm -f frontend/package-lock.json
npm cache clean --force
cd frontend
npm install
```

**Native module build failures:**

Ensure you have build tools installed:

```bash
# macOS
xcode-select --install

# Linux (Ubuntu/Debian)
sudo apt-get install -y build-essential
```

---

#### Environment Variable Not Found Errors

**Symptom:** `NEXT_PUBLIC_KEYCLOAK_URL is not defined` or similar errors at build time or runtime.

**Solution:**

Next.js requires `NEXT_PUBLIC_*` variables to be available at build time. For local development, create a `.env.local` file in the `frontend/` directory:

```bash
cd frontend
cat > .env.local << 'EOF'
NEXT_PUBLIC_KEYCLOAK_URL=http://localhost:8080
NEXT_PUBLIC_KEYCLOAK_REALM=dataagentx
NEXT_PUBLIC_KEYCLOAK_CLIENT_ID=dataagentx-frontend
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
EOF
```

After creating or modifying `.env.local`, restart the development server for changes to take effect.

---

### Temporal Issues

#### Worker Can't Connect to Temporal Server

**Symptom:** `Failed to connect to Temporal server` or `Connection refused` when starting the worker.

**Causes:**
1. Temporal server is not running
2. `TEMPORAL_HOST` environment variable points to the wrong address

**Solution:**

Verify the Temporal server is running and healthy:

```bash
docker compose ps temporal
```

If not running or unhealthy, start it:

```bash
docker compose up -d temporal
```

When running the worker locally (outside Docker), ensure the host is set correctly:

```bash
export TEMPORAL_HOST=localhost:7233
```

If running the worker inside Docker Compose, use the service name:

```bash
TEMPORAL_HOST=temporal:7233
```

Test gRPC connectivity:

```bash
docker compose exec temporal temporal workflow list --namespace default
```

---

#### PostgreSQL Not Ready When Temporal Starts

**Symptom:** Temporal server container exits or restarts repeatedly with database connection errors in logs.

**Solution:**

Always start PostgreSQL first and wait for it to be healthy before starting Temporal:

```bash
# Start PostgreSQL and wait for health check
docker compose up -d postgres
docker compose exec postgres pg_isready -U dataagentx

# Only then start Temporal
docker compose up -d temporal
```

If Temporal is already in a crash loop, restart it after PostgreSQL is healthy:

```bash
docker compose restart temporal
```

Check Temporal logs for specific errors:

```bash
docker compose logs temporal --tail 50
```

---

#### Workflow Stuck in "Running" State

**Symptom:** A workflow shows as "Running" in the Temporal UI but makes no progress.

**Causes:**
1. No worker is polling the task queue
2. The worker crashed or disconnected
3. An activity is timing out silently

**Solution:**

Check if a worker is registered on the task queue:
1. Open the Temporal UI at `http://localhost:8088`
2. Navigate to the workflow's task queue
3. Verify at least one worker is listed as a poller

If no worker is polling, start the worker:

```bash
cd backend
source .venv/bin/activate
python -m app.temporal.worker
```

If the worker is running but the workflow is stuck on an activity, check the workflow history in the Temporal UI for activity timeout or failure events. You may need to increase the activity's `start_to_close_timeout` or fix the activity implementation.

To terminate a stuck workflow:

```bash
docker compose exec temporal temporal workflow terminate --workflow-id <WORKFLOW_ID> --namespace default
```

---

### General Issues

#### Port Conflict Resolution

To find what process is using a specific port and free it up:

```bash
# Find the process using a port (replace PORT_NUMBER)
lsof -i :PORT_NUMBER

# Example output:
# COMMAND   PID   USER   FD   TYPE DEVICE SIZE/OFF NODE NAME
# node    12345  user   23u  IPv6 123456      0t0  TCP *:3000 (LISTEN)

# Kill the process by PID
kill -9 <PID>
```

Common ports used by DataAgentX services:

| Port | Service |
|------|---------|
| 3000 | Next.js Frontend |
| 5432 | PostgreSQL |
| 7233 | Temporal Server (gRPC) |
| 8000 | FastAPI Backend |
| 8080 | Keycloak |
| 8088 | Temporal UI |

---

#### Docker Daemon Not Running

**Symptom:** `Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?`

**Solution:**

**macOS:**

Open Docker Desktop from your Applications folder. Wait for the whale icon in the menu bar to stop animating (indicates Docker is ready).

**Linux:**

Start the Docker service:

```bash
sudo systemctl start docker
```

To enable Docker to start on boot:

```bash
sudo systemctl enable docker
```

Verify Docker is running:

```bash
docker info
```

---

#### kubectl Context Not Set Correctly

**Symptom:** `kubectl` commands return errors like `The connection to the server localhost:8080 was refused` or resources from the wrong cluster are shown.

**Solution:**

Check your current context:

```bash
kubectl config current-context
```

If it doesn't show `do-nyc1-dataagentx-k8s`, switch to the correct context:

```bash
kubectl config use-context do-nyc1-dataagentx-k8s
```

If the context doesn't exist, re-save the kubeconfig:

```bash
doctl kubernetes cluster kubeconfig save dataagentx-k8s
```

Verify cluster connectivity:

```bash
kubectl get namespaces
```

You should see `dataagentx-dev`, `dataagentx-stage`, and `dataagentx` in the list.

---

## Related Documents

- [Architecture Overview](./architecture-overview.md) — System components and data flow
- [Backend Development Guide](./backend-development-guide.md) — FastAPI patterns and conventions
- [Frontend Development Guide](./frontend-development-guide.md) — Next.js patterns and conventions
- [Temporal Workflow Guide](./temporal-workflow-guide.md) — Workflow development and operations
