# Design Document: Table Input Nodes

## Overview

This design introduces two new pipeline node types — `table-input` and `multi-table-input` — that serve as data source nodes within transformation pipelines. Unlike the existing `source-table` nodes (which perform batch extraction from external databases), these nodes generate SQL SELECT statements at execution time against the workspace runtime. The architecture follows the established pattern of Alembic-seeded node type definitions with backend SQL generation, leveraging the existing generic config panel for frontend rendering.

## Architecture

### System Context

```
┌─────────────────────────────────────────────────────────────────┐
│  Frontend (Next.js/React)                                       │
│  ┌──────────────────────┐    ┌─────────────────────────────┐   │
│  │ Pipeline Workspace   │    │ Dynamic Config Sidebar       │   │
│  │ (React Flow canvas)  │───▶│ (renders from NodeConfigSchema)│ │
│  └──────────────────────┘    └─────────────────────────────┘   │
└────────────────────────────────────┬────────────────────────────┘
                                     │ GET /node-types, PUT /components
                                     ▼
┌─────────────────────────────────────────────────────────────────┐
│  Backend (Python/FastAPI)                                       │
│  ┌──────────────┐  ┌──────────────────────┐  ┌──────────────┐ │
│  │ Pipelines    │  │ TableInputSQLBuilder  │  │ Execution    │ │
│  │ Router       │──│ (new module)          │──│ Orchestrator │ │
│  └──────────────┘  └──────────────────────┘  └──────────────┘ │
│                              │                        │         │
│                              ▼                        ▼         │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ Runtime Provider (workspace runtime)                      │  │
│  │ - execute_query()  - validate_query()                     │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────┐
│  PostgreSQL (Alembic-managed)                                   │
│  ┌─────────────────────┐  ┌────────────────────┐               │
│  │ node_type_definitions│  │ node_config_schemas │               │
│  └─────────────────────┘  └────────────────────┘               │
└─────────────────────────────────────────────────────────────────┘
```

### Key Design Decisions

1. **Backend SQL generation, not frontend template engine** — The existing `template-engine.ts` resolves placeholders for code display. Table input SQL generation happens at execution time on the backend because it requires runtime context (environment defaults, INFORMATION_SCHEMA queries).

2. **Dedicated SQL builder module** — A new `TableInputSQLBuilder` class in `backend/app/services/pipelines/node_executors/` encapsulates all SQL generation logic for both node types, keeping it testable as pure functions.

3. **Integration via CodeMergerService** — The generated SQL is stored as the node's `PipelineComponent.code` at execution time (or returned directly for dry_run), fitting into the existing topological merge flow.

4. **No new frontend components** — The existing `DynamicConfigSidebar` renders form fields from `NodeConfigSchema` definitions. The new node types only need their schemas seeded in the database.

## Components and Interfaces

### 1. Alembic Migration (`0012_add_table_input_node_types.py`)

Follows the `0011_add_mapping_node_type.py` pattern exactly:

```python
"""Add table-input and multi-table-input node types.

Revision ID: 0012
Revises: 0011
Create Date: 2026-XX-XX
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, ARRAY
from sqlalchemy import Text

revision: str = "0012"
down_revision: Union[str, None] = "0011"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

node_type_definitions_table = sa.table(
    "node_type_definitions",
    sa.column("node_type", sa.Text()),
    sa.column("base_type", sa.Text()),
    sa.column("label", sa.Text()),
    sa.column("description", sa.Text()),
    sa.column("icon", sa.Text()),
    sa.column("category", sa.Text()),
    sa.column("default_config", JSONB()),
    sa.column("supported_pipeline_types", ARRAY(Text)),
    sa.column("is_active", sa.Boolean()),
    sa.column("sort_order", sa.Integer()),
)

node_config_schemas_table = sa.table(
    "node_config_schemas",
    sa.column("node_type", sa.Text()),
    sa.column("fields", JSONB()),
)
```

**Node Type Definitions:**

| Field | table-input | multi-table-input |
|-------|-------------|-------------------|
| node_type | `"table-input"` | `"multi-table-input"` |
| base_type | `"source"` | `"source"` |
| label | `"Table Input"` | `"Multi Table Input"` |
| description | `"Load data from a single runtime table"` | `"Load and union data from pattern-matched tables"` |
| icon | `"table_view"` | `"table_chart"` |
| category | `"input"` | `"input"` |
| supported_pipeline_types | `["transformation"]` | `["transformation"]` |
| is_active | `true` | `true` |
| sort_order | `12` | `13` |

