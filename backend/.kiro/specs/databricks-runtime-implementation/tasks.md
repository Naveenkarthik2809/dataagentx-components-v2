# Implementation Plan: Databricks Runtime Provider

## Overview

Implement the `DatabricksRuntimeProvider` class in `backend/app/services/runtimes/providers/databricks.py`, replacing the current placeholder stubs with a full implementation using the `databricks-sdk` library. The implementation follows the same patterns as `SnowflakeRuntimeProvider`: decorator-based registration, lazy SDK imports, session guard, semicolon-split multi-statement execution, and per-statement query ID tracking. All 15 abstract methods from `RuntimeProviderBase` are implemented, plus identifier quoting override and time travel support.

## Tasks

- [ ] 1. Add dependency and set up provider foundation
  - [ ] 1.1 Add `databricks-sdk>=0.20.0` to `requirements.txt`
    - Append the dependency to the existing requirements.txt file
    - _Requirements: 17.1_

  - [ ] 1.2 Implement class structure, imports, and error classification patterns
    - Replace the placeholder `databricks.py` with the full class skeleton
    - Add lazy import pattern, logger, `TRANSIENT_PATTERNS`, `PERMANENT_PATTERNS`, `TIMEOUT_PATTERNS` lists
    - Add `__init__` with `self.config`, `self._client`, `self._warehouse_id`, `self._statement_sql_cache`
    - Add `_ensure_session()` guard method
    - _Requirements: 1.1, 1.6, 1.7, 11.1, 11.2, 11.3, 11.4, 11.5_

- [ ] 2. Implement session management
  - [ ] 2.1 Implement `create_session(config)` with PAT and OAuth support
    - Lazy-import `databricks.sdk.WorkspaceClient`
    - Support `auth_method` "pat" (default) and "oauth"
    - Extract `warehouse_id` from `http_path` (last path segment)
    - Store `_client`, `_warehouse_id`, update `self.config`
    - Raise `ImportError` with install message if SDK not available
    - _Requirements: 1.2, 1.3, 1.4, 1.6, 17.2_

  - [ ] 2.2 Implement `close_session()`
    - Set `_client` to None, clear `_warehouse_id` and `_statement_sql_cache`
    - _Requirements: 1.5_

  - [ ]* 2.3 Write property test: Session round-trip yields None
    - **Property 1: Session round-trip yields None**
    - For any valid config, `create_session(config)` then `close_session()` results in `_client` being None
    - **Validates: Requirements 1.2, 1.5**

  - [ ]* 2.4 Write property test: Session guard on all methods
    - **Property 2: Session guard on all methods**
    - For any session-requiring method, calling without `create_session()` raises `RuntimeError`
    - **Validates: Requirements 1.7**

- [ ] 3. Implement query execution and validation
  - [ ] 3.1 Implement `execute_query(query, parameters)`
    - Split multi-statement SQL by semicolons, execute each via `statement_execution.execute_statement`
    - Set `warehouse_id`, `catalog`, `schema` from config
    - Return dict mapping string indices to `statement_id` values
    - Cache SQL in `_statement_sql_cache` for retry support
    - Return empty dict for empty/whitespace queries
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

  - [ ] 3.2 Implement `validate_query(query)`
    - Split into statements, execute `EXPLAIN {stmt}` for each
    - Return `{valid: bool, statements: [{statement_index, valid, error?}]}`
    - _Requirements: 8.1, 8.2, 8.3_

  - [ ]* 3.3 Write property test: Query splitting preserves statement count
    - **Property 3: Query splitting preserves statement count**
    - For any SQL with N non-empty semicolon-separated statements, result dict has N keys
    - **Validates: Requirements 2.1, 2.4**

  - [ ]* 3.4 Write property test: Empty query produces empty result
    - **Property 4: Empty query produces empty result**
    - For any whitespace-only or empty string, returns `{}` without API calls
    - **Validates: Requirements 2.6**

