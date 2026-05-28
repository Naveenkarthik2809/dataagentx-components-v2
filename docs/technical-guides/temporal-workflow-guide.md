# Temporal Workflow Guide

This guide covers Temporal workflow development and operations within the DataAgentX platform. It explains the Temporal architecture, how to create and register workflows and activities, how to trigger and monitor workflow executions, and how to configure retry policies and timeouts. Use this as your reference for all Temporal-related development work.

## Temporal Architecture

The DataAgentX platform uses Temporal for durable workflow orchestration — managing long-running, reliable background processes such as data pipeline executions and agent operations. The Temporal subsystem consists of four components:

### Temporal Server

The Temporal server uses the `temporalio/auto-setup:1.29.1` image and handles all workflow orchestration logic. It manages workflow scheduling, task dispatch, state transitions, and timer management. The server exposes a gRPC endpoint on **port 7233** that the FastAPI backend and worker processes connect to for starting workflows, sending signals, and querying workflow state.

The `auto-setup` variant automatically initializes the required database schema on first startup, making it suitable for both local development and deployed environments.

### Dedicated PostgreSQL Database

Temporal uses a dedicated PostgreSQL instance (separate from the application and Keycloak databases) to persist:

- **Workflow execution state** — current status, pending activities, and signal channels for each running workflow
- **Event history** — the complete ordered sequence of events for every workflow execution, enabling replay and recovery
- **Visibility data** — indexed workflow metadata (workflow ID, type, status, start/close times) that powers search and listing in the Temporal UI and CLI

This separation ensures Temporal's storage needs don't compete with application data and can be scaled independently.

### Worker Process

The worker process is started via:

```bash
python -m app.temporal.worker
```

It connects to the Temporal server over gRPC, polls for tasks on registered task queues, and executes the corresponding workflow and activity code defined in the application. The worker runs in its own process (or container in Kubernetes) and can be scaled horizontally by running multiple instances.

In the local Docker Compose setup, the worker runs as the `temporal-worker` service. In Kubernetes, it runs as a separate deployment (`temporal-worker-deployment`).

### Temporal UI

The Temporal UI is a web interface for monitoring workflow executions. It provides:

- Real-time visibility into running, completed, and failed workflows
- Detailed workflow history with event-by-event inspection
- Ability to terminate or reset workflow executions
- Search and filtering by workflow ID, type, and status

The UI is accessible on **port 8080** and connects to the Temporal server's gRPC endpoint to fetch workflow data. In deployed environments, it is exposed at `temporal-dev.dataagentx.ai` (dev) and `temporal-stage.dataagentx.ai` (stage).

## Creating Workflows and Activities

This section covers how to create new workflows and activities following the project conventions, register them with the worker, and define task queues.

### Workflows

Workflows are class-based and live in `backend/app/temporal/workflows/`. Each workflow class uses the `@workflow.defn` decorator and must have a single entry point method decorated with `@workflow.run`.

**Key rules for workflows:**

- Workflows must be **deterministic** — no direct I/O, no random calls, no system clock access. Use `workflow.now()` instead of `datetime.now()`.
- All external work happens through activities, invoked via `workflow.execute_activity()`.
- Workflows can define `@workflow.query` methods for reading state and `@workflow.signal` methods for receiving external input.

**Example workflow class:**

```python
# backend/app/temporal/workflows/my_workflow.py

from __future__ import annotations

from datetime import timedelta
from typing import Any

from temporalio import workflow
from temporalio.common import RetryPolicy


@workflow.defn(name="MyWorkflow")
class MyWorkflow:
    """Durable workflow for a custom process."""

    def __init__(self) -> None:
        self._status: str = "pending"

    @workflow.query
    def get_status(self) -> str:
        """Query the current workflow status."""
        return self._status

    @workflow.run
    async def run(self, params: dict[str, Any]) -> dict[str, Any]:
        """
        Entry point for the workflow.

        params: dict containing all input data for the workflow.
        """
        self._status = "running"

        # Execute an activity with retry policy and timeout
        result = await workflow.execute_activity(
            "my_activity_function",
            {"input_key": params["some_value"]},
            start_to_close_timeout=timedelta(minutes=5),
            retry_policy=RetryPolicy(
                maximum_attempts=3,
                initial_interval=timedelta(seconds=2),
                backoff_coefficient=2.0,
                maximum_interval=timedelta(seconds=30),
            ),
        )

        self._status = "complete"
        return {"status": "success", "result": result}
```

