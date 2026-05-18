# First-Day Checklist

Welcome to the DataAgentX team! This checklist ensures you have all the access and tooling needed to start contributing. Work through each section in order — verification commands confirm each step succeeded before you move on.

## 1. Access Checklist

Confirm you have access to each of the following. If any are missing, see [Who to Contact](#who-to-contact) below.

- [ ] **GitHub repository access** — You can clone `dataagentx-backend` and push to feature branches
- [ ] **DigitalOcean account and CLI auth** — You have a DigitalOcean team invite and can authenticate with `doctl`
- [ ] **kubectl cluster access** — Your kubeconfig is configured for the `dataagentx-k8s` cluster
- [ ] **Docker registry credentials** — You can pull/push images to `registry.digitalocean.com/msquare-container-registry`
- [ ] **Environment secret files access** — You have access to the shared secret files (env directory templates and production secrets)
- [ ] **Keycloak dev admin credentials** — You have admin credentials for the dev Keycloak instance at `auth-dev.dataagentx.ai`

## 2. Setup Steps

Follow these steps in order. Each step links to the relevant guide for detailed instructions.

### Step 1: Understand the Architecture

Read the [Architecture Overview](./architecture-overview.md) to understand how all system components fit together — services, databases, deployment environments, and authentication flow.

### Step 2: Install Prerequisites and Configure Access

Follow the [Local Setup Guide](./local-setup-guide.md) to install required CLI tools and configure cloud access:

1. Install doctl, kubectl, Docker, Node.js, and Python (see prerequisites section)
2. Authenticate to DigitalOcean: `doctl auth init`
3. Save kubeconfig: `doctl kubernetes cluster kubeconfig save dataagentx-k8s`
4. Log into the container registry: `doctl registry login`
5. Copy and configure environment files from `env/example.env`

### Step 3: Run the Application Locally

Using the [Local Setup Guide](./local-setup-guide.md), get the full stack running:

1. Start all services with Docker Compose, or run individual services for targeted development
2. Verify the backend health endpoint responds
3. Verify the frontend loads in your browser

### Step 4: Learn the Development Stack

Read the guides relevant to your work:

- [Backend Development Guide](./backend-development-guide.md) — FastAPI patterns, authentication, routing
- [Frontend Development Guide](./frontend-development-guide.md) — Next.js structure, components, testing
- [Temporal Workflow Guide](./temporal-workflow-guide.md) — Workflow and activity development, operations

### Step 5: Understand the Contribution Process

Read the [Contribution Guide](./contribution-guide.md) to learn the branching strategy, PR process, testing expectations, and CI/CD pipeline.

## 3. Verification Commands

Run these commands to confirm your setup is complete. Each should succeed without errors.

### GitHub Access

```bash
git clone git@github.com:<org>/dataagentx-backend.git
# Expected: Repository clones successfully
```

### DigitalOcean CLI

```bash
doctl account get
# Expected: Displays your account email and team info
```

### Kubernetes Cluster Access

```bash
kubectl get namespaces | grep dataagentx
# Expected: Lists dataagentx-dev, dataagentx-stage, dataagentx namespaces
```

### Docker Registry

```bash
doctl registry login
docker pull registry.digitalocean.com/msquare-container-registry/fastapi-backend:dev
# Expected: Image pulls successfully (or "already up to date")
```

### Local Backend Health Check

```bash
curl http://localhost:8000/health/live
# Expected: Returns a successful JSON response
```

### Local Frontend

```bash
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000
# Expected: Returns 200
```

### kubectl Dev Namespace Access

```bash
kubectl get pods -n dataagentx-dev
# Expected: Lists running pods in the dev namespace
```

## 4. Who to Contact

If you're blocked on any access or setup step, reach out to the following:

| Issue | Contact | Channel |
|-------|---------|---------|
| GitHub repository access | Engineering Lead | Slack: #engineering |
| DigitalOcean account invite | DevOps / Infrastructure Lead | Slack: #devops |
| kubectl / cluster access | DevOps / Infrastructure Lead | Slack: #devops |
| Docker registry credentials | DevOps / Infrastructure Lead | Slack: #devops |
| Environment secret files | Engineering Lead | Slack: #engineering |
| Keycloak dev admin credentials | Engineering Lead or DevOps | Slack: #engineering |
| General onboarding questions | Your onboarding buddy or Engineering Lead | Slack: #onboarding |

---

## Related Documents

- [Architecture Overview](./architecture-overview.md)
- [Local Setup Guide](./local-setup-guide.md)
- [Backend Development Guide](./backend-development-guide.md)
- [Frontend Development Guide](./frontend-development-guide.md)
- [Temporal Workflow Guide](./temporal-workflow-guide.md)
- [Contribution Guide](./contribution-guide.md)
