# Design Document: Node Naming and Friendly Logs

## Overview

This feature propagates user-defined node labels from the frontend pipeline canvas through the API layer into Temporal workflow parameters, then uses those labels to produce human-readable log messages during pipeline execution. The Pipeline Runner panel in the frontend is updated to display a dedicated `node_name` column alongside existing log fields.

The implementation touches three layers:

1. **Backend Pipeline Service** (`pipeline_service.py`) — Resolves node labels from the active draft and injects a `node_name` field into each node configuration within `workflow_params`.
2. **Temporal Workflow** (`pipeline_extraction.py`) — Reads `node_name` from each node config and uses it in all log messages, replacing the current `[node_id[:8]]` prefix pattern.
3. **Frontend Pipeline Runner** (`pipeline-runner.tsx` + `pipeline-execution-store.ts`) — Parses the new `node_name` field from SSE log entries and renders it as a distinct column in the log display.

### Design Rationale

- **Additive-only changes**: The `node_name` field is added alongside existing fields (`node_id`, `tag`, `message`). No existing fields are removed or renamed, ensuring backward compatibility with in-progress and historical runs.
- **Resolution at the service layer**: Node labels are resolved once in `TemporalPipelineService.start_pipeline_execution()` rather than inside the workflow. This keeps the workflow deterministic (no DB access) and avoids coupling it to the draft schema.
- **Fallback to truncated ID**: When `node_name` is absent (legacy runs or missing labels), the workflow falls back to the existing `[node_id[:8]]` format, preserving current behavior.

## Architecture

```mermaid
sequenceDiagram
    participant FE as Frontend Canvas
    participant API as Pipeline Router
    participant SVC as TemporalPipelineService
    participant TW as PipelineExtractionWorkflow
    participant SSE as SSE Stream
    participant PR as Pipeline Runner

    FE->>API: POST /pipelines/{id}/execute
    API->>SVC: start_pipeline_execution()
    Note over SVC: Read active draft nodes<br/>Extract label from each node<br/>Apply fallback naming<br/>Truncate to 128 chars<br/>Inject node_name into configs
    SVC->>TW: Start workflow (workflow_params with node_name)
    TW->>TW: Execute nodes, log with node_name prefix
    Note over TW: _log() includes node_name field in log entry dict
    PR->>SSE: GET /runs/{run_id}/logs/stream
    SSE->>PR: SSE events with node_name field
    PR->>PR: Render node_name column in log display
```

### Component Interaction

```mermaid
graph LR
    subgraph Frontend
        A[Canvas Nodes<br/>label field in CanvasNode]
        B[Pipeline Runner<br/>LogLine + node_name]
    end
    subgraph Backend
        C[TemporalPipelineService<br/>resolve node_name]
        D[PipelineExtractionWorkflow<br/>use node_name in logs]
        E[SSE Stream Endpoint<br/>forward log entries]
    end

    A -->|drafts JSONB| C
    C -->|workflow_params| D
    D -->|_logs list| E
    E -->|SSE events| B
```

## Components and Interfaces

### 1. TemporalPipelineService (Backend)

**File**: `backend/app/temporal/pipeline_service.py`

**Changes**: Within `start_pipeline_execution()`, after resolving each node's configuration, extract the node label and inject it as `node_name`.

```python
def _resolve_node_name(self, node: dict, node_type: str) -> str:
    """Resolve a human-friendly name for a pipeline node.
    
    Priority:
    1. node["data"]["label"] (user-edited label stored in draft)
    2. node["label"] (top-level label field from CanvasNode)
    3. Default pattern: "<Type> Node"
    
    Returns a string truncated to 128 characters.
    """
```

**Interface contract for node configs**:

```python
# Each entry in source_node_configs, sql_node_configs, mapping_node_configs
# gains a new field:
{
    "node_id": str,       # existing — unchanged
    "node_name": str,     # NEW — max 128 chars, never empty
    # ... other existing fields unchanged
}
```

**Default naming map**:

| Node type pattern | Default name |
|---|---|
| `source`, `source-table` | "Source Node" |
| `sql`, `transform` | "SQL Node" |
| `mapping` | "Mapping Node" |
| `run-transformation` | "Transformation Node" |
| Other | "Node" |

