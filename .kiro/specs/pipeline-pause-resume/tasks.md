# Implementation Plan: Pipeline Pause & Resume

## Overview

This plan implements pause and resume functionality for the pipeline execution system. Changes are ordered by dependency: database migration first, then Temporal workflow signals, then API endpoints, then frontend store, and finally UI components.

## Tasks

- [x] 1. Database migration and model update for "paused" status
  - [x] 1.1 Create Alembic migration to update check constraints
    - Drop existing `ck_transfer_runs_status` constraint and recreate with "paused" included
    - Drop existing `ck_transfer_runs_phase` constraint and recreate with "paused" included
    - Include downgrade path to remove "paused" from constraints
    - _Requirements: 5.1_

  - [x] 1.2 Update TransferRun model check constraint in code
    - Update the status CheckConstraint in `backend/app/models/data.py` to include "paused"
    - Update the phase CheckConstraint to include "paused"
    - _Requirements: 5.1_

- [x] 2. Temporal workflow pause/resume signal handlers
  - [x] 2.1 Add `_paused` flag and signal handlers to PipelineExtractionWorkflow
    - Add `self._paused = False` in `__init__`
    - Add `pause_extraction` signal handler that sets `self._paused = True` and logs "Paused"
    - Add `resume_extraction` signal handler that sets `self._paused = False` and logs "Resumed"
    - Modify `cancel_extraction` to clear `self._paused` so cancellation proceeds when paused
    - _Requirements: 1.1, 1.4, 2.1_

  - [x] 2.2 Add pause check between activities in execution loop
    - Insert `await workflow.wait_condition(lambda: not self._paused or self._cancelled)` before dispatching each activity step
    - Ensure queries (`get_logs`, `get_progress`) remain responsive while paused
    - Place the check in the sequential execution loop and `_run_node` coroutine
    - _Requirements: 1.2, 1.3, 2.2_

- [x] 3. Temporal pipeline service methods for pause/resume
  - [x] 3.1 Add `pause_workflow` and `resume_workflow` methods to TemporalPipelineService
    - Implement `pause_workflow(workflow_id)` — get workflow handle, send `pause_extraction` signal
    - Implement `resume_workflow(workflow_id)` — get workflow handle, send `resume_extraction` signal
    - Follow the existing `cancel_workflow` pattern for error handling and return format
    - _Requirements: 3.2, 4.2_

- [x] 4. API endpoints for pause and resume
  - [x] 4.1 Add `pause_pipeline_run` endpoint to pipelines router
    - POST `/{id}/runs/{run_id}/pause`
    - Validate TransferRun exists (404 if not) and status is "running" (422 if not)
    - Send `pause_extraction` signal via TemporalPipelineService
    - Update TransferRun status to "paused" and record `paused_at` in metrics
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

  - [x] 4.2 Add `resume_pipeline_run` endpoint to pipelines router
    - POST `/{id}/runs/{run_id}/resume`
    - Validate TransferRun exists (404 if not) and status is "paused" (422 if not)
    - Send `resume_extraction` signal via TemporalPipelineService
    - Update TransferRun status to "running" and record `resumed_at` in metrics
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [ ]* 4.3 Write unit tests for pause/resume API endpoints
    - Test 404 when TransferRun does not exist
    - Test 422 when status is not "running" (for pause) or "paused" (for resume)
    - Test successful pause transitions status to "paused" with `paused_at` timestamp
    - Test successful resume transitions status to "running" with `resumed_at` timestamp
    - **Property 4: Invalid state transition rejection**
    - **Validates: Requirements 3.5, 3.6, 4.4, 4.5**

- [x] 5. Checkpoint - Ensure backend tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Frontend execution store pause/resume actions
  - [x] 6.1 Add `pauseRun` and `resumeRun` actions to usePipelineExecutionStore
    - Add `pauseRun(id, runId)` action that POSTs to `/pipelines/{id}/runs/{runId}/pause`
    - On success, update `currentExecution.phase` to "paused"
    - Add `resumeRun(id, runId)` action that POSTs to `/pipelines/{id}/runs/{runId}/resume`
    - On success, update `currentExecution.phase` to "running"
    - On failure, set `error` state without changing phase
    - Do NOT abort the SSE log stream on pause
    - _Requirements: 6.1, 6.2, 6.3, 6.6_

  - [x] 6.2 Update PipelineExecution type to include "paused" phase
    - Add "paused" to the `phase` union type in `frontend/lib/pipeline-workspace/types.ts`
    - _Requirements: 6.1, 6.2_

  - [ ]* 6.3 Write unit tests for execution store pause/resume actions
    - Test pauseRun sets phase to "paused" on success
    - Test resumeRun sets phase to "running" on success
    - Test API failure preserves current phase and sets error
    - **Property 5: Store phase round trip**
    - **Property 6: API failure preserves phase**
    - **Validates: Requirements 6.1, 6.2, 6.6**

- [x] 7. Pipeline runner toolbar toggle button
  - [x] 7.1 Add pause/resume toggle button to PipelineRunner toolbar
    - Destructure `pauseRun` and `resumeRun` from the execution store
    - Add a toggle button before the existing Stop button
    - Show "pause" icon when phase is "running", "play_arrow" icon when phase is "paused"
    - Disable button when phase is "completed" or "failed"
    - Wire click handler to call `pauseRun` or `resumeRun` with current pipeline ID and run ID
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

  - [x] 7.2 Update pipeline runner header for paused status display
    - Add "Paused" as status label when phase is "paused"
    - Use amber/warning-colored status dot (`bg-amber-500`) instead of pulsing primary dot
    - Display "pause_circle" icon in the header status area when paused
    - _Requirements: 8.1, 8.2, 8.4_

  - [x] 7.3 Update elapsed timer to freeze on pause and restart on resume
    - Add "paused" to the phase conditions that stop the interval timer
    - When phase transitions back to "running", the existing `useEffect` will restart the timer
    - Elapsed counter freezes at current value while paused
    - _Requirements: 6.4, 6.5, 8.3_

  - [ ]* 7.4 Write unit tests for pipeline runner pause/resume UI
    - Test toggle button renders pause icon when running
    - Test toggle button renders play_arrow icon when paused
    - Test button is disabled when completed or failed
    - Test header shows "Paused" label and amber dot when paused
    - **Validates: Requirements 7.1, 7.2, 7.5, 8.1, 8.2**

- [x] 8. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- The SSE log stream intentionally stays open during pause to receive any buffered messages
- The elapsed timer uses wall-clock time from `startedAt` — paused duration is included but the display freezes while paused

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "3.1"] },
    { "id": 3, "tasks": ["4.1", "4.2"] },
    { "id": 4, "tasks": ["4.3"] },
    { "id": 5, "tasks": ["6.1", "6.2"] },
    { "id": 6, "tasks": ["6.3", "7.1"] },
    { "id": 7, "tasks": ["7.2", "7.3"] },
    { "id": 8, "tasks": ["7.4"] }
  ]
}
```
