# Implementation Plan: Table Input Nodes

## Overview

Implement two new pipeline node types — `table-input` and `multi-table-input` — that generate SQL SELECT statements at execution time against the workspace runtime. Additionally, implement the full Execute API pipeline flow support including the node dispatch map, topological execution ordering, mapping node executor, run-transformation executor, and pipeline type dispatch for both orchestration and transformation pipelines.

## Tasks

- [x] 1. Alembic migration for table-input and multi-table-input node types
  - [x] 1.1 Create migration file `backend/alembic/versions/0012_add_table_input_node_types.py`
    - Follow the pattern from `0011_add_mapping_node_type.py` using `op.bulk_insert`
    - Insert `table-input` row into `node_type_definitions` with base_type "source", label "Table Input", category "input", supported_pipeline_types ["transformation"], is_active true, sort_order 12
    - Insert `multi-table-input` row into `node_type_definitions` with base_type "source", label "Multi Table Input", category "input", supported_pipeline_types ["transformation"], is_active true, sort_order 13
    - Insert config schema for `table-input` into `node_config_schemas` with fields: preview_sql (toggle), database (text), schema (text), table (select), columns (text)
    - Insert config schema for `multi-table-input` into `node_config_schemas` with fields: preview_sql (toggle), database (text), schema (text), pattern_type (select), pattern (text), cast_types (toggle), add_source_table (toggle), columns (text)
    - Include `downgrade()` that deletes both node types from `node_config_schemas` and `node_type_definitions`
    - Set `down_revision = "0011"` to chain correctly
    - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 8.1, 8.2, 8.3, 8.4_

- [x] 2. TableInputSQLBuilder module (pure SQL generation)
  - [x] 2.1 Create `backend/app/services/pipelines/node_executors/table_input_builder.py`
    - Define `RuntimeDefaults` dataclass with `database: str` and `schema: str`
    - Implement `TableInputSQLBuilder.__init__(self, runtime_defaults: RuntimeDefaults)`
    - Implement `resolve_database(config_value)` — returns config value if non-empty, else runtime default
    - Implement `resolve_schema(config_value)` — returns config value if non-empty, else runtime default
    - Implement `_build_qualified_table_ref(database, schema, table)` — returns `database.schema.table`
    - Implement `_build_select_clause(columns, cast_types=False)` — parses comma-separated columns, applies CAST to VARCHAR when cast_types is True, returns `*` when columns is empty
    - _Requirements: 5.4, 5.5, 5.6, 6.6, 6.7_

  - [x] 2.2 Implement `build_table_input_sql(config)` method
    - Raise `ValueError` if table name is empty
    - Resolve database and schema from config or defaults
    - Build SELECT clause from columns (or `*` if empty)
    - Return `SELECT {columns}\nFROM {database}.{schema}.{table}`
    - _Requirements: 5.1, 5.2, 5.3, 5.6_

  - [x] 2.3 Implement `build_discovery_query(config)` method
    - Resolve database and schema from config or defaults
    - For pattern_type "like": generate `SELECT TABLE_NAME FROM {database}.INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = '{schema}' AND TABLE_NAME LIKE '{pattern}'`
    - Raise `ValueError` for unsupported pattern_type values
    - _Requirements: 6.1, 6.2_

  - [x] 2.4 Implement `build_multi_table_input_sql(config, matched_tables)` method
    - Raise `ValueError` if matched_tables is empty
    - Resolve database and schema from config or defaults
    - For each matched table: build a SELECT statement with qualified table ref
    - When cast_types is True: wrap each column in `CAST(col AS VARCHAR)`
    - When add_source_table is True: append `'{table_name}' AS _source_table` to each SELECT
    - Join all SELECT statements with `\nUNION ALL\n`
    - _Requirements: 6.3, 6.4, 6.5, 6.8_

  - [ ]* 2.5 Write property tests for TableInputSQLBuilder
    - Create `backend/tests/properties/test_table_input_builder.py`
    - **Property 1: Column inclusion in SELECT clause** — for any non-empty comma-separated column string, the generated SQL SELECT clause contains exactly those column names
    - **Validates: Requirements 5.2**
    - **Property 2: Fully qualified table reference format** — for any valid database, schema, table combination, the FROM clause contains `database.schema.table`
    - **Validates: Requirements 5.6**
    - **Property 3: Environment default resolution for database** — for any config with empty/whitespace database, the SQL uses the runtime default database
    - **Validates: Requirements 5.4, 6.6**
    - **Property 4: Environment default resolution for schema** — for any config with empty/whitespace schema, the SQL uses the runtime default schema
    - **Validates: Requirements 5.5, 6.7**
    - **Property 5: INFORMATION_SCHEMA discovery query correctness** — for any config with pattern_type "like" and non-empty pattern, the discovery query targets `{database}.INFORMATION_SCHEMA.TABLES` with correct LIKE clause
    - **Validates: Requirements 6.1, 6.2**
    - **Property 6: UNION ALL generation for matched tables** — for any non-empty list of N matched tables, the generated SQL contains exactly N SELECT statements joined by UNION ALL
    - **Validates: Requirements 6.3**
    - **Property 7: VARCHAR casting when cast_types enabled** — for any config with cast_types=true and non-empty columns, every column is wrapped in `CAST(column AS VARCHAR)`
    - **Validates: Requirements 6.4**
    - **Property 8: Source table literal column inclusion** — for any config with add_source_table=true, each SELECT includes a literal string column with the source table name
    - **Validates: Requirements 6.5**