**Default Config:**

```python
# table-input
{
    "preview_sql": False,
    "database": "",
    "schema": "",
    "table": "",
    "columns": "",
}

# multi-table-input
{
    "preview_sql": False,
    "database": "",
    "schema": "",
    "pattern_type": "like",
    "pattern": "",
    "cast_types": False,
    "add_source_table": False,
    "columns": "",
}
```

### 2. TableInputSQLBuilder (`backend/app/services/pipelines/node_executors/table_input_builder.py`)

Pure-function module responsible for generating SQL from node configs.

```python
"""
TableInputSQLBuilder — generates SQL for table-input and multi-table-input nodes.

Pure functions that take a node config dict and runtime config dict,
returning the generated SQL string. No side effects, no DB access.
"""
from __future__ import annotations
from dataclasses import dataclass
from typing import Optional


@dataclass
class RuntimeDefaults:
    """Resolved environment defaults from workspace runtime config."""
    database: str
    schema: str


class TableInputSQLBuilder:
    """Generates SQL for table-input and multi-table-input pipeline nodes."""

    def __init__(self, runtime_defaults: RuntimeDefaults):
        self.defaults = runtime_defaults

    def build_table_input_sql(self, config: dict) -> str:
        """Generate SELECT statement for a single table-input node.

        Args:
            config: Node config with keys: database, schema, table, columns

        Returns:
            SQL SELECT statement string.

        Raises:
            ValueError: If table is not specified.
        """
        ...

    def build_multi_table_input_sql(
        self, config: dict, matched_tables: list[str]
    ) -> str:
        """Generate UNION ALL query for multi-table-input node.

        Args:
            config: Node config with keys: database, schema, columns,
                    cast_types, add_source_table
            matched_tables: List of table names discovered from INFORMATION_SCHEMA.

        Returns:
            SQL UNION ALL statement string.

        Raises:
            ValueError: If matched_tables is empty.
        """
        ...

    def build_discovery_query(self, config: dict) -> str:
        """Generate INFORMATION_SCHEMA query to discover matching tables.

        Args:
            config: Node config with keys: database, schema, pattern_type, pattern

        Returns:
            SQL query string targeting INFORMATION_SCHEMA.TABLES.
        """
        ...

    def resolve_database(self, config_value: str) -> str:
        """Resolve database: use config value or fall back to runtime default."""
        return config_value.strip() if config_value and config_value.strip() else self.defaults.database

    def resolve_schema(self, config_value: str) -> str:
        """Resolve schema: use config value or fall back to runtime default."""
        return config_value.strip() if config_value and config_value.strip() else self.defaults.schema

    def _build_select_clause(
        self, columns: str, cast_types: bool = False
    ) -> str:
        """Build SELECT clause from comma-separated columns string."""
        ...

    def _build_qualified_table_ref(
        self, database: str, schema: str, table: str
    ) -> str:
        """Build fully qualified table reference: database.schema.table"""
        return f"{database}.{schema}.{table}"
```

### 3. SQL Generation Logic

#### Table Input SQL Generation

```python
def build_table_input_sql(self, config: dict) -> str:
    table = config.get("table", "").strip()
    if not table:
        raise ValueError("Table name is required for table-input node")

    database = self.resolve_database(config.get("database", ""))
    schema = self.resolve_schema(config.get("schema", ""))
    columns_str = config.get("columns", "").strip()

    select_clause = columns_str if columns_str else "*"
    qualified_ref = self._build_qualified_table_ref(database, schema, table)

    return f"SELECT {select_clause}\nFROM {qualified_ref}"
```

#### Multi Table Input — Discovery Query

```python
def build_discovery_query(self, config: dict) -> str:
    database = self.resolve_database(config.get("database", ""))
    schema = self.resolve_schema(config.get("schema", ""))
    pattern = config.get("pattern", "").strip()
    pattern_type = config.get("pattern_type", "like")

    if pattern_type == "like":
        return (
            f"SELECT TABLE_NAME FROM {database}.INFORMATION_SCHEMA.TABLES "
            f"WHERE TABLE_SCHEMA = '{schema}' "
            f"AND TABLE_NAME LIKE '{pattern}'"
        )
    # Future: support regex or other pattern types
    raise ValueError(f"Unsupported pattern_type: {pattern_type}")
```

