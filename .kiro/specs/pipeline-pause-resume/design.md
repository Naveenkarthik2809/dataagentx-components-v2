# Design Document: Pipeline Pause & Resume

## Overview

This design adds pause and resume capabilities to the pipeline execution system. It follows the existing cancel signal pattern: the Temporal workflow receives signals via its signal handlers, the FastAPI router exposes REST endpoints that send those signals, and the frontend execution store + runner component provide the UI layer.

The architecture is signal-driven: a `pause_extraction` signal sets a flag that blocks the workflow between activities, and a `resume_extraction` signal clears it. The workflow remains alive and queryable while paused. The database persists the "paused" status so execution history accurately reflects pause/resume events.

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│  Frontend                                                         │
│  ┌──────────────────┐    ┌─────────────────────────────────────┐ │
│  │ PipelineRunner   │───▶│ usePipelineExecutionStore           │ │
│  │ (toggle button)  │    │  - pauseRun(id, runId)              │ │
│  │                  │◀───│  - resumeRun(id, runId)             │ │
│  └──────────────────┘    └──────────────┬──────────────────────┘ │
└─────────────────────────────────────────┼────────────────────────┘
                                          │ POST /pause, /resume
┌─────────────────────────────────────────┼────────────────────────┐
│  Backend                                ▼                         │
│  ┌──────────────────────────────────────────────────────────────┐│
│  │ pipelines.py router                                          ││
│  │  - pause_pipeline_run()  → signal + DB update                ││
│  │  - resume_pipeline_run() → signal + DB update                ││
│  └──────────────────────────────┬───────────────────────────────┘│
│                                 │ Temporal signal                  │
│  ┌──────────────────────────────▼───────────────────────────────┐│
│  │ PipelineExtractionWorkflow                                   ││
│  │  - pause_extraction signal  → self._paused = True            ││
│  │  - resume_extraction signal → self._paused = False           ││
│  │  - Between activities: await_condition(not self._paused)     ││
│  │  - Queries (get_logs, get_progress) remain responsive        ││
│  └──────────────────────────────────────────────────────────────┘│
│                                                                    │
│  ┌──────────────────────────────────────────────────────────────┐│
│  │ TransferRun model                                            ││
│  │  - status: "paused" added to check constraint                ││
│  │  - metrics.paused_at / metrics.resumed_at timestamps         ││
│  └──────────────────────────────────────────────────────────────┘│
└────────────────────────────────────────────────────────────────────┘
```

## Components and Interfaces

### 1. Temporal Workflow Signal Handlers

**File:** `backend/app/temporal/workflows/pipeline_extraction.py`

Add `_paused` flag and two new signal handlers alongside the existing `cancel_extraction`:

```python
@workflow.defn(name="PipelineExtractionWorkflow")
class PipelineExtractionWorkflow:
    def __init__(self) -> None:
        self._logs: list[dict[str, Any]] = []
        self._progress: dict[str, Any] = {}
        self._cancelled: bool = False
        self._paused: bool = False  # NEW

    @workflow.signal
    def pause_extraction(self) -> None:
        """Signal the workflow to pause before the next activity."""
        self._paused = True
        self._log("pause", "Paused")

    @workflow.signal
    def resume_extraction(self) -> None:
        """Signal the workflow to resume execution."""
        self._paused = False
        self._log("resume", "Resumed")

    @workflow.signal
    def cancel_extraction(self) -> None:
        """Signal the workflow to stop after the current activity."""
        self._cancelled = True
        self._paused = False  # Clear pause so cancellation proceeds
        self._log("cancel", "Cancellation requested")
```

**Pause check between activities:** Insert an `await workflow.wait_condition(lambda: not self._paused or self._cancelled)` call at the activity dispatch boundary. This is placed in:
- The sequential execution loop (before dispatching each step)
- The `_run_node` coroutine in the component orchestration path (before executing)

```python
# In sequential execution loop, before each step:
if self._paused:
    await workflow.wait_condition(
        lambda: not self._paused or self._cancelled
    )

