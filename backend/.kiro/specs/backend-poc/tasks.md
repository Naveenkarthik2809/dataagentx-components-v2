# Implementation Plan: Backend POC (DataAgentX)

## Overview

Incremental implementation of the Django backend POC with the Manager/Provider architecture. Tasks are ordered foundation-first: project scaffolding → core provider framework → fully implemented components (auth, middleware, health, response envelope) → interface-only managers/providers → workspace models → Django settings/config → Docker infrastructure. Each task builds on the previous and references specific requirements.

## Tasks

- [x] 1. Scaffold Django project structure and dependencies
  - [x] 1.1 Create `backend/requirements.txt` with all Python dependencies
    - Include: Django 5.x, djangorestframework, drf-spectacular, django-cors-headers, psycopg2-binary, PyJWT, cryptography, requests, gunicorn
    - _Requirements: 12.5_
  - [x] 1.2 Create Django project skeleton with `manage.py` and `config/` package
    - Create `backend/manage.py`, `backend/config/__init__.py`, `backend/config/wsgi.py`
    - _Requirements: 12.1_
  - [x] 1.3 Create the `core` app with all sub-package directories and `__init__.py` files
    - Create directory structure: `core/`, `core/providers/`, `core/auth/`, `core/auth/providers/`, `core/storage/`, `core/config_provider/`, `core/workflows/`, `core/observability/`, `core/compute/`, `core/runtime_engine/`, `core/middleware/`, `core/api/`, `core/health/`
    - Each directory gets an `__init__.py`
    - Create `core/apps.py` with AppConfig (ready() will call register_all_providers later)
    - _Requirements: 12.1_
  - [x] 1.4 Create the `workspaces` app skeleton
    - Create `workspaces/__init__.py`, `workspaces/apps.py`, `workspaces/models.py`, `workspaces/serializers.py`, `workspaces/admin.py`, `workspaces/urls.py`, `workspaces/migrations/__init__.py`
    - _Requirements: 12.2_
  - [x] 1.5 Create stub Django apps for future domain modules
    - Create stub apps: `data`, `pipelines`, `models_app`, `agents`, `ai_models`, `reports`, `rules`, `operations`
    - Each stub app gets: `__init__.py`, `apps.py`, `models.py`, `views.py`, `serializers.py`, `urls.py`
    - _Requirements: 12.3_

- [x] 2. Implement ProviderRegistry and BaseProvider
  - [x] 2.1 Implement `core/providers/base.py`
    - Define `BaseProvider` ABC with `initialize()`, `health_check()`, `shutdown()` abstract methods
    - Define `ProviderNotFoundError` and `ProviderInitializationError` exception classes
    - Implement `ProviderRegistry` singleton with `register()`, `resolve()`, `get_available()`, `reset()` methods
    - Instance caching by `(type, name)` key
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.1, 2.2, 2.3_
  - [x] 2.2 Create `core/providers/registry_setup.py` with `register_all_providers()`
    - Register KeycloakAuthProvider under type "auth", name "keycloak"
    - This function is called from `core/apps.py` AppConfig.ready()
    - _Requirements: 1.1_

- [x] 3. Implement AuthProvider interface, AuthManager, and KeycloakAuthProvider
  - [x] 3.1 Implement `core/auth/provider.py`
    - Define `UserContext` dataclass with `user_id`, `workspace_id`, `roles`, `permissions`
    - Define `AuthProvider` ABC extending `BaseProvider` with `validate_token()`, `check_permission()`, `get_workspace_roles()`, `refresh_token()`, `revoke_token()` abstract methods
    - _Requirements: 3.4, 2.4_
  - [x] 3.2 Implement `core/auth/manager.py`
    - Implement `AuthManager` facade with `from_config()` classmethod that resolves via ProviderRegistry
    - Delegate all methods to the underlying AuthProvider
    - _Requirements: 3.4, 4.1, 4.2, 4.3, 4.4, 4.5, 4.7_
  - [x] 3.3 Implement `core/auth/providers/keycloak.py`
    - Implement `KeycloakAuthProvider` extending `AuthProvider`
    - `initialize()`: store Keycloak connection config (server_url, realm, client_id, client_secret)
    - `validate_token()`: decode JWT header for kid, lookup JWKS cache, decode with RS256, extract UserContext from claims
    - `check_permission()`: admin role grants all; otherwise check `"{resource}:{action}"` in permissions
    - `get_workspace_roles()`: query WorkspaceMember model
    - `refresh_token()`: POST to Keycloak token endpoint with grant_type=refresh_token
    - `revoke_token()`: POST to Keycloak revocation endpoint
    - `health_check()`: GET Keycloak realm endpoint
    - JWKS caching with thread-safe refresh on unknown key ID, TTL-based expiry
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_

