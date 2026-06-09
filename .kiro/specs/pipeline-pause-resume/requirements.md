# Requirements Document

## Introduction

This feature adds pause and resume functionality to the DataAgentX pipeline runner. Users can pause a running pipeline execution, which halts processing between activities, and resume it when ready. The pipeline stays paused indefinitely until the user explicitly resumes or cancels. "Paused" is a first-class execution status persisted in the database and visible in execution history. The UI exposes a single toggle button that switches between Pause (when running) and Resume (when paused).

## Glossary

- **Pipeline_Runner**: The frontend component and execution infrastructure that orchestrates pipeline execution, displays real-time logs, and provides toolbar controls for managing runs.
- **Temporal_Workflow**: The durable backend workflow (PipelineExtractionWorkflow) that executes pipeline nodes as sequential or parallel activities and supports signal-based control flow.
- **TransferRun**: The database model representing a single pipeline execution record, including its status, metrics, timestamps, and workflow reference.
- **Execution_Store**: The Zustand-based frontend state store (usePipelineExecutionStore) that manages execution state, SSE log streaming, and exposes actions to the UI.
- **Pause_Signal**: A Temporal workflow signal (pause_extraction) that instructs the running workflow to halt execution between activities.
- **Resume_Signal**: A Temporal workflow signal (resume_extraction) that instructs a paused workflow to continue execution from where it stopped.
- **Pipeline_API**: The FastAPI router (pipelines.py) that exposes REST endpoints for pipeline execution control actions.

## Requirements

### Requirement 1: Backend Pause Signal Handling

**User Story:** As a pipeline operator, I want to pause a running pipeline so that I can hold execution between activities without losing progress.

#### Acceptance Criteria

1. WHEN a pause_extraction signal is received, THE Temporal_Workflow SHALL set an internal paused flag to true and log a "Paused" message.
2. WHILE the paused flag is true, THE Temporal_Workflow SHALL await a resume condition before dispatching the next activity.
3. WHILE the paused flag is true, THE Temporal_Workflow SHALL continue to respond to workflow queries (get_logs, get_progress) with the current accumulated state.
4. IF a cancel_extraction signal is received while the paused flag is true, THEN THE Temporal_Workflow SHALL clear the paused flag and proceed with cancellation logic.

### Requirement 2: Backend Resume Signal Handling

**User Story:** As a pipeline operator, I want to resume a paused pipeline so that execution continues from where it stopped.

#### Acceptance Criteria

1. WHEN a resume_extraction signal is received, THE Temporal_Workflow SHALL set the paused flag to false and log a "Resumed" message.
2. WHEN the paused flag transitions from true to false, THE Temporal_Workflow SHALL immediately proceed to execute the next pending activity.

### Requirement 3: Pause API Endpoint

**User Story:** As a frontend client, I want a REST endpoint to pause a running pipeline so that I can trigger the pause signal from the UI.

#### Acceptance Criteria

1. THE Pipeline_API SHALL expose a POST endpoint at /{id}/runs/{run_id}/pause.
2. WHEN the pause endpoint is called for a TransferRun with status "running", THE Pipeline_API SHALL send the pause_extraction signal to the associated Temporal workflow.
3. WHEN the pause endpoint is called successfully, THE Pipeline_API SHALL update the TransferRun status to "paused" in the database.
4. WHEN the pause endpoint is called successfully, THE Pipeline_API SHALL record the pause timestamp in the TransferRun metrics.
5. IF the pause endpoint is called for a TransferRun with a status other than "running", THEN THE Pipeline_API SHALL return HTTP 422 with a descriptive error message.
6. IF the pause endpoint is called for a TransferRun that does not exist, THEN THE Pipeline_API SHALL return HTTP 404.

### Requirement 4: Resume API Endpoint

**User Story:** As a frontend client, I want a REST endpoint to resume a paused pipeline so that I can trigger the resume signal from the UI.

#### Acceptance Criteria

