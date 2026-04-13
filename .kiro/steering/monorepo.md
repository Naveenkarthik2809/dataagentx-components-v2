---
inclusion: auto
---

# Monorepo Structure

This repository follows a monorepo / microservices architecture with two top-level services:

- `backend/` — DataAgentX Backend (Django, Python). Has its own `.kiro/` with specs, skills, and steering.
- `frontend/` — DataAgentX Frontend. Has its own `.kiro/` with specs, skills, and steering.

## Conventions

- Each service is self-contained with its own dependencies, configs, and `.kiro/` directory.
- Backend specs live in `backend/.kiro/specs/`.
- Frontend specs live in `frontend/.kiro/specs/`.
- Shared repo-level steering lives in `.kiro/steering/` (this file).
- When working on a specific service, refer to that service's `.kiro/` for context.
