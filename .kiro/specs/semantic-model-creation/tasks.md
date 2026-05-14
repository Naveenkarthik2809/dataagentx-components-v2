# Implementation Plan: Semantic Model Creation

## Overview

The wizard route pages and store infrastructure are already implemented. This plan focuses on the remaining gaps: client-side validation logic for each step, duplicate/uniqueness enforcement, serialization helpers (extracted for testability), and comprehensive property-based and integration tests. All code uses TypeScript with the existing Vitest + fast-check test stack.

## Tasks

- [ ] 1. Extract serialization helpers and add step validation utilities
  - [x] 1.1 Create `frontend/lib/semantic-architect/serializers.ts` with pure functions that transform frontend types to backend payload shapes for each step
    - Extract serialization logic from `saveCurrentStep` in `semantic-model-store.ts` into standalone pure functions: `serializeTables`, `serializeMappings`, `serializeRelations`, `serializeRules`, `serializeMetrics`, `serializeSecurity`
    - Each function takes the frontend array (e.g., `SemanticTable[]`) and returns the backend-expected shape
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6_

  - [x] 1.2 Create `frontend/lib/semantic-architect/validators.ts` with per-step validation functions
    - `validateMapping(entity: MappedEntity): ValidationResult` — checks business name (1-128 chars, non-empty), data type non-empty, SQL expression (1-1024 chars), entity type is "dimension" or "measure", at least one governance tag, retention policy non-empty, access level non-empty
    - `validateRule(rule: ValidationRule): ValidationResult` — checks name (1-100 chars), target entity non-empty, condition or SQL expression (1-5000 chars), action non-empty
    - `validateMetric(metric: Metric, existingNames: string[]): ValidationResult` — checks name (1-100 chars, unique), entity non-empty, expression (1-5000 chars)
    - `validateRlsRule(rule: RlsRule, existingNames: string[]): ValidationResult` — checks name (1-100 chars, unique), entity non-empty, condition (1-500 chars), roles non-empty
    - `validateRelation(relation: Relation, existingRelations: Relation[]): ValidationResult` — checks all fields non-empty, no duplicate (source, target, PK, FK) combination
    - `validateVersionLabel(label: string): boolean` — non-empty, not whitespace-only, max 50 chars
    - `getValidationSummary(modelState)` — returns counts per step and list of pending steps
    - _Requirements: 3.3, 3.4, 4.2, 4.8, 5.2, 6.2, 6.8, 7.2, 7.3, 8.1, 8.2, 8.4_

  - [x] 1.3 Wire serializers into `semantic-model-store.ts` replacing inline serialization in `saveCurrentStep`
    - Import serializer functions and call them in each `case` of `saveCurrentStep`
    - Behavior remains identical but logic is now testable in isolation
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6_