- [x] 4. Implement Authentication Middleware
  - [x] 4.1 Implement `core/middleware/auth.py`
    - Implement `AuthenticationMiddleware` Django middleware
    - Define `EXEMPT_PATHS`: `/health/live`, `/health/ready`, `/api/docs/`, `/api/schema/`
    - Lazy-load `AuthManager` from `settings.PROVIDER_CONFIG["auth"]`
    - Extract `Bearer` token from `Authorization` header
    - On valid token: set `request.user_context` and proceed
    - On missing/invalid token: return 401 with ResponseEnvelope error format
    - On auth service unreachable (ConnectionError/Timeout): return 503
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [x] 5. Implement ResponseEnvelope and EnvelopeRenderer
  - [x] 5.1 Implement `core/api/response.py`
    - Implement `ResponseEnvelope` utility class with `success()` and `error()` static methods
    - Implement `EnvelopeRenderer` extending DRF `JSONRenderer`
    - Wrap all responses in `{"success", "data", "message", "metadata"}` format
    - Pass through already-enveloped responses
    - `success` is `true` for status 200-399, `false` for 400+
    - _Requirements: 10.1, 10.2, 10.3, 10.4_

- [x] 6. Implement Health Check endpoints
  - [x] 6.1 Implement `core/health/views.py`
    - `health_live()`: return 200 with status "alive", no dependency checks
    - `health_ready()`: aggregate `health_check()` from all initialized managers, return 200 if all healthy, 503 if any unhealthy, include per-provider status in response data
    - All responses use the standardized envelope format
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_
  - [x] 6.2 Create `core/health/urls.py` with URL patterns for `/health/live` and `/health/ready`
    - _Requirements: 7.1, 7.2_

- [x] 7. Checkpoint
  - Ensure all core framework code compiles and is consistent. Ask the user if questions arise.

- [x] 8. Implement interface-only Manager/Provider pairs
  - [x] 8.1 Implement StorageManager and StorageProvider
    - Create `core/storage/provider.py` with `StorageObject` dataclass and `StorageProvider` ABC
    - Methods: `upload()`, `download()`, `delete()`, `list_objects()`, `generate_presigned_url()`, `delete_prefix()`, `ensure_bucket()`
    - Create `core/storage/manager.py` with `StorageManager` facade delegating to StorageProvider
    - _Requirements: 3.1, 2.4_
  - [x] 8.2 Implement ConfigManager and ConfigProvider
    - Create `core/config_provider/provider.py` with `ConfigProvider` ABC
    - Methods: `get()`, `set()`, `delete()`, `watch()`, `distributed_lock()`, `store_secret()`, `get_secret()`
    - Create `core/config_provider/manager.py` with `ConfigManager` facade
    - _Requirements: 3.2, 2.4_
  - [x] 8.3 Implement WorkflowManager and WorkflowProvider
    - Create `core/workflows/provider.py` with `WorkflowConfig`, `RetryPolicy`, `WorkflowRun` dataclasses and `WorkflowProvider` ABC
    - Methods: `start_workflow()`, `cancel_workflow()`, `get_workflow_status()`, `signal_workflow()`, `schedule_workflow()`
    - Create `core/workflows/manager.py` with `WorkflowManager` facade
    - _Requirements: 3.3, 2.4_
  - [x] 8.4 Implement ObservabilityManager and Providers
    - Create `core/observability/providers.py` with `MetricsProvider`, `LogProvider`, `TraceProvider` ABCs
    - MetricsProvider: `increment_counter()`, `set_gauge()`, `observe_histogram()`
    - LogProvider: `log_structured()`
    - TraceProvider: `start_span()`, `end_span()`, `inject_context()`, `extract_context()`
    - Create `core/observability/manager.py` with `ObservabilityManager` composite holding metrics, logs, traces providers
    - _Requirements: 3.5, 2.4_
  - [x] 8.5 Implement ComputeManager and ComputeProvider
    - Create `core/compute/provider.py` with `ComputeResource` dataclass and `ComputeProvider` ABC
    - Methods: `provision()`, `execute()`, `get_status()`, `release()`, `list_resources()`
    - Create `core/compute/manager.py` with `ComputeManager` facade including `release_resources()` batch method
    - _Requirements: 3.6, 2.4_
  - [x] 8.6 Implement RuntimeEngineManager and RuntimeEngineProvider
    - Create `core/runtime_engine/provider.py` with `RuntimeEngineProvider` ABC
    - Methods: `execute_query()`, `transform_data()`, `read_data()`, `write_data()`
    - Create `core/runtime_engine/manager.py` with `RuntimeEngineManager` facade with `resolve_engine()` method
    - _Requirements: 3.7, 2.4_