**Pattern notes:**

- The `name` argument in `@workflow.defn(name="...")` is the workflow type name registered with Temporal. It must be unique.
- The `@workflow.run` method receives a single `params` dict containing all input data. This keeps the interface flexible and serializable.
- Use `workflow.execute_activity()` to call activities by their function name (string). Pass input as a single dict argument.

---

### Activities

Activities are async functions in `backend/app/temporal/activities/`. Each activity is decorated with `@activity.defn` and contains the actual business logic — database queries, API calls, file I/O, data processing, etc.

**Key rules for activities:**

- Activities **can** perform I/O, network calls, and non-deterministic operations (unlike workflows).
- Each activity should be a self-contained, retryable unit of work.
- Use `activity.heartbeat()` for long-running activities to report progress and prevent timeout.
- Use `activity.logger` for structured logging within activities.

**Example activity function:**

```python
# backend/app/temporal/activities/my_activities.py

from __future__ import annotations

import logging
from typing import Any

from temporalio import activity

logger = logging.getLogger(__name__)


@activity.defn
async def my_activity_function(params: dict[str, Any]) -> dict[str, Any]:
    """
    Perform a unit of work (e.g., call an external API, process data).

    Input: {"input_key": str}
    Output: {"result_key": str, "count": int}
    """
    input_value = params["input_key"]

    activity.logger.info("Processing: %s", input_value)
    activity.heartbeat("Starting processing")

    # Perform actual business logic here
    # (database queries, API calls, file operations, etc.)
    result = await do_some_work(input_value)

    activity.heartbeat("Processing complete")
    activity.logger.info("Completed processing for: %s", input_value)

    return {"result_key": result, "count": 1}
```

**Pattern notes:**

- Activities accept a single `params: dict[str, Any]` argument and return a dict (or a dataclass defined in `app/temporal/schemas.py`).
- Call `activity.heartbeat(detail)` periodically in long-running activities. This tells Temporal the activity is still alive and enables `heartbeat_timeout` detection.
- Import heavy dependencies inside the function body (not at module top level) if they are not needed by the worker at import time.

---

### Task Queues

Task queue constants are defined in `backend/app/temporal/task_queues.py`. A task queue is a named channel that connects workflow/activity scheduling (by the Temporal server) with worker polling.

```python
# backend/app/temporal/task_queues.py

"""Task queue constants for Temporal workers."""

# Pipeline extraction workflows (source → stage → load)
PIPELINE_EXTRACTION_QUEUE = "pipeline-extraction"

# Add new task queues here as needed:
# MY_FEATURE_QUEUE = "my-feature"
```

**Usage:**

- **Workflows** reference the task queue when executing activities (activities run on the same queue by default).
- **Workers** specify which task queue(s) to poll when starting up.
- **Clients** specify the task queue when starting a workflow execution.

Keep queue names as lowercase kebab-case strings. Define them as constants here so both the worker and the application code reference the same value.

---

### Worker Registration

The worker is defined in `backend/app/temporal/worker.py`. When you create a new workflow or activity, you must register it with the worker so it knows to execute that code when tasks arrive.

**Steps to register a new workflow or activity:**

1. **Import** the workflow class or activity function at the top of `worker.py`.
2. **Add the workflow** to the `workflows` list in the `Worker(...)` constructor.
3. **Add the activity** to the `activities` list in the `Worker(...)` constructor.