### 2. PipelineExtractionWorkflow (Backend)

**File**: `backend/app/temporal/workflows/pipeline_extraction.py`

**Changes**:

- Modify `_log()` to accept an optional `node_name` parameter and include it in the log entry dict.
- Replace all `f"[{node_id[:8]}]"` prefixes with the resolved `node_name` (or fallback).
- Add a helper `_node_label()` that returns the formatted label string.
- Format integer values ≥ 1000 with comma separators using Python's `:,` format spec.
- For error-level logs, include both `node_name` and `node_id` in the log entry metadata.

**Updated `_log` signature**:

```python
def _log(
    self,
    stage: str,
    message: str,
    level: str = "info",
    node_name: str | None = None,
    node_id: str | None = None,
) -> None:
```

**Log entry dict structure** (emitted to `self._logs`):

```python
{
    "stage": str,
    "message": str,          # Human-readable, uses node_name
    "level": str,            # "info" | "warning" | "error"
    "tag": str,              # "INFO" | "WARN" | "ERR" | "SUCC"
    "state": str,
    "timestamp": str,        # ISO 8601
    "node_name": str | None, # NEW — the friendly label
    "node_id": str | None,   # NEW — included for error-level entries
}
```

**Log message formats**:

| Event | Format |
|---|---|
| Pipeline start | `Pipeline execution started: N source nodes, M SQL nodes, K mapping nodes` |
| Source extraction start | `"<node_name>" — Extracting data from <schema>.<table>...` |
| Source extraction complete | `"<node_name>" — Extraction complete (N rows)` |
| Batch staged | `"<node_name>" — Batch N: M rows extracted` |
| SQL start | `"<node_name>" — Executing SQL...` |
| SQL complete | `"<node_name>" — Completed successfully` |
| Mapping start | `"<node_name>" — Loading data into <target_table>...` |
| Mapping complete | `"<node_name>" — Completed successfully (N rows loaded)` |
| Node failure | `"<node_name>" — Failed: <error_description>` |
| Pipeline complete | `Pipeline execution completed successfully` |

### 3. Frontend Pipeline Runner

**File**: `frontend/components/pipeline-workspace/pipeline-runner.tsx`

**Changes**:

- Add `node_name` to the log line rendering between the tag column and message column.
- Update the filter logic to also match against `node_name`.

**File**: `frontend/lib/pipeline-workspace/types.ts`

**Changes**:

```typescript
export interface LogLine {
  timestamp: string;
  tag: LogTag;
  message: string;
  taskId: string;
  node_name?: string;  // NEW — friendly node label from backend
}
```

**File**: `frontend/stores/pipeline-execution-store.ts`

**Changes**:

- In the SSE parsing logic, extract `node_name` from the parsed JSON and include it in the `LogLine` object.

```typescript
const logLine: LogLine = {
  timestamp: parsed.timestamp ?? new Date().toISOString(),
  tag: parsed.tag ?? parsed.state ?? "INFO",
  message: parsed.message ?? parsed.state ?? JSON.stringify(parsed),
  taskId: parsed.node_id ?? parsed.taskId ?? "",
  node_name: parsed.node_name ?? undefined,  // NEW
};
```

### 4. SSE Stream Endpoint (No changes needed)

The existing SSE endpoint in `backend/app/routers/pipelines.py` already forwards the full log entry dict from the workflow query. Since `node_name` is added to the log entry dict in the workflow, it flows through automatically without endpoint changes.

## Data Models

### Workflow Params (Extended)

The `workflow_params` dict passed to `PipelineExtractionWorkflow.run()` gains a `node_name` field in each node config:

```python
workflow_params = {
    "pipeline_id": str,
    "workspace_id": str,
    "transfer_run_id": str,
    "runtime_type": str,
    "runtime_config": dict,
    "source_nodes": [
        {
            "node_id": str,
            "node_name": str,  # NEW
            "connection_id": str,
            "connector_type": str,
            # ... existing fields unchanged
        }
    ],
    "sql_nodes": [
        {
            "node_id": str,
            "node_name": str,  # NEW
            "code": str,
        }
    ],
    "mapping_nodes": [
        {
            "node_id": str,
            "node_name": str,  # NEW
            "target_table": str,
            "source_table": str,
            "column_mappings": list,
        }
    ],
    "sorted_node_ids": list[str],
}
```

