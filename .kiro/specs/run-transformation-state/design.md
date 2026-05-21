# Design Document: Run Transformation State

## Overview

This design adds state injection capabilities to the Run Transformation node, enabling orchestration pipelines to pass dynamic key-value variables and structured table data into nested transformation pipeline executions. The feature spans four layers: database schema (Alembic migration), frontend config UI, backend executor, and nested pipeline service.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│  Frontend: RunTransformationConfig                                   │
│  ┌─────────────────┐  ┌──────────────────────────────────────────┐  │
│  │ Pipeline Select  │  │ State Variables (key-value-list)         │  │
│  └─────────────────┘  │  [name] [value] [✕]                     │  │
│                        │  [name] [value] [✕]                     │  │
│                        │  [+ Add Variable]                        │  │
│                        └──────────────────────────────────────────┘  │
│                        ┌──────────────────────────────────────────┐  │
│                        │ State Tables (state-table)               │  │
│                        │  Table 1: columns + rows grid            │  │
│                        │  [+ Add Table]                           │  │
│                        └──────────────────────────────────────────┘  │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │ updateNodeConfig()
                                   ▼
┌─────────────────────────────────────────────────────────────────────┐
│  Node Config (persisted in pipeline draft JSON)                      │
│  {                                                                   │
│    transformationPipelineId: "uuid",                                 │
│    stateVariables: [{ key: "ENV", value: "prod" }, ...],            │
│    stateTables: [{ columns: ["col1"], rows: [["val1"]] }, ...]      │
│  }                                                                   │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │ executor.execute(config, dry_run)
                                   ▼
┌─────────────────────────────────────────────────────────────────────┐
│  Backend: RunTransformationExecutor                                   │
│  - Reads stateVariables from config (default: [])                    │
│  - Reads stateTables from config (default: [])                       │
│  - Passes both to pipeline_service.execute_pipeline(...)             │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │ execute_pipeline(pipeline_id,
                                   │   state_variables, state_tables)
                                   ▼
┌─────────────────────────────────────────────────────────────────────┐
│  Backend: _NestedPipelineService                                     │
│  - Accepts state_variables and state_tables parameters               │
│  - Stores them on the nested TransferRun.metrics or context          │
│  - Forwards to _execute_topological via execution context            │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │
                                   ▼
┌─────────────────────────────────────────────────────────────────────┐
│  Transformation Pipeline Execution Context                           │
│  - state_variables and state_tables available to all nodes           │
│  - Downstream nodes can read injected state during execution         │
└─────────────────────────────────────────────────────────────────────┘
```

## Components

### 1. Alembic Migration 0015

**File:** `backend/alembic/versions/0015_add_run_transformation_state_fields.py`

Appends two new field definitions to the existing `node_config_schemas` record for `run-transformation`. Uses a JSON append strategy to preserve the existing `transformationPipelineId` field.

```python
"""Add stateVariables and stateTables fields to run-transformation node config schema.

Revision ID: 0015
Revises: 0014
Create Date: 2025-01-01
"""
from typing import Sequence, Union
from alembic import op

revision: str = "0015"
down_revision: Union[str, None] = "0014"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

STATE_VARIABLE_FIELD = {
    "name": "stateVariables",
    "type": "key-value-list",
    "label": "State Variables",
    "description": "Key-value pairs passed as state variables to the transformation pipeline",
    "defaultValue": [],
    "order": 2,
}

STATE_TABLE_FIELD = {
    "name": "stateTables",
    "type": "state-table",
    "label": "State Tables",
    "description": "Structured table data passed to the transformation pipeline",
    "defaultValue": {"columns": [], "rows": []},
    "order": 3,
}


def upgrade() -> None:
    import json
    # Append new fields to existing run-transformation schema
    op.execute(
        f"""
        UPDATE node_config_schemas
        SET fields = fields || '{json.dumps([STATE_VARIABLE_FIELD, STATE_TABLE_FIELD])}'::jsonb
        WHERE node_type = 'run-transformation'
        """
    )


def downgrade() -> None:
    # Remove the two appended fields by filtering them out
    op.execute(
        """
        UPDATE node_config_schemas
        SET fields = (
            SELECT jsonb_agg(elem)
            FROM jsonb_array_elements(fields) AS elem
            WHERE elem->>'name' NOT IN ('stateVariables', 'stateTables')
        )
        WHERE node_type = 'run-transformation'
        """
    )