```python
# backend/app/temporal/worker.py (relevant section)

from app.temporal.task_queues import PIPELINE_EXTRACTION_QUEUE
from app.temporal.workflows.pipeline_extraction import PipelineExtractionWorkflow
from app.temporal.workflows.my_workflow import MyWorkflow  # ← new workflow
from app.temporal.activities.extraction import (
    resolve_source_connection,
    ensure_stage,
    estimate_row_count,
    extract_and_stage_batch,
    load_to_target,
    cleanup_stage,
    execute_sql_node,
    update_transfer_run,
)
from app.temporal.activities.my_activities import my_activity_function  # ← new activity


async def main():
    client = await Client.connect(TEMPORAL_HOST, namespace=TEMPORAL_NAMESPACE)

    worker = Worker(
        client,
        task_queue=PIPELINE_EXTRACTION_QUEUE,
        workflows=[
            PipelineExtractionWorkflow,
            MyWorkflow,  # ← register new workflow
        ],
        activities=[
            resolve_source_connection,
            ensure_stage,
            estimate_row_count,
            extract_and_stage_batch,
            load_to_target,
            cleanup_stage,
            execute_sql_node,
            update_transfer_run,
            my_activity_function,  # ← register new activity
        ],
    )

    await worker.run()
```

**Important:** If your new workflow uses a different task queue, you'll need to either create a separate worker instance or add a second `Worker` in the same process that polls the new queue. The simplest approach for most cases is to use the existing `PIPELINE_EXTRACTION_QUEUE` unless your workload has different scaling or isolation requirements.



## Retry Policies and Timeouts

When executing activities from a workflow, you configure timeouts and retry behavior to control how Temporal handles failures. These settings determine how long an activity can run, how often it reports progress, and what happens when it fails.

### Timeouts

Timeouts are passed as arguments to `workflow.execute_activity()`.

#### `start_to_close_timeout`

The maximum time an activity can take from the moment it starts executing to the moment it must complete. If the activity exceeds this duration, Temporal marks it as timed out and (depending on retry policy) may schedule a retry.

- **Required**: Yes — you must specify at least `start_to_close_timeout` or `schedule_to_close_timeout` for every activity execution.
- **Typical values**: 30 seconds to 10 minutes for API calls; up to several hours for batch processing.
- **What happens on timeout**: The activity is cancelled and a `TimeoutError` is raised. If retries remain, Temporal schedules a new attempt.

```python
result = await workflow.execute_activity(
    "my_activity",
    params,
    start_to_close_timeout=timedelta(minutes=5),
)
```

#### `heartbeat_timeout`

The maximum time allowed between consecutive `activity.heartbeat()` calls before Temporal considers the activity failed. Use this for long-running activities where you want early detection of a stalled or crashed worker — rather than waiting for the full `start_to_close_timeout` to expire.

- **Required**: No — only needed for activities that call `activity.heartbeat()`.
- **Typical values**: 30 seconds to 2 minutes.
- **What happens on timeout**: Temporal marks the activity as timed out. If the worker crashed, this detects it faster than `start_to_close_timeout` alone.
- **Best practice**: Call `activity.heartbeat()` at meaningful progress points (e.g., after each batch of rows processed).

```python
result = await workflow.execute_activity(
    "long_running_activity",
    params,
    start_to_close_timeout=timedelta(hours=2),
    heartbeat_timeout=timedelta(seconds=60),
)
```

In the activity implementation:

```python
@activity.defn
async def long_running_activity(params: dict) -> dict:
    for batch in get_batches(params["data"]):
        process(batch)
        activity.heartbeat(f"Processed batch {batch.id}")
    return {"status": "done"}
```

---

### RetryPolicy

The `RetryPolicy` class (from `temporalio.common`) controls how Temporal retries failed activities. By default, activities retry indefinitely with exponential backoff. You should always set an explicit retry policy to avoid unbounded retries.

Import:

```python
from temporalio.common import RetryPolicy
```

#### Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `maximum_attempts` | `int` | 0 (unlimited) | Maximum number of retry attempts including the initial execution. Set to `1` to disable retries entirely. Set to `0` for unlimited retries (not recommended for most activities). |
| `initial_interval` | `timedelta` | 1 second | Wait time before the first retry after a failure. Subsequent retries increase this interval based on the backoff coefficient. |
| `backoff_coefficient` | `float` | 2.0 | Multiplier applied to the retry interval after each attempt. For example, with `initial_interval=2s` and `backoff_coefficient=2.0`, retry intervals are: 2s, 4s, 8s, 16s, etc. |
| `maximum_interval` | `timedelta` | 100× initial_interval | Cap on the retry interval. Once the calculated interval exceeds this value, all subsequent retries use `maximum_interval` instead of continuing to grow. |

