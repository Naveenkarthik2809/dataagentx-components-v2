# Implementation Plan: Onboarding Documentation

## Overview

Create comprehensive onboarding documentation for the DataAgentX development team as a set of interconnected markdown files in the `docs/` directory. Each task creates or modifies a specific documentation file, building progressively from the entry point through architecture, setup, development guides, and contribution workflows.

## Tasks

- [x] 1. Set up documentation structure and entry point
  - [x] 1.1 Create `docs/README.md` as the documentation hub
    - Add welcome message explaining the documentation purpose
    - Create ordered reading path for new developers (Architecture → Setup → Backend/Frontend → Temporal → Contribution)
    - Add quick links table with one-line descriptions for each guide
    - Include links to external resources (Temporal UI, Keycloak admin, API docs)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

  - [x] 1.2 Create `docs/first-day-checklist.md`
    - Add access checklist section: GitHub repository access, DigitalOcean account and CLI auth, kubectl cluster access, Docker registry credentials, environment secret files access, Keycloak dev admin credentials
    - Add ordered setup steps referencing other guides with links
    - Add verification commands to confirm each step succeeded
    - Add "who to contact" section for access issues
    - _Requirements: 6.5_

- [x] 2. Create architecture documentation
  - [x] 2.1 Create `docs/architecture-overview.md` with system components
    - Add document title and purpose paragraph
    - Document all major components: FastAPI backend (port 8000), Next.js frontend (port 3000), Temporal server (gRPC port 7233), Temporal Worker, Temporal UI (port 8080), Keycloak (port 8080), PostgreSQL databases (app DB, Keycloak DB, Temporal DB)
    - _Requirements: 1.1_

  - [x] 2.2 Add architecture diagram and request flow
    - Create Mermaid diagram showing request flow from internet through Nginx Ingress with TLS termination to each service
    - Show inter-service communication paths: Frontend→Keycloak OIDC, FastAPI→Temporal gRPC, FastAPI→Keycloak token validation, each service→respective PostgreSQL
    - _Requirements: 1.2_

  - [x] 2.3 Add deployment environments and registry documentation
    - Create environments table with dev/stage/prod namespaces (dataagentx-dev, dataagentx-stage, dataagentx) and hostnames (dev.dataagentx.ai pattern)
    - Document container registry (registry.digitalocean.com/msquare-container-registry) and image tagging convention (service-name:environment)
    - _Requirements: 1.3, 1.4_

  - [x] 2.4 Add Keycloak realm and RBAC documentation
    - Describe master realm (server administration) and dataagentx realm (application users)
    - Document three roles (Superadmin, Editor, Viewer) with access scope summaries
    - _Requirements: 1.5_

- [x] 3. Checkpoint - Review architecture documentation
  - Ensure all architecture content is accurate and complete, ask the user if questions arise.

- [x] 4. Create local development setup guide
  - [x] 4.1 Create `docs/local-setup-guide.md` with prerequisites
    - Add prerequisites table: doctl (v1.100+), kubectl (v1.28+), Docker (v24+), Node.js (v20+), Python (v3.12+)
    - Include installation commands for macOS and Linux for each tool
    - Add upgrade commands for tools below minimum version
    - _Requirements: 2.1, 2.8_

  - [x] 4.2 Add DigitalOcean authentication and cluster access
    - Document `doctl auth init` for authentication
    - Document `doctl kubernetes cluster kubeconfig save dataagentx-k8s` for kubeconfig
    - Document `doctl registry login` for container registry access
    - _Requirements: 2.2_

  - [x] 4.3 Add environment configuration instructions
    - Describe env/local.env configuration using env/example.env as template
    - List required variable groups: LLM configuration, DigitalOcean Spaces, Supabase, FastAPI settings
    - Indicate which values developer must supply vs. which have defaults
    - _Requirements: 2.3_

  - [x] 4.4 Add FastAPI backend local setup instructions
    - Document Python virtual environment creation
    - Document `pip install -r backend/requirements.txt`
    - Document `uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload`
    - Add health check verification: confirm http://localhost:8000/health/live returns success
    - _Requirements: 2.4, 2.5_

  - [x] 4.5 Add Next.js frontend local setup instructions
    - Document `npm install` in frontend directory
    - Document `npm run dev` with Turbopack on port 3000
    - _Requirements: 2.6_

  - [x] 4.6 Add Temporal local development setup
    - Document startup order: PostgreSQL (port 5432) → Temporal server (port 7233) → Worker (`python -m app.temporal.worker`)
    - Document Temporal UI access on port 8080
    - Add verification steps for each service
    - _Requirements: 2.7_

  - [x] 4.7 Add troubleshooting section
    - Document common issues and solutions for each service
    - Include port conflict resolution, dependency issues, and connectivity problems
    - _Requirements: 2.4, 2.5, 2.6, 2.7_