- [x] 9. Implement Workspace and WorkspaceMember models
  - [x] 9.1 Implement `workspaces/models.py`
    - `Workspace` model: UUID pk, name, slug (unique), owner_id (UUID), settings (JSON), is_active (bool), created_at, updated_at
    - `WorkspaceMember` model: UUID pk, workspace FK, user_id (UUID), role (choices: admin/editor/viewer), created_at, updated_at
    - `unique_together` constraint on `(workspace, user_id)`
    - Role validation via `choices` on the role field
    - _Requirements: 6.1, 6.2, 6.3, 6.4_
  - [x] 9.2 Implement `workspaces/serializers.py` and `workspaces/admin.py`
    - Create DRF serializers for Workspace and WorkspaceMember
    - Register both models in Django admin
    - _Requirements: 12.2_
  - [x] 9.3 Create Django migrations for workspace models
    - Run `makemigrations` to generate migration files for Workspace and WorkspaceMember
    - _Requirements: 6.5_

- [x] 10. Implement Django settings, URL configuration, and OpenAPI docs
  - [x] 10.1 Implement `config/settings.py`
    - Configure `PROVIDER_CONFIG` dict with all provider types and env-var-driven settings
    - Configure `DATABASES` for PostgreSQL via env vars with Docker Compose defaults
    - Configure `REST_FRAMEWORK` with `EnvelopeRenderer`, `URLPathVersioning`, default version "v1", allowed versions ["v1"], `drf_spectacular.openapi.AutoSchema`
    - Configure CORS via `django-cors-headers`: `CORS_ALLOW_ALL_ORIGINS`, `CORS_ALLOWED_ORIGINS`, `CORS_ALLOW_CREDENTIALS`, `CORS_ALLOW_METHODS`, `CORS_ALLOW_HEADERS`, `CORS_PREFLIGHT_MAX_AGE` — all from env vars
    - Configure `SPECTACULAR_SETTINGS` for OpenAPI schema generation
    - Configure `MIDDLEWARE` list: CorsMiddleware, CommonMiddleware, AuthenticationMiddleware
    - Configure `INSTALLED_APPS` with all apps (core, workspaces, stubs, DRF, cors-headers, drf-spectacular)
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 9.1, 9.2, 10.4, 11.1, 12.4_
  - [x] 10.2 Implement `config/urls.py`
    - Mount health check URLs at `/health/`
    - Mount API endpoints under `/api/v1/` prefix
    - Mount drf-spectacular schema at `/api/schema/` and Swagger UI at `/api/docs/`
    - _Requirements: 9.1, 9.3, 11.2, 11.3_

- [x] 11. Checkpoint
  - Ensure all Django code is consistent, settings are correct, and URL routing is wired. Ask the user if questions arise.

- [x] 12. Implement Docker infrastructure
  - [x] 12.1 Create `backend/Dockerfile`
    - Base image: `python:3.12-slim`
    - Install dependencies from `requirements.txt`
    - Copy application code
    - Expose port 8000
    - Add HEALTHCHECK for `/health/live`
    - Set entrypoint to `entrypoint.sh`
    - _Requirements: 14.1, 14.2, 14.5_
  - [x] 12.2 Create `backend/entrypoint.sh`
    - Run `python manage.py migrate --noinput` on startup
    - Start `gunicorn config.wsgi:application` bound to `0.0.0.0:8000`
    - _Requirements: 14.3, 14.4_
  - [x] 12.3 Create root-level `docker-compose.yml`
    - Active services: django (build from backend/Dockerfile, port 8000), frontend (port 3000), postgres (postgres:16, port 5432), keycloak (quay.io/keycloak/keycloak:24, port 8080)
    - Health checks and `depends_on` with `condition: service_healthy` for startup ordering: postgres → keycloak → django → frontend
    - Volume mounts for postgres_data and keycloak_data persistence
    - Shared `dataagentx-network` bridge network
    - Environment variables for all active provider connections
    - Commented-out service definitions for: minio, etcd, temporal, temporal-ui, prometheus, loki, tempo, grafana, alloy — with their ports, volumes, and env vars ready for activation
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6_

- [x] 13. Wire everything together and final integration
  - [x] 13.1 Update `core/apps.py` to call `register_all_providers()` in `ready()`
    - Ensure the AppConfig.ready() method imports and calls `register_all_providers()` from `core/providers/registry_setup.py`
    - _Requirements: 1.1_
  - [x] 13.2 Verify all URL routes, middleware chain, and renderer are connected
    - Ensure `config/urls.py` includes health URLs, API v1 namespace, and OpenAPI/docs endpoints
    - Ensure `config/settings.py` MIDDLEWARE includes CorsMiddleware, CommonMiddleware, AuthenticationMiddleware in correct order
    - Ensure REST_FRAMEWORK DEFAULT_RENDERER_CLASSES includes EnvelopeRenderer
    - _Requirements: 5.1, 8.1, 9.1, 10.4, 11.2_

- [x] 14. Final checkpoint
  - Ensure all code is complete, all files are created, and the project structure matches the design. Ask the user if questions arise.

## Notes

- All code is Python (Django 5.x / DRF)
- Only AuthManager/KeycloakAuthProvider are fully implemented; all other managers/providers are abstract interfaces
- Each task references specific requirement numbers for traceability
- Checkpoints ensure incremental validation between major phases