```

**Key decisions:**
- Uses `fields || '...'::jsonb` to append without overwriting the existing `transformationPipelineId` field definition.
- Provides a proper `downgrade()` that removes only the new fields.
- Order values (2, 3) place state fields after the pipeline selector (order 1).

### 2. Backend: RunTransformationExecutor Changes

**File:** `backend/app/services/pipelines/node_executors/run_transformation_executor.py`

The executor's `execute` method is extended to extract `stateVariables` and `stateTables` from the node config and pass them to the pipeline service.

```python
def execute(self, config: dict[str, Any], dry_run: bool = False) -> dict[str, Any]:
    pipeline_id = config.get("transformationPipelineId")
    if not pipeline_id:
        raise ValueError("Run Transformation node requires a transformationPipelineId")

    # Extract state injection data from config
    state_variables = config.get("stateVariables") or []
    state_tables = config.get("stateTables") or []

    if dry_run:
        return {
            "pipeline_id": pipeline_id,
            "executed": False,
            "status": "validated",
            "stateVariables": state_variables,
            "stateTables": state_tables,
        }

    # Non-dry-run: trigger nested pipeline execution with state
    if self.pipeline_service is None:
        raise RuntimeError(
            "RunTransformationExecutor requires a pipeline_service to execute "
            "nested pipelines. Ensure pipeline_service is injected at construction time."
        )

    result = self.pipeline_service.execute_pipeline(
        pipeline_id,
        state_variables=state_variables,
        state_tables=state_tables,
    )
    return {
        "pipeline_id": pipeline_id,
        "executed": True,
        "run_id": result.get("run_id"),
        "status": result.get("status", "unknown"),
    }