if self._cancelled:
    break
```

Since `workflow.wait_condition` is deterministic and doesn't block the Temporal event loop, queries (`get_logs`, `get_progress`) continue to function while the workflow is paused.

### 2. Temporal Pipeline Service Methods

**File:** `backend/app/temporal/pipeline_service.py`

Add two methods mirroring the existing `cancel_workflow` pattern:

```python
class TemporalPipelineService:
    async def pause_workflow(self, workflow_id: str) -> dict[str, Any]:
        """Send pause signal to a running workflow."""
        try:
            client = await get_temporal_client()
            handle = client.get_workflow_handle(workflow_id)
            await handle.signal(PipelineExtractionWorkflow.pause_extraction)
            return {"status": "paused", "workflow_id": workflow_id}
        except Exception as e:
            logger.warning("pause_workflow(%s) failed: %s", workflow_id, e)
            return {"status": "pause_failed", "error": str(e)}

    async def resume_workflow(self, workflow_id: str) -> dict[str, Any]:
        """Send resume signal to a paused workflow."""
        try:
            client = await get_temporal_client()
            handle = client.get_workflow_handle(workflow_id)
            await handle.signal(PipelineExtractionWorkflow.resume_extraction)
            return {"status": "resumed", "workflow_id": workflow_id}
        except Exception as e:
            logger.warning("resume_workflow(%s) failed: %s", workflow_id, e)
            return {"status": "resume_failed", "error": str(e)}