- [ ] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. Implement status tracking, cancellation, and metrics
  - [ ] 5.1 Implement `get_query_status(query_id)`
    - Call `statement_execution.get_statement(query_id)` to retrieve status
    - Map state to uppercase: PENDING, RUNNING, SUCCEEDED, FAILED, CANCELLED
    - Return UNKNOWN status on error
    - _Requirements: 3.1, 3.2, 3.3_

  - [ ] 5.2 Implement `cancel_query(query_id)`
    - Call `statement_execution.cancel_execution(query_id)`
    - Return True on success, False on failure (log error)
    - _Requirements: 4.1, 4.2, 4.3_

  - [ ] 5.3 Implement `get_execution_metrics(query_id)`
    - Retrieve statement result metadata via `get_statement(query_id)`
    - Return dict with `query_id`, `rows_produced`, `bytes_scanned`, `execution_time_ms`, `status`, `start_time`, `end_time`
    - Return error dict if metrics not available
    - _Requirements: 5.1, 5.2, 5.3_

  - [ ] 5.4 Implement `get_status()`
    - Return `{provider: "databricks", connected: bool, host: str, session_active: bool}`
    - Verify connectivity with lightweight `SELECT 1` if session active
    - _Requirements: 12.1, 12.2, 12.3_

  - [ ]* 5.5 Write property test: Status return shape invariant
    - **Property 11: Status return shape invariant**
    - For any provider state, `get_status()` returns dict with exactly keys: `provider`, `connected`, `host`, `session_active` where `provider` is always "databricks"
    - **Validates: Requirements 12.1, 12.2, 12.3**

- [ ] 6. Implement result preview and connection validation
  - [ ] 6.1 Implement `preview_results(query_id, node_id, limit)`
    - Retrieve result data from `get_statement(query_id)`
    - Extract columns, column_types from manifest schema
    - Build row dicts, truncate strings > 1000 chars with ellipsis
    - Limit rows to `limit` parameter
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

  - [ ] 6.2 Implement `validate_connection()`
    - Execute `SELECT 1` via statement API with short timeout
    - Return True on success, False on any error
    - _Requirements: 7.1, 7.2, 7.3_

  - [ ]* 6.3 Write property test: Preview results correctness
    - **Property 5: Preview results correctness**
    - For any result set, row count ≤ limit; strings > 1000 chars are truncated to 1000 + ellipsis
    - **Validates: Requirements 6.3, 6.4**

- [ ] 7. Implement schema discovery via Unity Catalog
  - [ ] 7.1 Implement `discover_schema(level, database, schema, table)`
    - Level "databases": list catalogs via `self._client.catalogs.list()`
    - Level "schemas": list schemas via `self._client.schemas.list(catalog_name=database)`
    - Level "tables": list tables via `self._client.tables.list(catalog_name, schema_name)`
    - Level "table_details": get table via `self._client.tables.get(full_name)`
    - Raise ValueError for missing required parameters per level
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [ ]* 7.2 Write property test: Schema discovery parameter validation
    - **Property 10: Schema discovery parameter validation**
    - For any level requiring specific params, missing params raise ValueError
    - **Validates: Requirements 9.5**

- [ ] 8. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 9. Implement DDL execution with Delta Lake syntax
  - [ ] 9.1 Implement `execute_ddl(operation, target, definition)` and DDL generators
    - Implement `_generate_ddl_sql`, `_generate_create_sql`, `_generate_alter_sql`, `_generate_drop_sql`
    - CREATE TABLE uses USING DELTA, supports PARTITIONED BY, TBLPROPERTIES, COMMENT
    - CREATE DATABASE maps to CREATE CATALOG or CREATE SCHEMA
    - Support `dry_run` flag to return SQL without executing
    - Execute via statement API with catalog/schema context
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6_

  - [ ]* 9.2 Write property test: DDL generates Delta Lake syntax
    - **Property 9: DDL generates Delta Lake syntax**
    - For any valid table definition, output contains "USING DELTA"; with partitioned_by → "PARTITIONED BY"; with tblproperties → "TBLPROPERTIES"
    - **Validates: Requirements 10.1, 10.2**

