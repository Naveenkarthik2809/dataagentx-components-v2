---
inclusion: auto
---

# Backend Service — DataAgentX

This is the backend service for the DataAgentX Data Management Platform.

## Tech Stack
- Python / Django (API Gateway)
- Temporal (Workflow Orchestration)
- PostgreSQL (Database)
- MinIO (Object Storage)
- etcd (Config/State)
- Keycloak (Auth)
- Prometheus / Loki / Tempo (Observability)
- Polars (Default Runtime Engine)

## Architecture
- Manager/Provider pattern for all infrastructure
- ProviderRegistry for runtime resolution
- Multi-tenant workspace isolation
- Job lifecycle via Temporal workflows

## Key Directories
- `backend/.kiro/specs/` — Feature specs and designs
- `backend/.kiro/skills/` — Reusable agent skills for backend tasks
- `backend/.kiro/steering/` — Backend-specific steering rules