- [x] 2. Integrate validation into wizard step pages
  - [x] 2.1 Add validation to the Mapping page (`frontend/app/(authenticated)/models/semantic/mapping/page.tsx`)
    - Import `validateMapping` and call it before `addMapping`/`updateMapping`
    - Display inline error messages for invalid fields (business name length, missing governance tags, etc.)
    - Prevent save when validation fails
    - _Requirements: 3.3, 3.4_

  - [x] 2.2 Add validation to the Relations page (`frontend/app/(authenticated)/models/semantic/relations/page.tsx`)
    - Import `validateRelation` and call it before `addRelation`
    - Check for duplicate (sourceEntity, targetEntity, primaryKey, foreignKey) combination
    - Display error toast or inline message when duplicate detected
    - _Requirements: 4.2, 4.8_

  - [x] 2.3 Add validation to the Rules page (`frontend/app/(authenticated)/models/semantic/rules/page.tsx`)
    - Import `validateRule` and call it before `addRule`/`updateRule`
    - Validate name length (1-100), target entity required, condition/SQL expression (1-5000), action required
    - Display inline errors and prevent save when invalid
    - _Requirements: 5.2, 5.4_

  - [x] 2.4 Add validation to the Metrics page (`frontend/app/(authenticated)/models/semantic/metrics/page.tsx`)
    - Import `validateMetric` and call it before `addMetric`
    - Enforce metric name uniqueness within the model
    - Validate name (1-100 chars), entity required, expression (1-5000 chars)
    - Display error when name is duplicate or fields are invalid
    - _Requirements: 6.2, 6.8_

  - [x] 2.5 Add validation to the Security page (`frontend/app/(authenticated)/models/semantic/security/page.tsx`)
    - Import `validateRlsRule` and call it before `addRls`
    - Enforce RLS rule name uniqueness within the model
    - Validate name (1-100 chars), entity required, condition (1-500 chars), roles required
    - Display error when name is duplicate or fields are invalid
    - _Requirements: 7.2, 7.3_

  - [x] 2.6 Add validation summary to the Validation page (`frontend/app/(authenticated)/models/semantic/validation/page.tsx`)
    - Import `getValidationSummary` and display counts for each step
    - List pending steps (those with zero items) with navigation links back to the affected step
    - Wire version label validation into the deploy panel (disable confirm when empty/whitespace)
    - _Requirements: 8.1, 8.2, 8.4, 8.8_

- [x] 3. Frontend–Backend integration: wizard lifecycle persistence
  - [x] 3.1 Wire Step 1 (Tables) page to call `saveCurrentStep(1)` on "Next", triggering lazy model creation via `ensureWizardModel` (POST /semantic-models with name, entity_count, status "draft") and then PUT /semantic-models/{id}/tables with serialized table data
    - In the tables page component, invoke `saveCurrentStep(1)` through the stepper's `goToStep` handler (already wired) — verify the store's `ensureWizardModel` creates the backend record on first save
    - Confirm the temporary `sm-{timestamp}` ID is replaced with the real UUID returned by POST
    - Confirm all local data (modelTables keyed by temp ID) is migrated to the real UUID key
    - After model creation, verify PUT /semantic-models/{id}/tables is called with the serialized payload from task 1.1
    - Display `wizardStepSaveError` as a toast or inline banner if POST or PUT fails; keep user on Step 1
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 10.1, 10.8_

  - [x] 3.2 Wire Step 2 (Mapping) page to call `saveCurrentStep(2)` on "Next", persisting mappings and column masking to the backend
    - Verify PUT /semantic-models/{id}/mappings is called with serialized mappings payload
    - Verify PUT /semantic-models/{id}/security is called with combined `{ rls_rules, column_masking }` preserving any existing RLS rules fetched from GET /semantic-models/{id}
    - Show saving indicator (`wizardStepSaving`) and disable "Next" button during save
    - On failure, set `wizardStepSaveError`, remain on Step 2, preserve all local mapping data
    - _Requirements: 3.8, 3.9, 10.2, 10.9, 10.10_

  - [x] 3.3 Wire Step 3 (Relations) page to call `saveCurrentStep(3)` on "Next", persisting relations to the backend
    - Verify PUT /semantic-models/{id}/relations is called with serialized relations (including derived `join_condition` from PK/FK)
    - Show saving indicator and disable navigation during save
    - On failure, display error and remain on Step 3
    - _Requirements: 4.7, 10.3, 10.9, 10.10_

  - [x] 3.4 Wire Step 4 (Rules) page to call `saveCurrentStep(4)` on "Next", persisting validation rules to the backend
    - Verify PUT /semantic-models/{id}/rules is called with serialized rules (name, expression, severity, description)
    - Show saving indicator and disable navigation during save
    - On failure, display error and remain on Step 4
    - _Requirements: 5.7, 10.4, 10.9, 10.10_

  - [x] 3.5 Wire Step 5 (Metrics) page to call `saveCurrentStep(5)` on "Next", persisting metrics to the backend
    - Verify PUT /semantic-models/{id}/metrics is called with serialized metrics (name, expression, entity, description formatted as "{aggregation} · {dataType}")
    - Show saving indicator and disable navigation during save
    - On failure, display error and remain on Step 5
    - _Requirements: 6.7, 10.5, 10.9, 10.10_

  - [x] 3.6 Wire Step 6 (Security) page to call `saveCurrentStep(6)` on "Next", persisting RLS rules and column masking to the backend
    - Verify PUT /semantic-models/{id}/security is called with combined `{ rls_rules: [...], column_masking: [...] }` payload
    - Show saving indicator and disable navigation during save
    - On failure, display error and remain on Step 6
    - _Requirements: 7.5, 7.8, 10.6, 10.9, 10.10_

  - [x] 3.7 Wire Step 7 (Validation) deploy action to save all steps sequentially and transition model status from "draft" to "active"
    - On "Deploy" confirm (with valid version label), call `deployWizard()` which saves steps 1–6 sequentially via `saveCurrentStep` then calls PUT /semantic-models/{id} with `{ status: "active", version: "{label}" }`
    - If any step save fails during the sequence, stop immediately, display which step failed, remain on Step 7 without changing status
    - On success, reset wizard state and navigate to `/models/semantic` listing page
    - In edit mode, label the action "Save" and update the model without changing status to "active" (just bump version)
    - _Requirements: 8.3, 8.4, 8.5, 8.6, 8.7, 10.7_

  - [x] 3.8 Ensure `last_activity_at` is updated on every step save
    - After each successful sub-resource PUT, verify the store calls PUT /semantic-models/{id} with `{ last_activity_at: <ISO-8601 timestamp> }`
    - This is already implemented in `saveCurrentStep` — verify it works end-to-end by checking the backend receives the timestamp update
    - _Requirements: 10.7_