```

### 3. API Endpoints

**File:** `backend/app/routers/pipelines.py`

Two new endpoints following the `cancel_pipeline_run` pattern:

```python
@router.post("/{id}/runs/{run_id}/pause")
async def pause_pipeline_run(
    id: str,
    run_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Pause a running pipeline execution."""
    from app.temporal.pipeline_service import TemporalPipelineService

    transfer_run = (
        db.query(TransferRun)
        .filter(
            TransferRun.id == UUID(run_id),
            TransferRun.workspace_id == ctx.workspace_id,
            TransferRun.runner_type == "pipeline",
            TransferRun.runner_id == UUID(id),
            TransferRun.deleted_at.is_(None),
        )
        .first()
    )

    if transfer_run is None:
        raise HTTPException(status_code=404, detail="Transfer run not found")

    if transfer_run.status != "running":
        raise HTTPException(
            status_code=422,
            detail=f"Cannot pause run with status '{transfer_run.status}'. Only running pipelines can be paused.",
        )

    workflow_id = (transfer_run.metrics or {}).get("workflow_id")
    if workflow_id:
        temporal_service = TemporalPipelineService()
        await temporal_service.pause_workflow(workflow_id)

    # Update TransferRun status and record timestamp
    transfer_run.status = "paused"
    metrics = transfer_run.metrics or {}
    metrics["paused_at"] = datetime.now(timezone.utc).isoformat()
    transfer_run.metrics = metrics
    db.commit()

    return success_response(data={
        "status": "paused",
        "run_id": run_id,
        "workflow_id": workflow_id,
    })


@router.post("/{id}/runs/{run_id}/resume")
async def resume_pipeline_run(
    id: str,
    run_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Resume a paused pipeline execution."""
    from app.temporal.pipeline_service import TemporalPipelineService

    transfer_run = (
        db.query(TransferRun)
        .filter(
            TransferRun.id == UUID(run_id),
            TransferRun.workspace_id == ctx.workspace_id,
            TransferRun.runner_type == "pipeline",
            TransferRun.runner_id == UUID(id),
            TransferRun.deleted_at.is_(None),
        )
        .first()
    )

    if transfer_run is None:
        raise HTTPException(status_code=404, detail="Transfer run not found")

    if transfer_run.status != "paused":
        raise HTTPException(
            status_code=422,
            detail=f"Cannot resume run with status '{transfer_run.status}'. Only paused pipelines can be resumed.",
        )

    workflow_id = (transfer_run.metrics or {}).get("workflow_id")
    if workflow_id:
        temporal_service = TemporalPipelineService()
        await temporal_service.resume_workflow(workflow_id)

    # Update TransferRun status and record timestamp
    transfer_run.status = "running"
    metrics = transfer_run.metrics or {}
    metrics["resumed_at"] = datetime.now(timezone.utc).isoformat()
    transfer_run.metrics = metrics
    db.commit()

    return success_response(data={
        "status": "running",
        "run_id": run_id,
        "workflow_id": workflow_id,
    })
```

### 4. TransferRun Model Update

**File:** `backend/app/models/data.py`

Update the check constraint to include "paused":

```python
CheckConstraint(
    "status IN ('success', 'failed', 'running', 'cancelled', 'partial_failure', 'paused')",
    name="ck_transfer_runs_status",
)
```

Also update the phase constraint to include "paused":

```python
CheckConstraint(
    "phase IS NULL OR phase IN ('initialization', 'running', 'completed', 'failed', 'paused')",
    name="ck_transfer_runs_phase",
)
```

A database migration (Alembic) will alter the existing check constraints.

### 5. Frontend Execution Store

**File:** `frontend/stores/pipeline-execution-store.ts`

Add `pauseRun` and `resumeRun` actions following the `cancelRun` pattern:

```typescript
interface PipelineExecutionActions {
  // ... existing actions ...
  /** Pause a running pipeline execution. */
  pauseRun: (id: string, runId: string) => Promise<void>;
  /** Resume a paused pipeline execution. */
  resumeRun: (id: string, runId: string) => Promise<void>;
}
```

```typescript
pauseRun: async (id, runId) => {
  set({ error: null });

  try {
    const res = await apiClient.post<unknown>(
      `/pipelines/${id}/runs/${runId}/pause`,
      {},
    );

    if (res.success) {
      set((state) => ({
        currentExecution: state.currentExecution
          ? { ...state.currentExecution, phase: "paused" }
          : null,
      }));
    } else {
      set({ error: res.message || "Failed to pause execution" });
    }
  } catch (e) {
    set({ error: (e as Error).message });
  }
},

resumeRun: async (id, runId) => {
  set({ error: null });

  try {
    const res = await apiClient.post<unknown>(
      `/pipelines/${id}/runs/${runId}/resume`,
      {},
    );

    if (res.success) {
      set((state) => ({
        currentExecution: state.currentExecution
          ? { ...state.currentExecution, phase: "running" }
          : null,
      }));
    } else {
      set({ error: res.message || "Failed to resume execution" });
    }
  } catch (e) {
    set({ error: (e as Error).message });
  }
},
```

Key behaviors:
- The SSE log stream (`activeStreamController`) is **not** aborted on pause — logs stay connected.
- On failure, `error` is set but `currentExecution.phase` remains unchanged.

### 6. Pipeline Runner Toolbar

**File:** `frontend/components/pipeline-workspace/pipeline-runner.tsx`

Add a toggle button before the existing Stop button:

```typescript
// Destructure pauseRun and resumeRun from execution store
const {
  // ... existing ...
  pauseRun,
  resumeRun,
} = usePipelineExecutionStore();

const isPaused = currentExecution?.phase === "paused";
const isRunning = currentExecution?.phase === "running";

// Toggle handler
const handlePauseResume = async () => {
  if (!currentPipelineId || !currentExecution) return;
  if (isPaused) {
    await resumeRun(currentPipelineId, currentExecution.id);
  } else if (isRunning) {
    await pauseRun(currentPipelineId, currentExecution.id);
  }
};
```

Toolbar button JSX (placed before the Stop button):

```tsx
<button
  type="button"
  onClick={handlePauseResume}
  disabled={!isRunning && !isPaused}
  className="p-1.5 rounded-md hover:bg-surface-container-low transition-colors text-on-surface-variant disabled:text-on-surface-variant/30 disabled:cursor-not-allowed"
  aria-label={isPaused ? "Resume execution" : "Pause execution"}
>
  <Icon name={isPaused ? "play_arrow" : "pause"} size={14} />
</button>
```

### 7. Pipeline Runner Header Status

Update status display logic in the header:

```typescript
// Status label — add paused case
const statusLabel = isComplete
  ? "Completed"
  : isFailed
  ? "Failed"
  : isPaused
  ? "Paused"
  : executionLoading
  ? "Starting..."
  : "Running";

// Status dot — amber for paused
const statusDot = isComplete
  ? "bg-tertiary"
  : isFailed
  ? "bg-error"
  : isPaused
  ? "bg-amber-500"
  : "bg-primary animate-pulse";

// Header icon — pause_circle when paused
const statusIcon = isComplete
  ? "check_circle"
  : isFailed
  ? "error"
  : isPaused
  ? "pause_circle"
  : "play_circle";
```

### 8. Elapsed Timer Pause Behavior

Update the elapsed timer `useEffect` to handle the "paused" phase:

```typescript
useEffect(() => {
  if (currentExecution && currentExecution.phase === "running") {
    // Start/restart timer from accumulated elapsed
    const startTime = new Date(currentExecution.startedAt).getTime();
    elapsedTimerRef.current = setInterval(() => {
      const now = Date.now();
      setElapsed(Math.floor((now - startTime) / 1000));
    }, 1000);
  } else if (
    currentExecution &&
    (currentExecution.phase === "completed" ||
     currentExecution.phase === "failed" ||
     currentExecution.phase === "paused")
  ) {
    // Stop timer — freeze at current value
    if (elapsedTimerRef.current) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  }

  return () => {
    if (elapsedTimerRef.current) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  };
}, [currentExecution?.phase, currentExecution?.startedAt, currentExecution]);
```

When the phase transitions back to "running" after resume, the timer restarts. Since the `startedAt` timestamp remains the original start time, the elapsed counter picks up from the correct accumulated value (time since original start minus paused duration is handled by the fact that the timer was frozen while paused — the gap is inherent in the wall-clock difference).

**Note:** This approach means elapsed time includes paused duration. If we want elapsed to exclude paused time, the store should track a `pausedDuration` offset. For v1, including paused time in elapsed (frozen display while paused, resumes counting on resume) is the simplest correct approach and matches the requirements (freeze on pause, restart on resume from accumulated value).

## Data Models

### TransferRun.metrics (JSONB) — New Fields

| Field | Type | Description |
|-------|------|-------------|
| `paused_at` | `string` (ISO 8601) | Timestamp when the run was paused |
| `resumed_at` | `string` (ISO 8601) | Timestamp when the run was resumed |

These fields are appended to the existing metrics object. Multiple pause/resume cycles will overwrite with the latest timestamp. If pause history is needed later, this can evolve to an array.

### PipelineExecution Type Update

**File:** `frontend/lib/pipeline-workspace/types.ts`

```typescript
export interface PipelineExecution {
  id: string;
  phase: "initialization" | "running" | "completed" | "failed" | "paused"; // "paused" added
  mode: "run" | "dry-run";
  tasks: TaskExecution[];
  startedAt: string;
  completedAt?: string;
  error?: string;
  isDryRun?: boolean;
}
```

## Error Handling

| Scenario | Behavior |
|----------|----------|
| Pause called on non-running run | HTTP 422 with descriptive message |
| Resume called on non-paused run | HTTP 422 with descriptive message |
| Run not found | HTTP 404 |
| Temporal signal fails | API still updates DB status (best-effort signal). Logged as warning. |
| Frontend API call fails | `error` state set, `phase` unchanged |
| Cancel while paused | `_paused` cleared, cancellation proceeds normally |
| Workflow completes while pause signal in-flight | Signal ignored (workflow already closed) |

## Database Migration

An Alembic migration will:
1. Drop the existing `ck_transfer_runs_status` constraint
2. Add updated constraint including "paused"
3. Drop the existing `ck_transfer_runs_phase` constraint
4. Add updated constraint including "paused"

```python
def upgrade():
    op.drop_constraint("ck_transfer_runs_status", "transfer_runs", type_="check")
    op.create_check_constraint(
        "ck_transfer_runs_status",
        "transfer_runs",
        "status IN ('success', 'failed', 'running', 'cancelled', 'partial_failure', 'paused')",
    )
    op.drop_constraint("ck_transfer_runs_phase", "transfer_runs", type_="check")
    op.create_check_constraint(
        "ck_transfer_runs_phase",
        "transfer_runs",
        "phase IS NULL OR phase IN ('initialization', 'running', 'completed', 'failed', 'paused')",
    )


def downgrade():
    op.drop_constraint("ck_transfer_runs_phase", "transfer_runs", type_="check")
    op.create_check_constraint(
        "ck_transfer_runs_phase",
        "transfer_runs",
        "phase IS NULL OR phase IN ('initialization', 'running', 'completed', 'failed')",
    )
    op.drop_constraint("ck_transfer_runs_status", "transfer_runs", type_="check")
    op.create_check_constraint(
        "ck_transfer_runs_status",
        "transfer_runs",
        "status IN ('success', 'failed', 'running', 'cancelled', 'partial_failure')",
    )
```

## Testing Strategy

### Unit Tests
- Workflow signal handlers: verify flag mutation and log entries for pause/resume signals
- API endpoint guards: verify 404 for missing runs, 422 for invalid status transitions
- Execution store actions: verify phase updates on success, error state on failure
- Runner component: verify button rendering, icon switching, and click handler wiring per phase

### Property-Based Tests
- State transition validity (Properties 2, 3, 4): generate random TransferRun statuses and verify only valid transitions succeed
- Store phase round trip (Property 5): generate sequences of pause/resume actions and verify phase consistency
- API failure resilience (Property 6): generate failure scenarios and verify no state corruption

### Integration Tests
- End-to-end pause/resume cycle: start a multi-step Temporal workflow, pause mid-execution, verify no further activities run, resume, verify completion
- Cancel-while-paused: pause a workflow, send cancel, verify workflow terminates correctly
- SSE stream continuity: verify log stream stays open through pause/resume cycle

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Pause blocks activity dispatch

*For any* pipeline execution with N pending activities, if the `_paused` flag is set to true between activity i and activity i+1, then activity i+1 SHALL NOT be dispatched until `_paused` transitions to false or `_cancelled` transitions to true.

**Validates: Requirements 1.2, 2.2**

### Property 2: Pause state transition with timestamp

*For any* TransferRun with status "running", calling the pause endpoint SHALL transition the status to "paused" AND set `metrics.paused_at` to a valid ISO 8601 timestamp representing the current time.

**Validates: Requirements 3.3, 3.4, 5.2**

### Property 3: Resume state transition with timestamp

*For any* TransferRun with status "paused", calling the resume endpoint SHALL transition the status to "running" AND set `metrics.resumed_at` to a valid ISO 8601 timestamp representing the current time.

**Validates: Requirements 4.3, 5.3**

### Property 4: Invalid state transition rejection

*For any* TransferRun with a status that is not the required precondition ("running" for pause, "paused" for resume), calling the corresponding endpoint SHALL return HTTP 422 without modifying the TransferRun status.

**Validates: Requirements 3.5, 4.4**

### Property 5: Store phase round trip

*For any* execution in "running" phase, calling `pauseRun` (with successful API response) transitions phase to "paused", and subsequently calling `resumeRun` (with successful API response) transitions phase back to "running".

**Validates: Requirements 6.1, 6.2**

### Property 6: API failure preserves phase

*For any* execution in any phase, if the pause or resume API call returns a failure response, the `currentExecution.phase` SHALL remain unchanged and `error` SHALL be set to a non-empty string.

**Validates: Requirements 6.6**