- [x] 3. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. TableInputNodeExecutor (execution integration)
  - [x] 4.1 Create `backend/app/services/pipelines/node_executors/table_input_executor.py`
    - Implement `TableInputNodeExecutor.__init__(self, runtime_provider, runtime_config: dict)`
    - Instantiate `RuntimeDefaults` from `runtime_config["database"]` and `runtime_config["schema"]`
    - Instantiate `TableInputSQLBuilder` with the defaults
    - _Requirements: 5.4, 5.5, 6.6, 6.7_

  - [x] 4.2 Implement `execute_table_input(config, dry_run)` method
    - Call `builder.build_table_input_sql(config)` to generate SQL
    - If `dry_run` and `config["preview_sql"]` is True: return `{"sql": sql, "executed": False, "query_id": None}`
    - Otherwise: call `runtime_provider.execute_query(sql)` and return `{"sql": sql, "executed": True, "query_id": result["query_id"]}`
    - _Requirements: 5.1, 7.1, 7.3_

  - [x] 4.3 Implement `execute_multi_table_input(config, dry_run)` method
    - Call `builder.build_discovery_query(config)` and execute via runtime_provider to get matched tables
    - Extract table names from query result rows
    - Call `builder.build_multi_table_input_sql(config, matched_tables)` to generate UNION ALL SQL
    - If `dry_run` and `config["preview_sql"]` is True: return SQL + matched_tables without executing
    - Otherwise: execute the UNION ALL SQL and return full result dict
    - _Requirements: 6.1, 6.2, 6.3, 6.8, 7.2, 7.3_

  - [ ]* 4.4 Write property test for dry_run behavior
    - **Property 9: Dry run returns SQL without execution** — for any config with preview_sql=true in dry_run mode, result has executed=false and query_id=None
    - **Validates: Requirements 7.1, 7.2, 7.3**

- [ ] 5. Integration with ExecutionOrchestrator and TemporalPipelineService
  - [-] 5.1 Wire TableInputNodeExecutor into `_execute_per_node` in `execution_orchestrator.py`
    - Add import for `TableInputNodeExecutor`
    - In the node execution loop, add condition: if `node_type in ("table-input", "multi-table-input")`
    - Instantiate `TableInputNodeExecutor(runtime_provider, runtime.config)`
    - Dispatch to `execute_table_input` or `execute_multi_table_input` based on node_type
    - Store `result["sql"]` as `component.code` for downstream merge
    - _Requirements: 5.1, 6.1, 7.1, 7.2_

  - [ ]* 5.2 Write integration tests for table-input execution flow
    - Create `backend/tests/test_table_input_execution.py`
    - Test dry_run with preview_sql=true returns SQL without runtime execution
    - Test table-input generates correct SELECT with configured columns
    - Test multi-table-input generates UNION ALL from mocked discovery results
    - Test error case: empty table name raises ValueError with 422 response
    - Test error case: no tables match pattern raises ValueError
    - _Requirements: 5.1, 5.2, 5.3, 6.3, 6.8, 7.1, 7.2, 7.3_