#### Multi Table Input — UNION ALL Generation

```python
def build_multi_table_input_sql(
    self, config: dict, matched_tables: list[str]
) -> str:
    if not matched_tables:
        raise ValueError(
            f"No tables matched pattern '{config.get('pattern', '')}' "
            f"in schema '{self.resolve_schema(config.get('schema', ''))}'"
        )

    database = self.resolve_database(config.get("database", ""))
    schema = self.resolve_schema(config.get("schema", ""))
    columns_str = config.get("columns", "").strip()
    cast_types = config.get("cast_types", False)
    add_source_table = config.get("add_source_table", False)

    statements = []
    for table_name in matched_tables:
        qualified_ref = self._build_qualified_table_ref(database, schema, table_name)
        select_clause = self._build_select_clause(columns_str, cast_types)

        if add_source_table:
            select_clause += f", '{table_name}' AS _source_table"

        statements.append(f"SELECT {select_clause}\nFROM {qualified_ref}")

    return "\nUNION ALL\n".join(statements)
```

### 4. Execution Integration

#### Node Executor: `TableInputNodeExecutor`

Located at `backend/app/services/pipelines/node_executors/table_input_executor.py`:

```python
class TableInputNodeExecutor:
    """Executes table-input and multi-table-input nodes at pipeline runtime."""

    def __init__(self, runtime_provider, runtime_config: dict):
        self.runtime = runtime_provider
        self.defaults = RuntimeDefaults(
            database=runtime_config.get("database", ""),
            schema=runtime_config.get("schema", "PUBLIC"),
        )
        self.builder = TableInputSQLBuilder(self.defaults)

    async def execute_table_input(self, config: dict, dry_run: bool = False) -> dict:
        """Execute a table-input node.

        Returns:
            {"sql": str, "executed": bool, "query_id": str | None}
        """
        sql = self.builder.build_table_input_sql(config)

        if dry_run and config.get("preview_sql", False):
            return {"sql": sql, "executed": False, "query_id": None}

        result = self.runtime.execute_query(sql)
        return {"sql": sql, "executed": True, "query_id": result.get("query_id")}

    async def execute_multi_table_input(self, config: dict, dry_run: bool = False) -> dict:
        """Execute a multi-table-input node.

        1. Run discovery query to find matching tables
        2. Generate UNION ALL SQL
        3. Execute or return SQL for preview

        Returns:
            {"sql": str, "executed": bool, "query_id": str | None,
             "matched_tables": list[str]}
        """
        # Step 1: Discover tables
        discovery_sql = self.builder.build_discovery_query(config)
        discovery_result = self.runtime.execute_query(discovery_sql)
        matched_tables = self._extract_table_names(discovery_result)

        # Step 2: Generate UNION ALL
        sql = self.builder.build_multi_table_input_sql(config, matched_tables)

        # Step 3: Execute or preview
        if dry_run and config.get("preview_sql", False):
            return {
                "sql": sql,
                "executed": False,
                "query_id": None,
                "matched_tables": matched_tables,
            }

        result = self.runtime.execute_query(sql)
        return {
            "sql": sql,
            "executed": True,
            "query_id": result.get("query_id"),
            "matched_tables": matched_tables,
        }

    def _extract_table_names(self, query_result: dict) -> list[str]:
        """Extract table names from INFORMATION_SCHEMA query result."""
        rows = query_result.get("rows", [])
        return [row[0] for row in rows if row]
```

#### Integration with ExecutionOrchestrator

The `TemporalPipelineService.start_pipeline_execution` already classifies nodes by type. The integration point is in the node execution loop:

```python
# In the Temporal workflow activity that executes nodes:
if node_type in ("table-input", "multi-table-input"):
    executor = TableInputNodeExecutor(runtime_provider, runtime.config)
    if node_type == "table-input":
        result = await executor.execute_table_input(
            config=component.config,
            dry_run=options.dry_run,
        )
    else:
        result = await executor.execute_multi_table_input(
            config=component.config,
            dry_run=options.dry_run,
        )
    # Store generated SQL as component code for downstream merge
    component.code = result["sql"]
```

For the **dry_run path** (synchronous via `ExecutionOrchestrator.execute`), the table-input nodes generate their SQL and return it in the validation response without executing against the runtime.

