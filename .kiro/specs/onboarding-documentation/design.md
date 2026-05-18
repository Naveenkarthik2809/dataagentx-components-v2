# Design Document: Onboarding Documentation

## Overview

This design describes the structure, content organization, and delivery approach for comprehensive onboarding documentation for the DataAgentX development team. The documentation will be a set of interconnected markdown files within the repository's `docs/` directory, providing a single source of truth for architecture understanding, local development setup, backend/frontend development patterns, Temporal workflow development, and contribution guidelines.

The documentation targets new developers joining the team, enabling them to become productive contributors within their first week. It replaces scattered tribal knowledge with structured, version-controlled guides that evolve alongside the codebase.

### Design Decisions

1. **Markdown in-repo over external wiki**: Documentation lives in `docs/` alongside the code so it stays in sync with changes via the same PR process. No external tool dependency.
2. **Modular file structure**: Each major topic gets its own file rather than one monolithic document. This allows targeted updates and easier navigation.
3. **Mermaid for diagrams**: Text-based diagrams render natively in GitHub and are diffable in PRs, unlike image files.
4. **Progressive disclosure**: Documents start with high-level overviews before diving into details, so developers can orient themselves quickly.

## Architecture

The documentation system is organized as a collection of markdown files within the existing `docs/` directory. Each file addresses a specific domain of knowledge required for onboarding.

### File Structure

```
docs/
├── README.md                          # Entry point / table of contents
├── architecture-overview.md           # System components and data flow
├── local-setup-guide.md               # Environment setup (replaces existing)
├── backend-development-guide.md       # FastAPI patterns and conventions
├── frontend-development-guide.md      # Next.js patterns and conventions
├── temporal-workflow-guide.md          # Temporal development and operations
├── contribution-guide.md              # Git workflow, CI/CD, code review
└── first-day-checklist.md             # Quick-start checklist for day one
```

### Navigation Flow

```mermaid
graph TD
    A[docs/README.md<br/>Entry Point] --> B[architecture-overview.md]
    A --> C[local-setup-guide.md]
    A --> D[backend-development-guide.md]
    A --> E[frontend-development-guide.md]
    A --> F[temporal-workflow-guide.md]
    A --> G[contribution-guide.md]
    A --> H[first-day-checklist.md]
    
    H -->|"Step 1: Understand"| B
    H -->|"Step 2: Set up"| C
    H -->|"Step 3: Learn stack"| D
    H -->|"Step 3: Learn stack"| E
    H -->|"Step 4: Workflows"| F
    H -->|"Step 5: Contribute"| G
```

## Components and Interfaces

### Component 1: Documentation Entry Point (`docs/README.md`)

**Purpose**: Serves as the table of contents and navigation hub for all onboarding documentation.

**Content Structure**:
- Welcome message and documentation purpose
- Ordered reading path for new developers
- Quick links to each guide with one-line descriptions
- Links to external resources (Temporal UI, Keycloak admin, API docs)

### Component 2: Architecture Overview (`docs/architecture-overview.md`)

**Purpose**: Provides a mental model of the entire DataAgentX platform before developers touch code.

**Content Structure**:
- System component inventory (FastAPI, Next.js, Temporal, Keycloak, PostgreSQL instances)
- Mermaid architecture diagram showing request flow through Nginx Ingress with TLS termination
- Inter-service communication paths (Frontend→Keycloak OIDC, FastAPI→Temporal gRPC, FastAPI→Keycloak token validation)
- Deployment environments table (dev/stage/prod with namespaces and hostnames)
- Container registry and image tagging conventions
- Keycloak realm structure and RBAC model (Superadmin, Editor, Viewer)

**Key Diagram**:
```mermaid
graph LR
    Internet --> Ingress[Nginx Ingress<br/>TLS Termination]
    Ingress --> FE[Next.js Frontend<br/>:3000]
    Ingress --> API[FastAPI Backend<br/>:8000]
    Ingress --> KC[Keycloak<br/>:8080]
    Ingress --> TUI[Temporal UI<br/>:8080]
    
    FE -->|OIDC Auth| KC
    API -->|Token Validation| KC
    API -->|gRPC :7233| TS[Temporal Server]
    TS --> TW[Temporal Worker]
    
    API --> PG1[(App PostgreSQL)]
    KC --> PG2[(Keycloak PostgreSQL)]
    TS --> PG3[(Temporal PostgreSQL)]
```

### Component 3: Local Setup Guide (`docs/local-setup-guide.md`)

**Purpose**: Step-by-step instructions to get the full development environment running locally.

**Content Structure**:
- Prerequisites table with CLI tools, minimum versions, and install commands (macOS + Linux)
- DigitalOcean authentication and cluster access setup
- Environment file configuration from `env/example.env` template
- Docker Compose full-stack startup (quick path)
- Individual service startup for targeted development:
  - FastAPI backend (venv, requirements, uvicorn)
  - Next.js frontend (npm install, npm run dev)
  - Temporal stack (PostgreSQL → Temporal server → Worker)
- Health check verification steps
- Troubleshooting section

### Component 4: Backend Development Guide (`docs/backend-development-guide.md`)

**Purpose**: Documents FastAPI application patterns so developers can contribute backend features consistently.