#### How retries work

1. Activity fails (exception, timeout, or worker crash).
2. Temporal waits `initial_interval` before the first retry.
3. Each subsequent retry waits `previous_interval × backoff_coefficient`, capped at `maximum_interval`.
4. Retries continue until `maximum_attempts` is reached or the activity succeeds.

---

### Complete Example

This example shows an activity execution configured with both timeouts and a retry policy:

```python
from __future__ import annotations

from datetime import timedelta
from typing import Any

from temporalio import workflow
from temporalio.common import RetryPolicy


@workflow.defn(name="DataExportWorkflow")
class DataExportWorkflow:
    """Workflow that exports data with robust retry and timeout configuration."""

    @workflow.run
    async def run(self, params: dict[str, Any]) -> dict[str, Any]:
        # Short activity with aggressive retries (e.g., API call)
        connection_info = await workflow.execute_activity(
            "resolve_connection",
            {"source_id": params["source_id"]},
            start_to_close_timeout=timedelta(seconds=30),
            retry_policy=RetryPolicy(
                maximum_attempts=5,
                initial_interval=timedelta(seconds=1),
                backoff_coefficient=2.0,
                maximum_interval=timedelta(seconds=10),
            ),
        )

        # Long-running activity with heartbeat monitoring
        export_result = await workflow.execute_activity(
            "export_data_batch",
            {"connection": connection_info, "query": params["query"]},
            start_to_close_timeout=timedelta(hours=1),
            heartbeat_timeout=timedelta(seconds=60),
            retry_policy=RetryPolicy(
                maximum_attempts=3,
                initial_interval=timedelta(seconds=5),
                backoff_coefficient=2.0,
                maximum_interval=timedelta(seconds=60),
            ),
        )

        return {"rows_exported": export_result["count"]}
```

**Guidelines for choosing values:**

- **Fast, idempotent operations** (API lookups, metadata fetches): short `start_to_close_timeout` (30s–2min), more `maximum_attempts` (3–5), short `initial_interval` (1–2s).
- **Long-running batch operations** (data exports, file processing): longer `start_to_close_timeout` (30min–2hr), add `heartbeat_timeout` (30–60s), fewer `maximum_attempts` (2–3), longer `initial_interval` (5–10s).
- **Non-retryable operations** (sending notifications, one-time writes): set `maximum_attempts=1` to disable retries, or use `non_retryable_error_types` to exclude specific exceptions.


## Triggering Workflows

Once workflows and activities are registered with the worker, you trigger them from application code using the Temporal client. This section covers the client helper, how to start workflow executions, and the pattern used in FastAPI route handlers.

### The Temporal Client (`app.temporal.client`)

The module `backend/app/temporal/client.py` provides a lazy-loaded, singleton Temporal client:

```python
# backend/app/temporal/client.py

from temporalio.client import Client

TEMPORAL_HOST = os.getenv("TEMPORAL_HOST", "temporal:7233")
TEMPORAL_NAMESPACE = os.getenv("TEMPORAL_NAMESPACE", "default")

_client_instance: Client | None = None


async def get_temporal_client() -> Client:
    """
    Lazy-loaded Temporal client. Safe to call multiple times.
    Returns the same client instance across the application.
    """
    global _client_instance

    if _client_instance is None:
        _client_instance = await Client.connect(
            TEMPORAL_HOST,
            namespace=TEMPORAL_NAMESPACE,
        )

    return _client_instance
```

**Key points:**

- **Singleton pattern** — the client connects once and reuses the same connection for all subsequent calls. This avoids opening a new gRPC connection on every request.
- **Environment-driven** — `TEMPORAL_HOST` defaults to `temporal:7233` (the in-cluster service name). For local development, set it to `localhost:7233`.
- **Async** — the function is `async` because the initial connection is asynchronous. After the first call, it returns the cached instance immediately.

Import it anywhere in the application:

```python
from app.temporal.client import get_temporal_client
```

---

### Starting a Workflow Execution

To trigger a workflow, you need three things:

1. **Task queue** — which queue the workflow should be dispatched to (must match what the worker polls)
2. **Workflow ID** — a unique identifier for this execution (used for deduplication and lookup)
3. **Input parameters** — the data passed to the workflow's `@workflow.run` method

```python
from app.temporal.client import get_temporal_client
from app.temporal.task_queues import PIPELINE_EXTRACTION_QUEUE
from app.temporal.workflows.my_workflow import MyWorkflow

# 1. Get the client
client = await get_temporal_client()

# 2. Start the workflow
handle = await client.start_workflow(
    MyWorkflow.run,                      # Workflow entry point method
    {"key": "value", "count": 42},       # Input parameters (single dict)
    id="my-workflow-abc123",             # Unique workflow ID
    task_queue=PIPELINE_EXTRACTION_QUEUE, # Task queue constant
)
```

**Parameter details:**

| Parameter | Description |
|-----------|-------------|
| First arg | The workflow's `@workflow.run` method reference (e.g., `MyWorkflow.run`) |
| Second arg | Input data passed to the workflow — must be JSON-serializable (typically a dict) |
| `id` | A unique string identifying this execution. If a workflow with this ID is already running, Temporal rejects the start request (deduplication). Use a deterministic format like `"feature-{entity_id}-{run_id}"` |
| `task_queue` | The task queue name — import from `app.temporal.task_queues` to keep it consistent with the worker |

**The returned handle** (`WorkflowHandle`) lets you:
- Query workflow state: `await handle.query(MyWorkflow.get_status)`
- Signal the workflow: `await handle.signal(MyWorkflow.some_signal, data)`
- Wait for the result: `result = await handle.result()`
- Cancel the workflow: `await handle.cancel()`

---

### Workflow ID Conventions

The project uses a descriptive, deterministic format for workflow IDs:

```python
workflow_id = f"pipeline-{str(pipeline_id)[:8]}-run-{str(transfer_run.id)}"
```

Guidelines:
- **Prefix with the feature domain** (e.g., `pipeline-`, `sync-`, `export-`) for easy filtering in the Temporal UI.
- **Include entity identifiers** so you can trace a workflow back to the business object that triggered it.
- **Keep it unique per execution** — append a run ID, timestamp, or UUID segment to avoid collisions with retries.

---

### Example: Triggering a Workflow from a FastAPI Route

Here's the complete pattern used in the codebase — a route handler that starts a Temporal workflow and returns immediately:

```python
# backend/app/routers/my_feature.py

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.auth import get_current_user, UserContext
from app.temporal.client import get_temporal_client
from app.temporal.task_queues import PIPELINE_EXTRACTION_QUEUE
from app.temporal.workflows.my_workflow import MyWorkflow

router = APIRouter()


@router.post("/api/v1/jobs/{job_id}/execute")
async def execute_job(
    job_id: str,
    db: Session = Depends(get_db),
    user: UserContext = Depends(get_current_user),
):
    """Start a background job — triggers a Temporal workflow and returns immediately."""

    # 1. Validate and load the entity from the database
    job = db.query(Job).filter(Job.id == UUID(job_id)).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    # 2. Build a unique workflow ID
    workflow_id = f"job-{job_id[:8]}-{user.user_id[:8]}"

    # 3. Prepare workflow input (must be JSON-serializable)
    workflow_params = {
        "job_id": str(job.id),
        "workspace_id": str(job.workspace_id),
        "config": job.config,
    }

    # 4. Get the Temporal client and start the workflow
    client = await get_temporal_client()

    handle = await client.start_workflow(
        MyWorkflow.run,
        workflow_params,
        id=workflow_id,
        task_queue=PIPELINE_EXTRACTION_QUEUE,
    )

    # 5. Return immediately — the workflow runs in the background
    return {
        "workflow_id": workflow_id,
        "status": "running",
        "job_id": str(job.id),
    }
```

**Pattern summary:**