- [x] 5. Checkpoint - Review setup guide
  - Ensure all setup commands are accurate and verification steps work, ask the user if questions arise.

- [x] 6. Create backend development guide
  - [x] 6.1 Create `docs/backend-development-guide.md` with application structure
    - Document module layout: app/config, app/core, app/models, app/routers, app/schemas, app/services, app/temporal
    - Document ROUTER_REGISTRY pattern for dynamic router registration with versioned prefixes (/api/v1/...)
    - Document CORS middleware configuration
    - _Requirements: 3.1_

  - [x] 6.2 Add Keycloak JWT integration documentation
    - Document RS256 token validation via JWKS endpoint with key caching
    - Document role extraction from realm_access and resource_access claims in dataagentx realm
    - Document UserContext dependency injection via get_current_user
    - _Requirements: 3.2_

  - [x] 6.3 Add API documentation and health check endpoints
    - Document /api/docs (Swagger UI) and /api/redoc endpoints
    - Explain how to use interactive Swagger UI for testing authenticated/unauthenticated endpoints
    - Document /health/live (liveness) and /health/ready (readiness with Keycloak check)
    - Explain Kubernetes probe mapping
    - _Requirements: 3.3, 3.4_

  - [x] 6.4 Add environment configuration and routing patterns
    - Document Settings class pattern in app/config/settings.py with os.environ lookups
    - Document envFrom with secretRef from dataagentx-secret Kubernetes secret
    - Document authentication-exempt paths: /health/live, /health/ready, /api/docs, /api/redoc, /api/schema
    - Document pattern for adding new routes (authenticated and unauthenticated)
    - _Requirements: 3.5, 3.6_

- [x] 7. Create frontend development guide
  - [x] 7.1 Create `docs/frontend-development-guide.md` with application structure
    - Document app directory route groups: (auth) for unauthenticated, (authenticated) for protected pages
    - Document components directory organized by feature domain with shared ui/ folder
    - Document hooks, stores (Zustand), and lib directory conventions
    - Document path alias convention (@ → project root) in tsconfig.json and vitest.config.ts
    - _Requirements: 4.1, 4.6_

  - [x] 7.2 Add authentication flow documentation
    - Document Keycloak OIDC flow with jose library for JWT handling
    - Document login redirect and callback handling via (auth)/callback route
    - Document build-time environment variables: NEXT_PUBLIC_KEYCLOAK_URL, NEXT_PUBLIC_KEYCLOAK_REALM, NEXT_PUBLIC_KEYCLOAK_CLIENT_ID, NEXT_PUBLIC_APP_URL
    - _Requirements: 4.2_

  - [x] 7.3 Add UI technology stack reference
    - Create table listing each library with purpose: Tailwind CSS 4, React Hook Form + Zod, TanStack React Table, Monaco Editor, React Flow, sonner, next-themes, react-icons
    - _Requirements: 4.3_

  - [x] 7.4 Add testing setup documentation
    - Document Vitest with jsdom environment and @ path alias
    - Document React Testing Library for component tests
    - Document fast-check for property-based testing
    - Document `npm test` command (runs `vitest --run`)
    - _Requirements: 4.4_

  - [x] 7.5 Add production build process documentation
    - Document Dockerfile.prod multi-stage build (deps, builder, runner stages using node:20-slim)
    - Document standalone output mode
    - List all required build arguments: NEXT_PUBLIC_KEYCLOAK_URL, NEXT_PUBLIC_KEYCLOAK_REALM, NEXT_PUBLIC_KEYCLOAK_CLIENT_ID, NEXT_PUBLIC_APP_URL, NEXT_PUBLIC_API_BASE_URL
    - _Requirements: 4.5_

- [x] 8. Checkpoint - Review development guides
  - Ensure backend and frontend guides are consistent with actual codebase patterns, ask the user if questions arise.

