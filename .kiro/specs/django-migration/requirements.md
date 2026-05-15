# Requirements Document

## Introduction

This document defines the requirements for "MSquare" — the migration of DataAgentX from FastAPI + Supabase to Django REST Framework. The project already has a partially scaffolded Django backend with a Manager/Provider architecture, Keycloak authentication, health checks, CORS, API versioning, response envelope, and OpenAPI documentation (see `backend/.kiro/specs/backend-poc/`). This spec covers the remaining migration work: new Django apps, domain models, REST API parity with the FastAPI codebase, AI agent execution with SSE streaming, Temporal workflow orchestration, Kafka CDC consumption, Celery-based infrastructure provisioning, and data processing engine integration.

All new models use `managed = False` initially to point at existing Supabase-managed tables. All new endpoints use `AllowAny` permission initially; authentication enforcement is deferred to the hardening phase. The existing Manager/Provider pattern is extended — not replaced — for all new infrastructure concerns.

## Glossary

- **API_Gateway**: The Django-based central entry point that handles routing, request validation, authentication delegation, and response formatting for all client requests.
- **ProviderRegistry**: The existing singleton registry that maps provider types to implementations, instantiates providers from configuration, and caches instances for reuse.
- **BaseProvider**: The existing abstract base class all infrastructure providers implement, defining `initialize()`, `health_check()`, and `shutdown()`.
- **Manager**: A facade class that delegates operations to the active Provider resolved via ProviderRegistry. One Manager per infrastructure concern.
- **ResponseEnvelope**: The existing standardized API response wrapper containing `success`, `data`, `message`, and optional `metadata` fields.
- **Connector_Registry**: An in-memory registry of supported connector types (PostgreSQL, MySQL, Snowflake, BigQuery, Salesforce, QuickBooks, etc.) with their metadata, required fields, and OAuth configuration.
- **WorkspaceConnector**: A model representing a configured connector instance within a workspace, storing connection parameters and credentials.
- **Connector_Service**: The service layer that handles connector testing, metadata retrieval (schemas, tables, columns), and OAuth flows.
- **Pipeline_Service**: The service layer that validates pipeline DAG definitions, generates preview DAGs, auto-generates DAGs from natural language, and triggers pipeline execution via Temporal.
- **DAG**: A Directed Acyclic Graph representing a data pipeline's execution plan with nodes (sources, transforms, destinations) and edges (data flow).
- **Persona**: An AI agent persona record containing name, system prompt, model configuration, and behavioral parameters. System personas are protected from deletion.
- **Persona_Cache**: An in-memory dictionary cache of Persona records, refreshed on write operations, used to avoid database round-trips on read-heavy agent execution paths.
- **ApiKey**: A user-managed API key record with Fernet-encrypted key value, scoped to a workspace, supporting BYOK (Bring Your Own Key) for LLM providers.
- **Fernet_Encryption**: Symmetric encryption using `cryptography.fernet.Fernet` with a key derived from the `ENCRYPTION_KEY` environment variable, used for API key storage.
- **SSE_Stream**: A Server-Sent Events stream implemented via Django's `StreamingHttpResponse`, used for real-time token streaming from LLM responses and workspace mapping progress.
- **LLM_Client**: A service that dispatches requests to configured LLM providers (OpenAI, Anthropic, Google, etc.) using API keys resolved from the ApiKey model.
- **Temporal_Worker**: A separate Python process that connects to the Temporal server and polls for workflow tasks on the DataAgentX task queue.
- **ETL_Workflow**: A Temporal workflow that executes a pipeline DAG using topological sort (Kahn's algorithm), with Saga pattern compensation and snapshot-based rollback.
- **Kafka_Consumer**: A daemon process that consumes CDC (Change Data Capture) events from Kafka topics and dispatches them to registered handlers.
- **CDC_Handler**: A handler function registered with the Kafka_Consumer that processes CDC events for a specific source type (generic, Salesforce, QuickBooks).
- **InstanceProvision**: A model representing a Terraform-provisioned infrastructure instance (e.g., a DigitalOcean Droplet running a Temporal cluster) with lifecycle state tracking.
- **Terraform_Runner**: A Celery task that executes `terraform apply` or `terraform destroy` commands to provision or tear down user infrastructure.
- **RuntimeEngine**: A data processing engine (Pandas, DuckDB, Polars, Spark) resolved via the existing RuntimeEngineProvider interface for executing data transformations within pipeline steps.
- **Subscription**: A CDC subscription that tracks the activation state of change data capture for a workspace connector.
- **Field_Mapping**: A configuration mapping source fields to destination fields for a workspace connector, used during ETL execution.
- **Swagger_UI**: The interactive API documentation interface served via `drf-spectacular`, allowing developers to browse, test, and explore all API endpoints with live request/response examples.

## Requirements

### Requirement 1: Django App Structure and Project Configuration

**User Story:** As a developer, I want the Django project extended with new domain apps matching the migration spec, so that each bounded context has its own app with models, views, serializers, and URLs.

#### Acceptance Criteria

1. THE API_Gateway SHALL include the following new Django apps registered in `INSTALLED_APPS`: connectors, pipeline, system, subscriptions, personas, api_keys, workflows, kafka_consumer, temporal_worker, engines, and infrastructure.
2. THE API_Gateway SHALL configure Celery with Redis as the broker and result backend, with settings loaded from environment variables (`CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND`).
3. THE API_Gateway SHALL add the following Python dependencies to `requirements.txt`: celery, redis, temporalio, confluent-kafka, boto3, python-terraform, pandas, duckdb, polars, and httpx.
4. THE API_Gateway SHALL configure the `ENCRYPTION_KEY` environment variable for Fernet encryption, with a validation check on startup that raises `ImproperlyConfigured` if the key is missing in non-debug mode.
5. THE API_Gateway SHALL register URL patterns for all new apps under the `/api/v1/` prefix, with static path segments ordered before dynamic path segments to prevent route shadowing.

### Requirement 2: Domain Models with Unmanaged Tables

**User Story:** As a developer, I want Django models that map to existing Supabase-managed database tables, so that the Django backend can read and write data without running migrations against the production schema.

All models use `managed = False` initially to reference existing Supabase-managed tables without taking over DDL. Switch to `managed = True` once Supabase is fully removed.

#### 2.1 ApiKey (`api_keys/models.py`)

```python
import uuid
from django.db import models

class ApiKey(models.Model):
    PROVIDER_CHOICES = [
        ("openai", "OpenAI"),
        ("gemini", "Gemini"),
        ("ollama", "Ollama"),
        ("localai", "LocalAI"),
    ]

    id                = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user_id           = models.UUIDField(null=False, blank=False)
    workspace_id      = models.UUIDField(null=True, blank=True)
    provider          = models.CharField(max_length=50, choices=PROVIDER_CHOICES)
    model             = models.CharField(max_length=255)
    label             = models.CharField(max_length=255)
    api_key_encrypted = models.TextField()   # Fernet-encrypted; never store plaintext
    is_active         = models.BooleanField(default=True)
    last_used_at      = models.DateTimeField(null=True, blank=True)
    created_at        = models.DateTimeField(auto_now_add=True)
    updated_at        = models.DateTimeField(auto_now=True)

    class Meta:
        db_table        = "user_api_keys"
        managed         = False
        unique_together = [("user_id", "workspace_id", "provider", "label")]
```

#### 2.2 Persona (`personas/models.py`)

```python
import uuid
from django.db import models

class Persona(models.Model):
    id            = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    slug          = models.CharField(max_length=255)
    name          = models.CharField(max_length=255)
    description   = models.TextField(null=True, blank=True)
    system_prompt = models.TextField(null=True, blank=True)
    model         = models.CharField(max_length=255)
    temperature   = models.FloatField(default=0.7)    # ge=0.0, le=2.0
    max_tokens    = models.IntegerField(default=1024)  # ge=1
    tags          = models.JSONField(default=list)
    created_by    = models.UUIDField(null=False, blank=False)
    workspace_id  = models.UUIDField(null=True, blank=True)
    is_system     = models.BooleanField(default=False)
    is_active     = models.BooleanField(default=True)
    created_at    = models.DateTimeField(auto_now_add=True)
    updated_at    = models.DateTimeField(auto_now=True)

    class Meta:
        db_table        = "agent_personas"
        managed         = False
        unique_together = [("slug", "workspace_id")]
```

#### 2.3 WorkspaceConnector (`workspaces/models.py`)

```python
import uuid
from django.db import models

class WorkspaceConnector(models.Model):
    id             = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace_id   = models.UUIDField(null=False, blank=False)
    connector_id   = models.CharField(max_length=255, null=True, blank=True)
    data_source_id = models.CharField(max_length=255, null=True, blank=True)
    name           = models.CharField(max_length=255)
    display_name   = models.CharField(max_length=255, null=True, blank=True)
    api_type       = models.CharField(max_length=255)
    auth_type      = models.CharField(max_length=255)
    tenant_support = models.JSONField(null=True, blank=True)
    credentials    = models.JSONField(null=True, blank=True)
    account_info   = models.JSONField(null=True, blank=True)
    region         = models.CharField(max_length=255, null=True, blank=True)
    created_at     = models.DateTimeField(auto_now_add=True)
    updated_at     = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "workspace_connectors"
        managed  = False
```

#### 2.4 InstanceProvision (`infrastructure/models.py`) — NEW

```python
import uuid
from django.db import models

class InstanceProvision(models.Model):
    STATUS_CHOICES = [
        ("pending",      "Pending"),
        ("provisioning", "Provisioning"),
        ("running",      "Running"),
        ("failed",       "Failed"),
        ("destroyed",    "Destroyed"),
    ]

    CLOUD_CHOICES = [
        ("digitalocean", "DigitalOcean"),
        ("aws",          "AWS"),           # future
        ("gcp",          "GCP"),           # future
    ]

    id                 = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace_id       = models.UUIDField(null=False, blank=False)
    user_id            = models.UUIDField(null=False, blank=False)
    cloud_provider     = models.CharField(max_length=50, choices=CLOUD_CHOICES, default="digitalocean")
    region             = models.CharField(max_length=100, default="blr1")
    instance_size      = models.CharField(max_length=100, default="s-2vcpu-4gb")
    cluster_name       = models.CharField(max_length=255)
    temporal_namespace = models.CharField(max_length=255)
    status             = models.CharField(max_length=50, choices=STATUS_CHOICES, default="pending")
    terraform_state    = models.JSONField(null=True, blank=True)   # stored tf state summary
    droplet_id         = models.CharField(max_length=255, null=True, blank=True)
    droplet_ip         = models.CharField(max_length=100, null=True, blank=True)
    temporal_host      = models.CharField(max_length=255, null=True, blank=True)
    error_message      = models.TextField(null=True, blank=True)
    cost_per_hour      = models.DecimalField(max_digits=10, decimal_places=4, null=True, blank=True)
    created_at         = models.DateTimeField(auto_now_add=True)
    updated_at         = models.DateTimeField(auto_now=True)
    destroyed_at       = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "instance_provisions"
```

#### 2.5 Supabase Table → Django Model Mapping

| Supabase Table | Django Model | Django App |
|----------------|-------------|------------|
| `connectors` | Read-only via ORM (`managed=False`) | `connectors` |
| `connector_objects` | Read-only via ORM | `connectors` |
| `connector_fields` | Read-only via ORM | `connectors` |
| `workspace_connectors` | `WorkspaceConnector` | `workspaces` |
| `workspace_connector_objects` | Read-only via ORM | `workspaces` |
| `workspace_connector_fields` | Read-only via ORM | `workspaces` |
| `agent_personas` | `Persona` | `personas` |
| `user_api_keys` | `ApiKey` | `api_keys` |
| `sources_subscriptions` | `Subscription` model | `subscriptions` |
| `cdc_state` | `CDCState` model | `subscriptions` |
| `jobs` | Read/write via ORM | `workflows` |
| `data_sources` | Read-only via ORM | `workspaces` |
| `instance_provisions` | `InstanceProvision` | `infrastructure` (**NEW**) |

#### Acceptance Criteria

1. THE api_keys app SHALL define the ApiKey model exactly as specified in section 2.1, with `PROVIDER_CHOICES` for openai, gemini, ollama, and localai, Fernet-encrypted `api_key_encrypted` field, `last_used_at` tracking, and `unique_together` constraint on `(user_id, workspace_id, provider, label)`. The model SHALL use `managed = False` and `db_table = "user_api_keys"`.
2. THE personas app SHALL define the Persona model exactly as specified in section 2.2, with `slug` for URL-friendly identification, `tags` as JSONField, `created_by` UUID, `is_system` flag for protected personas, and `unique_together` constraint on `(slug, workspace_id)`. The model SHALL use `managed = False` and `db_table = "agent_personas"`.
3. THE workspaces app SHALL define the WorkspaceConnector model exactly as specified in section 2.3, with `connector_id`, `data_source_id`, `display_name`, `api_type`, `auth_type`, `tenant_support`, `credentials`, and `account_info` JSONFields. The model SHALL use `managed = False` and `db_table = "workspace_connectors"`.
4. THE infrastructure app SHALL define the InstanceProvision model exactly as specified in section 2.4, with `STATUS_CHOICES` (pending, provisioning, running, failed, destroyed), `CLOUD_CHOICES` (digitalocean, aws, gcp), Terraform state tracking, droplet metadata, `cost_per_hour`, and `destroyed_at` timestamp. The model SHALL use `managed = True` and `db_table = "instance_provisions"` since this is a new table not in Supabase.
5. THE subscriptions app SHALL define a Subscription model with fields: id (UUID primary key), workspace_connector_id (UUID foreign key to WorkspaceConnector), status (CharField with choices: active, paused, inactive), last_event_at (DateTimeField, nullable), config (JSONField), created_at (DateTimeField), and updated_at (DateTimeField). The model SHALL use `managed = False` and `db_table = "subscriptions"`.
6. ALL models mapping to existing Supabase tables SHALL follow the mapping defined in section 2.5, using `managed = False` to avoid DDL conflicts during the migration period.

### Requirement 3: Connector Registry and Metadata API

**User Story:** As a frontend developer, I want API endpoints that list available connector types, test connections, and retrieve schema metadata, so that the UI can guide users through connector setup.

#### Acceptance Criteria

1. WHEN a GET request is sent to `/api/v1/connectors/registry`, THE Connector_Service SHALL return a list of all supported connector types with their display name, category (database, warehouse, saas, file), required configuration fields, and optional configuration fields.
2. WHEN a GET request is sent to `/api/v1/connectors/registry/{connector_type}`, THE Connector_Service SHALL return the detailed metadata for the specified connector type including field definitions, authentication methods, and documentation URL.
3. WHEN a POST request is sent to `/api/v1/connectors/test` with connection parameters, THE Connector_Service SHALL attempt to establish a connection to the specified data source and return a success or failure result with diagnostic details.
4. WHEN a GET request is sent to `/api/v1/connectors/{connector_id}/metadata/schemas`, THE Connector_Service SHALL return the list of schemas available in the connected data source.
5. WHEN a GET request is sent to `/api/v1/connectors/{connector_id}/metadata/tables` with an optional schema filter, THE Connector_Service SHALL return the list of tables available in the connected data source.
6. WHEN a GET request is sent to `/api/v1/connectors/{connector_id}/metadata/columns/{table_name}`, THE Connector_Service SHALL return the list of columns with their data types for the specified table.
7. IF a connector test or metadata request fails due to invalid credentials or unreachable host, THEN THE Connector_Service SHALL return HTTP 400 with a descriptive error message identifying the failure reason.

### Requirement 4: Connector OAuth Flow API

**User Story:** As a frontend developer, I want OAuth-based connector setup endpoints, so that users can authenticate with SaaS connectors (Salesforce, QuickBooks) via browser redirect flows.

#### Acceptance Criteria

1. WHEN a GET request is sent to `/api/v1/connectors/oauth/{connector_type}/authorize` with a workspace_id and redirect_uri, THE Connector_Service SHALL return an authorization URL for the specified OAuth provider.
2. WHEN a GET request is sent to `/api/v1/connectors/oauth/{connector_type}/callback` with an authorization code, THE Connector_Service SHALL exchange the code for access and refresh tokens, store the encrypted credentials in a WorkspaceConnector record, and redirect the user to the frontend callback URL.
3. WHEN a POST request is sent to `/api/v1/connectors/oauth/{connector_type}/refresh` with a connector_id, THE Connector_Service SHALL refresh the OAuth tokens using the stored refresh token and update the WorkspaceConnector credentials.
4. IF the OAuth authorization or token exchange fails, THEN THE Connector_Service SHALL return HTTP 400 with the OAuth error code and description.

### Requirement 5: Workspace Connector CRUD API

**User Story:** As a frontend developer, I want CRUD endpoints for workspace connectors, so that users can create, view, update, and delete their configured data source and destination connections.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/api/v1/workspaces/{workspace_id}/connectors` with connector configuration, THE API_Gateway SHALL create a new WorkspaceConnector record and return the created resource.
2. WHEN a GET request is sent to `/api/v1/workspaces/{workspace_id}/connectors`, THE API_Gateway SHALL return a paginated list of all connectors belonging to the specified workspace.
3. WHEN a GET request is sent to `/api/v1/workspaces/{workspace_id}/connectors/{connector_id}`, THE API_Gateway SHALL return the full details of the specified connector.
4. WHEN a PUT request is sent to `/api/v1/workspaces/{workspace_id}/connectors/{connector_id}` with updated configuration, THE API_Gateway SHALL update the WorkspaceConnector record and return the updated resource.
5. WHEN a DELETE request is sent to `/api/v1/workspaces/{workspace_id}/connectors/{connector_id}`, THE API_Gateway SHALL soft-delete or deactivate the WorkspaceConnector record and return HTTP 204.
6. IF a connector referenced by ID does not exist or does not belong to the specified workspace, THEN THE API_Gateway SHALL return HTTP 404.

### Requirement 6: Field Mapping and SSE Streaming API

**User Story:** As a frontend developer, I want endpoints to configure field mappings for connectors and stream mapping progress in real time, so that users can map source fields to destination fields with live feedback.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/api/v1/workspaces/{workspace_id}/connectors/{connector_id}/field-mapping` with mapping configuration, THE API_Gateway SHALL store the field mapping and return the created mapping resource.
2. WHEN a GET request is sent to `/api/v1/workspaces/{workspace_id}/connectors/{connector_id}/field-mapping`, THE API_Gateway SHALL return the current field mapping configuration for the specified connector.
3. WHEN a PUT request is sent to `/api/v1/workspaces/{workspace_id}/connectors/{connector_id}/field-mapping` with updated mapping, THE API_Gateway SHALL update the field mapping and return the updated resource.
4. WHEN a POST request is sent to `/api/v1/workspaces/{workspace_id}/connectors/{connector_id}/mapping-run`, THE API_Gateway SHALL initiate a mapping validation run and return a `StreamingHttpResponse` with `content_type="text/event-stream"` that emits SSE events for each mapping step (validation, preview, completion).
5. IF the SSE client disconnects during a mapping run, THEN THE API_Gateway SHALL detect the disconnection and terminate the mapping run gracefully without leaving orphaned processes.

### Requirement 7: Pipeline Validation and DAG API

**User Story:** As a frontend developer, I want endpoints to validate pipeline definitions, preview DAG structures, generate DAGs from natural language, and trigger pipeline execution, so that users can build and run data pipelines.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/api/v1/pipeline/validate` with a pipeline definition, THE Pipeline_Service SHALL validate the DAG structure for cycles, missing node references, and invalid edge connections, and return a validation result with any errors.
2. WHEN a POST request is sent to `/api/v1/pipeline/preview-dag` with a pipeline definition, THE Pipeline_Service SHALL return a preview of the DAG structure including node positions, edge connections, and estimated execution order using topological sort.
3. WHEN a POST request is sent to `/api/v1/pipeline/generate-dag` with a natural language description, THE Pipeline_Service SHALL use the LLM_Client to generate a DAG definition from the description and return the generated pipeline structure.
4. WHEN a POST request is sent to `/api/v1/pipeline/trigger` with a pipeline_id and execution parameters, THE Pipeline_Service SHALL submit the pipeline for execution via the WorkflowManager and return the workflow run ID.
5. IF a pipeline definition contains a cycle, THEN THE Pipeline_Service SHALL return HTTP 400 with an error identifying the nodes involved in the cycle.
6. IF a pipeline trigger references a pipeline with unresolved connectors, THEN THE Pipeline_Service SHALL return HTTP 400 identifying the missing connector references.

### Requirement 8: System Metadata API

**User Story:** As a frontend developer, I want a system metadata endpoint, so that the UI can display platform version, available features, and configuration details.

#### Acceptance Criteria

1. WHEN a GET request is sent to `/api/v1/system/metadata`, THE API_Gateway SHALL return a JSON object containing the platform version, available connector types, enabled feature flags, and API version information.
2. THE `/api/v1/system/metadata` endpoint SHALL NOT require authentication.

### Requirement 9: CDC Subscription Management API

**User Story:** As a frontend developer, I want endpoints to activate, pause, and check the status of CDC subscriptions, so that users can control real-time data synchronization for their connectors.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/api/v1/subscriptions/{connector_id}/activate` with subscription configuration, THE API_Gateway SHALL create or reactivate a Subscription record, register the CDC topic with the Kafka_Consumer, and return the subscription status.
2. WHEN a POST request is sent to `/api/v1/subscriptions/{connector_id}/pause`, THE API_Gateway SHALL set the Subscription status to paused, pause the Kafka consumer for the associated topic, and return the updated status.
3. WHEN a GET request is sent to `/api/v1/subscriptions/{connector_id}/status`, THE API_Gateway SHALL return the current subscription status including last event timestamp, event count, and consumer lag.
4. IF a subscription activation fails due to an invalid connector or unreachable Kafka broker, THEN THE API_Gateway SHALL return HTTP 400 with a descriptive error message.

### Requirement 10: Persona CRUD API with In-Memory Cache

**User Story:** As a frontend developer, I want CRUD endpoints for AI agent personas with fast reads via caching, so that agent execution can resolve persona configuration without database latency.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/api/v1/personas` with persona data, THE API_Gateway SHALL create a new Persona record, invalidate the Persona_Cache, and return the created resource.
2. WHEN a GET request is sent to `/api/v1/personas`, THE API_Gateway SHALL return a list of all personas from the Persona_Cache, refreshing the cache from the database if the cache is empty.
3. WHEN a GET request is sent to `/api/v1/personas/{persona_id}`, THE API_Gateway SHALL return the persona details from the Persona_Cache.
4. WHEN a PUT request is sent to `/api/v1/personas/{persona_id}` with updated data, THE API_Gateway SHALL update the Persona record, invalidate the Persona_Cache, and return the updated resource.
5. WHEN a DELETE request is sent to `/api/v1/personas/{persona_id}`, THE API_Gateway SHALL delete the Persona record, invalidate the Persona_Cache, and return HTTP 204.
6. IF a DELETE request targets a Persona where `is_system` is True, THEN THE API_Gateway SHALL return HTTP 403 with a message indicating system personas are protected from deletion.
7. THE Persona_Cache SHALL be implemented as a module-level dictionary that is populated on first read and invalidated on any write operation (create, update, delete).

### Requirement 11: Agent Execution and SSE Streaming API

**User Story:** As a frontend developer, I want an endpoint that executes an AI agent with a given persona and streams LLM response tokens in real time, so that users see agent responses as they are generated.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/api/v1/agents/run` with a persona_id, conversation context, and user message, THE API_Gateway SHALL resolve the persona from the Persona_Cache, resolve the API key from the ApiKey model, and return a `StreamingHttpResponse` with `content_type="text/event-stream"` that streams LLM response tokens as SSE events.
2. EACH SSE event in the agent run stream SHALL contain a JSON payload with fields: `type` (one of: token, error, done), `content` (the token text or error message), and `metadata` (optional model information).
3. WHEN the LLM response is complete, THE SSE_Stream SHALL emit a final event with `type="done"` and close the stream.
4. IF the LLM provider returns an error during streaming, THEN THE SSE_Stream SHALL emit an event with `type="error"` containing the error details and close the stream.
5. IF the SSE client disconnects during an agent run, THEN THE API_Gateway SHALL detect the disconnection and cancel the in-flight LLM request to avoid wasted compute.

### Requirement 12: API Key CRUD with Fernet Encryption

**User Story:** As a frontend developer, I want CRUD endpoints for API keys with encrypted storage, so that users can securely manage their BYOK (Bring Your Own Key) LLM provider credentials.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/api/v1/api-keys` with a provider name, API key value, and label, THE API_Gateway SHALL encrypt the API key using Fernet_Encryption, store the encrypted value in the ApiKey model, and return the created resource with the key value masked.
2. WHEN a GET request is sent to `/api/v1/api-keys`, THE API_Gateway SHALL return a list of all API keys for the requesting user with key values masked (showing only the last four characters).
3. WHEN a GET request is sent to `/api/v1/api-keys/{key_id}`, THE API_Gateway SHALL return the API key details with the key value masked.
4. WHEN a DELETE request is sent to `/api/v1/api-keys/{key_id}`, THE API_Gateway SHALL deactivate the ApiKey record and return HTTP 204.
5. THE Fernet_Encryption SHALL derive the encryption key from the `ENCRYPTION_KEY` environment variable using a deterministic key derivation function.
6. IF the `ENCRYPTION_KEY` environment variable is not set when an encryption or decryption operation is attempted, THEN THE API_Gateway SHALL return HTTP 500 with a message indicating encryption is not configured.
7. FOR ALL valid API key values, encrypting then decrypting SHALL produce the original API key value (round-trip property).

### Requirement 13: Workflow Control API (Temporal)

**User Story:** As a frontend developer, I want endpoints to control Temporal workflow execution, so that users can pause, resume, cancel, terminate, retry, and check the status of running pipelines.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/api/v1/workflows/{workflow_id}/pause`, THE WorkflowManager SHALL send a pause signal to the Temporal workflow and return the updated workflow status.
2. WHEN a POST request is sent to `/api/v1/workflows/{workflow_id}/resume`, THE WorkflowManager SHALL send a resume signal to the Temporal workflow and return the updated workflow status.
3. WHEN a POST request is sent to `/api/v1/workflows/{workflow_id}/cancel`, THE WorkflowManager SHALL request cancellation of the Temporal workflow and return the updated workflow status.
4. WHEN a POST request is sent to `/api/v1/workflows/{workflow_id}/terminate`, THE WorkflowManager SHALL forcefully terminate the Temporal workflow and return the termination confirmation.
5. WHEN a POST request is sent to `/api/v1/workflows/{workflow_id}/retry`, THE WorkflowManager SHALL retry the failed Temporal workflow from the last checkpoint and return the new workflow run ID.
6. WHEN a GET request is sent to `/api/v1/workflows/{workflow_id}/status`, THE WorkflowManager SHALL query the Temporal server for the workflow execution status and return the current state, start time, and any error details.
7. IF a workflow_id does not correspond to a known Temporal workflow execution, THEN THE API_Gateway SHALL return HTTP 404.

### Requirement 14: Temporal Worker and ETL Workflow Execution

**User Story:** As a platform operator, I want a Temporal worker process that executes ETL workflows using topological sort with Saga pattern compensation, so that pipeline execution is reliable and recoverable.

#### Acceptance Criteria

1. THE Temporal_Worker SHALL run as a separate Python process that connects to the Temporal server using the host and port from the `TEMPORAL_HOST` and `TEMPORAL_PORT` environment variables and polls the `dataagentx` task queue.
2. THE ETL_Workflow SHALL accept a pipeline DAG definition and execute nodes in topological order determined by Kahn's algorithm, respecting data dependencies between nodes.
3. WHEN an ETL_Workflow step completes successfully, THE ETL_Workflow SHALL create a snapshot of the step's output data for use in compensation.
4. IF an ETL_Workflow step fails, THEN THE ETL_Workflow SHALL execute compensation activities for all previously completed steps in reverse order using the Saga pattern, restoring data from snapshots.
5. EACH ETL_Workflow step SHALL resolve the appropriate RuntimeEngine (Pandas, DuckDB, Polars, or Spark) via the existing RuntimeEngineProvider interface to execute the data transformation.
6. THE Temporal_Worker SHALL register all workflow and activity definitions on startup and log registration confirmation.
7. IF the Temporal server is unreachable on worker startup, THEN THE Temporal_Worker SHALL retry the connection with exponential backoff up to a configurable maximum retry count.

### Requirement 15: Kafka Consumer and CDC Event Handling

**User Story:** As a platform operator, I want a Kafka consumer process that ingests CDC events and dispatches them to type-specific handlers, so that real-time data changes from source systems are processed.

#### Acceptance Criteria

1. THE Kafka_Consumer SHALL run as a daemon thread or separate process that connects to the Kafka broker using the `KAFKA_BOOTSTRAP_SERVERS` environment variable and subscribes to configured CDC topics.
2. THE Kafka_Consumer SHALL maintain a registry of CDC_Handler functions keyed by source type (generic, salesforce, quickbooks) and dispatch each consumed event to the appropriate handler based on the event's source type field.
3. WHEN a CDC event is consumed, THE appropriate CDC_Handler SHALL parse the event payload, apply any source-specific transformations, and persist the change to the target data store.
4. IF a CDC event cannot be parsed or the handler raises an exception, THEN THE Kafka_Consumer SHALL log the error with the event offset and topic, and continue consuming subsequent events without crashing.
5. THE Kafka_Consumer SHALL commit offsets only after successful handler execution to ensure at-least-once delivery semantics.
6. IF the Kafka broker is unreachable, THEN THE Kafka_Consumer SHALL retry the connection with exponential backoff and log each retry attempt.

### Requirement 16: Infrastructure Provisioning API (Optional — Future Use)

**User Story:** As a platform operator, I want the infrastructure provisioning app scaffolded with models and API stubs, so that user-dedicated Temporal infrastructure can be enabled in the future without architectural changes. For now, all workloads run on shared platform infrastructure.

*This requirement is optional and deferred. Only the model, serializer, and stub endpoints are created. No Terraform execution or Celery tasks are implemented at this stage.*

#### Acceptance Criteria

1. THE infrastructure app SHALL define the InstanceProvision model with fields for cloud provider, region, instance type, status, terraform state, IP address, and metadata, so that the schema is ready for future provisioning workflows.
2. THE infrastructure app SHALL define a DRF serializer for the InstanceProvision model covering create, read, and status response shapes.
3. THE infrastructure app SHALL register stub URL patterns under `/api/v1/infrastructure/` for provision, destroy, status, and list endpoints that return HTTP 501 (Not Implemented) with a message indicating the feature is planned for a future release.
4. THE infrastructure app SHALL be registered in `INSTALLED_APPS` and included in the root URL configuration so that the app is discoverable in the OpenAPI schema.
5. THE InstanceProvision model SHALL use `managed = True` and `db_table = "instance_provisions"` since this is a new table with no Supabase dependency.
6. THE Terraform configuration files and Celery task definitions SHALL NOT be implemented at this stage; only the Django model, serializer, and stub views are required.

### Requirement 17: Data Processing Engine Integration

**User Story:** As a developer, I want concrete RuntimeEngineProvider implementations for Pandas, DuckDB, Polars, and Spark, so that pipeline steps can execute data transformations using the appropriate engine.

#### Acceptance Criteria

1. THE engines app SHALL provide a PandasEngineProvider that implements the RuntimeEngineProvider interface using the pandas library for `execute_query()`, `transform_data()`, `read_data()`, and `write_data()`.
2. THE engines app SHALL provide a DuckDBEngineProvider that implements the RuntimeEngineProvider interface using the duckdb library for in-process SQL analytics.
3. THE engines app SHALL provide a PolarsEngineProvider that implements the RuntimeEngineProvider interface using the polars library for high-performance columnar data processing.
4. THE engines app SHALL provide a SparkEngineProvider that implements the RuntimeEngineProvider interface using PySpark with Polars integration for distributed data processing. The SparkEngineProvider SHALL support reading from and writing to Polars DataFrames via Arrow interchange, enabling Polars-based preprocessing before Spark distributed execution and Polars-based postprocessing after Spark results are collected.
5. EACH engine provider SHALL be registered with the ProviderRegistry under the `runtime_engine` type so that the RuntimeEngineManager can resolve the configured engine at runtime.
6. WHEN `RuntimeEngineManager.resolve_engine()` is called, THE RuntimeEngineManager SHALL return the engine provider configured via the `RUNTIME_ENGINE_PROVIDER` environment variable.

### Requirement 18: LLM Client Service

**User Story:** As a developer, I want a service that dispatches LLM requests to multiple providers using workspace-scoped API keys, so that agent execution and DAG generation can use the user's preferred LLM.

#### Acceptance Criteria

1. THE LLM_Client SHALL support dispatching requests to OpenAI, Anthropic, and Google LLM providers using the `httpx` library with async streaming support.
2. WHEN the LLM_Client is invoked with a provider name and workspace_id, THE LLM_Client SHALL resolve the API key from the ApiKey model by matching provider and workspace_id, decrypt the key using Fernet_Encryption, and use the decrypted key for the provider API call.
3. THE LLM_Client SHALL support streaming responses, yielding individual tokens as they arrive from the provider's streaming API.
4. IF the resolved API key is invalid or the LLM provider returns an authentication error, THEN THE LLM_Client SHALL raise a descriptive exception identifying the provider and error type.
5. IF no API key is found for the requested provider and workspace, THEN THE LLM_Client SHALL raise an exception indicating the missing API key configuration.

### Requirement 19: Docker Compose Extension for Migration Services

**User Story:** As a developer, I want the Docker Compose configuration extended with Celery, Temporal, Kafka, and Redis services, so that the full migration stack runs locally with one command.

#### Acceptance Criteria

1. THE docker-compose.yml SHALL include a Redis service on port 6379 for Celery broker and result backend.
2. THE docker-compose.yml SHALL include a Celery worker service that runs `celery -A config worker` using the same Django image, depending on Redis and PostgreSQL.
3. THE docker-compose.yml SHALL include a Celery beat service that runs `celery -A config beat` for periodic task scheduling, depending on Redis.
4. THE docker-compose.yml SHALL uncomment and activate the existing Temporal and Temporal UI service definitions.
5. THE docker-compose.yml SHALL include Kafka and Zookeeper services, with Kafka on port 9092 and Zookeeper on port 2181.
6. THE docker-compose.yml SHALL include a Temporal worker service that runs the DataAgentX Temporal worker process, depending on the Temporal server.
7. ALL new services SHALL be connected to the existing `dataagentx-network` and include health checks where applicable.

### Requirement 20: Environment Variable Configuration

**User Story:** As a platform operator, I want all new service connections and credentials configurable via environment variables, so that the same codebase runs across local, staging, and production environments without code changes.

#### Acceptance Criteria

1. THE API_Gateway SHALL read the following environment variables for new services: `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND`, `KAFKA_BOOTSTRAP_SERVERS`, `ENCRYPTION_KEY`, `LLM_OPENAI_BASE_URL`, `LLM_ANTHROPIC_BASE_URL`, `LLM_GOOGLE_BASE_URL`, `TERRAFORM_WORKING_DIR`, and `DO_SPACES_KEY`, `DO_SPACES_SECRET`, `DO_SPACES_REGION`.
2. THE API_Gateway SHALL provide sensible defaults for all environment variables that enable local Docker Compose development without manual configuration.
3. THE `PROVIDER_CONFIG` dictionary in settings.py SHALL be extended with configuration blocks for the Kafka consumer, Celery, and Terraform runner, following the existing pattern of nested provider-specific configuration.
4. IF a required environment variable for an active provider is missing, THEN THE API_Gateway SHALL log a warning on startup identifying the missing variable and the affected provider.

### Requirement 21: Serializer and Response Format Consistency

**User Story:** As a frontend developer, I want all new API endpoints to use DRF serializers and the existing response envelope, so that response shapes are consistent and documented in the OpenAPI schema.

#### Acceptance Criteria

1. EACH new API endpoint SHALL use a DRF serializer for request validation and response serialization.
2. ALL API responses SHALL pass through the existing EnvelopeRenderer, producing the standard `{success, data, message, metadata}` shape.
3. WHEN a list endpoint supports pagination, THE API_Gateway SHALL include pagination metadata in the `metadata` field containing `page`, `page_size`, `total_count`, and `total_pages`.
4. FOR ALL DRF serializers, serializing then deserializing a valid payload SHALL produce an equivalent object (round-trip property).
5. THE `drf-spectacular` schema generation SHALL include all new endpoints with accurate request and response schemas.

### Requirement 22: URL Routing and Path Ordering

**User Story:** As a developer, I want URL patterns organized so that static paths are matched before dynamic paths, so that routes like `/connectors/registry` are not shadowed by `/connectors/{id}`.

#### Acceptance Criteria

1. THE API_Gateway SHALL order URL patterns within each app so that static path segments (e.g., `registry`, `test`, `oauth`) appear before dynamic path segments (e.g., `{connector_id}`, `{workflow_id}`).
2. THE API_Gateway SHALL use DRF routers or explicit `path()` definitions that prevent ambiguous route matching.
3. IF a request matches no defined route, THEN THE API_Gateway SHALL return HTTP 404 with a standardized error response.

### Requirement 23: Error Handling and Validation

**User Story:** As a frontend developer, I want consistent error responses with descriptive messages for all validation failures and server errors, so that the UI can display meaningful feedback.

#### Acceptance Criteria

1. WHEN a request body fails DRF serializer validation, THE API_Gateway SHALL return HTTP 400 with the `success` field set to false and `data` containing field-level error details.
2. WHEN a referenced resource (connector, persona, API key, workflow, provision) is not found, THE API_Gateway SHALL return HTTP 404 with a descriptive message identifying the missing resource type and ID.
3. IF an unhandled exception occurs during request processing, THEN THE API_Gateway SHALL return HTTP 500 with a generic error message and log the full exception traceback.
4. THE API_Gateway SHALL implement a DRF exception handler that catches all DRF and Django exceptions and formats them using the ResponseEnvelope.

### Requirement 24: Celery Configuration and Task Infrastructure

**User Story:** As a developer, I want Celery properly integrated with Django for asynchronous task execution, so that long-running operations like Terraform provisioning run in background workers.

#### Acceptance Criteria

1. THE API_Gateway SHALL include a `celery.py` module in the `config` package that creates a Celery application configured from Django settings with the `CELERY_` prefix namespace.
2. THE Celery application SHALL autodiscover tasks from all installed Django apps.
3. THE Celery worker SHALL use the Redis broker URL from the `CELERY_BROKER_URL` environment variable and the Redis result backend from `CELERY_RESULT_BACKEND`.
4. WHEN a Celery task fails, THE task infrastructure SHALL store the error details in the result backend for retrieval by the API.
5. THE Celery beat scheduler SHALL support periodic tasks defined in Django settings via `CELERY_BEAT_SCHEDULE`.

### Requirement 25: Swagger / OpenAPI Documentation

**User Story:** As a developer, I want auto-generated interactive API documentation via Swagger UI, so that I can browse, test, and explore all endpoints without reading source code.

#### Acceptance Criteria

1. THE API_Gateway SHALL use `drf-spectacular` to auto-generate an OpenAPI 3.0+ specification from all DRF serializers, viewsets, and URL patterns across every registered app (connectors, pipeline, system, subscriptions, workspaces, personas, api_keys, workflows, and infrastructure).
2. THE API_Gateway SHALL expose the raw OpenAPI JSON/YAML schema at `/api/schema/` and a Swagger UI at `/api/docs/` for interactive exploration and testing.
3. THE `/api/schema/` and `/api/docs/` endpoints SHALL NOT require authentication.
4. THE `SPECTACULAR_SETTINGS` in `settings.py` SHALL configure the API title as `"DataAgentX API"`, the version matching the current release, and `SERVE_INCLUDE_SCHEMA` set to `False`.
5. EACH DRF serializer SHALL include `help_text` on fields and `@extend_schema` decorators on views where needed, so that the generated schema contains accurate request bodies, response shapes, query parameters, and status codes for every endpoint.
6. THE generated OpenAPI schema SHALL document the standardized ResponseEnvelope wrapper (`success`, `data`, `message`, `metadata`) as the top-level response shape for all endpoints.
7. THE generated OpenAPI schema SHALL include per-endpoint error responses (400, 404, 500) with their envelope-wrapped error shapes.
8. WHEN a new API endpoint is added to any app, THE `drf-spectacular` schema generation SHALL automatically include it without manual schema registration.
