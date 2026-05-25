# Implementation Plan: Pipeline Mapping and Integration

## Overview

This plan implements four interconnected changes: a standalone Mapping node for 1-to-1 column mapping, backend persistence for pipeline creation, node-level variable bindings replacing project-level storage, and orchestration pipeline connection validation. Tasks are ordered so foundational types and interfaces come first, followed by component implementations, then integration and wiring.

## Tasks

- [x] 1. Define core types and interfaces
  - [x] 1.1 Add MappingEntry, MappingConfig, NodeVariableBinding interfaces and extend NodeConfig
    - Add `MappingEntry`, `MappingConfig`, and `NodeVariableBinding` interfaces to `frontend/lib/pipeline-workspace/types.ts`
    - Add `mappingConfig?: MappingConfig` and `variableBindings?: NodeVariableBinding[]` to the `NodeConfig` interface
    - Add `"mapping"` to the `TransformSubtype` union type
    - _Requirements: 1.3, 2.4, 6.1_

  - [x] 1.2 Add connection validation rules and `isConnectionValid` function
    - Create `frontend/lib/pipeline-workspace/connection-validation.ts`
    - Define `ConnectionRule` interface and `COMPATIBLE_CONNECTIONS` array per the design
    - Implement `isConnectionValid(sourceType, targetType)` function
    - _Requirements: 8.5_

  - [ ]* 1.3 Write property test for connection validation determinism
    - **Property 11: Connection Validation Determinism**
    - **Validates: Requirements 8.5**

- [x] 2. Implement Mapping node registration and configuration
  - [x] 2.1 Register Mapping node in the "Join & Parse" category
    - Add the Mapping node card to the `join-parse` category in `frontend/lib/pipeline-workspace/mock/node-configs-mock.ts`
    - Use `nodeType: "transform"`, `transformType: "mapping"`, `nodeMode: "input-output"` with empty `mappingConfig`
    - _Requirements: 1.1, 1.2_

  - [x] 2.2 Implement `applyMapping` pure function
    - Create `frontend/lib/pipeline-workspace/mapping-utils.ts`
    - Implement `applyMapping(currentMappings, sourceColumn, sourceType, targetColumn, targetType)` that enforces 1-to-1 constraint
    - Filters out existing mappings for the given source OR target column, then appends the new mapping
    - _Requirements: 2.3, 2.4, 2.5, 2.6_

  - [ ]* 2.3 Write property tests for `applyMapping` 1-to-1 invariant
    - **Property 1: Mapping 1-to-1 Invariant**
    - **Validates: Requirements 2.3, 2.5, 2.6**

  - [ ]* 2.4 Write property test for mapping replacement semantics
    - **Property 2: Mapping Operation Replacement Semantics**
    - **Validates: Requirements 2.4, 2.5, 2.6**

  - [x] 2.5 Implement Mapping node configuration panel component
    - Create `frontend/components/pipeline-workspace/mapping-node-config.tsx`
    - Include source schema selector dropdown, target schema selector dropdown, and column mapping grid
    - Use `applyMapping` for mapping operations; store results in `node.config.mappingConfig.mappings[]`
    - Configuration is independent of canvas connections (schemas selected manually within panel)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 1.3_

  - [ ]* 2.6 Write property test for mapping configuration independence
    - **Property 3: Mapping Configuration Independence**
    - **Validates: Requirements 1.3**

- [x] 3. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Remove column mapping from Source Config Wizard
  - [x] 4.1 Remove mapping step from Source Config Wizard
    - Modify `frontend/components/pipeline-workspace/source-config-wizard.tsx`
    - Remove Stage 3 ("Target & Mapping") from the wizard stages array
    - Update `handleSave` to persist only `authConfig`, `selectedTables`, `columns`, and `configComplete`
    - Remove all references to `columnMappings`, `mappedColumnCount`, `targetTable`, `targetSchema`, `targetDatabase`, `targetColumns`
    - _Requirements: 3.1, 3.2_

  - [ ]* 4.2 Write property test for source wizard persists no mapping data
    - **Property 4: Source Wizard Persists No Mapping Data**
    - **Validates: Requirements 3.2**