- [ ] 10. Implement error classification, time travel, and identifier quoting
  - [ ] 10.1 Implement `classify_error(error)`
    - Inspect error string against TIMEOUT_PATTERNS (most specific first), PERMANENT_PATTERNS, TRANSIENT_PATTERNS
    - Default to "transient" for unrecognized errors
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

  - [ ] 10.2 Implement `build_time_travel_clause(time_offset)`
    - Numeric string → `" VERSION AS OF {n}"`
    - Non-numeric non-empty → `" TIMESTAMP AS OF '{ts}'"`
    - Empty/None → `""`
    - _Requirements: 15.1, 15.2, 15.3_

  - [ ] 10.3 Implement `quote_identifier(name)` and `build_table_ref()`
    - Override base class to use backticks instead of double-quotes
    - Idempotent: already-backticked identifiers returned unchanged
    - Empty string returned unchanged
    - _Requirements: 16.1, 16.2, 16.3_

  - [ ]* 10.4 Write property test: Error classification completeness and determinism
    - **Property 6: Error classification completeness and determinism**
    - Known transient patterns → "transient"; known permanent → "permanent"; known timeout → "timeout"; unknown → "transient"
    - **Validates: Requirements 11.1, 11.2, 11.3, 11.4, 11.5**

  - [ ]* 10.5 Write property test: Time travel clause generation
    - **Property 7: Time travel clause generation**
    - Numeric → VERSION AS OF; non-numeric → TIMESTAMP AS OF; empty/None → ""
    - **Validates: Requirements 15.1, 15.2, 15.3**

  - [ ]* 10.6 Write property test: Identifier quoting idempotence
    - **Property 8: Identifier quoting idempotence**
    - `quote_identifier(quote_identifier(s)) == quote_identifier(s)` for all non-empty strings
    - **Validates: Requirements 16.1, 16.2, 16.3**

- [ ] 11. Implement execution log streaming and query retry
  - [ ] 11.1 Implement `stream_execution_logs(query_ids)`
    - Async generator that polls statement statuses for state transitions
    - Yield log entry dicts with `query_id`, `node_id`, `timestamp` (ISO 8601 UTC), `state`, `error_message`
    - Stop when all statements reach terminal states (SUCCEEDED, FAILED, CANCELLED)
    - Use configurable poll interval (default 2 seconds)
    - _Requirements: 13.1, 13.2, 13.3, 13.4_

  - [ ] 11.2 Implement `retry_query(query_id, node_id)`
    - Look up original SQL from `_statement_sql_cache`
    - Re-submit via statement API, cache new statement_id
    - Return `{node_id, new_query_id, status: "submitted", original_query_id}` on success
    - Return `{status: "failed", error}` if original SQL not found or submission fails
    - _Requirements: 14.1, 14.2, 14.3_

  - [ ]* 11.3 Write unit tests for log streaming and retry
    - Test state transition yields correct log entries
    - Test retry with cached SQL returns new statement_id
    - Test retry with missing cache returns failed status
    - _Requirements: 13.1, 13.2, 14.1, 14.2, 14.3_

- [ ] 12. Integration wiring and pipeline compatibility
  - [ ] 12.1 Verify factory registration and resolver compatibility
    - Confirm `get_runtime_provider("databricks", config)` returns `DatabricksRuntimeProvider` instance
    - Verify resolver.py handles "databricks" type with correct env var mapping
    - Ensure return value contracts match SnowflakeRuntimeProvider dict shapes
    - _Requirements: 1.1, 18.1, 18.2, 18.3_

  - [ ]* 12.2 Write unit tests for factory integration and return value contracts
    - Test provider registration in RUNTIME_PROVIDER_REGISTRY
    - Test `get_runtime_provider("databricks", config)` instantiation
    - Verify key dict shapes match expected contracts across all methods
    - _Requirements: 18.1, 18.2, 18.4_

- [ ] 13. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The design uses Python with `databricks-sdk` — all code examples use Python
- Reference implementation: `backend/app/services/runtimes/providers/snowflake.py` for pattern parity
- All `databricks-sdk` imports are lazy to allow module loading without the SDK installed
- Thread safety is provided by `WorkspaceClient`'s per-request HTTP sessions

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1", "2.2"] },
    { "id": 2, "tasks": ["2.3", "2.4", "3.1", "3.2"] },
    { "id": 3, "tasks": ["3.3", "3.4", "5.1", "5.2", "5.3", "5.4"] },
    { "id": 4, "tasks": ["5.5", "6.1", "6.2"] },
    { "id": 5, "tasks": ["6.3", "7.1"] },
    { "id": 6, "tasks": ["7.2", "9.1"] },
    { "id": 7, "tasks": ["9.2", "10.1", "10.2", "10.3"] },
    { "id": 8, "tasks": ["10.4", "10.5", "10.6", "11.1", "11.2"] },
    { "id": 9, "tasks": ["11.3", "12.1"] },
    { "id": 10, "tasks": ["12.2"] }
  ]
}
```