- [~] 6. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 7. Node Dispatch Map and Topological Execution Engine
  - [x] 7.1 Create `backend/app/services/pipelines/node_executors/__init__.py` with NODE_EXECUTOR_MAP
    - Define `NODE_EXECUTOR_MAP: dict[str, type]` mapping node_type strings to executor classes
    - Register: `table-input` → `TableInputNodeExecutor`, `multi-table-input` → `TableInputNodeExecutor`
    - Register: `create-table` → `CreateTableExecutor`, `connector` → `ConnectorExecutor`
    - Register: `mapping` → `MappingNodeExecutor`, `run-transformation` → `RunTransformationExecutor`
    - Register: `custom-sql` → `ScriptNodeExecutor`, `python-script` → `ScriptNodeExecutor`
    - Register: `transformation` → `TransformationNodeExecutor`, `pipeline-start` → `NoOpExecutor`
    - Implement `NoOpExecutor` class with an `execute()` method that returns `{"executed": False, "noop": True}`
    - _Requirements: 10.3, 10.7_

  - [-] 7.2 Implement topological execution loop in `execution_orchestrator.py`
    - Refactor the execute method to compute topological order from pipeline draft nodes + connections
    - Use `CodeMergerService._topological_sort()` to derive execution order
    - For each node in topological order: look up `node_type` from node data, resolve executor from `NODE_EXECUTOR_MAP`
    - Raise `ValueError("No executor registered for node_type: {node_type}")` if node_type not in map
    - Instantiate executor with `runtime_provider` and `runtime_config`, call `executor.execute(config, dry_run)`
    - Store each node's result in `node_results[node_id]` for downstream consumption
    - _Requirements: 10.1, 10.2, 10.3_

  - [ ]* 7.3 Write property tests for topological execution and node dispatch
    - Create `backend/tests/properties/test_execution_engine.py`
    - **Property 10: Topological execution order respects dependencies** — for any valid DAG of nodes and connections, each node executes only after all upstream nodes have completed
    - **Validates: Requirements 10.1, 10.2**
    - **Property 11: Node type dispatch correctness** — for any node with a registered node_type, the execution engine dispatches to the correct executor class
    - **Validates: Requirements 10.3**

- [x] 8. MappingNodeExecutor implementation
  - [x] 8.1 Create `backend/app/services/pipelines/node_executors/mapping_executor.py`
    - Implement `MappingNodeExecutor.__init__(self, runtime_provider, runtime_config: dict)`
    - Implement `execute(config, dry_run)` method:
      - Read `mappings` list from config (each item has `source` and `target` keys)
      - Read `source_table` from config (resolved from upstream node output)
      - Generate SELECT clause: `{source} AS {target}` for each mapping
      - Build SQL: `SELECT {select_parts}\nFROM {source_table}`
      - If `dry_run`: return `{"sql": sql, "executed": False, "query_id": None}`
      - Otherwise: execute via `runtime_provider.execute_query(sql)` and return result
    - _Requirements: 10.4_

  - [ ]* 8.2 Write property test for mapping column preservation
    - **Property 12: Mapping node preserves column mapping associations** — for any list of source-to-target mappings, the generated SQL contains all mappings as `source AS target` with none lost or reordered
    - **Validates: Requirements 10.4**

- [x] 9. RunTransformationExecutor implementation
  - [x] 9.1 Create `backend/app/services/pipelines/node_executors/run_transformation_executor.py`
    - Implement `RunTransformationExecutor.__init__(self, runtime_provider, runtime_config: dict, db: Session, workspace_id: UUID, actor_id: UUID)`
    - Implement `execute(config, dry_run)` method:
      - Read `transformationPipelineId` from config
      - Raise `ValueError("Run Transformation node requires a transformationPipelineId")` if missing
      - Load the referenced transformation pipeline from DB
      - Raise `HTTPException(404)` if pipeline not found
      - If `dry_run`: return `{"pipeline_id": pipeline_id, "executed": False, "status": "validated"}`
      - Otherwise: trigger nested pipeline execution using the same runtime context
      - Return nested run result summary including `run_id` and `status`
    - _Requirements: 10.5_

  - [ ]* 9.2 Write unit tests for RunTransformationExecutor
    - Test missing `transformationPipelineId` raises ValueError
    - Test referenced pipeline not found raises 404
    - Test dry_run returns validation result without execution
    - Test successful execution triggers nested pipeline and returns run summary
    - _Requirements: 10.5_

