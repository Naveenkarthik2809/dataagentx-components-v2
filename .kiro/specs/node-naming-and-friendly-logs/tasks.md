# Implementation Plan: Node Naming and Friendly Logs

## Overview

This implementation propagates user-defined node labels from the pipeline canvas through the API layer into Temporal workflow parameters, then uses those labels to produce human-readable log messages. The frontend Pipeline Runner is updated to display a dedicated `node_name` column and filter against it. Changes are additive-only to maintain backward compatibility.

## Tasks

- [x] 1. Add node name resolution to Pipeline Service
  - [x] 1.1 Implement `_resolve_node_name` helper method in `TemporalPipelineService`
    - Add method to `backend/app/temporal/pipeline_service.py`
    - Read label from `node["data"]["label"]` first, then `node.get("label")` as fallback
    - If label is empty, None, or whitespace-only after `.strip()`, use default pattern: `"<Type> Node"`
    - Default naming map: `source`/`source-table` → "Source Node", `sql`/`transform` → "SQL Node", `mapping` → "Mapping Node", `run-transformation` → "Transformation Node", other → "Node"
    - Truncate result to 128 characters
    - _Requirements: 1.1, 1.2, 1.3_

  - [x] 1.2 Inject `node_name` into all node configs within `start_pipeline_execution`
    - After building `source_node_configs`, `sql_node_configs`, and `mapping_node_configs`, call `_resolve_node_name` for each node and add `"node_name"` key to each config dict
    - Ensure existing fields (`node_id`, `connection_id`, `code`, etc.) are preserved unchanged
    - Pass the corresponding draft node dict and node type to the resolver
    - _Requirements: 1.3, 1.4, 6.3_

  - [x]* 1.3 Write property tests for node name resolution (Properties 1, 2, 3)
    - **Property 1: Node name resolution produces correct output**
    - **Property 2: Node name length invariant**
    - **Property 3: Workflow params field preservation**
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 6.3**

- [x] 2. Checkpoint - Ensure pipeline service tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 3. Update Temporal workflow log formatting
  - [x] 3.1 Extend `_log` method signature and log entry structure
    - Modify `_log` in `backend/app/temporal/workflows/pipeline_extraction.py` to accept optional `node_name: str | None = None` and `node_id: str | None = None` parameters
    - Include `node_name` field in the log entry dict (set to the parameter value or None)
    - Include `node_id` field in the log entry dict only for error-level entries
    - _Requirements: 2.7, 4.3_

  - [x] 3.2 Add `_node_label` helper and `_format_count` helper
    - `_node_label(node_cfg)`: returns `f'"{node_cfg["node_name"]}"'` if `node_name` is present, else `f'[{node_cfg["node_id"][:8]}]'`
    - `_format_count(value)`: returns `f"{value:,}"` for integers ≥ 1000, plain string otherwise
    - _Requirements: 2.8, 3.5, 6.1_

  - [x] 3.3 Rewrite pipeline start/complete log messages
    - Pipeline start: `Pipeline execution started: N source nodes, M SQL nodes, K mapping nodes` (include mapping node count)
    - Pipeline complete: `Pipeline execution completed successfully`
    - Remove pipeline_id reference from start message
    - _Requirements: 3.2, 3.3_

  - [x] 3.4 Rewrite source node log messages to use node names
    - Source start: `"<node_name>" — Extracting data from <schema>.<table>...`
    - Source complete: `"<node_name>" — Extraction complete (<row_count> rows)` with thousand separators
    - Batch staged: `"<node_name>" — Batch <N>: <row_count> rows extracted`
    - Pass `node_name` and `node_id` to `_log()` calls
    - Remove all `[{node_id[:8]}]` patterns from info-level source logs
    - _Requirements: 2.1, 2.2, 3.1, 3.4, 3.5_

  - [x] 3.5 Rewrite SQL node log messages to use node names
    - SQL start: `"<node_name>" — Executing SQL...`
    - SQL complete: `"<node_name>" — Completed successfully`
    - Pass `node_name` and `node_id` to `_log()` calls
    - _Requirements: 2.3, 2.4, 3.1_

  - [x] 3.6 Rewrite mapping node log messages to use node names
    - Mapping start: `"<node_name>" — Loading data into <target_table>...`
    - Mapping complete: `"<node_name>" — Completed successfully (<rows_loaded> rows loaded)` with thousand separators
    - Pass `node_name` and `node_id` to `_log()` calls
    - _Requirements: 2.5, 2.6, 3.1, 3.5_

  - [x] 3.7 Implement error log formatting with technical details
    - Error format: `"<node_name>" — Failed: <error_description>`
    - Truncate `error_description` in message to 1024 characters
    - Include full error (truncated to 2048 chars) in log entry `error` field
    - Include `node_id` in error-level log entries for debugging
    - If error message is empty or None, use "Unknown error"
    - For mapping node missing column errors, include column name and source table in error_description
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [x]* 3.8 Write property tests for workflow log formatting (Properties 4, 5, 6, 7, 8, 9)
    - **Property 4: Log message formatting with node name**
    - **Property 5: Thousand separator formatting**
    - **Property 6: Log entry structure invariant**
    - **Property 7: Fallback to truncated node_id**
    - **Property 8: No UUID references in info/warning logs**
    - **Property 9: Error message truncation**
    - **Validates: Requirements 2.1–2.8, 3.1, 3.2, 3.4, 3.5, 4.1, 4.2, 4.3, 4.5, 6.1**