1. THE Pipeline_API SHALL expose a POST endpoint at /{id}/runs/{run_id}/resume.
2. WHEN the resume endpoint is called for a TransferRun with status "paused", THE Pipeline_API SHALL send the resume_extraction signal to the associated Temporal workflow.
3. WHEN the resume endpoint is called successfully, THE Pipeline_API SHALL update the TransferRun status to "running" in the database.
4. IF the resume endpoint is called for a TransferRun with a status other than "paused", THEN THE Pipeline_API SHALL return HTTP 422 with a descriptive error message.
5. IF the resume endpoint is called for a TransferRun that does not exist, THEN THE Pipeline_API SHALL return HTTP 404.

### Requirement 5: Paused Status in Execution Model

**User Story:** As a pipeline operator, I want the paused state persisted in the execution history so that I can see when a pipeline was paused and for how long.

#### Acceptance Criteria

1. THE TransferRun SHALL support "paused" as a valid status value alongside "running", "completed", "failed", and "cancelled".
2. WHEN a TransferRun transitions to "paused" status, THE Pipeline_API SHALL store a paused_at timestamp in the TransferRun metrics.
3. WHEN a TransferRun transitions from "paused" back to "running", THE Pipeline_API SHALL store a resumed_at timestamp in the TransferRun metrics.
4. WHEN listing pipeline runs via the execution history endpoint, THE Pipeline_API SHALL include runs with status "paused" and support filtering by the "paused" status value.

### Requirement 6: Frontend Execution Store Pause and Resume Actions

**User Story:** As a frontend developer, I want the execution store to expose pause and resume actions so that UI components can trigger and reflect pause/resume state.

#### Acceptance Criteria

1. THE Execution_Store SHALL expose a pauseRun action that calls the pause API endpoint and updates currentExecution.phase to "paused" on success.
2. THE Execution_Store SHALL expose a resumeRun action that calls the resume API endpoint and updates currentExecution.phase to "running" on success.
3. WHILE the currentExecution phase is "paused", THE Execution_Store SHALL keep the SSE log stream connection open to receive any further messages.
4. WHEN the pauseRun action is called, THE Execution_Store SHALL stop the elapsed timer.
5. WHEN the resumeRun action is called, THE Execution_Store SHALL restart the elapsed timer from the accumulated elapsed value.
6. IF the pause or resume API call fails, THEN THE Execution_Store SHALL set the error state with the failure message without changing the current phase.

### Requirement 7: Pipeline Runner Toolbar Toggle Button

**User Story:** As a pipeline operator, I want a single toggle button that pauses a running pipeline or resumes a paused pipeline so that I can control execution without cluttering the toolbar.

#### Acceptance Criteria

1. WHILE the currentExecution phase is "running", THE Pipeline_Runner SHALL display a Pause button with a "pause" icon in the toolbar.
2. WHILE the currentExecution phase is "paused", THE Pipeline_Runner SHALL display a Resume button with a "play_arrow" icon in the toolbar.
3. WHEN the user clicks the Pause button, THE Pipeline_Runner SHALL invoke the Execution_Store pauseRun action with the current pipeline ID and run ID.
4. WHEN the user clicks the Resume button, THE Pipeline_Runner SHALL invoke the Execution_Store resumeRun action with the current pipeline ID and run ID.
5. WHILE the currentExecution phase is "completed" or "failed", THE Pipeline_Runner SHALL disable the toggle button.
6. THE Pipeline_Runner SHALL place the toggle button before the existing Stop button in the toolbar action group.

### Requirement 8: Pipeline Runner Paused Status Display

**User Story:** As a pipeline operator, I want to see that my pipeline is paused in the runner header so that I know the current execution state at a glance.

#### Acceptance Criteria

1. WHILE the currentExecution phase is "paused", THE Pipeline_Runner SHALL display "Paused" as the status label in the header.
2. WHILE the currentExecution phase is "paused", THE Pipeline_Runner SHALL display an amber/warning-colored status dot instead of the pulsing primary dot.
3. WHILE the currentExecution phase is "paused", THE Pipeline_Runner SHALL freeze the elapsed time counter at its current value.
4. WHILE the currentExecution phase is "paused", THE Pipeline_Runner SHALL display a "pause_circle" icon in the header status area.
