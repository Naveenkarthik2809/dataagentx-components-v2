# Architecture Overview

This document provides a high-level overview of the DataAgentX platform architecture. It describes all major system components, their roles, communication ports, and how they relate to each other. Use this as your mental model of the system before diving into any specific codebase area.

## System Components

The DataAgentX platform consists of the following major components working together to deliver a workflow-driven data agent application:

### FastAPI Backend (port 8000)

The core REST API server built with Python and FastAPI. It serves the application logic, handles authentication token validation against Keycloak, orchestrates Temporal workflows via gRPC, and exposes API documentation at `/api/docs` and `/api/redoc`.

### Next.js Frontend (port 3000)

A React-based web application built with Next.js. It provides the user interface for the platform, handles client-side authentication via Keycloak OIDC, and communicates with the FastAPI backend for all data operations.

### Temporal Server (gRPC port 7233)

The workflow orchestration engine that manages durable workflow executions. The FastAPI backend connects to the Temporal server over gRPC to start, signal, and query workflows. It persists workflow state in its dedicated PostgreSQL database.

### Temporal Worker

Executes workflow and activity code defined in the application. The worker polls the Temporal server for tasks on registered task queues and runs the corresponding workflow/activity implementations. Started via `python -m app.temporal.worker`.

### Temporal UI (port 8080)

A web interface for monitoring and managing Temporal workflow executions. It provides visibility into running, completed, and failed workflows, and allows operators to inspect workflow history, terminate executions, and debug issues.

### Keycloak (port 8080)

The identity and access management server acting as the OIDC provider for the platform. It handles user authentication, issues JWT tokens, and manages role-based access control. Both the frontend (for login flows) and the backend (for token validation) integrate with Keycloak.

### PostgreSQL Databases

The platform uses three separate PostgreSQL database instances, each dedicated to a specific service:

| Database | Purpose |
|----------|---------|
| Application database | Stores all application data managed by the FastAPI backend |
| Keycloak database | Stores identity, authentication, and authorization data for Keycloak |
| Temporal database | Stores workflow execution state, history, and visibility data for the Temporal server |

## Deployment Environments

The platform is deployed across three environments, each in its own Kubernetes namespace with dedicated hostnames:

| Environment | Namespace | Frontend | API | Auth | Temporal UI |
|---|---|---|---|---|---|
| Dev | dataagentx-dev | dev.dataagentx.ai | api-dev.dataagentx.ai | auth-dev.dataagentx.ai | temporal-dev.dataagentx.ai |
| Stage | dataagentx-stage | stage.dataagentx.ai | api-stage.dataagentx.ai | auth-stage.dataagentx.ai | temporal-stage.dataagentx.ai |
| Prod | dataagentx | dataagentx.ai | api.dataagentx.ai | auth.dataagentx.ai | — |

Each environment is isolated at the namespace level. The `dev` environment is used for active development and testing, `stage` mirrors production for pre-release validation, and `prod` serves end users.

## Container Registry

All service images are stored in the DigitalOcean container registry:

```
registry.digitalocean.com/msquare-container-registry
```

### Image Tagging Convention

Images follow the `service-name:environment` tagging pattern, where `environment` is one of `dev`, `stage`, or `prod`:

| Image | Description |
|-------|-------------|
| `fastapi-backend:dev` | Backend service for the dev environment |
| `fastapi-backend:stage` | Backend service for the stage environment |
| `fastapi-backend:prod` | Backend service for production |
| `frontend:dev` | Frontend application for the dev environment |
| `frontend:stage` | Frontend application for the stage environment |
| `frontend:prod` | Frontend application for production |

### Pushing and Pulling Images

Authenticate to the registry before pushing or pulling:

```bash
# Log in to the DigitalOcean container registry
doctl registry login
```

Build and push an image:

```bash
# Build the image with the appropriate tag
docker build -t registry.digitalocean.com/msquare-container-registry/fastapi-backend:dev .

# Push to the registry
docker push registry.digitalocean.com/msquare-container-registry/fastapi-backend:dev
```

Pull an image:

```bash
docker pull registry.digitalocean.com/msquare-container-registry/fastapi-backend:dev
```

## Keycloak Realms and RBAC

Keycloak organizes users, roles, and authentication settings into isolated units called **realms**. DataAgentX uses two realms with distinct responsibilities.

### Master Realm