### 5. Environment Default Resolution

The resolution chain for database and schema values:

```
Node Config (user-specified)
    │
    ▼ (if empty)
Runtime Config (from _resolve_runtime)
    │
    ├── RUNTIME_RESOLVE_MODE=system → SNOWFLAKE_DATABASE / SNOWFLAKE_SCHEMA env vars
    │
    └── RUNTIME_RESOLVE_MODE=user → WorkspaceServiceConfig.config["database"] / ["schema"]
```

The `RuntimeDefaults` dataclass is populated from `runtime.config` which already contains the resolved `database` and `schema` fields regardless of resolve mode (see `_build_config_from_env` in `ExecutionOrchestrator`).

### 6. Frontend Config Rendering

No new frontend components are needed. The existing `DynamicConfigSidebar` component:

1. Calls `getNodeConfigSchema(nodeType)` from the workspace store
2. Iterates over `schema.fields` array
3. Renders appropriate form controls based on `field.type`:
   - `"toggle"` → Switch/checkbox component (for `preview_sql`, `cast_types`, `add_source_table`)
   - `"text"` → Text input with placeholder (for `database`, `schema`, `columns`, `pattern`)
   - `"select"` → Dropdown select (for `table`, `pattern_type`)
4. Saves config values to the node's config object in the pipeline draft

The `placeholder` property on text fields displays "Environment Default" when the field is empty, signaling to users that the system will use workspace defaults.

### 7. Pipeline Flow Integration

#### Transformation Pipeline Execution Flow

```
1. User builds pipeline with table-input/multi-table-input nodes
2. User clicks Execute (or dry_run)
3. Router → TemporalPipelineService.start_pipeline_execution()
4. Temporal workflow starts, processes nodes in topological order:
   a. For table-input nodes:
      - TableInputNodeExecutor.execute_table_input(config)
      - Generates SQL, executes against the workspace runtime
      - Result becomes input for downstream nodes
   b. For multi-table-input nodes:
      - TableInputNodeExecutor.execute_multi_table_input(config)
      - Runs discovery query → gets matched tables
      - Generates UNION ALL SQL → executes
      - Result becomes input for downstream nodes
   c. For transform/other nodes:
      - Standard CodeMergerService merge + execute
5. Results stored in TransferRun.metrics
```

#### Dry Run Flow

```
1. User clicks Execute with dry_run=true
2. Router → ExecutionOrchestrator.execute(dry_run=True)
3. For table-input nodes with preview_sql=true:
   - Generate SQL but do NOT execute
   - Return SQL text in response
4. For other nodes:
   - Standard validation via provider.validate_query()
5. Response includes generated SQL for preview
```

### 8. Execute API Pipeline Flow Support

The Execute API (`POST /pipelines/{id}/execute` with `dryrun=false`) orchestrates end-to-end pipeline execution for both orchestration and transformation pipeline types. Nodes are processed in topological order derived from their connections (edges) in the pipeline draft.

#### Topological Execution Model

The execution engine resolves the pipeline's DAG (directed acyclic graph) from the active draft's `nodes` and `connections` arrays. Each node executes only after all upstream (source) nodes have completed. The `CodeMergerService._topological_sort()` method computes this ordering.

```
┌─────────────────────────────────────────────────────────────────┐
│  Execute API (POST /pipelines/{id}/execute, dryrun=false)       │
│                                                                 │
│  1. Load pipeline + active draft                                │
│  2. Resolve runtime (workspace runtime provider)                │
│  3. Compute topological order from nodes + connections          │
│  4. For each node in topological order:                         │
│     → Dispatch to executor based on node_type                   │
│     → Store result (query_id, output_ref) in TransferRun        │
│  5. Return execution summary                                    │
└─────────────────────────────────────────────────────────────────┘
```

#### Orchestration Pipeline Flow

An orchestration pipeline sequences extraction, transformation, and loading steps. The canonical node flow is:

```
PipelineStart → Create Table → Connector (Postgres/source) → Mapping → Run Transformation
```

