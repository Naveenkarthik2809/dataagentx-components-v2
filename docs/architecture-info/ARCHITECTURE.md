# DataAgentX — High-Level Design (HLD) Architecture

## System Overview

DataAgentX is a **multi-tenant data pipeline orchestration platform** that enables users to visually build, execute, and monitor ELT/ETL pipelines across cloud data platforms (Snowflake, Databricks).

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────────────────────┐
│                                        CLIENTS                                              │
│                                                                                             │
│   ┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐          │
│   │   Browser     │     │   REST API   │     │   Webhooks   │     │   OAuth      │          │
│   │   (SPA)       │     │   Consumers  │     │   (GitHub)   │     │   Callbacks  │          │
│   └──────┬───────┘     └──────┬───────┘     └──────┬───────┘     └──────┬───────┘          │
└──────────┼───────────────────┼───────────────────┼───────────────────┼──────────────────────┘
           │                   │                   │                   │
           ▼                   ▼                   ▼                   ▼
┌─────────────────────────────────────────────────────────────────────────────────────────────┐
│                              INGRESS / LOAD BALANCER                                        │
│                                                                                             │
│   NGINX Ingress Controller + cert-manager (Let's Encrypt TLS)                               │
│                                                                                             │
│   ┌────────────────────┐  ┌────────────────────┐  ┌────────────────────┐                    │
│   │ dev.dataagentx.ai  │  │api-dev.dataagentx.ai│ │auth-dev.dataagentx.ai│                  │
│   │ (Frontend)         │  │ (Backend API)       │  │ (Keycloak)         │                    │
│   └────────┬───────────┘  └────────┬───────────┘  └────────┬───────────┘                    │
└────────────┼────────────────────────┼────────────────────────┼──────────────────────────────┘
             │                        │                        │
             ▼                        ▼                        ▼
┌─────────────────────────────────────────────────────────────────────────────────────────────┐
│                              APPLICATION LAYER                                              │
│                                                                                             │
│  ┌─────────────────────────┐    ┌─────────────────────────────────────────────────────┐     │
│  │   FRONTEND (Next.js 16) │    │              BACKEND API (FastAPI)                   │     │
│  │                         │    │                                                     │     │
│  │  • App Router           │    │  ┌───────────────────────────────────────────────┐  │     │
│  │  • React 19 + Zustand   │───▶│  │            API Routers (35+)                  │  │     │
│  │  • Visual Pipeline      │    │  │                                               │  │     │
│  │    Builder (React Flow) │    │  │  Workspaces │ Pipelines │ Agents │ Data       │  │     │
│  │  • Monaco Code Editor   │    │  │  Connectors │ Runs      │ Tools  │ Reports    │  │     │
│  │  • TailwindCSS 4        │    │  │  AI Models  │ Billing   │ Audit  │ Schema     │  │     │
│  │  • Zod + React Hook Form│    │  └───────────────────────┬─────────────────────┘  │     │
│  │                         │    │                           │                        │     │
│  │  Port: 3000             │    │  ┌───────────────────────▼─────────────────────┐  │     │
│  └─────────────────────────┘    │  │           SERVICE LAYER                      │  │     │
│                                 │  │                                               │  │     │
│                                 │  │  • Pipeline Orchestration (Temporal Client)   │  │     │
│                                 │  │  • Connector Services (12 source types)       │  │     │
│                                 │  │  • Runtime Providers (Snowflake/Databricks)   │  │     │
│                                 │  │  • Code Generation (LLM: OpenAI/Anthropic)    │  │     │
│                                 │  │  • Credential Encryption (Fernet)             │  │     │
│                                 │  │  • Schema Discovery & Lineage                │  │     │
│                                 │  └───────────────────────┬─────────────────────┘  │     │
│                                 │                           │                        │     │
│                                 │  ┌───────────────────────▼─────────────────────┐  │     │
│                                 │  │           DATA ACCESS LAYER                  │  │     │
│                                 │  │                                               │  │     │
│                                 │  │  • SQLAlchemy 2 ORM + Alembic Migrations     │  │     │
│                                 │  │  • Multi-tenant (workspace_id scoping)       │  │     │
│                                 │  │  • UUID v7 Primary Keys                      │  │     │
│                                 │  │  • Soft-delete Pattern                       │  │     │
│                                 │  └──────────────────────────────────────────────┘  │     │
│                                 │                                                     │     │
│                                 │  Port: 8000                                         │     │
│                                 └─────────────────────────────────────────────────────┘     │
└─────────────────────────────────────────────────────────────────────────────────────────────┘
             │                        │                        │
             │                        ▼                        │
┌─────────────────────────────────────────────────────────────────────────────────────────────┐
│                         WORKFLOW ORCHESTRATION LAYER                                        │
│                                                                                             │
│  ┌──────────────────────────────┐    ┌──────────────────────────────────────────────────┐   │
│  │   TEMPORAL SERVER (v1.24)    │    │         TEMPORAL WORKER                           │   │
│  │                              │    │                                                   │   │
│  │  • Durable Workflow Engine   │◀──▶│  Workflow: PipelineExtractionWorkflow             │   │
│  │  • Task Queue:              │    │                                                   │   │
│  │    pipeline-extraction      │    │  Activities:                                      │   │
│  │  • Retry + Backoff          │    │    • resolve_source_connection                    │   │
│  │  • Signal (cancel)          │    │    • ensure_stage → extract_and_stage_batch       │   │
│  │  • Query (logs/progress)    │    │    • load_to_target → cleanup_stage               │   │
│  │                              │    │    • execute_sql_node                             │   │
│  │  Port: 7233 (gRPC)          │    │    • execute_python_node / python_snowpark        │   │
│  └──────────────────────────────┘    │    • update_transfer_run                         │   │
│                                      │                                                   │   │
│  ┌──────────────────────────────┐    │  Execution: ThreadPoolExecutor (20 threads)       │   │
│  │   TEMPORAL UI                │    │  Concurrency: 10 activities / 20 workflow tasks   │   │
│  │   Port: 8088                 │    └──────────────────────────────────────────────────┘   │
│  └──────────────────────────────┘                                                           │
└─────────────────────────────────────────────────────────────────────────────────────────────┘
                                          │
                                          ▼
┌─────────────────────────────────────────────────────────────────────────────────────────────┐
│                              AUTHENTICATION LAYER                                           │
│                                                                                             │
│  ┌──────────────────────────────────────────────────────────────────────────────────────┐   │
│  │                        KEYCLOAK (v24.0)                                               │   │
│  │                                                                                       │   │
│  │  • Realm: dataagentx                                                                  │   │
│  │  • Clients: dataagentx-backend, dataagentx-frontend                                  │   │
│  │  • OAuth2 / OpenID Connect                                                            │   │
│  │  • JWT Token Validation (PyJWT + cryptography)                                        │   │
│  │  • Custom Theme                                                                       │   │
│  │  • Port: 8080                                                                         │   │
│  └──────────────────────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────────────────────┘
                                          │
                                          ▼
┌─────────────────────────────────────────────────────────────────────────────────────────────┐
│                              DATA LAYER                                                     │
│                                                                                             │
│  ┌──────────────────────────────────────────────────────────────────────────────────────┐   │
│  │                     POSTGRESQL 16 (Port: 5432)                                        │   │
│  │                                                                                       │   │
│  │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐                       │   │
│  │  │  dataagentx DB  │  │  keycloak DB    │  │  temporal DB    │                       │   │
│  │  │                 │  │                 │  │                 │                       │   │
│  │  │ • workspaces    │  │ • realms        │  │ • executions    │                       │   │
│  │  │ • pipelines     │  │ • users         │  │ • task_queues   │                       │   │
│  │  │ • components    │  │ • clients       │  │ • visibility    │                       │   │
│  │  │ • data_sources  │  │ • sessions      │  │                 │                       │   │
│  │  │ • transfer_runs │  │                 │  │                 │                       │   │
│  │  │ • agents/tools  │  │                 │  │                 │                       │   │
│  │  │ • ai_models     │  │                 │  │                 │                       │   │
│  │  │ • cloud_creds   │  │                 │  │                 │                       │   │
│  │  │ • audit_logs    │  │                 │  │                 │                       │   │
│  │  └─────────────────┘  └─────────────────┘  └─────────────────┘                       │   │
│  └──────────────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────────────────────┐    │
│  │  PLANNED / COMMENTED-OUT                                                             │    │
│  │  • Redis (caching/sessions)  • Kafka (CDC/event streaming)  • MinIO (object storage)│    │
│  └─────────────────────────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────────────────────┘
                                          │
                                          ▼
┌─────────────────────────────────────────────────────────────────────────────────────────────┐
│                         EXTERNAL INTEGRATIONS                                               │
│                                                                                             │
│  ┌────────────────┐  ┌────────────────┐  ┌────────────────┐  ┌────────────────┐            │
│  │  DATA SOURCES  │  │  RUNTIMES      │  │  LLM PROVIDERS │  │  CLOUD / OAUTH │            │
│  │                │  │  (Targets)     │  │                │  │                │            │
│  │  • PostgreSQL  │  │                │  │  • OpenAI      │  │  • AWS S3      │            │
│  │  • MySQL       │  │  • Snowflake   │  │  • Anthropic   │  │  • GitHub OAuth│            │
│  │  • MongoDB     │  │  • Databricks  │  │  • Google AI   │  │  • Snowflake   │            │
│  │  • Snowflake   │  │  • DataAgentX  │  │                │  │    OAuth       │            │
│  │  • BigQuery    │  │    (internal)  │  │                │  │                │            │
│  │  • S3 / Files  │  │                │  │                │  │                │            │
│  │  • Salesforce  │  │                │  │                │  │                │            │
│  │  • QuickBooks  │  │                │  │                │  │                │            │
│  │  • HTTP / API  │  │                │  │                │  │                │            │
│  │  • GitHub      │  │                │  │                │  │                │            │
│  └────────────────┘  └────────────────┘  └────────────────┘  └────────────────┘            │
└─────────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## Data Flow Diagram

```
┌──────────┐         ┌──────────────┐         ┌──────────────┐
│  User    │────────▶│  Frontend    │────────▶│  Backend API │
│ (Browser)│  HTTPS  │  (Next.js)   │  REST   │  (FastAPI)   │
└──────────┘         └──────────────┘         └──────┬───────┘
                                                     │
                     ┌───────────────────────────────┼───────────────────────┐
                     │                               │                       │
                     ▼                               ▼                       ▼
            ┌────────────────┐            ┌──────────────────┐     ┌────────────────┐
            │   Keycloak     │            │   PostgreSQL     │     │   Temporal     │
            │   (Auth)       │            │   (Persistence)  │     │   (Orchestrate)│
            │                │            │                  │     │                │
            │ JWT Validation │            │ CRUD Operations  │     │ Start Workflow │
            └────────────────┘            └──────────────────┘     └───────┬────────┘
                                                                           │
                                                                           ▼
                                                                  ┌────────────────┐
                                                                  │ Temporal Worker │
                                                                  │                │
                                                                  │ ELT Pipeline:  │
                                                                  └───────┬────────┘
                                                                          │
                                          ┌───────────────────────────────┼──────────────────┐
                                          │                               │                  │
                                          ▼                               ▼                  ▼
                                 ┌────────────────┐            ┌──────────────┐    ┌─────────────┐
                                 │ Source Systems │            │  Runtime     │    │  PostgreSQL │
                                 │               │            │  (Target)    │    │  (Status)   │
                                 │ Extract Data  │───────────▶│              │    │             │
                                 │ (Connectors)  │  Parquet   │  Snowflake / │    │ Update Run  │
                                 └────────────────┘  Stage    │  Databricks  │    │ Status      │
                                                              │              │    └─────────────┘
                                                              │  COPY INTO / │
                                                              │  Execute SQL │
                                                              └──────────────┘
```

---

## Pipeline Execution Flow

```
API Request (fire-and-forget)
        │
        ▼
┌───────────────────────────────────────────────────────────────────┐
│              Temporal: PipelineExtractionWorkflow                  │
│                                                                   │
│   ┌─────────────────────────────────────────────────────────┐     │
│   │  Topology-Ordered Execution Plan                         │     │
│   │                                                         │     │
│   │  Step 1: SOURCE NODE                                    │     │
│   │    ├── resolve_source_connection (get credentials)      │     │
│   │    ├── ensure_stage (create temp staging area)          │     │
│   │    ├── estimate_row_count                               │     │
│   │    ├── extract_and_stage_batch (batched extraction)     │     │
│   │    ├── load_to_target (COPY INTO runtime)               │     │
│   │    └── cleanup_stage                                    │     │
│   │                                                         │     │
│   │  Step 2: SQL NODE                                       │     │
│   │    └── execute_sql_node (run SQL on runtime)            │     │
│   │                                                         │     │
│   │  Step 3: MAPPING NODE                                   │     │
│   │    └── execute_mapping (column transformations)         │     │
│   │                                                         │     │
│   │  Step 4: PYTHON NODE                                    │     │
│   │    └── execute_python_node / execute_python_snowpark    │     │
│   │                                                         │     │
│   │  Final: update_transfer_run (mark complete/failed)      │     │
│   └─────────────────────────────────────────────────────────┘     │
│                                                                   │
│   Features:                                                       │
│   • Real-time log streaming (workflow queries)                    │
│   • Cancellation support (workflow signals)                       │
│   • Per-activity retry with exponential backoff                   │
│   • Progress tracking                                             │
└───────────────────────────────────────────────────────────────────┘
```

---

## Deployment Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    Kubernetes Cluster                             │
│                                                                  │
│  ┌──────────────────┐  ┌──────────────────┐  ┌───────────────┐  │
│  │  dataagentx-dev  │  │ dataagentx-stage │  │dataagentx-prod│  │
│  │  (Namespace)     │  │  (Namespace)     │  │  (Namespace)  │  │
│  │                  │  │                  │  │               │  │
│  │ • Frontend       │  │ • Frontend       │  │ • Frontend    │  │
│  │ • FastAPI        │  │ • FastAPI        │  │ • FastAPI     │  │
│  │ • Keycloak       │  │ • Keycloak       │  │ • Keycloak    │  │
│  │ • Temporal       │  │ • Temporal       │  │ • Temporal    │  │
│  │ • Temporal UI    │  │ • Temporal UI    │  │ • Temporal UI │  │
│  │ • Temporal Worker│  │ • Temporal Worker│  │ • Temp Worker │  │
│  │ • Temporal DB    │  │ • Temporal DB    │  │ • Temporal DB │  │
│  └──────────────────┘  └──────────────────┘  └───────────────┘  │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐    │
│  │  Shared Infrastructure                                    │    │
│  │  • NGINX Ingress Controller                               │    │
│  │  • cert-manager (Let's Encrypt)                           │    │
│  │  • DigitalOcean Container Registry                        │    │
│  └──────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────┘

DNS Routing:
  dev.dataagentx.ai        → Frontend (dev)
  api-dev.dataagentx.ai    → Backend API (dev)
  auth-dev.dataagentx.ai   → Keycloak (dev)
  temporal-dev.dataagentx.ai → Temporal UI (dev)
  (same pattern for stage/prod)
```

---

## Technology Stack Summary

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Frontend | Next.js 16, React 19, TailwindCSS 4, Zustand | SPA, Visual Pipeline Builder |
| Backend | FastAPI, Python 3.12, SQLAlchemy 2 | REST API, Business Logic |
| Auth | Keycloak 24.0, OAuth2/OIDC, JWT | Identity & Access Management |
| Orchestration | Temporal 1.24 | Durable Workflow Execution |
| Database | PostgreSQL 16, Alembic | Persistence, Migrations |
| Infra | Kubernetes, NGINX Ingress, cert-manager | Container Orchestration |
| Registry | DigitalOcean Container Registry | Image Storage |
| Planned | Redis, Kafka, MinIO, Grafana Stack | Cache, Events, Storage, Observability |

---

## Security Architecture

```
┌─────────────────────────────────────────────────────┐
│                  Security Layers                      │
│                                                     │
│  1. TLS Termination (cert-manager / Let's Encrypt)  │
│  2. NGINX Ingress (rate limiting, proxy buffers)    │
│  3. Keycloak (OAuth2/OIDC, JWT tokens)              │
│  4. Backend Auth Middleware (JWT validation)         │
│  5. Multi-tenant Isolation (workspace_id scoping)   │
│  6. Credential Encryption (Fernet symmetric)        │
│  7. RestrictedPython (sandboxed code execution)     │
│  8. Kubernetes Secrets (env var injection)           │
└─────────────────────────────────────────────────────┘
```