### Log Entry (Extended)

```python
# Emitted by _log() and stored in self._logs
{
    "stage": str,
    "message": str,
    "level": str,
    "tag": str,
    "state": str,
    "timestamp": str,
    "node_name": str | None,  # NEW — present when log relates to a specific node
    "node_id": str | None,    # NEW — present on error-level entries for debugging
}
```

### Frontend LogLine (Extended)

```typescript
interface LogLine {
  timestamp: string;
  tag: LogTag;
  message: string;
  taskId: string;
  node_name?: string;  // NEW
}
```

### CanvasNode (Existing — No Changes)

The `CanvasNode` interface already has a `label: string` field. The draft JSONB stores nodes with their labels. No schema migration is needed.

```typescript
// Already exists in types.ts
interface CanvasNode {
  id: string;
  type: NodeType;
  label: string;  // This is the source of node_name
  position: Position;
  // ...
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Node name resolution produces correct output

*For any* pipeline node with a `label` field, if the label is a non-empty string that is not composed entirely of whitespace, then `_resolve_node_name` SHALL return that label (trimmed). If the label is empty, absent, or whitespace-only, then `_resolve_node_name` SHALL return the default pattern `"<Type> Node"` corresponding to the node's type.

**Validates: Requirements 1.1, 1.2**

### Property 2: Node name length invariant

*For any* string returned by `_resolve_node_name`, its length SHALL be at most 128 characters. If the resolved label exceeds 128 characters, it SHALL be truncated to exactly 128 characters.

**Validates: Requirements 1.3**

### Property 3: Workflow params field preservation

*For any* node configuration dictionary that exists before `node_name` injection, all original keys and their values SHALL be preserved unchanged after the injection. The resulting dictionary SHALL contain all original keys plus the new `node_name` key.

**Validates: Requirements 1.4, 6.3**

### Property 4: Log message formatting with node name

*For any* non-empty node_name string and valid parameters (schema, table, target_table, row_count, batch_num), the formatted log message SHALL begin with `"<node_name>" —` followed by the appropriate suffix for the log event type, and SHALL NOT contain raw UUID patterns.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.2, 3.4**

### Property 5: Thousand separator formatting

*For any* integer value of 1,000 or greater, when formatted for inclusion in a log message, the output string SHALL contain comma thousand separators matching Python's `f"{value:,}"` format. For values less than 1,000, no commas SHALL appear.

**Validates: Requirements 2.2, 2.6, 3.4, 3.5**

### Property 6: Log entry structure invariant

*For any* log entry emitted by `_log()` with a `node_name` parameter, the resulting log entry dict SHALL contain a `node_name` field set to that parameter value. For error-level log entries, the dict SHALL additionally contain a `node_id` field.

**Validates: Requirements 2.7, 4.3**

### Property 7: Fallback to truncated node_id

*For any* node whose workflow params do not contain a `node_name` field (or where `node_name` is None), the workflow SHALL use the format `[<node_id[:8]>]` as the label prefix in all log messages for that node.

**Validates: Requirements 2.8, 6.1**

### Property 8: No UUID references in info/warning logs

*For any* log message emitted at "info" or "warning" level when a `node_name` is available, the message string SHALL NOT contain full UUID patterns (8-4-4-4-12 hex) or truncated UUID fragments matching the pattern `[<hex_chars>]`.

**Validates: Requirements 3.1**

### Property 9: Error message truncation

*For any* error description string, when included in an error-level log message, the `error_description` portion of the message SHALL be at most 1,024 characters. The `error` field in the log entry dict SHALL be at most 2,048 characters. If the original error is empty or null, the error_description SHALL be "Unknown error".

**Validates: Requirements 4.1, 4.2, 4.5**

### Property 10: Frontend log filter matching

*For any* log entry and filter string, the filter SHALL return true if and only if the filter string (case-insensitive) is a substring of the message content, the `node_name` field (if present), or the `tag` field.

**Validates: Requirements 5.3**

## Error Handling

### Backend — Pipeline Service

| Error Condition | Handling |
|---|---|
| Node has no `data` or `label` field | Fall back to default `"<Type> Node"` pattern |
| Node label exceeds 128 characters | Truncate to 128 characters (no error raised) |
| Node type is unrecognized | Use generic default `"Node"` |
| Draft has no nodes | Proceed with empty node lists (existing behavior unchanged) |

### Backend — Temporal Workflow

| Error Condition | Handling |
|---|---|
| `node_name` missing from workflow params | Fall back to `[node_id[:8]]` format |
| Error message is empty or null | Use `"Unknown error"` as error_description |
| Error message exceeds 1024 chars (in message) | Truncate to 1024 characters |
| Error message exceeds 2048 chars (in error field) | Truncate to 2048 characters |
| Activity returns failed status | Log error with node_name prefix, include node_id in metadata |
| Unhandled exception in node execution | Catch, format error message, log at error level |

### Frontend — Pipeline Runner

| Error Condition | Handling |
|---|---|
| `node_name` field absent in SSE log entry | Render without node_name column (leave empty) |
| Mixed log entries (with/without node_name) | Render each independently based on its own fields |
| SSE stream disconnects | Existing reconnection/error handling unchanged |

## Testing Strategy

### Unit Tests (Example-Based)

- **Pipeline Service**: Test `_resolve_node_name` with specific examples:
  - Node with explicit label → returns label
  - Node with empty label → returns default
  - Node with whitespace-only label → returns default
  - Node with label > 128 chars → returns truncated
  - Each node type → correct default pattern

- **Workflow Log Formatting**: Test specific log message outputs:
  - Source start message format
  - SQL complete message format
  - Error message with truncation
  - Pipeline start/complete messages
  - Missing column error includes column name and table

- **Frontend Filter**: Test filter logic with specific examples:
  - Filter matches message content
  - Filter matches node_name
  - Filter matches tag
  - Filter is case-insensitive
  - Empty filter returns all entries

### Property-Based Tests

**Library**: Hypothesis (Python backend), fast-check (TypeScript frontend)

**Configuration**: Minimum 100 iterations per property test.

Each property test references its design document property:

| Property | Test Description | Tag |
|---|---|---|
| 1 | Generate random nodes with varying labels/types, verify resolution | Feature: node-naming-and-friendly-logs, Property 1: Node name resolution |
| 2 | Generate random strings (1-500 chars), verify length ≤ 128 | Feature: node-naming-and-friendly-logs, Property 2: Node name length invariant |
| 3 | Generate random dicts, inject node_name, verify original keys preserved | Feature: node-naming-and-friendly-logs, Property 3: Workflow params field preservation |
| 4 | Generate random node_names + params, verify message format pattern | Feature: node-naming-and-friendly-logs, Property 4: Log message formatting |
| 5 | Generate random integers, verify comma formatting for ≥ 1000 | Feature: node-naming-and-friendly-logs, Property 5: Thousand separator formatting |
| 6 | Generate random log calls with node_name, verify entry structure | Feature: node-naming-and-friendly-logs, Property 6: Log entry structure invariant |
| 7 | Generate random node_ids without node_name, verify fallback format | Feature: node-naming-and-friendly-logs, Property 7: Fallback to truncated node_id |
| 8 | Generate random info/warning messages with node_name, verify no UUID patterns | Feature: node-naming-and-friendly-logs, Property 8: No UUID in info/warning logs |
| 9 | Generate random error strings (0-5000 chars), verify truncation limits | Feature: node-naming-and-friendly-logs, Property 9: Error message truncation |
| 10 | Generate random log entries + filter strings, verify filter correctness | Feature: node-naming-and-friendly-logs, Property 10: Frontend log filter matching |

### Integration Tests

- End-to-end test: Create a pipeline with labeled nodes, execute, verify SSE stream contains `node_name` fields with correct values.
- Backward compatibility test: Execute a pipeline where workflow params lack `node_name`, verify fallback behavior in logs.