| Step | Node Type | Executor | Behavior |
|------|-----------|----------|----------|
| 1 | `pipeline-start` | No-op | Entry marker, no execution logic |
| 2 | `create-table` | `CreateTableExecutor` | Executes DDL to create/replace target table in runtime |
| 3 | `connector` | `ConnectorExecutor` | Extracts data from external source (e.g., PostgreSQL) into runtime |
| 4 | `mapping` | `MappingNodeExecutor` | Applies configured column mappings between source and target schemas |
| 5 | `run-transformation` | `RunTransformationExecutor` | Triggers execution of the connected transformation pipeline |

The **Run Transformation** node looks up the `transformationPipelineId` from its config, loads that pipeline's draft, and recursively executes it as a nested pipeline run.

#### Transformation Pipeline Flow

A transformation pipeline processes data already present in the runtime. The canonical node flow is:

```
Table Input → Custom SQL / Python Script → Transformations → Create Table → Mapping
```

| Step | Node Type | Executor | Behavior |
|------|-----------|----------|----------|
| 1 | `table-input` / `multi-table-input` | `TableInputNodeExecutor` | Generates SELECT SQL, executes against runtime, provides data to downstream |
| 2 | `custom-sql` / `python-script` | `ScriptNodeExecutor` | Executes user-defined SQL or Python transformation logic |
| 3 | `transformation` | `TransformationNodeExecutor` | Applies predefined transformation operations |
| 4 | `create-table` | `CreateTableExecutor` | Creates/replaces output table with transformed data |
| 5 | `mapping` | `MappingNodeExecutor` | Applies final column mappings to align with target schema |

The **Table Input** node serves as the entry point (source node) in transformation pipelines — it has no incoming connections and provides the initial data set for downstream processing.

#### Node Dispatch Mechanism

The execution engine uses a dispatch map to route each node to its executor:

```python
NODE_EXECUTOR_MAP: dict[str, type] = {
    "table-input": TableInputNodeExecutor,
    "multi-table-input": TableInputNodeExecutor,
    "create-table": CreateTableExecutor,
    "connector": ConnectorExecutor,
    "mapping": MappingNodeExecutor,
    "run-transformation": RunTransformationExecutor,
    "custom-sql": ScriptNodeExecutor,
    "python-script": ScriptNodeExecutor,
    "transformation": TransformationNodeExecutor,
    "pipeline-start": NoOpExecutor,
}

# In the execution loop:
for node_id in topological_order:
    node = nodes_by_id[node_id]
    node_type = node["data"]["node_type"]
    executor_cls = NODE_EXECUTOR_MAP.get(node_type)
    if executor_cls is None:
        raise ValueError(f"No executor registered for node_type: {node_type}")
    executor = executor_cls(runtime_provider, runtime_config)
    result = await executor.execute(component.config, dry_run=options.dry_run)
    # Store result for downstream consumption
    node_results[node_id] = result
```

#### Mapping Node Execution

The `MappingNodeExecutor` reads the column mapping configuration (source_column → target_column pairs) and generates a SQL SELECT with column aliases:

```python
class MappingNodeExecutor:
    """Applies column mappings between source and target schemas."""

    async def execute(self, config: dict, dry_run: bool = False) -> dict:
        """Generate and execute a SELECT with column aliases based on mappings.

        Config contains:
            mappings: list[{"source": str, "target": str}]
            source_table: str (resolved from upstream node output)
        """
        mappings = config.get("mappings", [])
        source_ref = config.get("source_table", "")

        select_parts = [
            f"{m['source']} AS {m['target']}" for m in mappings
        ]
        sql = f"SELECT {', '.join(select_parts)}\nFROM {source_ref}"

        if dry_run:
            return {"sql": sql, "executed": False, "query_id": None}

        result = self.runtime.execute_query(sql)
        return {"sql": sql, "executed": True, "query_id": result.get("query_id")}
```

#### Run Transformation Node Execution

The `RunTransformationExecutor` triggers a nested pipeline execution:

```python
class RunTransformationExecutor:
    """Triggers execution of a connected transformation pipeline."""

    async def execute(self, config: dict, dry_run: bool = False) -> dict:
        """Load and execute the referenced transformation pipeline.

        Config contains:
            transformationPipelineId: str (UUID of the transformation pipeline)
        """
        pipeline_id = config.get("transformationPipelineId")
        if not pipeline_id:
            raise ValueError("Run Transformation node requires a transformationPipelineId")

        # Load the referenced transformation pipeline
        # Execute it as a nested pipeline run (same runtime context)
        # Return the nested run's result summary
        ...
```

