# Implementation Plan: Reroute Node

## Overview

Implement a Reroute Node for the DataAgentX pipeline builder that evaluates multiple branch conditions against incoming data records and routes each record to all matching output branches simultaneously (inclusive routing). The implementation spans backend (node type registration, handler, Temporal activity, validators) and frontend (custom flow node, branch management panel, expression builder, workspace store integration).

## Tasks

- [ ] 1. Backend — Node type registration and data model
  - [x] 1.1 Add reroute node type seed data
    - Add a new entry to `backend/app/seeds/node_types.py` with node_type "reroute", category "logic", label "Reroute", icon "alt_route", description "Route data to multiple branches based on conditions"
    - Include default_config with empty branches array, default_branch_enabled: true, routing_mode: "inclusive"
    - Set supported_pipeline_types to ["orchestration", "transformation"]
    - _Requirements: 1.1, 1.2_

  - [x] 1.2 Add reroute node config schema
    - Add config schema entry to `backend/app/seeds/node_config_schemas.py` for node_type "reroute"
    - Define the "branches" field with type "custom" and custom_component "reroute-branch-panel"
    - Define the "routing_mode" select field with value "inclusive" and disabled: true
    - _Requirements: 1.2, 7.2_

  - [x] 1.3 Create RerouteComponent class
    - Create `backend/app/services/pipelines/components/kinds/logic/reroute.py`
    - Use `@register_component("logic:reroute")` decorator to register in the COMPONENT_REGISTRY
    - Define `RerouteComponent` class extending `BasePipelineComponent` (same pattern as `create_table.py` and `if_condition.py`)
    - Implement all identity/metadata methods: `get_component_type() → "logic:reroute"`, `get_execution_role() → "logic"`, `get_category() → "logic"`, `get_label() → "Reroute"`, `get_description()`, `get_icon() → "alt_route"`
    - Implement `get_supported_languages() → ["sql"]`, `get_supported_pipeline_types() → ["orchestration", "transformation"]`
    - Implement `get_config_schema()` with branches field (type "custom", custom_component "reroute-branch-panel") and routing_mode select field
    - Implement `get_default_config()` with empty branches array, default_branch_enabled: True, routing_mode: "inclusive"
    - Implement `get_capabilities()` with `max_outputs` set dynamically (variable based on branches)
    - Implement stub `get_templates()`, `build_placeholders()`, `config_to_code()`, `code_to_config()`
    - Add import to `backend/app/services/pipelines/components/kinds/logic/__init__.py`: `from .reroute import RerouteComponent`
    - _Requirements: 7.1, 7.2, 8.1_

- [x] 2. Backend — Reroute handler execution logic
  - [x] 2.1 Implement RerouteComponent condition compilation and evaluation
    - In `backend/app/services/pipelines/components/kinds/logic/reroute.py`, add condition evaluation methods to `RerouteComponent`
    - Implement `_compile_conditions` to pre-compile branch conditions into evaluable expressions, raising errors on syntax issues with branch identification
    - Implement `_build_evaluator` to construct a callable from condition expressions supporting all comparison operators (eq, neq, gt, lt, gte, lte, contains, in, is_null, is_not_null)
    - Implement `_evaluate_record` to evaluate a single record against a compiled evaluator
    - Support AND/OR combinators for combining multiple conditions within a branch
    - Use the existing `build_condition()` and `comparison()` methods from `BasePipelineComponent` where applicable
    - _Requirements: 8.1, 8.5, 3.8, 3.9_

  - [x] 2.2 Implement execute() method with inclusive routing
    - Implement `execute(config, context)` on `RerouteComponent` following the same pattern as `CreateTableComponent.execute()`
    - Load branch conditions from config, compile them
    - Read input parquet artifacts, evaluate each record against all branch conditions independently
    - Route records to all matching branches (inclusive routing)
    - Route unmatched records to the "else" default branch
    - Handle missing columns by treating condition as not satisfied and logging a warning
    - Write output parquet artifacts per branch, return `ComponentResult.success()` with routing metadata
    - Return `ComponentResult.failed()` on syntax errors with branch identification
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 5.3, 8.2, 8.3_

  - [ ]* 2.3 Write property test for inclusive routing correctness
    - **Property 1: Inclusive routing correctness**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 5.3**

  - [ ]* 2.4 Write property test for missing column evaluation
    - **Property 9: Missing column evaluates to not satisfied**
    - **Validates: Requirements 8.3**

  - [ ]* 2.5 Write property test for invalid expression error identification
    - **Property 10: Invalid expression error identification**
    - **Validates: Requirements 8.5**

  - [ ]* 2.6 Write property test for batch routing partitions without loss
    - **Property 11: Batch routing partitions without loss**
    - **Validates: Requirements 8.2, 8.4**

  - [ ]* 2.7 Write property test for condition combination structure
    - **Property 6: Condition combination structure**
    - **Validates: Requirements 3.9**