- [x] 5. Integrate pipeline creation with backend persistence
  - [x] 5.1 Verify and wire pipeline creation API integration
    - Confirm `createPipeline` in `frontend/stores/pipeline-builder-store.ts` sends POST to `/pipelines` with correct `pipeline_type` and `pipeline_project_id`
    - Ensure the store handles success (stores backend-assigned ID) and error (displays notification, retains unsaved state)
    - Wire pipeline creation into the workspace UI flow for both orchestration and transformation pipelines
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [ ]* 5.2 Write property test for pipeline creation payload correctness
    - **Property 5: Pipeline Creation Payload Correctness**
    - **Validates: Requirements 4.1, 4.2**

  - [ ]* 5.3 Write property test for backend ID round-trip
    - **Property 6: Backend ID Round-Trip**
    - **Validates: Requirements 4.3**

- [x] 6. Implement Run Transformation node project scoping
  - [x] 6.1 Implement project-scoped transformation pipeline filtering
    - Create or update `frontend/components/pipeline-workspace/run-transformation-config.tsx`
    - Fetch pipelines and filter by `pipelineType === "transformation"` AND `pipelineProjectId === currentProjectId`
    - Display filtered pipelines in dropdown; show empty state message when no transformation pipelines exist
    - _Requirements: 5.1, 5.2, 5.3_

  - [ ]* 6.2 Write property test for Run Transformation node filtering
    - **Property 7: Run Transformation Node Filtering**
    - **Validates: Requirements 5.1, 5.2**

- [x] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Implement node-level variable bindings
  - [x] 8.1 Implement NodeVariablePanel component
    - Create `frontend/components/pipeline-workspace/node-variable-panel.tsx`
    - Accept `nodeId` prop; read `variableBindings` from the node's config via workspace store
    - Implement `addBinding(columnName, variableName)` and `removeBinding(columnName)` operations
    - Display only bindings for the selected node; do NOT modify `project.settings.parameters`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 7.1, 7.2, 7.3_

  - [ ]* 8.2 Write property test for variable binding add/remove round-trip
    - **Property 8: Variable Binding Add/Remove Round-Trip**
    - **Validates: Requirements 6.1, 6.3, 6.4**

  - [ ]* 8.3 Write property test for variable binding node isolation
    - **Property 9: Variable Binding Node Isolation**
    - **Validates: Requirements 6.2, 7.2**

  - [ ]* 8.4 Write property test for new bindings not modifying project settings
    - **Property 10: New Variable Bindings Do Not Modify Project Settings**
    - **Validates: Requirements 6.5**

- [x] 9. Wire orchestration pipeline connection validation
  - [x] 9.1 Integrate connection validation into workspace store
    - Modify `frontend/lib/pipeline-workspace/workspace-store.ts` to call `isConnectionValid` in the `addConnection` method
    - Reject invalid connections with a toast notification: "Cannot connect {sourceType} to {targetType}"
    - Ensure all orchestration node types (Create Table, Connector, Mapping, Run Transformation, Load, Custom Script, Transformation) are supported
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [x] 9.2 Wire NodeVariablePanel into node configuration sidebar
    - Add the `NodeVariablePanel` as a tab or collapsible section in the node configuration sidebar
    - Ensure it renders when a node is selected and shows only that node's bindings
    - _Requirements: 7.1, 7.2, 7.3_

- [x] 10. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The design confirms pipeline creation backend persistence (Requirement 4) is already implemented in the pipeline-builder-store; task 5.1 verifies and wires it into the UI flow
- TypeScript is used for all frontend implementation; Python/FastAPI for backend (no backend changes needed per design)

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "2.1", "2.2"] },
    { "id": 2, "tasks": ["2.3", "2.4", "2.5", "4.1"] },
    { "id": 3, "tasks": ["2.6", "4.2", "5.1", "6.1"] },
    { "id": 4, "tasks": ["5.2", "5.3", "6.2", "8.1"] },
    { "id": 5, "tasks": ["8.2", "8.3", "8.4", "9.1"] },
    { "id": 6, "tasks": ["9.2"] }
  ]
}
```