- [x] 4. Checkpoint - Ensure workflow tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Update frontend types and execution store
  - [x] 5.1 Add `node_name` field to `LogLine` interface
    - In `frontend/lib/pipeline-workspace/types.ts`, add `node_name?: string` to the `LogLine` interface
    - _Requirements: 5.2, 5.5_

  - [x] 5.2 Parse `node_name` from SSE stream in pipeline execution store
    - In `frontend/stores/pipeline-execution-store.ts`, extract `parsed.node_name` when building the `LogLine` object
    - Set `node_name: parsed.node_name ?? undefined`
    - _Requirements: 5.1, 5.2_

- [x] 6. Update Pipeline Runner log display
  - [x] 6.1 Render `node_name` column in log lines
    - In `frontend/components/pipeline-workspace/pipeline-runner.tsx`, add a `node_name` column between the tag column and message column
    - Display `node_name` value when present; leave empty when absent
    - Style the node_name with a distinct color/weight for readability
    - Preserve existing timestamp and tag column formatting
    - _Requirements: 5.2, 5.4, 5.5_

  - [x] 6.2 Update log filter to match against `node_name`
    - Modify the `filteredLogs` logic to also match `logFilter` against `node_name` (case-insensitive substring)
    - Include `node_name` in the `allLogs` mapping so it's available for filtering
    - _Requirements: 5.3_

  - [x] 6.3 Update log copy functionality to include `node_name`
    - Update the copy-to-clipboard handler to include `node_name` in the copied text format when present
    - _Requirements: 5.1, 5.4_

  - [x]* 6.4 Write unit tests for frontend log filter matching
    - **Property 10: Frontend log filter matching**
    - Test filter matches message content, node_name, and tag (case-insensitive)
    - Test entries without node_name are handled correctly
    - **Validates: Requirements 5.3**

- [x] 7. Verify backward compatibility
  - [x] 7.1 Ensure fallback behavior for missing `node_name` in workflow
    - Verify that when `node_name` is absent from a node config, the workflow uses `[<node_id[:8]>]` format
    - Verify mixed log entries (with and without `node_name`) render correctly in the frontend
    - _Requirements: 6.1, 6.2, 6.4_

- [x] 8. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- The design uses Python (backend) and TypeScript (frontend) — no language selection needed
- The SSE stream endpoint requires no changes since it already forwards the full log entry dict
- All changes are additive-only: no existing fields are removed or renamed

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "5.1"] },
    { "id": 1, "tasks": ["1.2", "5.2", "3.1"] },
    { "id": 2, "tasks": ["1.3", "3.2"] },
    { "id": 3, "tasks": ["3.3", "3.4", "3.5", "3.6"] },
    { "id": 4, "tasks": ["3.7", "6.1"] },
    { "id": 5, "tasks": ["3.8", "6.2", "6.3"] },
    { "id": 6, "tasks": ["6.4", "7.1"] }
  ]
}
```
