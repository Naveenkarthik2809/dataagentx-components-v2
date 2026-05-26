# Implementation Plan: Run Transformation Pipeline Variables

## Overview

Implement pipeline-level variables for Run Transformation pipelines. Variables are stored in the pipeline project's `settings.parameters` JSONB path, managed via a frontend Variable Panel, and resolved by the Template Engine during code generation. The backend gets a specialized service with settings merge logic; the frontend gets a new resolution pass in the template interpolation pipeline.

## Tasks

- [x] 1. Backend: Create PipelineProjectService with settings merge and validation
  - [x] 1.1 Create `backend/app/services/pipeline_projects.py` with `PipelineProjectService`
    - Implement `validate_parameters()` function that checks variable names match `[a-zA-Z0-9_]+` and count ≤ 100
    - Implement `PipelineProjectService` extending `GenericCRUDService` with overridden `update()` method
    - The `update()` method must deep-merge `settings` JSONB (preserving existing keys) and validate parameters
    - Return 422 HTTPException with descriptive message for invalid variable names or exceeding max count
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 2.1, 2.3, 2.4_

  - [ ]* 1.2 Write property tests for `validate_parameters` and settings merge
    - **Property 2: Variable Name Validation Rejects Invalid Characters**
    - **Validates: Requirements 1.4, 2.4, 3.7**
    - **Property 3: Settings Merge Preserves Existing Keys**
    - **Validates: Requirements 2.3**

- [x] 2. Backend: Update router to use PipelineProjectService
  - [x] 2.1 Update `backend/app/routers/pipeline_projects.py` to import and use `PipelineProjectService`
    - Replace `GenericCRUDService(PipelineProject)` instantiation with `PipelineProjectService()`
    - No other router changes needed — the service override handles merge logic transparently
    - _Requirements: 2.1, 2.2, 2.3_

  - [ ]* 2.2 Write property test for variable storage round-trip via API
    - **Property 1: Variable Storage Round-Trip**
    - **Validates: Requirements 1.1, 1.3, 2.1, 2.2**

- [x] 3. Checkpoint - Backend validation
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Frontend: Create Variable Panel component
  - [x] 4.1 Create `frontend/components/pipelines/variable-panel.tsx`
    - Implement `VariablePanel` component with props `{ projectId: string }`
    - Render editable rows with name/value fields for each pipeline variable
    - Implement "Add Variable" button to append empty rows
    - Implement remove (×) button per row to delete variables
    - Implement inline validation: reject empty names and names with characters outside `[a-zA-Z0-9_]`
    - On save: convert rows to `Record<string, string>`, call `usePipelineProjectsStore.updateProject()` with `{ settings: { parameters: {...} } }`
    - On mount: fetch current project and populate existing variables from `settings.parameters`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

  - [ ]* 4.2 Write unit tests for Variable Panel validation logic
    - Test `validateVariableName` rejects empty strings and invalid characters
    - Test `validateVariableName` accepts valid alphanumeric+underscore names
    - _Requirements: 3.7_

- [x] 5. Frontend: Extend Template Engine with `interpolateWithFallthrough` and pipeline variables parameter
  - [x] 5.1 Add `interpolateWithFallthrough` function to `frontend/lib/pipeline-workspace/code-templates/template-engine.ts`
    - Implement regex-based replacement: `template.replace(/\{\{(\w+)\}\}/g, ...)` that leaves unmatched tokens as-is
    - Export the function for testing
    - _Requirements: 4.2_

  - [x] 5.2 Update `generateFromTemplates` signature to accept optional `pipelineVariables?: Record<string, string>`
    - After the first pass (node-config interpolation), apply a second pass using `interpolateWithFallthrough` with pipeline variables
    - This ensures node-config placeholders take precedence over pipeline variables on name collisions
    - Apply across all 5 languages (SQL, Python, YAML, JSON, SnowSQL)
    - _Requirements: 4.1, 4.3, 4.4_

  - [ ]* 5.3 Write property tests for template resolution
    - **Property 4: Template Resolution Replaces Matched Tokens**
    - **Validates: Requirements 4.1, 4.4**
    - **Property 5: Unmatched Tokens Remain as Literals**
    - **Validates: Requirements 4.2, 5.4**
    - **Property 6: Node-Config Placeholders Take Precedence**
    - **Validates: Requirements 4.3**

- [x] 6. Frontend: Update Workspace Store expansion to pass pipeline variables
  - [x] 6.1 Modify `expandRunTransformationNodes` in `frontend/lib/pipeline-workspace/workspace-store.ts`
    - Retrieve `settings.parameters` from the parent pipeline project via `usePipelineProjectsStore.getState()`
    - Return pipeline variables alongside expanded nodes and connections
    - Pass pipeline variables to `generateFromTemplates` during code generation for expanded nodes
    - If no parameters defined, use empty object (unmatched tokens remain as literals)
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

  - [ ]* 6.2 Write unit tests for workspace store expansion with variables
    - Test that pipeline variables are retrieved from project store
    - Test that empty parameters object is used when project has no parameters
    - _Requirements: 5.1, 5.4_

- [x] 7. Frontend: Add transformation pipeline validation
  - [x] 7.1 Add validation logic in workspace store expansion to reject non-transform nodes
    - When expanding a Run Transformation node, verify all nodes in the referenced pipeline are of type `transform`, `transform-pipeline`, or `start`
    - If source or destination nodes are found, throw a validation error and prevent execution
    - _Requirements: 6.1, 6.2_

  - [ ]* 7.2 Write property test for transformation pipeline validation
    - **Property 7: Transformation Pipeline Validation Rejects Non-Transform Nodes**
    - **Validates: Requirements 6.1, 6.2**

- [x] 8. Final checkpoint - Full integration
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- Backend uses Python (FastAPI + SQLAlchemy), frontend uses TypeScript (Next.js + React + Zustand)

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "4.1", "5.1"] },
    { "id": 1, "tasks": ["1.2", "2.1", "4.2", "5.2"] },
    { "id": 2, "tasks": ["2.2", "5.3", "6.1"] },
    { "id": 3, "tasks": ["6.2", "7.1"] },
    { "id": 4, "tasks": ["7.2"] }
  ]
}
```