1. **Validate inputs** and load any required data from the database.
2. **Construct a deterministic workflow ID** from entity identifiers.
3. **Build the params dict** with everything the workflow needs (it won't have access to the database session).
4. **Start the workflow** via `client.start_workflow()` — this returns a handle immediately.
5. **Return a response** to the caller without waiting for the workflow to complete. The client can poll for status separately.

This fire-and-forget pattern keeps API response times fast while Temporal handles the durable execution in the background.


## Temporal UI and Admin Tools

This section covers how to access the Temporal UI for monitoring workflow executions and how to use the admin tools pod for CLI-based operations.

### Temporal UI Access

The Temporal UI provides a web-based interface for browsing, inspecting, and managing workflow executions. Each environment has its own UI instance:

| Environment | URL | Namespace |
|-------------|-----|-----------|
| Development | `temporal-dev.dataagentx.ai` | `dataagentx-dev` |
| Staging | `temporal-stage.dataagentx.ai` | `dataagentx-stage` |
| Local | `localhost:8088` | `default` |

#### What you can do in the UI

- **Browse workflows** — view all running, completed, failed, and terminated workflow executions with filtering by workflow type, status, and time range
- **View execution history** — inspect the full event history of any workflow execution, including activity starts/completions, timers, signals, and state transitions
- **Search by workflow ID** — look up a specific execution by its workflow ID or run ID
- **Terminate executions** — manually terminate a running workflow that is stuck or no longer needed
- **View pending activities** — see which activities are currently scheduled or running within a workflow

The UI connects to the Temporal server's gRPC endpoint and provides read/write access to workflow state. Use it as your primary tool for debugging workflow issues and monitoring execution progress.

---

### Admin Tools Pod CLI

For advanced operations or scripting, use the Temporal admin tools pod deployed in each environment. This pod runs the `temporalio/admin-tools` image with the Temporal CLI (`temporal`) pre-installed and pre-configured to connect to the in-cluster Temporal server.

#### Connecting to the admin pod

Exec into the admin pod using `kubectl`:

```bash
# Dev environment
kubectl exec -it temporal-admin -n dataagentx-dev -- bash

# Stage environment
kubectl exec -it temporal-admin -n dataagentx-stage -- bash

# Prod environment
kubectl exec -it temporal-admin -n dataagentx -- bash
```

Once inside the pod, the `TEMPORAL_CLI_ADDRESS` environment variable is already set to `temporal-service:7233`, so all `temporal` CLI commands connect to the correct server automatically.

#### Listing workflows

List all workflow executions in the namespace:

```bash
temporal workflow list --namespace default
```

Filter by workflow type or status:

```bash
# List only running workflows
temporal workflow list --namespace default --query "ExecutionStatus='Running'"

# List workflows of a specific type
temporal workflow list --namespace default --query "WorkflowType='PipelineExtractionWorkflow'"
```

#### Describing a workflow execution

Get detailed information about a specific workflow execution, including its current status, start time, and input parameters:

```bash
temporal workflow describe --workflow-id <workflow-id> --namespace default
```

Example:

```bash
temporal workflow describe --workflow-id pipeline-abc12345-run-67890 --namespace default
```

This shows the workflow's execution status, history length, task queue, start/close times, and any pending activities.

#### Terminating a workflow

Terminate a running workflow that is stuck, misbehaving, or no longer needed:

```bash
temporal workflow terminate --workflow-id <workflow-id> --namespace default --reason "reason for termination"
```

Example:

```bash
temporal workflow terminate --workflow-id pipeline-abc12345-run-67890 --namespace default --reason "Stuck in retry loop, source system unavailable"
```

**Important:** Termination is immediate and irreversible. The workflow will not execute any cleanup logic or compensation activities. Use this as a last resort — prefer cancellation (`temporal workflow cancel`) when possible, as it allows the workflow to handle the cancellation gracefully.

#### Other useful commands

```bash
# Show the event history of a workflow execution
temporal workflow show --workflow-id <workflow-id> --namespace default

# Cancel a workflow (allows graceful cleanup)
temporal workflow cancel --workflow-id <workflow-id> --namespace default

# Signal a running workflow
temporal workflow signal --workflow-id <workflow-id> --namespace default --name <signal-name> --input '<json-data>'

# Count workflows by status
temporal workflow count --namespace default --query "ExecutionStatus='Running'"
```


## Dynamic Configuration

The Temporal server supports runtime configuration changes through the `temporal-dynamic-config` ConfigMap. This allows you to tune server behavior (limits, timeouts, feature flags) without restarting the Temporal server.

### ConfigMap Structure

The ConfigMap stores a YAML file (`development-sql.yaml`) as its data payload. Each configuration entry uses a key-value format with a `constraints` object that controls when the setting applies:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: temporal-dynamic-config
  namespace: dataagentx-dev
  labels:
    app.kubernetes.io/name: temporal
    app.kubernetes.io/part-of: dataagentx
data:
  development-sql.yaml: |
    limit.maxIDLength:
      - value: 255
        constraints: {}

    system.forceSearchAttributesCacheRefreshOnRead:
      - value: true
        constraints: {}
```

**Format rules:**

- Each config key (e.g., `limit.maxIDLength`) maps to an array of value/constraint pairs.
- The `value` field holds the setting value (string, number, boolean, or duration).
- The `constraints` object scopes the setting. An empty `constraints: {}` means the value applies globally. You can scope to a specific namespace or task queue:

```yaml
frontend.keepAliveMaxConnectionAge:
  - value: "5m"
    constraints: {}
  - value: "10m"
    constraints:
      namespace: "production"
```

**Common configuration keys:**

| Key | Description | Default |
|-----|-------------|---------|
| `limit.maxIDLength` | Maximum length for workflow/activity IDs | 255 |
| `system.forceSearchAttributesCacheRefreshOnRead` | Force refresh of search attribute cache on read | false |
| `frontend.keepAliveMaxConnectionAge` | Max gRPC connection age for frontend service | — |
| `history.maximumSignalsPerExecution` | Max signals a workflow can receive | 10000 |
| `limit.blobSize.error` | Max payload size before error | 2MB |

### How the Dynamic Config is Mounted

The Temporal deployment mounts the ConfigMap as a volume at `/etc/temporal/config/dynamicconfig/`. The server reads the file specified by the `DYNAMIC_CONFIG_FILE_PATH` environment variable:

```yaml
env:
  - name: DYNAMIC_CONFIG_FILE_PATH
    value: /etc/temporal/config/dynamicconfig/development-sql.yaml
volumeMounts:
  - name: temporal-dynamic-config
    mountPath: /etc/temporal/config/dynamicconfig
    readOnly: true
volumes:
  - name: temporal-dynamic-config
    configMap:
      name: temporal-dynamic-config
```

### Applying Configuration Changes

To update the dynamic configuration for a running Temporal server:

1. **Edit the ConfigMap file** for the target environment:

```bash
# Files are located at:
# k8s/dev/temporal-dynamic-config.yaml
# k8s/stage/temporal-dynamic-config.yaml
# k8s/prod/temporal-dynamic-config.yaml
```

2. **Apply the updated ConfigMap:**

```bash
# Dev environment
kubectl apply -f k8s/dev/temporal-dynamic-config.yaml -n dataagentx-dev

# Stage environment
kubectl apply -f k8s/stage/temporal-dynamic-config.yaml -n dataagentx-stage

# Prod environment
kubectl apply -f k8s/prod/temporal-dynamic-config.yaml -n dataagentx
```

3. **The Temporal server picks up changes automatically.** Because the server uses file-based dynamic config, it watches the mounted file for changes. Kubernetes propagates ConfigMap updates to the mounted volume, and the Temporal server detects the file change and reloads the configuration — no pod restart required.

> **Note:** ConfigMap volume propagation can take up to 60 seconds depending on the kubelet sync period. If you need immediate effect, you can restart the Temporal pod: `kubectl rollout restart deployment/temporal-deployment -n <namespace>`.


## Local Testing

This section covers how to run and test Temporal workflows locally — connecting to either a local Temporal server or the dev environment, and verifying workflow execution through the UI or CLI.

### Running the Worker Against a Local Temporal Server

For fully local development (using Docker Compose or a standalone Temporal server):

1. **Ensure the local Temporal server is running** (PostgreSQL → Temporal server → Temporal UI). See the [Local Setup Guide](local-setup-guide.md) for startup instructions.

2. **Set the `TEMPORAL_HOST` environment variable** to point to your local server:

```bash
export TEMPORAL_HOST=localhost:7233
export TEMPORAL_NAMESPACE=default
```

3. **Start the worker process:**

```bash
cd backend
python -m app.temporal.worker
```

The worker connects to `localhost:7233`, registers its workflows and activities, and begins polling for tasks. You should see log output confirming the connection and task queue registration.

### Running the Worker Against the Dev Temporal Server

To test against the shared dev environment (useful when you need real data or want to verify behavior in a deployed context):

**Option A: Port-forward the dev Temporal server to localhost**

```bash
# Forward the dev Temporal gRPC port to your local machine
kubectl port-forward -n dataagentx-dev svc/temporal-service 7233:7233
```

Then run the worker with the default host:

```bash
export TEMPORAL_HOST=localhost:7233
export TEMPORAL_NAMESPACE=default
cd backend
python -m app.temporal.worker
```

**Option B: Connect directly to the dev server (if network-accessible)**

```bash
export TEMPORAL_HOST=temporal-dev.dataagentx.ai:7233
export TEMPORAL_NAMESPACE=default
cd backend
python -m app.temporal.worker
```

> **Caution:** When running a local worker against the dev server, your worker will compete with the deployed worker for tasks on the same queue. This is fine for testing but be aware that your local worker may pick up tasks intended for the deployed worker (and vice versa). Coordinate with the team if testing on shared queues.

### Verifying Workflow Execution via the Temporal UI

The Temporal UI provides a visual interface to confirm workflows are running, inspect their history, and debug failures.

| Environment | URL |
|-------------|-----|
| Local | [http://localhost:8088](http://localhost:8088) |
| Dev | [https://temporal-dev.dataagentx.ai](https://temporal-dev.dataagentx.ai) |
| Stage | [https://temporal-stage.dataagentx.ai](https://temporal-stage.dataagentx.ai) |

**What to check:**

1. Navigate to the **Workflows** tab to see recent executions.
2. Filter by workflow type or ID to find your specific execution.
3. Click into a workflow to see the **Event History** — each activity start, completion, and any failures are recorded.
4. Check the **Input** and **Result** tabs to verify the data flowing through the workflow.
5. If a workflow is stuck, check the **Pending Activities** section for timeout or retry information.

### Verifying via the Temporal CLI

The Temporal CLI (`temporal`) provides command-line access to workflow operations. Install it locally or use the admin tools pod in Kubernetes.

**List recent workflow executions:**

```bash
# List all workflows (most recent first)
temporal workflow list

# Filter by workflow type
temporal workflow list --query "WorkflowType='MyWorkflow'"

# Filter by status
temporal workflow list --query "ExecutionStatus='Running'"
```

**Describe a specific workflow execution:**

```bash
# Get detailed info about a workflow by its ID
temporal workflow describe --workflow-id "my-workflow-abc123"
```

This shows the workflow's current status, start time, task queue, input parameters, and (if completed) the result.

**Show workflow event history:**

```bash
# View the full event history
temporal workflow show --workflow-id "my-workflow-abc123"
```

**Terminate a stuck workflow:**

```bash
temporal workflow terminate --workflow-id "my-workflow-abc123" --reason "Testing cleanup"
```

**Using the CLI against a specific server:**

```bash
# Local server
temporal workflow list --address localhost:7233

# Dev server (via port-forward)
temporal workflow list --address localhost:7233 --namespace default
```

> **Tip:** For CLI operations against the deployed cluster without port-forwarding, use the Temporal admin tools pod. See the [Temporal UI and Admin Tools](#temporal-ui) section above for `kubectl exec` instructions.

---

## Related Documents

- [Architecture Overview](./architecture-overview.md) — System components and data flow
- [Local Setup Guide](./local-setup-guide.md) — Set up your local development environment
- [Backend Development Guide](./backend-development-guide.md) — FastAPI patterns and conventions
