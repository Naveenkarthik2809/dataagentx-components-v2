# Requirements Document

## Introduction

Comprehensive onboarding documentation for the DataAgentX development team. This documentation covers the full technical stack, system architecture, development environment setup, deployment workflows, and operational procedures. The goal is to enable new developers to become productive contributors within their first week by providing a single source of truth for all project knowledge.

## Glossary

- **Documentation_System**: The set of markdown documentation files that comprise the onboarding guide for the DataAgentX project
- **Developer**: A new or existing team member who consumes the onboarding documentation
- **DataAgentX_Platform**: The complete system consisting of a FastAPI backend, Next.js frontend, Temporal workflow engine, Keycloak authentication, and Kubernetes infrastructure
- **Architecture_Guide**: The section of documentation describing system components, their interactions, and data flow
- **Setup_Guide**: The section of documentation describing local development environment configuration
- **Workflow_Guide**: The section of documentation describing Temporal workflow development patterns

## Requirements

### Requirement 1: Project Overview and Architecture Documentation

**User Story:** As a Developer, I want a high-level overview of the DataAgentX platform architecture, so that I can understand how all system components relate to each other before diving into code.

#### Acceptance Criteria

1. THE Documentation_System SHALL include an architecture overview describing all major components: FastAPI backend (port 8000), Next.js frontend (port 3000), Temporal server (gRPC port 7233), Temporal Worker, Temporal UI (port 8080), Keycloak authentication (port 8080), and PostgreSQL databases (application database, Keycloak database, and Temporal database)
2. THE Documentation_System SHALL include a system architecture diagram in text-based format (ASCII or Mermaid) showing request flow from the internet through Nginx Ingress with TLS termination to each service, and showing inter-service communication paths (Frontend to Keycloak for OIDC authentication, FastAPI to Temporal server via gRPC, FastAPI to Keycloak for token validation, and each service to its respective PostgreSQL database)
3. THE Documentation_System SHALL describe the three deployment environments (dev, stage, prod) with their respective namespaces (dataagentx-dev, dataagentx-stage, dataagentx) and hostnames following the pattern: dev.dataagentx.ai / api-dev.dataagentx.ai / auth-dev.dataagentx.ai for dev, stage.dataagentx.ai / api-stage.dataagentx.ai / auth-stage.dataagentx.ai for stage, and dataagentx.ai / api.dataagentx.ai / auth.dataagentx.ai for prod
4. THE Documentation_System SHALL document the container registry location (registry.digitalocean.com/msquare-container-registry) and image tagging convention (service-name:environment, where environment is one of dev, stage, or prod)
5. THE Documentation_System SHALL describe the relationship between Keycloak realms (master realm for server administration, dataagentx realm for application users) and the role-based access model specifying the three roles (Superadmin, Editor, Viewer) with a summary of each role's access scope within the application

### Requirement 2: Local Development Environment Setup

**User Story:** As a Developer, I want step-by-step instructions to set up my local development environment, so that I can run and test the application on my machine.

#### Acceptance Criteria

1. THE Setup_Guide SHALL list all required CLI tools with minimum versions: doctl (v1.100+), kubectl (v1.28+), Docker (v24+), Node.js (v20+), Python (v3.12+), and their installation commands for macOS and Linux
2. THE Setup_Guide SHALL provide instructions for authenticating to DigitalOcean (doctl auth init), saving kubeconfig (doctl kubernetes cluster kubeconfig save dataagentx-k8s), and logging into the container registry (doctl registry login)
3. THE Setup_Guide SHALL describe how to configure the local environment file (env/local.env) using env/example.env as a template, listing each required variable group (LLM configuration, DigitalOcean Spaces, Supabase, FastAPI settings) and indicating which values the developer must supply
4. THE Setup_Guide SHALL provide instructions for running the FastAPI backend locally including: creating a Python virtual environment, installing dependencies from backend/requirements.txt, and starting the server with uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
5. WHEN the FastAPI backend starts successfully, THE Setup_Guide SHALL instruct the developer to verify by confirming the health endpoint at http://localhost:8000/health/live returns a successful response
6. THE Setup_Guide SHALL provide instructions for running the Next.js frontend locally including dependency installation (npm install in the frontend directory) and the development server command (npm run dev with Turbopack), serving on port 3000
7. THE Setup_Guide SHALL describe how to run Temporal locally for development in the following order: start the PostgreSQL database, then the Temporal server, then the worker process (python -m app.temporal.worker), specifying the default ports for each service (PostgreSQL on 5432, Temporal on 7233, Temporal UI on 8080)
8. IF a required tool is not installed or its version is below the specified minimum, THEN THE Setup_Guide SHALL provide the installation or upgrade command for that tool