**Content Structure**:
- Application module layout (`app/config`, `app/core`, `app/models`, `app/routers`, `app/schemas`, `app/services`, `app/temporal`)
- ROUTER_REGISTRY pattern for dynamic router registration with versioned prefixes
- CORS middleware configuration
- Keycloak JWT integration (RS256, JWKS endpoint, key caching, UserContext dependency)
- Role extraction from `realm_access` and `resource_access` claims
- API documentation endpoints (`/api/docs`, `/api/redoc`)
- Health check endpoints and their Kubernetes probe mapping
- Settings class pattern with `os.environ` lookups
- Authentication-exempt paths and patterns for adding new routes
- Environment variable injection via `envFrom` with `secretRef`

### Component 5: Frontend Development Guide (`docs/frontend-development-guide.md`)

**Purpose**: Documents Next.js application patterns so developers can contribute frontend features consistently.

**Content Structure**:
- App directory structure with route groups (`(auth)` and `(authenticated)`)
- Component organization by feature domain with shared `ui/` folder
- Hooks, stores (Zustand), and lib directory conventions
- Authentication flow (Keycloak OIDC with `jose` library)
- UI technology stack reference table
- Testing setup (Vitest + jsdom + React Testing Library + fast-check)
- Path alias convention (`@` → project root)
- Production build process (Dockerfile.prod multi-stage)
- Build arguments for environment-specific deployments

### Component 6: Temporal Workflow Guide (`docs/temporal-workflow-guide.md`)

**Purpose**: Enables developers to create, test, and operate Temporal workflows.

**Content Structure**:
- Temporal architecture within DataAgentX (server, PostgreSQL, worker, UI)
- Creating workflows (`@workflow.defn` in `app.temporal.workflows/`)
- Creating activities (`@activity.defn` in `app.temporal.activities/`)
- Task queue constants (`app.temporal.task_queues`)
- Worker registration pattern
- Triggering workflows from application code via `get_temporal_client()`
- Retry policies and timeouts (`start_to_close_timeout`, `heartbeat_timeout`, `RetryPolicy`)
- Temporal UI access for monitoring
- Admin tools pod CLI operations
- Dynamic configuration via ConfigMap
- Local testing workflow

### Component 7: Contribution Guide (`docs/contribution-guide.md`)

**Purpose**: Establishes team conventions for branching, code review, testing, and deployment.

**Content Structure**:
- Git branching strategy (dev → stage → main) with environment mapping
- Branch naming conventions
- Pull request process (title conventions, description template, approval requirements)
- Testing expectations (Vitest + RTL for frontend, scope requirements)
- Linting and code quality (ESLint, `npm run lint`)
- CI/CD pipeline overview (GitHub Actions: `deploy-backend.yml`, `deploy-frontend.yml`)
- Deployment verification steps
- First-day checklist (access requirements)

### Component 8: First-Day Checklist (`docs/first-day-checklist.md`)

**Purpose**: Actionable checklist for a developer's first day to ensure all access and setup is complete.

**Content Structure**:
- Access checklist (GitHub, DigitalOcean, kubectl, Docker registry, secrets, Keycloak dev admin)
- Ordered setup steps referencing other guides
- Verification commands to confirm each step succeeded
- Who to contact for access issues

## Data Models

This feature produces static documentation files (markdown). There are no runtime data models, database schemas, or API contracts. The "data" is the documentation content itself, structured as markdown with embedded Mermaid diagrams.

### Content Schema (per document)

Each documentation file follows a consistent structure:

| Section | Required | Description |
|---------|----------|-------------|
| Title (H1) | Yes | Document name |
| Purpose | Yes | One-paragraph explanation of what the document covers |
| Prerequisites | Conditional | What the reader should have done before this guide |
| Main Content | Yes | Structured sections with H2/H3 headings |
| Troubleshooting | Conditional | Common issues and solutions |
| Related Documents | Yes | Links to other relevant guides |

## Error Handling

Since this feature produces static documentation, traditional error handling does not apply. However, the following quality concerns are addressed:

1. **Stale documentation**: Mitigated by keeping docs in the same repository as code, requiring documentation updates in PRs that change documented behavior.
2. **Broken internal links**: Each document uses relative links to other docs files. The contribution guide will specify that link integrity should be verified when renaming or moving files.
3. **Incorrect commands**: Setup commands include verification steps (health checks, version checks) so developers can confirm each step succeeded before proceeding.
4. **Missing prerequisites**: Each guide lists prerequisites explicitly and links to the relevant setup section.

## Testing Strategy

Property-based testing does NOT apply to this feature. The output is static markdown documentation — there are no functions, parsers, data transformations, or algorithmic logic to validate with PBT. The documentation files are declarative content, not executable code.

### Appropriate Testing Approaches

1. **Manual review**: Each documentation file will be reviewed by at least one team member who follows the instructions end-to-end to verify accuracy.

2. **Link validation**: Internal cross-references between documents should be verified to ensure no broken links exist. This can be done with a simple script or markdown linter.

3. **Command verification**: Setup commands and code examples should be tested by executing them in a clean environment to confirm they produce the expected results.

4. **Acceptance criteria validation**: Each requirement's acceptance criteria will be verified by confirming the corresponding content exists in the appropriate document with the specified level of detail.

### Validation Checklist

| Validation | Method | Scope |
|------------|--------|-------|
| Content completeness | Manual review against requirements | All documents |
| Command accuracy | Execute in clean environment | Setup guide, contribution guide |
| Link integrity | Markdown linter or manual check | All cross-references |
| Diagram rendering | Preview in GitHub markdown renderer | Architecture overview |
| Readability | Peer review by non-author | All documents |