- [x] 3. Backend — Temporal activity and validators
  - [x] 3.1 Wire RerouteComponent into ComponentOrchestrator routing
    - In `backend/app/services/pipelines/component_orchestrator.py`, add handling for the reroute node's multi-output routing
    - When `execute()` returns routing metadata (branch → artifact mapping), the orchestrator should dispatch downstream nodes per branch
    - Add `"logic:reroute"` to the `_resolve_node_type` method if needed (or confirm "logic" prefix is auto-resolved)
    - Ensure the orchestrator reads `sourceHandle` from connections to determine which branch feeds which downstream node
    - _Requirements: 8.1, 8.2, 8.4_

  - [x] 3.2 Implement reroute pipeline validators
    - Create `backend/app/pipeline/validators/reroute_validators.py`
    - Implement `RerouteEmptyConditionValidator`: ERROR if a user-defined branch has zero conditions
    - Implement `RerouteNoBranchesValidator`: ERROR if zero user-defined branches exist
    - Implement `RerouteUnconnectedPortValidator`: WARNING if any output port has no downstream connection
    - Register all validators with `@register_validator`
    - _Requirements: 9.1, 9.2, 9.3_

  - [ ]* 3.3 Write property test for validation — empty condition produces error
    - **Property 12: Validation — empty condition produces error**
    - **Validates: Requirements 9.1**

  - [ ]* 3.4 Write property test for validation — zero user branches produces error
    - **Property 14: Validation — zero user branches produces error**
    - **Validates: Requirements 9.3**

  - [ ]* 3.5 Write property test for validation — unconnected port produces warning
    - **Property 13: Validation — unconnected port produces warning**
    - **Validates: Requirements 9.2**

- [x] 4. Checkpoint — Backend complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Frontend — Types and workspace store extensions
  - [x] 5.1 Extend CanvasConnection sourceHandle type
    - In `frontend/lib/pipeline-workspace/types.ts`, change `sourceHandle` from `ConnectionSide` to `string` to support branch-specific handle IDs
    - Keep backward compatibility — existing connections use "right" and "left" string values
    - Add `RerouteNodeConfig` interface and related types (RerouteBranch, ConditionExpression, Operand, ComparisonOperator, OperandType) to the types file
    - _Requirements: 6.4, 7.1_

  - [x] 5.2 Add branch connection cleanup to workspace store
    - In `frontend/lib/pipeline-workspace/workspace-store.ts`, add `removeBranchConnections(nodeId, branchId)` action
    - Filter out connections where sourceNodeId matches nodeId and sourceHandle matches branchId
    - Call this function when a branch is removed from a reroute node config
    - _Requirements: 6.5, 2.3_

- [x] 6. Frontend — Reroute flow node component
  - [x] 6.1 Create RerouteFlowNode component
    - Create `frontend/components/pipeline-workspace/flow-nodes/reroute-flow-node.tsx`
    - Render a single input Handle (id="left", type="target") on the left
    - Dynamically render output Handles on the right — one per user branch plus "else"
    - Display branch labels next to each output port handle
    - Style the default "Else" branch with a muted/distinct visual treatment
    - Calculate node height dynamically based on number of branches
    - _Requirements: 6.1, 6.2, 6.3, 6.6, 5.1, 5.4_

  - [x] 6.2 Register RerouteFlowNode in ReactFlow nodeTypes map
    - Register the component under key "reroute" in the ReactFlow nodeTypes configuration
    - Ensure the node renders when a reroute-type node is added to the canvas
    - _Requirements: 1.3, 1.4_

  - [ ]* 6.3 Write property test for port-to-branch structural correspondence
    - **Property 7: Port-to-branch structural correspondence**
    - **Validates: Requirements 6.1, 6.4**