### Requirement 3: Backend Development Guide

**User Story:** As a Developer, I want documentation on the FastAPI backend architecture and development patterns, so that I can contribute backend features following established conventions.

#### Acceptance Criteria

1. THE Documentation_System SHALL describe the FastAPI application structure including the module layout (app/config, app/core, app/models, app/routers, app/schemas, app/services, app/temporal), the ROUTER_REGISTRY pattern for dynamic router registration with versioned prefixes (/api/v1/...), and the CORS middleware configuration
2. THE Documentation_System SHALL document the Keycloak integration pattern including how the backend validates JWT tokens using RS256 via the JWKS endpoint with key caching, retrieves user roles from both realm_access and resource_access claims in the dataagentx realm, and injects the authenticated UserContext into route handlers via the get_current_user dependency
3. THE Documentation_System SHALL describe the API documentation endpoint location (/api/docs) and the ReDoc endpoint (/api/redoc), and how to use the interactive Swagger UI for testing authenticated and unauthenticated endpoints
4. THE Documentation_System SHALL document the health check endpoints (/health/live for basic liveness and /health/ready for dependency checks including Keycloak connectivity) and their purpose in Kubernetes readiness and liveness probes
5. THE Documentation_System SHALL describe the environment variable configuration pattern using the Settings class in app/config/settings.py with os.environ lookups and defaults, and how these variables are injected at runtime via envFrom with secretRef from the dataagentx-secret Kubernetes secret
6. THE Documentation_System SHALL document the authentication-exempt paths (/health/live, /health/ready, /api/docs, /api/redoc, /api/schema) and the pattern for adding new routes that require or optionally accept authentication

### Requirement 4: Frontend Development Guide

**User Story:** As a Developer, I want documentation on the Next.js frontend architecture and development patterns, so that I can contribute frontend features following established conventions.

#### Acceptance Criteria

1. THE Documentation_System SHALL describe the Next.js 16 application structure including the app directory route groups ((auth) for unauthenticated flows and (authenticated) for protected pages), the components directory organized by feature domain with a shared ui/ folder, the hooks directory for custom React hooks, the stores directory containing Zustand state stores, and the lib directory for utilities organized by domain (api, auth, schemas, utils)
2. THE Documentation_System SHALL document the authentication flow using Keycloak OIDC with the jose library for JWT handling, covering the login redirect, callback handling via the (auth)/callback route, and the NEXT_PUBLIC_KEYCLOAK_URL, NEXT_PUBLIC_KEYCLOAK_REALM, NEXT_PUBLIC_KEYCLOAK_CLIENT_ID, and NEXT_PUBLIC_APP_URL build-time environment variables
3. THE Documentation_System SHALL document the UI technology stack listing each library with its purpose: Tailwind CSS 4 for styling, React Hook Form with Zod validation for forms, TanStack React Table for data grids, Monaco Editor (@monaco-editor/react) for code editing, React Flow (@xyflow/react) for node-based diagrams, sonner for toast notifications, next-themes for dark/light mode theming, and react-icons for iconography
4. THE Documentation_System SHALL document the testing setup including Vitest configured with jsdom environment and the "@" path alias, React Testing Library for component tests, fast-check for property-based testing, and the `npm test` command which runs `vitest --run` for single-execution test passes
5. THE Documentation_System SHALL describe the production build process including the Dockerfile.prod multi-stage build (deps, builder, runner stages using node:20-slim), standalone output mode, and all required build arguments: NEXT_PUBLIC_KEYCLOAK_URL, NEXT_PUBLIC_KEYCLOAK_REALM, NEXT_PUBLIC_KEYCLOAK_CLIENT_ID, NEXT_PUBLIC_APP_URL, and NEXT_PUBLIC_API_BASE_URL
6. THE Documentation_System SHALL document the path alias convention where "@" maps to the project root directory, as configured in tsconfig.json and vitest.config.ts, for use in all import statements