- [x] 4. Checkpoint - Ensure frontend-backend integration works end-to-end
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. Property-based tests for store mutations and serialization
  - [ ]* 5.1 Write property test for table toggle idempotence
    - **Property 2: Table toggle idempotence**
    - Test that toggling a table ID twice returns the `wizardTableIds` set to its original state
    - Use fast-check arbitrary for table IDs and initial sets
    - **Validates: Requirements 2.6**

  - [ ]* 5.2 Write property test for table filtering with allowed objects
    - **Property 3: Table filtering preserves only allowed tables**
    - Test that filtering schema tables by an allowed-set produces exactly the intersection
    - **Validates: Requirements 2.8**

  - [ ]* 5.3 Write property test for mapping validation constraints
    - **Property 4: Mapping validation enforces field constraints**
    - Generate arbitrary MappedEntity inputs and verify validation accepts iff all constraints are met
    - **Validates: Requirements 3.3, 3.4**

  - [ ]* 5.4 Write property test for add-item increases collection length by one
    - **Property 5: Adding an item to a per-model collection increases length by one**
    - Test across all collection types (mappings, relations, rules, metrics, RLS, masking)
    - **Validates: Requirements 3.5, 4.3, 5.5, 6.4**

  - [ ]* 5.5 Write property test for update-item modifies only specified fields
    - **Property 6: Updating an item modifies only specified fields**
    - Generate arbitrary partial updates and verify untouched fields remain identical
    - **Validates: Requirements 3.6, 4.5, 6.5**

  - [ ]* 5.6 Write property test for remove-item deletes only the targeted item
    - **Property 7: Removing an item deletes only the targeted item**
    - Verify collection length decreases by one, removed ID is gone, other items unchanged
    - **Validates: Requirements 3.7, 4.6, 5.6, 6.6, 7.7**

  - [ ]* 5.7 Write property test for duplicate relationship prevention
    - **Property 9: Duplicate relationship prevention**
    - Test that `validateRelation` rejects when (source, target, PK, FK) matches an existing relation
    - **Validates: Requirements 4.8**

  - [ ]* 5.8 Write property test for metric name uniqueness enforcement
    - **Property 10: Metric name uniqueness enforcement**
    - Test that `validateMetric` rejects when name matches an existing metric name
    - **Validates: Requirements 6.2, 6.8**

  - [ ]* 5.9 Write property test for column masking single-pattern invariant
    - **Property 11: Column masking single-pattern invariant**
    - Test that applying multiple masking operations on the same (column, entity) results in at most one entry
    - **Validates: Requirements 7.4**

  - [ ]* 5.10 Write property test for step serialization correctness
    - **Property 12: Step serialization produces correct backend format**
    - Generate arbitrary valid step data and verify serializer output matches expected shapes
    - **Validates: Requirements 4.7, 5.7, 6.7, 7.5, 7.8, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6**

  - [ ]* 5.11 Write property test for validation summary correctness
    - **Property 13: Validation summary correctness**
    - Generate arbitrary model state and verify summary counts match collection lengths, pending steps are exactly those with zero items
    - **Validates: Requirements 8.1, 8.2**

  - [ ]* 5.12 Write property test for empty/whitespace version label rejection
    - **Property 14: Empty or whitespace version label is rejected**
    - Generate arbitrary whitespace-only strings and verify `validateVersionLabel` returns false
    - **Validates: Requirements 8.4**

  - [ ]* 5.13 Write property test for temporary ID pattern
    - **Property 15: Temporary ID follows prescribed pattern**
    - Verify `startWizard` produces an ID matching `sm-` followed by digits
    - **Validates: Requirements 9.1**

  - [ ]* 5.14 Write property test for data migration preserves all data
    - **Property 16: Data migration preserves all accumulated data**
    - Populate all 7 record maps under a temp ID, simulate migration, verify all data is under the new UUID and nothing remains under the temp ID
    - **Validates: Requirements 9.3**

  - [ ]* 5.15 Write property test for navigation save direction
    - **Property 1: Navigation save direction**
    - For any (current, target) step pair, verify save is triggered iff target > current
    - **Validates: Requirements 1.4**

  - [ ]* 5.16 Write property test for Step 2 save preserves existing RLS rules
    - **Property 8: Step 2 save preserves existing RLS rules**
    - Verify that saving Step 2 security payload includes both new masking and original RLS rules unchanged
    - **Validates: Requirements 3.8**