#### Pipeline Type Dispatch

The Execute API determines the execution strategy based on `pipeline.pipeline_type`:

```python
if pipeline.pipeline_type == "orchestration":
    # Process orchestration flow: start → create table → connector → mapping → run transformation
    await execute_orchestration_pipeline(pipeline, runtime, options)
elif pipeline.pipeline_type == "transformation":
    # Process transformation flow: table input → scripts → transforms → create table → mapping
    await execute_transformation_pipeline(pipeline, runtime, options)
else:
    raise ValueError(f"Unsupported pipeline_type: {pipeline.pipeline_type}")
```

Both paths use the same topological sort and node dispatch mechanism — the difference is in which node types are valid within each pipeline type.

## Data Models

### Node Config Schema — Table Input

```json
{
  "node_type": "table-input",
  "fields": [
    {
      "name": "preview_sql",
      "type": "toggle",
      "label": "Preview SQL",
      "description": "Show generated SQL without executing",
      "defaultValue": false,
      "order": 1
    },
    {
      "name": "database",
      "type": "text",
      "label": "Database",
      "description": "Runtime database name",
      "placeholder": "Environment Default",
      "defaultValue": "",
      "order": 2
    },
    {
      "name": "schema",
      "type": "text",
      "label": "Schema",
      "description": "Runtime schema name",
      "placeholder": "Environment Default",
      "defaultValue": "",
      "order": 3
    },
    {
      "name": "table",
      "type": "select",
      "label": "Target Table",
      "description": "Table to select data from",
      "options": [],
      "validation": { "required": true },
      "order": 4
    },
    {
      "name": "columns",
      "type": "text",
      "label": "Column Names",
      "description": "Comma-separated column names (leave empty for SELECT *)",
      "defaultValue": "",
      "order": 5
    }
  ]
}
```

### Node Config Schema — Multi Table Input

```json
{
  "node_type": "multi-table-input",
  "fields": [
    {
      "name": "preview_sql",
      "type": "toggle",
      "label": "Preview SQL",
      "description": "Show generated SQL without executing",
      "defaultValue": false,
      "order": 1
    },
    {
      "name": "database",
      "type": "text",
      "label": "Database",
      "description": "Runtime database name",
      "placeholder": "Environment Default",
      "defaultValue": "",
      "order": 2
    },
    {
      "name": "schema",
      "type": "text",
      "label": "Schema",
      "description": "Runtime schema name",
      "placeholder": "Environment Default",
      "defaultValue": "",
      "order": 3
    },
    {
      "name": "pattern_type",
      "type": "select",
      "label": "Pattern Type",
      "description": "Method for matching table names",
      "defaultValue": "like",
      "options": [{ "label": "LIKE", "value": "like" }],
      "order": 4
    },
    {
      "name": "pattern",
      "type": "text",
      "label": "Pattern",
      "description": "Table name matching expression (e.g., 'SALES_%')",
      "validation": { "required": true },
      "order": 5
    },
    {
      "name": "cast_types",
      "type": "toggle",
      "label": "Cast Types",
      "description": "Cast all columns to VARCHAR for union compatibility",
      "defaultValue": false,
      "order": 6
    },
    {
      "name": "add_source_table",
      "type": "toggle",
      "label": "Add Source Table",
      "description": "Include a column identifying the source table name",
      "defaultValue": false,
      "order": 7
    },
    {
      "name": "columns",
      "type": "text",
      "label": "Columns",
      "description": "Comma-separated column names (leave empty for SELECT *)",
      "defaultValue": "",
      "order": 8
    }
  ]
}
```

### RuntimeDefaults Dataclass

```python
@dataclass
class RuntimeDefaults:
    database: str  # From runtime.config["database"] or SNOWFLAKE_DATABASE
    schema: str    # From runtime.config["schema"] or SNOWFLAKE_SCHEMA
```

### Interfaces

#### TableInputSQLBuilder API

| Method | Input | Output | Description |
|--------|-------|--------|-------------|
| `build_table_input_sql(config)` | `dict` | `str` | Generates `SELECT ... FROM db.schema.table` |
| `build_multi_table_input_sql(config, matched_tables)` | `dict, list[str]` | `str` | Generates `UNION ALL` across tables |
| `build_discovery_query(config)` | `dict` | `str` | Generates `INFORMATION_SCHEMA` query |
| `resolve_database(value)` | `str` | `str` | Returns value or runtime default |
| `resolve_schema(value)` | `str` | `str` | Returns value or runtime default |