```

**Key decisions:**
- Uses `or []` to default missing/null fields to empty arrays (defensive).
- Includes state in dry_run result for validation visibility.
- Passes state as keyword arguments to `execute_pipeline`.

### 3. Backend: PipelineServiceProtocol and _NestedPipelineService Changes

**File:** `backend/app/services/pipelines/node_executors/run_transformation_executor.py` (protocol)
**File:** `backend/app/services/pipelines/execution_orchestrator.py` (implementation)

The protocol is extended to accept optional state parameters:

```python
@runtime_checkable
class PipelineServiceProtocol(Protocol):
    def execute_pipeline(
        self,
        pipeline_id: str,
        state_variables: list[dict[str, str]] | None = None,
        state_tables: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        ...
```

The `_NestedPipelineService` inner class is updated to accept and forward state:

```python
class _NestedPipelineService:
    """Adapter that triggers nested pipeline execution."""

    def execute_pipeline(
        self,
        pipeline_id: str,
        state_variables: list[dict[str, str]] | None = None,
        state_tables: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        import asyncio
        import time as _time
        from uuid import UUID as _UUID

        target_pipeline_id = _UUID(pipeline_id)

        # Create a nested TransferRun with state context in metrics
        nested_run = TransferRun(
            workspace_id=workspace_id,
            runner_type="pipeline",
            runner_id=target_pipeline_id,
            status="running",
            mode="run" if not options.dry_run else "dry_run",
            triggered_by="nested",
            started_at=datetime.now(timezone.utc),
            metrics={
                "state_variables": state_variables or [],
                "state_tables": state_tables or [],
            },
            tasks=[],
        )
        db.add(nested_run)
        db.flush()

        # ... rest of execution logic unchanged ...
```

**Key decisions:**
- State is stored in `TransferRun.metrics` so it's available to all nodes in the nested pipeline via the run record.
- Parameters are optional with `None` default to maintain backward compatibility.
- The `_execute_topological` method does not need signature changes — nodes in the nested pipeline read state from the `TransferRun.metrics` of their parent run.

### 4. Frontend: RunTransformationConfig Changes

**File:** `frontend/components/pipeline-workspace/run-transformation-config.tsx`

The component is extended with two new sections that reuse the existing `KeyValueListField` and `StateTableField` patterns from `dynamic-config-sidebar.tsx`.

#### Data Structures

```typescript
// State variable entry (matches key-value-list field type)
interface StateVariableEntry {
  key: string;
  value: string;
}

// State table value (matches state-table field type)
interface StateTableValue {
  columns: string[];
  rows: string[][];
}

// Extended node config shape
interface RunTransformationNodeConfig {
  transformationPipelineId?: string;
  stateVariables?: StateVariableEntry[];
  stateTables?: StateTableValue[];
}
```

#### Component Structure

```tsx
export function RunTransformationConfig({ nodeId }: RunTransformationConfigProps) {
  // ... existing pipeline selector logic ...

  const config = node?.config as RunTransformationNodeConfig | undefined;
  const stateVariables = config?.stateVariables ?? [];
  const stateTables = config?.stateTables ?? [];

  // ── State Variables handlers ──
  const handleAddVariable = useCallback(() => {
    updateNodeConfig(nodeId, {
      stateVariables: [...stateVariables, { key: "", value: "" }],
    });
  }, [nodeId, stateVariables, updateNodeConfig]);

  const handleRemoveVariable = useCallback((index: number) => {
    updateNodeConfig(nodeId, {
      stateVariables: stateVariables.filter((_, i) => i !== index),
    });
  }, [nodeId, stateVariables, updateNodeConfig]);

  const handleUpdateVariable = useCallback(
    (index: number, field: "key" | "value", val: string) => {
      const updated = stateVariables.map((entry, i) =>
        i === index ? { ...entry, [field]: val } : entry,
      );
      updateNodeConfig(nodeId, { stateVariables: updated });
    },
    [nodeId, stateVariables, updateNodeConfig],
  );

  // ── State Tables handlers ──
  const handleAddTable = useCallback(() => {
    updateNodeConfig(nodeId, {
      stateTables: [...stateTables, { columns: [], rows: [] }],
    });
  }, [nodeId, stateTables, updateNodeConfig]);

  const handleRemoveTable = useCallback((index: number) => {
    updateNodeConfig(nodeId, {
      stateTables: stateTables.filter((_, i) => i !== index),
    });
  }, [nodeId, stateTables, updateNodeConfig]);

  const handleUpdateTable = useCallback(
    (index: number, value: StateTableValue) => {
      const updated = stateTables.map((t, i) => (i === index ? value : t));
      updateNodeConfig(nodeId, { stateTables: updated });
    },
    [nodeId, stateTables, updateNodeConfig],
  );

  // ── Validation ──
  const variableErrors = useMemo(() => {
    const errors: string[] = [];
    const names = stateVariables.map((v) => v.key);
    stateVariables.forEach((v, i) => {
      if (!v.key.trim()) errors.push(`Variable ${i + 1}: name is required`);
    });
    const duplicates = names.filter((n, i) => n && names.indexOf(n) !== i);
    if (duplicates.length > 0) {
      errors.push(`Duplicate variable names: ${[...new Set(duplicates)].join(", ")}`);
    }
    return errors;
  }, [stateVariables]);

  const tableErrors = useMemo(() => {
    const errors: string[] = [];
    stateTables.forEach((t, i) => {
      if (t.columns.length === 0) {
        errors.push(`Table ${i + 1}: at least one column is required`);
      }
    });
    return errors;
  }, [stateTables]);

  return (
    <div className="space-y-5">
      {/* ... existing pipeline selector ... */}

      {/* State Variables Section */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-gray-700">State Variables</h4>
        {/* Variable rows with name/value inputs and remove buttons */}
        {/* Add Variable button */}
        {/* Validation errors */}
      </div>

      {/* State Tables Section */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-gray-700">State Tables</h4>
        {/* Table entries with columns/rows grid and remove buttons */}
        {/* Add Table button */}
        {/* Validation errors */}
      </div>
    </div>
  );
}
```

#### Validation Rules

| Rule | Condition | Error Message |
|------|-----------|---------------|
| Empty name | `v.key.trim() === ""` | "Variable N: name is required" |
| Duplicate name | `names.indexOf(n) !== i` | "Duplicate variable names: X, Y" |
| Empty columns | `t.columns.length === 0` | "Table N: at least one column is required" |

### 5. Data Flow Summary

```
1. User configures state in RunTransformationConfig UI
   └─► updateNodeConfig(nodeId, { stateVariables, stateTables })

2. Config persisted in pipeline draft JSON (nodes[].data.config)
   └─► { transformationPipelineId, stateVariables, stateTables }

3. ExecutionOrchestrator._execute_topological processes run-transformation node
   └─► executor.execute(config, dry_run)

4. RunTransformationExecutor.execute reads state from config
   └─► state_variables = config.get("stateVariables") or []
   └─► state_tables = config.get("stateTables") or []

5. Executor calls pipeline_service.execute_pipeline(id, state_variables, state_tables)
   └─► _NestedPipelineService.execute_pipeline(...)

6. _NestedPipelineService stores state in TransferRun.metrics
   └─► nested_run.metrics = { state_variables: [...], state_tables: [...] }

7. Nested pipeline nodes access state via their TransferRun context
   └─► Available for state-table-iterator and other state-aware nodes
```

## Interfaces

### PipelineServiceProtocol (updated)

```python
@runtime_checkable
class PipelineServiceProtocol(Protocol):
    def execute_pipeline(
        self,
        pipeline_id: str,
        state_variables: list[dict[str, str]] | None = None,
        state_tables: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        ...
```

### Node Config Shape (TypeScript)

```typescript
interface RunTransformationNodeConfig {
  transformationPipelineId?: string;
  stateVariables?: Array<{ key: string; value: string }>;
  stateTables?: Array<{ columns: string[]; rows: string[][] }>;
}
```

### Migration Schema Fields

```json
[
  {
    "name": "stateVariables",
    "type": "key-value-list",
    "label": "State Variables",
    "description": "Key-value pairs passed as state variables to the transformation pipeline",
    "defaultValue": [],
    "order": 2
  },
  {
    "name": "stateTables",
    "type": "state-table",
    "label": "State Tables",
    "description": "Structured table data passed to the transformation pipeline",
    "defaultValue": { "columns": [], "rows": [] },
    "order": 3
  }
]
```

## Data Models

### State Variable (runtime)

| Field | Type | Description |
|-------|------|-------------|
| key | string | Variable name (non-empty, unique within node) |
| value | string | Variable value |

### State Table (runtime)

| Field | Type | Description |
|-------|------|-------------|
| columns | string[] | Column names (at least one required) |
| rows | string[][] | Row data (each row has same length as columns) |

### TransferRun.metrics (extended)

| Field | Type | Description |
|-------|------|-------------|
| state_variables | list[dict] | Injected state variables from parent node |
| state_tables | list[dict] | Injected state tables from parent node |

## Error Handling

| Scenario | Layer | Behavior |
|----------|-------|----------|
| Empty variable name | Frontend | Validation error, prevent save |
| Duplicate variable name | Frontend | Validation error with duplicate names listed |
| State table with 0 columns | Frontend | Validation error, prevent save |
| Missing stateVariables in config | Backend executor | Default to `[]` |
| Missing stateTables in config | Backend executor | Default to `[]` |
| Missing pipeline_service | Backend executor | RuntimeError on non-dry-run |
| Nested pipeline not found | Backend service | HTTPException 404 |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: State variable structure invariant

For any array of state variables stored in a Run Transformation node config, each entry SHALL be an object with a `key` field of type string and a `value` field of type string, and the array SHALL be stored under the `stateVariables` key.

**Validates: Requirements 1.1, 1.3**

### Property 2: State variable name validation rejects invalid names

For any array of state variables where at least one entry has an empty/whitespace-only `key`, or where two or more entries share the same `key` value, the validation function SHALL return errors and the config SHALL NOT be considered valid.

**Validates: Requirements 1.4, 1.5**

### Property 3: State table structure invariant

For any array of state tables stored in a Run Transformation node config, each entry SHALL be an object with a `columns` array of strings and a `rows` array of string arrays, and the array SHALL be stored under the `stateTables` key.

**Validates: Requirements 2.1, 2.3**

### Property 4: State table column validation rejects empty columns

For any state table where the `columns` array has length zero, the validation function SHALL return an error and the config SHALL NOT be considered valid.

**Validates: Requirements 2.4**

### Property 5: Column removal cascades to row data

For any state table with N columns and M rows, removing column at index i SHALL result in a table with N-1 columns and M rows where each row has exactly N-1 cells, with the cell at position i removed from every row.

**Validates: Requirements 4.5**

### Property 6: State variable add/remove preserves other entries

For any list of state variables of length N, adding a variable SHALL produce a list of length N+1 where the first N entries are unchanged. Removing a variable at index i SHALL produce a list of length N-1 where all entries except the one at index i are preserved in order.

**Validates: Requirements 3.3, 3.4**

### Property 7: Executor extracts state from config with safe defaults

For any node config dict, the executor SHALL extract `stateVariables` as a list (defaulting to `[]` when missing or null) and `stateTables` as a list (defaulting to `[]` when missing or null). When `dry_run` is True, the returned result SHALL include both `stateVariables` and `stateTables` fields matching the extracted values.

**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5**

### Property 8: End-to-end state forwarding preserves data

For any state_variables list and state_tables list passed from the RunTransformationExecutor to the NestedPipelineService, the service SHALL store them in the nested TransferRun such that the values in the execution context are identical to the values extracted from the original node config.

**Validates: Requirements 7.2, 7.3, 7.6**