The master realm is reserved for Keycloak server administration only. Admin users in this realm manage the Keycloak instance itself — creating and configuring realms, setting up identity providers, managing server-level settings, and monitoring the Keycloak deployment. Application users never interact with the master realm.

### dataagentx Realm

The `dataagentx` realm is the application realm where all DataAgentX platform users are managed. This realm handles:

- User registration and authentication for the platform
- OIDC client configuration for the frontend and backend
- Role definitions and role-to-user assignments
- Session management and token issuance

All application-level authentication flows (login, logout, token refresh) operate within this realm.

### Role-Based Access Control (RBAC)

The `dataagentx` realm defines three application roles that control what users can do within the platform:

| Role | Access Scope |
|------|-------------|
| Superadmin | Full platform access — manage users, configurations, all data operations, and system settings |
| Editor | Create, modify, and delete data resources — workflows, agents, and configurations |
| Viewer | Read-only access — view dashboards, workflow results, and configurations without modification |

### How Roles Are Assigned and Consumed

Roles are assigned to users within the `dataagentx` realm through the Keycloak admin console (or via the Keycloak Admin API). An administrator navigates to the user's profile in the realm and assigns one or more of the roles above.

When a user authenticates, Keycloak issues a JWT access token that includes the user's assigned roles in the `realm_access` claim. The token payload contains a structure like:

```json
{
  "realm_access": {
    "roles": ["Editor"]
  }
}
```

The FastAPI backend extracts roles from the `realm_access.roles` array in the decoded JWT to make authorization decisions. Route handlers use these roles to permit or deny access to specific endpoints and operations, enforcing the access scopes defined above at the API level.

## Architecture Diagram

The following diagram illustrates how requests flow from the internet through the infrastructure layer into each service, and how services communicate with each other internally.

```mermaid
graph LR
    Internet((Internet)) --> Ingress[Nginx Ingress<br/>TLS Termination]

    %% External traffic routing
    Ingress --> FE[Next.js Frontend<br/>:3000]
    Ingress --> API[FastAPI Backend<br/>:8000]
    Ingress --> KC[Keycloak<br/>:8080]
    Ingress --> TUI[Temporal UI<br/>:8080]

    %% Inter-service communication
    FE -->|OIDC Auth| KC
    API -->|Token Validation| KC
    API -->|gRPC :7233| TS[Temporal Server]
    TS --> TW[Temporal Worker]

    %% Database connections
    API --> PG1[(App PostgreSQL)]
    KC --> PG2[(Keycloak PostgreSQL)]
    TS --> PG3[(Temporal PostgreSQL)]
```

**Diagram key:**

- **Nginx Ingress** terminates TLS and routes external HTTPS traffic to internal services based on hostname rules.
- **Solid arrows** represent the direction of request initiation.
- **Ports shown** are the internal service ports within the Kubernetes cluster.

## Request Flow

A typical authenticated request through the DataAgentX platform follows this lifecycle:

1. **TLS Termination** — The client sends an HTTPS request to a public hostname (e.g., `api-dev.dataagentx.ai`). Nginx Ingress terminates TLS and forwards the plain HTTP request to the appropriate backend service.

2. **Authentication (Frontend)** — For browser-based access, the Next.js frontend redirects unauthenticated users to Keycloak's OIDC authorization endpoint. After login, Keycloak issues a JWT access token via the callback flow.

3. **API Request with Token** — The frontend includes the JWT access token in the `Authorization` header when calling the FastAPI backend.

4. **Token Validation (Backend)** — The FastAPI backend validates the JWT by fetching Keycloak's JWKS public keys (with caching). It extracts user identity and roles from the token claims (`realm_access` and `resource_access`).

5. **Business Logic and Workflow Orchestration** — If the request triggers a long-running operation, the backend starts a Temporal workflow via gRPC on port 7233. The Temporal server persists the workflow state in its PostgreSQL database and dispatches tasks to the Temporal Worker.

6. **Data Persistence** — The FastAPI backend reads from and writes to the application PostgreSQL database. Keycloak manages its own identity data in a separate PostgreSQL instance.

7. **Response** — The response travels back through Nginx Ingress to the client over the established TLS connection.

---

## Related Documents

- [Local Setup Guide](./local-setup-guide.md) — Set up your local development environment
- [Backend Development Guide](./backend-development-guide.md) — FastAPI patterns and conventions
- [Frontend Development Guide](./frontend-development-guide.md) — Next.js patterns and conventions
- [Temporal Workflow Guide](./temporal-workflow-guide.md) — Workflow development and operations