- [ ] 10. Pipeline Type Dispatch
  - [~] 10.1 Implement pipeline type dispatch in `execution_orchestrator.py`
    - Before executing nodes, read `pipeline.pipeline_type` from the pipeline record
    - If `pipeline_type == "orchestration"`: validate that nodes follow orchestration flow constraints
    - If `pipeline_type == "transformation"`: validate that nodes follow transformation flow constraints
    - Raise `ValueError("Unsupported pipeline_type: {pipeline_type}")` for unknown types
    - Both paths use the same topological sort and node dispatch mechanism
    - _Requirements: 10.7_

  - [~] 10.2 Validate table-input nodes serve as entry points in transformation pipelines
    - In the transformation pipeline validation step, verify that `table-input` and `multi-table-input` nodes have zero incoming connections
    - Raise validation error if a table-input node has upstream connections
    - _Requirements: 10.6_

  - [ ]* 10.3 Write property test for table-input entry point constraint
    - **Property 13: Table Input nodes have no incoming connections in transformation pipelines** — for any valid transformation pipeline, all table-input/multi-table-input nodes have zero incoming connections
    - **Validates: Requirements 10.6**

- [~] 11. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 12. End-to-end integration tests for pipeline flows
  - [ ]* 12.1 Write integration tests for transformation pipeline execution
    - Create `backend/tests/test_pipeline_flow_integration.py`
    - Test full transformation pipeline flow: Table Input → Custom SQL → Create Table → Mapping
    - Verify topological ordering is respected (table-input executes first)
    - Verify node dispatch routes each node to correct executor
    - Verify mapping node generates correct column alias SQL
    - Mock runtime provider to validate SQL generation without live runtime
    - _Requirements: 10.2, 10.3, 10.4, 10.6_

  - [ ]* 12.2 Write integration tests for orchestration pipeline execution
    - Test full orchestration pipeline flow: PipelineStart → Create Table → Connector → Mapping → Run Transformation
    - Verify pipeline-start dispatches to NoOpExecutor
    - Verify run-transformation triggers nested pipeline execution
    - Verify node results are stored in TransferRun.metrics
    - Mock runtime provider and nested pipeline execution
    - _Requirements: 10.1, 10.3, 10.5, 10.7_

  - [ ]* 12.3 Write integration test for node dispatch map coverage
    - Verify every node_type in NODE_EXECUTOR_MAP dispatches to the correct executor class
    - Verify unknown node_type raises ValueError with descriptive message
    - _Requirements: 10.3_

- [~] 13. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- No frontend changes are needed — the existing `DynamicConfigSidebar` renders form fields from the seeded `NodeConfigSchema` definitions automatically (Requirements 9.1–9.4)
- The programming language is Python (backend) following the existing codebase conventions
- All "Snowflake" references in the implementation should use generic "Runtime" terminology — the runtime provider abstraction handles the underlying database engine
- **IMPORTANT: All code must be generic, future-proof, and reusable.** Follow these principles:
  - Use abstractions (base classes, interfaces, protocols) so new node types can be added without modifying existing code
  - The `NODE_EXECUTOR_MAP` pattern must be extensible — adding a new node type should only require creating a new executor class and registering it in the map
  - SQL generation logic must be runtime-agnostic — no hardcoded references to any specific database engine
  - Keep modules small, focused, and independently testable (single responsibility)
  - Use dependency injection for runtime providers, DB sessions, and config — no global state
  - Write clean, well-documented code with proper type hints, docstrings, and error messages
  - Prefer composition over inheritance for executor implementations
  - Ensure all public APIs have clear contracts (input types, return types, error conditions)
- **IMPORTANT: All code must be generic, future-proof, and reusable.** Avoid hardcoding node types, runtime providers, or pipeline flows. Use abstractions (dispatch maps, base executor classes, config-driven behavior) so that adding new node types or runtime providers in the future requires minimal changes. Prioritize clean architecture, separation of concerns, proper typing, and high-quality production-ready code throughout.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3"] },
    { "id": 3, "tasks": ["2.4", "2.5"] },
    { "id": 4, "tasks": ["4.1", "7.1"] },
    { "id": 5, "tasks": ["4.2", "4.3", "8.1", "9.1"] },
    { "id": 6, "tasks": ["4.4", "5.1", "7.2", "8.2", "9.2"] },
    { "id": 7, "tasks": ["5.2", "7.3", "10.1"] },
    { "id": 8, "tasks": ["10.2", "10.3"] },
    { "id": 9, "tasks": ["12.1", "12.2", "12.3"] }
  ]
}
```