#### TableInputNodeExecutor API

| Method | Input | Output | Description |
|--------|-------|--------|-------------|
| `execute_table_input(config, dry_run)` | `dict, bool` | `dict` | Full execution or preview |
| `execute_multi_table_input(config, dry_run)` | `dict, bool` | `dict` | Discovery + UNION ALL execution or preview |

#### MappingNodeExecutor API

| Method | Input | Output | Description |
|--------|-------|--------|-------------|
| `execute(config, dry_run)` | `dict, bool` | `dict` | Generates SELECT with column aliases from mappings |

#### RunTransformationExecutor API

| Method | Input | Output | Description |
|--------|-------|--------|-------------|
| `execute(config, dry_run)` | `dict, bool` | `dict` | Triggers nested transformation pipeline execution |

#### Node Dispatch Map

| node_type | Executor Class |
|-----------|---------------|
| `table-input` | `TableInputNodeExecutor` |
| `multi-table-input` | `TableInputNodeExecutor` |
| `create-table` | `CreateTableExecutor` |
| `connector` | `ConnectorExecutor` |
| `mapping` | `MappingNodeExecutor` |
| `run-transformation` | `RunTransformationExecutor` |
| `custom-sql` | `ScriptNodeExecutor` |
| `python-script` | `ScriptNodeExecutor` |
| `transformation` | `TransformationNodeExecutor` |
| `pipeline-start` | `NoOpExecutor` |

#### Execution Response Shape

```python
# For table-input
{
    "sql": "SELECT col1, col2\nFROM MY_DB.MY_SCHEMA.MY_TABLE",
    "executed": True,  # False for dry_run + preview_sql
    "query_id": "01abc-def-..."  # None for dry_run
}

# For multi-table-input
{
    "sql": "SELECT ...\nFROM ... UNION ALL\nSELECT ...\nFROM ...",
    "executed": True,
    "query_id": "01abc-def-...",
    "matched_tables": ["SALES_2023", "SALES_2024"]
}
```

## Error Handling

| Scenario | Error | HTTP Status | Recovery |
|----------|-------|-------------|----------|
| Table name not specified | `ValueError("Table name is required")` | 422 | User must configure table |
| No tables match pattern | `ValueError("No tables matched pattern...")` | 422 | User adjusts pattern |
| Invalid pattern_type | `ValueError("Unsupported pattern_type")` | 422 | User selects valid type |
| Runtime not resolved | `HTTPException(404)` | 404 | Configure workspace runtime |
| Runtime execution error | Classified by `ErrorClassifier` | 500 | Retry or fix SQL |
| INFORMATION_SCHEMA access denied | Runtime permission error | 500 | Grant USAGE on schema |
| Unknown node_type in pipeline | `ValueError("No executor registered...")` | 422 | Fix pipeline node configuration |
| Run Transformation missing pipeline ID | `ValueError("requires transformationPipelineId")` | 422 | Configure transformation pipeline reference |
| Referenced transformation pipeline not found | `HTTPException(404)` | 404 | Verify pipeline exists in project |
| Unsupported pipeline_type | `ValueError("Unsupported pipeline_type")` | 422 | Use "orchestration" or "transformation" |

## Testing Strategy

### Unit Tests
- **Migration verification**: Run upgrade/downgrade and verify rows exist/are removed in both tables.
- **SQL builder edge cases**: Empty columns → SELECT *, missing table name → ValueError, empty matched_tables → ValueError.
- **Config field validation**: Verify each seeded field has correct type, label, default, and order.

### Property-Based Tests
- **SQL generation properties**: Test `TableInputSQLBuilder` methods with randomly generated configs (varying column lists, database/schema/table names, patterns, toggle combinations). Minimum 100 iterations per property.
- **Environment default resolution**: Generate configs with empty/whitespace database and schema fields, verify fallback to runtime defaults.
- **UNION ALL structure**: Generate random lists of 1–50 table names, verify correct number of SELECT statements and UNION ALL separators.
- **Topological order**: Generate random valid DAGs, verify execution order respects all edge dependencies.
- **Node dispatch**: Generate random node types from the executor map, verify correct executor selection.
- **Mapping column preservation**: Generate random column mapping lists, verify all mappings appear in generated SQL with correct aliases.

