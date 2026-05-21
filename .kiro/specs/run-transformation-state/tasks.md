# Implementation Plan: Run Transformation State

## Overview

Add state injection capabilities (State Variables and State Tables) to the Run Transformation node. This spans four layers: Alembic migration to extend the node config schema, backend executor updates to read and forward state, nested pipeline service updates to accept state parameters, and frontend UI for managing state variables and tables.

## Tasks

- [x] 1. Alembic migration 0015 — append stateVariables and stateTables fields
  - [x] 1.1 Create migration file `backend/alembic/versions/0015_add_run_transformation_state_fields.py`
    - Define `STATE_VARIABLE_FIELD` dict with name `stateVariables`, type `key-value-list`, label, description, defaultValue `[]`, order 2
    - Define `STATE_TABLE_FIELD` dict with name `stateTables`, type `state-table`, label, description, defaultValue `{"columns": [], "rows": []}`, order 3
    - Implement `upgrade()` using `fields || '...'::jsonb` to append both fields to the existing `run-transformation` row in `node_config_schemas`
    - Implement `downgrade()` using `jsonb_agg` + filter to remove only the two new fields
    - Set `revision = "0015"`, `down_revision = "0014"`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [x] 2. Backend RunTransformationExecutor and PipelineServiceProtocol updates
  - [x] 2.1 Update `PipelineServiceProtocol` to accept state parameters
    - Add `state_variables: list[dict[str, str]] | None = None` parameter to `execute_pipeline`
    - Add `state_tables: list[dict[str, Any]] | None = None` parameter to `execute_pipeline`
    - Update docstring to document the new parameters
    - File: `backend/app/services/pipelines/node_executors/run_transformation_executor.py`
    - _Requirements: 7.1_

  - [x] 2.2 Update `RunTransformationExecutor.execute` to read and forward state
    - Extract `stateVariables` from config with `or []` default
    - Extract `stateTables` from config with `or []` default
    - Include both fields in the dry_run validation result
    - Pass `state_variables` and `state_tables` as keyword arguments to `self.pipeline_service.execute_pipeline()`
    - File: `backend/app/services/pipelines/node_executors/run_transformation_executor.py`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 7.6_

  - [x] 2.3 Update `_NestedPipelineService.execute_pipeline` to accept and forward state
    - Add `state_variables` and `state_tables` parameters to the method signature
    - Store both in `TransferRun.metrics` dict when creating the nested run record
    - Default to empty arrays when parameters are None
    - File: `backend/app/services/pipelines/execution_orchestrator.py`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [ ]* 2.4 Write property test for executor state extraction (Property 7)
    - **Property 7: Executor extracts state from config with safe defaults**
    - Generate arbitrary config dicts with optional/missing/null stateVariables and stateTables
    - Assert executor always returns lists (never None) and dry_run result includes both fields
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5**

  - [ ]* 2.5 Write unit tests for RunTransformationExecutor state forwarding
    - Test that execute passes state_variables and state_tables to pipeline_service
    - Test that missing/null fields default to empty arrays
    - Test dry_run result includes stateVariables and stateTables
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 7.6_

- [x] 3. Checkpoint — Backend state forwarding
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Frontend RunTransformationConfig — State Variables UI
  - [x] 4.1 Add State Variables section with add/edit/remove handlers
    - Define `StateVariableEntry` interface (`key: string`, `value: string`)
    - Extend `RunTransformationNodeConfig` interface with `stateVariables?: StateVariableEntry[]`
    - Implement `handleAddVariable`, `handleRemoveVariable`, `handleUpdateVariable` callbacks
    - Render "State Variables" heading, variable rows with name/value inputs, remove buttons, and "Add Variable" button
    - Populate from existing config on load
    - File: `frontend/components/pipeline-workspace/run-transformation-config.tsx`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

  - [x] 4.2 Add State Variables validation logic
    - Implement `variableErrors` useMemo: check empty names, check duplicate names
    - Display validation error messages below the variable list
    - File: `frontend/components/pipeline-workspace/run-transformation-config.tsx`
    - _Requirements: 1.4, 1.5_

  - [ ]* 4.3 Write property test for state variable validation (Property 2)
    - **Property 2: State variable name validation rejects invalid names**
    - Generate arrays with empty keys and duplicate keys
    - Assert validation function returns errors for all invalid cases
    - **Validates: Requirements 1.4, 1.5**

  - [ ]* 4.4 Write property test for state variable add/remove (Property 6)
    - **Property 6: State variable add/remove preserves other entries**
    - Generate lists of length N, assert add produces N+1 with first N unchanged
    - Assert remove at index i produces N-1 with all other entries preserved in order
    - **Validates: Requirements 3.3, 3.4**

- [x] 5. Frontend RunTransformationConfig — State Tables UI
  - [x] 5.1 Add State Tables section with add/remove table handlers
    - Define `StateTableValue` interface (`columns: string[]`, `rows: string[][]`)
    - Extend `RunTransformationNodeConfig` interface with `stateTables?: StateTableValue[]`
    - Implement `handleAddTable`, `handleRemoveTable`, `handleUpdateTable` callbacks
    - Render "State Tables" heading, table entries with column/row grid, remove buttons, and "Add Table" button
    - File: `frontend/components/pipeline-workspace/run-transformation-config.tsx`
    - _Requirements: 4.1, 4.2, 4.3, 4.6, 4.7, 4.8_

  - [x] 5.2 Add column add/remove logic with row data cascade
    - Implement add-column: append column name to `columns`, append empty cell to each row
    - Implement remove-column: remove column at index i from `columns`, remove cell at index i from every row
    - File: `frontend/components/pipeline-workspace/run-transformation-config.tsx`
    - _Requirements: 4.4, 4.5_

  - [x] 5.3 Add State Tables validation logic
    - Implement `tableErrors` useMemo: check tables with zero columns
    - Display validation error messages below the tables list
    - File: `frontend/components/pipeline-workspace/run-transformation-config.tsx`
    - _Requirements: 2.4_

  - [ ]* 5.4 Write property test for state table column removal cascade (Property 5)
    - **Property 5: Column removal cascades to row data**
    - Generate tables with N columns and M rows, remove column at index i
    - Assert result has N-1 columns and each row has N-1 cells with correct values
    - **Validates: Requirements 4.5**

  - [ ]* 5.5 Write property test for state table structure invariant (Property 3)
    - **Property 3: State table structure invariant**
    - Generate arbitrary state table configs
    - Assert each entry has `columns` as string array and `rows` as string[][] under `stateTables` key
    - **Validates: Requirements 2.1, 2.3**

- [x] 6. Final checkpoint — All layers integrated
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The migration (task 1.1) must be applied before backend executor changes can be tested end-to-end
- Frontend tasks 4 and 5 can proceed in parallel with backend task 2 since they operate on different files

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1"] },
    { "id": 1, "tasks": ["2.2", "2.3", "4.1"] },
    { "id": 2, "tasks": ["2.4", "2.5", "4.2", "5.1"] },
    { "id": 3, "tasks": ["4.3", "4.4", "5.2"] },
    { "id": 4, "tasks": ["5.3", "5.4", "5.5"] }
  ]
}
```