- [x] 7. Frontend — RerouteBranchPanel (config sidebar)
  - [x] 7.1 Create RerouteBranchPanel component
    - Create `frontend/components/pipeline-workspace/reroute-branch-panel.tsx`
    - Accept props: nodeId, config (RerouteNodeConfig), upstreamColumns, onConfigChange
    - Render a sortable list of user-defined branches with drag-and-drop reorder
    - Render "Add Branch" button that appends a new branch with auto-generated label ("Branch N") and empty conditions
    - Render fixed "Else" row at the bottom that cannot be removed or reordered
    - Support inline branch label editing
    - Support branch removal (with confirmation for branches with conditions)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

  - [x] 7.2 Integrate RerouteBranchPanel into DynamicConfigSidebar
    - Detect when selected node is type "reroute" and render the custom RerouteBranchPanel instead of generic field renderer
    - Wire onConfigChange to update the node config in workspace store
    - Trigger output port updates on the canvas node when branches change
    - _Requirements: 2.1, 2.7, 6.3_

  - [ ]* 7.3 Write property test for default branch invariant
    - **Property 2: Default branch invariant**
    - **Validates: Requirements 2.6, 5.1, 5.2**

  - [ ]* 7.4 Write property test for branch addition grows config and ports
    - **Property 3: Branch addition grows config and ports**
    - **Validates: Requirements 2.2, 2.7, 6.1**

  - [ ]* 7.5 Write property test for branch removal cleanup
    - **Property 4: Branch removal cleanup**
    - **Validates: Requirements 2.3, 6.5**

  - [ ]* 7.6 Write property test for branch reorder preserves content
    - **Property 5: Branch reorder preserves content**
    - **Validates: Requirements 2.4**

- [x] 8. Frontend — Expression builder
  - [x] 8.1 Create ExpressionBuilderRow component
    - Create `frontend/components/pipeline-workspace/expression-builder-row.tsx`
    - Render left operand type selector with options: Column, Value, Function, Data type cast, Conditional, Configuration Parameter, Custom Code, Ask AI
    - Render operator dropdown with all comparison operators (eq, neq, gt, lt, gte, lte, contains, in, is_null, is_not_null)
    - Render right operand selector (hidden for unary operators is_null, is_not_null)
    - Render remove button for each condition row
    - _Requirements: 3.1, 3.8_

  - [x] 8.2 Implement operand type-specific inputs
    - Column: dropdown populated with upstreamColumns prop
    - Value: text input for literal value
    - Function: searchable list of supported SQL functions with parameter inputs
    - Data type cast: target type selector + nested source operand input
    - Custom Code: code editor for SQL expression returning boolean
    - Ask AI: natural language text input that generates condition from AI response
    - Configuration Parameter: dropdown of available config params
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

  - [x] 8.3 Integrate expression builder into RerouteBranchPanel
    - Render ExpressionBuilderRow for each condition within a branch
    - Add "Add Condition" button per branch
    - Add AND/OR combinator toggle per branch
    - Wire condition changes back to branch config via onConfigChange
    - _Requirements: 3.9, 2.1_

- [x] 9. Frontend — Configuration persistence and reload
  - [x] 9.1 Implement config serialization and canvas reconstruction on load
    - Ensure pipeline save serializes reroute node config (branches, conditions, combinators) as part of PipelineComponent JSONB
    - On pipeline reload, reconstruct RerouteFlowNode output ports from persisted branches config
    - Handle edge case: zero user-defined branches still renders Default_Branch output port
    - _Requirements: 7.1, 7.3, 7.4_

  - [ ]* 9.2 Write property test for configuration persistence round-trip
    - **Property 8: Configuration persistence round-trip**
    - **Validates: Requirements 7.1, 7.3**

- [x] 10. Final checkpoint — Full integration
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The backend uses Python; the frontend uses TypeScript/React
- The design uses the existing `filter-builder-panel.tsx` patterns as reference for expression builder UI
- **Backend follows the `BasePipelineComponent` pattern** — the reroute component lives at `backend/app/services/pipelines/components/kinds/logic/reroute.py` and is registered via `@register_component("logic:reroute")`, same as `create_table.py` and `if_condition.py`
- **No separate handler file** — all execution logic (condition compilation, routing, parquet I/O) is inside the `RerouteComponent.execute()` method
- The `ComponentOrchestrator` dispatches execution via `build_component()` factory lookup — no separate Temporal activity needed for reroute specifically

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "5.1"] },
    { "id": 1, "tasks": ["2.1", "5.2", "6.1"] },
    { "id": 2, "tasks": ["2.2", "3.2", "6.2"] },
    { "id": 3, "tasks": ["2.3", "2.4", "2.5", "2.6", "2.7", "3.1", "3.3", "3.4", "3.5"] },
    { "id": 4, "tasks": ["6.3", "7.1"] },
    { "id": 5, "tasks": ["7.2", "7.3", "7.4", "7.5", "7.6"] },
    { "id": 6, "tasks": ["8.1"] },
    { "id": 7, "tasks": ["8.2"] },
    { "id": 8, "tasks": ["8.3"] },
    { "id": 9, "tasks": ["9.1"] },
    { "id": 10, "tasks": ["9.2"] }
  ]
}
```