- [ ] 6. Checkpoint - Ensure all property tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 7. Integration tests for wizard flow
  - [ ]* 7.1 Write integration test for full wizard flow (start → fill steps → save → deploy)
    - Mock API client, start wizard, add data to each step, save each step, verify API calls with correct payloads
    - Verify deploy calls all 6 step saves in sequence then updates status to "active"
    - _Requirements: 1.1, 1.5, 8.5, 10.7_

  - [ ]* 7.2 Write integration test for lazy persistence (temp ID → POST → UUID migration → PUT)
    - Start wizard, verify temp ID pattern, trigger first save, verify POST is called, verify all data migrated to real UUID, verify subsequent saves use real UUID
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [ ]* 7.3 Write integration test for error recovery during save
    - Mock API to fail on a specific step save, verify error state is set, data is preserved, retry succeeds
    - _Requirements: 1.6, 9.5, 10.9_

- [ ] 8. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The existing route pages (tables, mapping, relations, rules, metrics, security, validation) are fully implemented with UI — tasks focus on adding validation logic and tests
- The existing store (`semantic-model-store.ts`) has all CRUD and wizard lifecycle methods — tasks extract serialization for testability and add validation enforcement
- fast-check is already installed; vitest is configured with jsdom environment

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "2.1", "2.2", "2.3", "2.4", "2.5", "2.6"] },
    { "id": 2, "tasks": ["3.1", "3.2", "3.3", "3.4", "3.5", "3.6", "3.7", "3.8"] },
    { "id": 3, "tasks": ["5.1", "5.2", "5.3", "5.4", "5.5", "5.6", "5.7", "5.8", "5.9", "5.10", "5.11", "5.12", "5.13", "5.14", "5.15", "5.16"] },
    { "id": 4, "tasks": ["7.1", "7.2", "7.3"] }
  ]
}
```