### Requirement 5: Temporal Workflow Development Guide

**User Story:** As a Developer, I want documentation on how to develop and test Temporal workflows, so that I can implement reliable background processing and orchestration logic.

#### Acceptance Criteria

1. THE Workflow_Guide SHALL describe the Temporal architecture within DataAgentX: the Temporal server (temporalio/auto-setup:1.29.1), the dedicated PostgreSQL database for Temporal state, the worker process (started via `python -m app.temporal.worker`), and the Temporal UI
2. THE Workflow_Guide SHALL document how to create new workflows and activities following the project conventions, including: placing workflow classes in `app.temporal.workflows/` using the `@workflow.defn` decorator, placing activity functions in `app.temporal.activities/` using the `@activity.defn` decorator, defining task queue constants in `app.temporal.task_queues`, and registering new workflows and activities in the worker module (`app.temporal.worker`)
3. THE Workflow_Guide SHALL describe how to access the Temporal UI for monitoring workflow executions (temporal-dev.dataagentx.ai for dev environment)
4. THE Workflow_Guide SHALL document how to use the Temporal admin tools pod for CLI operations (kubectl exec into temporal-admin pod), including at least the following operations: listing workflows, describing a workflow execution, and terminating a workflow
5. THE Workflow_Guide SHALL describe the dynamic configuration mechanism using the temporal-dynamic-config ConfigMap, including the YAML key-value format with constraints objects and how to apply configuration changes to the running Temporal server
6. THE Workflow_Guide SHALL document how to trigger workflows from application code using the Temporal client (`app.temporal.client.get_temporal_client`), including specifying the task queue, workflow ID, and input parameters
7. THE Workflow_Guide SHALL document how to configure retry policies and timeouts for activities, including `start_to_close_timeout`, `heartbeat_timeout`, and `RetryPolicy` parameters (maximum_attempts, initial_interval, backoff_coefficient, maximum_interval)
8. THE Workflow_Guide SHALL describe how to test Temporal workflows locally, including how to run the worker process against a local or dev Temporal server and how to verify workflow execution through the Temporal UI or CLI

### Requirement 6: Contribution and Development Workflow Guide

**User Story:** As a Developer, I want documentation on the team's development workflow and contribution guidelines, so that I can follow established practices for branching, code review, and releases.

#### Acceptance Criteria

1. THE Documentation_System SHALL describe the Git branching strategy including branch naming conventions, the mapping of branches to deployment environments (dev branch deploys to dataagentx-dev namespace, stage branch deploys to dataagentx-stage namespace, main branch deploys to dataagentx namespace), and the merge direction between branches
2. THE Documentation_System SHALL document the code review process including the minimum number of required approvals before merge, pull request title and description conventions, and the criteria for requesting changes versus approving
3. THE Documentation_System SHALL describe the testing expectations: Vitest with React Testing Library for frontend, the test execution commands (npm run test for frontend), and the minimum scope of tests required before submitting a pull request (unit tests for new utility functions and component behavior tests for new UI components)
4. THE Documentation_System SHALL document the linting and code quality tools: ESLint for frontend, how to run lint checks (npm run lint), and state that all linting checks must pass before a pull request can be merged
5. THE Documentation_System SHALL provide a first-day checklist that includes at minimum: GitHub repository access, DigitalOcean account and CLI authentication, Kubernetes cluster access (kubectl configured), Docker registry credentials, access to environment secret files, and Keycloak admin credentials for the dev environment
6. THE Documentation_System SHALL document the CI/CD pipeline including the GitHub Actions workflows (deploy-backend.yml and deploy-frontend.yml), what triggers each workflow, and how to verify a successful deployment after merge