### Integration Tests
- **End-to-end dry_run**: Create a pipeline with table-input node, execute with dry_run=true, verify SQL is returned without runtime execution.
- **Frontend rendering**: Verify DynamicConfigSidebar renders correct form fields for both node types from seeded schemas.
- **Pipeline execution flow**: Execute a transformation pipeline containing a table-input node against a test runtime environment.
- **Orchestration pipeline flow**: Execute an orchestration pipeline through the full PipelineStart → Create Table → Connector → Mapping → Run Transformation flow.
- **Run Transformation triggers nested pipeline**: Verify that a Run Transformation node correctly triggers execution of the connected transformation pipeline.
- **Node dispatch coverage**: Verify each registered node_type dispatches to the correct executor class.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Column inclusion in SELECT clause

*For any* non-empty comma-separated column string provided in a table-input or multi-table-input config, the generated SQL SELECT clause SHALL contain exactly those column names.

**Validates: Requirements 5.2**

### Property 2: Fully qualified table reference format

*For any* valid combination of database, schema, and table name (whether user-specified or resolved from defaults), the generated SQL FROM clause SHALL contain the reference in the format `database.schema.table`.

**Validates: Requirements 5.6**

### Property 3: Environment default resolution for database

*For any* node config where the database field is empty or whitespace-only, the generated SQL SHALL use the runtime default database value (from SNOWFLAKE_DATABASE or workspace config) in the fully qualified table reference.

**Validates: Requirements 5.4, 6.6**

### Property 4: Environment default resolution for schema

*For any* node config where the schema field is empty or whitespace-only, the generated SQL SHALL use the runtime default schema value (from SNOWFLAKE_SCHEMA or workspace config) in the fully qualified table reference.

**Validates: Requirements 5.5, 6.7**

### Property 5: INFORMATION_SCHEMA discovery query correctness

*For any* multi-table-input config with pattern_type "like" and a non-empty pattern string, the generated discovery query SHALL target `{database}.INFORMATION_SCHEMA.TABLES` with a `TABLE_NAME LIKE '{pattern}'` clause filtered to the resolved schema.

**Validates: Requirements 6.1, 6.2**

### Property 6: UNION ALL generation for matched tables

*For any* non-empty list of matched table names, the generated multi-table-input SQL SHALL contain exactly N SELECT statements (one per table) joined by UNION ALL, where N equals the number of matched tables.

**Validates: Requirements 6.3**

### Property 7: VARCHAR casting when cast_types enabled

*For any* multi-table-input config with `cast_types=true` and a non-empty column list, every column in the generated SELECT clause SHALL be wrapped in `CAST(column AS VARCHAR)`.

**Validates: Requirements 6.4**

### Property 8: Source table literal column inclusion

*For any* multi-table-input config with `add_source_table=true` and any list of matched tables, each generated SELECT statement SHALL include a literal string column containing the corresponding source table name.

**Validates: Requirements 6.5**

### Property 9: Dry run returns SQL without execution

*For any* table-input or multi-table-input node config with `preview_sql=true`, when executed in dry_run mode, the result SHALL contain the generated SQL text with `executed=false` and `query_id=None`.

**Validates: Requirements 7.1, 7.2, 7.3**

### Property 10: Topological execution order respects dependencies

*For any* valid pipeline DAG (directed acyclic graph) of nodes and connections, the execution engine SHALL process each node only after all of its upstream (source) nodes have completed execution.

**Validates: Requirements 10.1, 10.2**

### Property 11: Node type dispatch correctness

*For any* node with a registered node_type in the executor map, the execution engine SHALL dispatch that node to the executor class corresponding to its node_type, and no other executor.

**Validates: Requirements 10.3**

### Property 12: Mapping node preserves column mapping associations

*For any* mapping node configuration containing a list of source-to-target column mappings, the generated SQL SHALL produce a SELECT clause where each source column is aliased to its corresponding target column name, with no mappings lost or reordered.

**Validates: Requirements 10.4**

### Property 13: Table Input nodes have no incoming connections in transformation pipelines

*For any* valid transformation pipeline, all nodes of type `table-input` or `multi-table-input` SHALL have zero incoming connections, serving exclusively as entry points (source nodes) in the pipeline graph.

**Validates: Requirements 10.6**