- [x] 9. Create Temporal workflow guide
  - [x] 9.1 Create `docs/temporal-workflow-guide.md` with architecture overview
    - Document Temporal server (temporalio/auto-setup:1.29.1), dedicated PostgreSQL, worker process, and Temporal UI
    - _Requirements: 5.1_

  - [x] 9.2 Add workflow and activity creation patterns
    - Document workflow creation: classes in `app.temporal.workflows/` with `@workflow.defn` decorator
    - Document activity creation: functions in `app.temporal.activities/` with `@activity.defn` decorator
    - Document task queue constants in `app.temporal.task_queues`
    - Document worker registration in `app.temporal.worker`
    - _Requirements: 5.2_

  - [x] 9.3 Add workflow triggering and client usage
    - Document `app.temporal.client.get_temporal_client` usage
    - Show how to specify task queue, workflow ID, and input parameters
    - _Requirements: 5.6_

  - [x] 9.4 Add retry policies and timeout configuration
    - Document `start_to_close_timeout` and `heartbeat_timeout`
    - Document `RetryPolicy` parameters: maximum_attempts, initial_interval, backoff_coefficient, maximum_interval
    - Include example configuration
    - _Requirements: 5.7_

  - [x] 9.5 Add Temporal UI and admin tools documentation
    - Document Temporal UI access (temporal-dev.dataagentx.ai for dev)
    - Document admin tools pod CLI: kubectl exec, listing workflows, describing executions, terminating workflows
    - _Requirements: 5.3, 5.4_

  - [x] 9.6 Add dynamic configuration and local testing
    - Document temporal-dynamic-config ConfigMap with YAML key-value format and constraints objects
    - Document how to apply configuration changes to running Temporal server
    - Document local testing: running worker against local/dev server, verifying via UI or CLI
    - _Requirements: 5.5, 5.8_

- [x] 10. Create contribution and workflow guide
  - [x] 10.1 Create `docs/contribution-guide.md` with branching strategy
    - Document Git branching strategy: dev → stage → main
    - Document branch-to-environment mapping: dev→dataagentx-dev, stage→dataagentx-stage, main→dataagentx
    - Document branch naming conventions and merge direction
    - _Requirements: 6.1_

  - [x] 10.2 Add code review and PR process
    - Document minimum required approvals before merge
    - Document PR title and description conventions
    - Document criteria for requesting changes vs. approving
    - _Requirements: 6.2_

  - [x] 10.3 Add testing expectations and linting
    - Document Vitest + React Testing Library for frontend testing
    - Document `npm run test` command
    - Document minimum test scope: unit tests for utility functions, component behavior tests for UI
    - Document ESLint and `npm run lint` requirement
    - State all linting checks must pass before merge
    - _Requirements: 6.3, 6.4_

  - [x] 10.4 Add CI/CD pipeline documentation
    - Document GitHub Actions workflows: deploy-backend.yml and deploy-frontend.yml
    - Document workflow triggers
    - Document deployment verification steps after merge
    - _Requirements: 6.6_

- [x] 11. Final checkpoint - Complete documentation review
  - Ensure all documents have consistent formatting, working cross-references, and complete content coverage against requirements. Ask the user if questions arise.

- [x] 12. Wire documentation together
  - [x] 12.1 Update cross-references and navigation links
    - Verify all relative links between documents are correct
    - Ensure docs/README.md links to all created guides
    - Ensure first-day-checklist.md references correct guide sections
    - Add "Related Documents" section to each guide
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 6.5_

## Notes

- No property-based tests apply to this feature — the output is static markdown documentation
- Each task creates or modifies markdown files in the `docs/` directory
- Checkpoints ensure incremental validation of content accuracy
- All documents use Mermaid for diagrams (renders natively in GitHub)
- Cross-references use relative links for portability

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4"] },
    { "id": 3, "tasks": ["4.1", "6.1", "7.1", "9.1", "10.1"] },
    { "id": 4, "tasks": ["4.2", "4.3", "6.2", "6.3", "7.2", "7.3", "9.2", "10.2"] },
    { "id": 5, "tasks": ["4.4", "4.5", "4.6", "6.4", "7.4", "7.5", "9.3", "9.4", "10.3", "10.4"] },
    { "id": 6, "tasks": ["4.7", "9.5", "9.6"] },
    { "id": 7, "tasks": ["12.1"] }
  ]
}
```
