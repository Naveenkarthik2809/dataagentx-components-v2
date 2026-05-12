"""
Property-based tests for ConcurrencyController.

Tests concurrency control per-pipeline, workspace execution limit enforcement,
and zombie run detection using Hypothesis to generate various run states.

**Validates: Requirements 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.8**
"""

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from hypothesis import given, settings, HealthCheck
from hypothesis import strategies as st
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models.data import TransferRun
from app.services.pipelines.concurrency import ConcurrencyController


# Suppress function_scoped_fixture health check since we manually clean up
# between hypothesis examples to ensure test isolation.
PBT_SETTINGS = settings(
    max_examples=100,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)


# ─── Strategies ───────────────────────────────────────────────────────────────

# Strategy for stale threshold in ms (1 minute to 2 hours)
stale_threshold_strategy = st.integers(min_value=60_000, max_value=7_200_000)


# ─── Helpers ──────────────────────────────────────────────────────────────────


def create_transfer_run(
    db: Session,
    workspace_id: uuid.UUID,
    pipeline_id: uuid.UUID,
    status: str = "running",
    started_at: datetime | None = None,
) -> TransferRun:
    """Create a TransferRun record in the database."""
    if started_at is None:
        started_at = datetime.now(timezone.utc)

    run = TransferRun(
        id=uuid.uuid4(),
        workspace_id=workspace_id,
        runner_type="pipeline",
        runner_id=pipeline_id,
        status=status,
        mode="run",
        started_at=started_at,
        triggered_by="manual",
    )
    db.add(run)
    db.flush()
    return run


def cleanup_transfer_runs(db: Session, workspace_id: uuid.UUID):
    """Remove all transfer runs for the workspace."""
    db.query(TransferRun).filter(
        TransferRun.workspace_id == workspace_id,
    ).delete(synchronize_session="fetch")
    db.flush()


# ─── Property 14: Concurrency control per-pipeline ───────────────────────────


class TestConcurrencyControlPerPipeline:
    """
    **Validates: Requirements 16.1, 16.2, 16.3**

    Property 14: For any pipeline that has an existing TransferRun with
    status=running and started_at within the stale threshold, a new execution
    request without force=true SHALL be rejected with 409. The same request
    with force=true SHALL be allowed to proceed.
    """

    @given(
        stale_threshold_ms=stale_threshold_strategy,
    )
    @PBT_SETTINGS
    def test_active_run_without_force_raises_409(
        self, db_session, workspace_id, pipeline_id, stale_threshold_ms
    ):
        """A pipeline with an active run rejects new execution without force."""
        cleanup_transfer_runs(db_session, workspace_id)

        controller = ConcurrencyController(
            max_concurrent_per_workspace=10,
            stale_threshold_ms=stale_threshold_ms,
        )

        # Create a running transfer run within the stale threshold
        recent_start = datetime.now(timezone.utc) - timedelta(
            milliseconds=stale_threshold_ms // 2
        )
        create_transfer_run(
            db_session,
            workspace_id=workspace_id,
            pipeline_id=pipeline_id,
            status="running",
            started_at=recent_start,
        )

        # Without force, should raise 409
        with pytest.raises(Exception) as exc_info:
            controller.check_can_execute(
                db_session, pipeline_id, workspace_id, force=False
            )
        assert exc_info.value.status_code == 409

        cleanup_transfer_runs(db_session, workspace_id)

    @given(
        stale_threshold_ms=stale_threshold_strategy,
    )
    @PBT_SETTINGS
    def test_active_run_with_force_allows_execution(
        self, db_session, workspace_id, pipeline_id, stale_threshold_ms
    ):
        """A pipeline with an active run allows execution when force=True."""
        cleanup_transfer_runs(db_session, workspace_id)

        controller = ConcurrencyController(
            max_concurrent_per_workspace=10,
            stale_threshold_ms=stale_threshold_ms,
        )

        # Create a running transfer run within the stale threshold
        recent_start = datetime.now(timezone.utc) - timedelta(
            milliseconds=stale_threshold_ms // 2
        )
        create_transfer_run(
            db_session,
            workspace_id=workspace_id,
            pipeline_id=pipeline_id,
            status="running",
            started_at=recent_start,
        )

        # With force=True, should NOT raise
        controller.check_can_execute(
            db_session, pipeline_id, workspace_id, force=True
        )

        cleanup_transfer_runs(db_session, workspace_id)

    @given(
        stale_threshold_ms=stale_threshold_strategy,
    )
    @PBT_SETTINGS
    def test_no_active_run_allows_execution(
        self, db_session, workspace_id, pipeline_id, stale_threshold_ms
    ):
        """A pipeline with no active runs allows execution."""
        cleanup_transfer_runs(db_session, workspace_id)

        controller = ConcurrencyController(
            max_concurrent_per_workspace=10,
            stale_threshold_ms=stale_threshold_ms,
        )

        # No running runs — should succeed without raising
        controller.check_can_execute(
            db_session, pipeline_id, workspace_id, force=False
        )

        cleanup_transfer_runs(db_session, workspace_id)


# ─── Property 15: Workspace execution limit enforcement ──────────────────────


class TestWorkspaceExecutionLimit:
    """
    **Validates: Requirements 16.4, 16.5**

    Property 15: For any workspace where the number of TransferRun records with
    status=running equals or exceeds the configured maximum concurrent
    executions, a new execution request SHALL be rejected with 429 regardless
    of which pipeline is targeted.
    """

    @given(
        max_concurrent=st.integers(min_value=1, max_value=5),
    )
    @PBT_SETTINGS
    def test_workspace_at_limit_raises_429(
        self, db_session, workspace_id, pipeline_id, max_concurrent
    ):
        """Workspace at execution limit rejects new execution with 429."""
        cleanup_transfer_runs(db_session, workspace_id)

        controller = ConcurrencyController(
            max_concurrent_per_workspace=max_concurrent,
            stale_threshold_ms=3_600_000,
        )

        # Create max_concurrent running runs for DIFFERENT pipelines
        now = datetime.now(timezone.utc)
        for _ in range(max_concurrent):
            other_pipeline_id = uuid.uuid4()
            create_transfer_run(
                db_session,
                workspace_id=workspace_id,
                pipeline_id=other_pipeline_id,
                status="running",
                started_at=now - timedelta(minutes=5),
            )

        # A new pipeline execution should be rejected with 429
        new_pipeline_id = uuid.uuid4()
        with pytest.raises(Exception) as exc_info:
            controller.check_can_execute(
                db_session, new_pipeline_id, workspace_id, force=False
            )
        assert exc_info.value.status_code == 429

        cleanup_transfer_runs(db_session, workspace_id)

    @given(
        max_concurrent=st.integers(min_value=2, max_value=10),
    )
    @PBT_SETTINGS
    def test_workspace_below_limit_allows_execution(
        self, db_session, workspace_id, pipeline_id, max_concurrent
    ):
        """Workspace below execution limit allows new execution."""
        cleanup_transfer_runs(db_session, workspace_id)

        controller = ConcurrencyController(
            max_concurrent_per_workspace=max_concurrent,
            stale_threshold_ms=3_600_000,
        )

        # Create fewer than max_concurrent running runs
        now = datetime.now(timezone.utc)
        for _ in range(max_concurrent - 1):
            other_pipeline_id = uuid.uuid4()
            create_transfer_run(
                db_session,
                workspace_id=workspace_id,
                pipeline_id=other_pipeline_id,
                status="running",
                started_at=now - timedelta(minutes=5),
            )

        # A new pipeline execution should be allowed
        new_pipeline_id = uuid.uuid4()
        controller.check_can_execute(
            db_session, new_pipeline_id, workspace_id, force=False
        )

        cleanup_transfer_runs(db_session, workspace_id)

    @given(
        max_concurrent=st.integers(min_value=1, max_value=5),
    )
    @PBT_SETTINGS
    def test_workspace_at_limit_rejects_even_with_force(
        self, db_session, workspace_id, pipeline_id, max_concurrent
    ):
        """Workspace limit is enforced regardless of force flag (force only bypasses per-pipeline check)."""
        cleanup_transfer_runs(db_session, workspace_id)

        controller = ConcurrencyController(
            max_concurrent_per_workspace=max_concurrent,
            stale_threshold_ms=3_600_000,
        )

        # Create max_concurrent running runs for DIFFERENT pipelines
        now = datetime.now(timezone.utc)
        for _ in range(max_concurrent):
            other_pipeline_id = uuid.uuid4()
            create_transfer_run(
                db_session,
                workspace_id=workspace_id,
                pipeline_id=other_pipeline_id,
                status="running",
                started_at=now - timedelta(minutes=5),
            )

        # Even with force=True, workspace limit should still reject
        new_pipeline_id = uuid.uuid4()
        with pytest.raises(Exception) as exc_info:
            controller.check_can_execute(
                db_session, new_pipeline_id, workspace_id, force=True
            )
        assert exc_info.value.status_code == 429

        cleanup_transfer_runs(db_session, workspace_id)


# ─── Property 16: Zombie run detection ───────────────────────────────────────


class TestZombieRunDetection:
    """
    **Validates: Requirements 16.6, 16.7**

    Property 16: For any TransferRun with status=running whose started_at
    timestamp is older than the configured stale threshold, the concurrency
    controller SHALL treat it as a zombie, update its status to failed with
    an appropriate error message, and allow new executions for that pipeline.
    """

    @given(
        stale_threshold_ms=stale_threshold_strategy,
    )
    @PBT_SETTINGS
    def test_zombie_run_is_marked_failed(
        self, db_session, workspace_id, pipeline_id, stale_threshold_ms
    ):
        """Zombie runs are updated to status='failed' with error message."""
        cleanup_transfer_runs(db_session, workspace_id)

        controller = ConcurrencyController(
            max_concurrent_per_workspace=10,
            stale_threshold_ms=stale_threshold_ms,
        )

        # Create a run that started well before the stale threshold
        zombie_start = datetime.now(timezone.utc) - timedelta(
            milliseconds=stale_threshold_ms + 60_000  # 1 minute past threshold
        )
        zombie_run = create_transfer_run(
            db_session,
            workspace_id=workspace_id,
            pipeline_id=pipeline_id,
            status="running",
            started_at=zombie_start,
        )

        # check_can_execute should succeed (zombie is cleaned up)
        controller.check_can_execute(
            db_session, pipeline_id, workspace_id, force=False
        )

        # Verify the zombie run was marked as failed
        db_session.refresh(zombie_run)
        assert zombie_run.status == "failed"
        assert zombie_run.error is not None
        assert "stale" in zombie_run.error.lower() or "timeout" in zombie_run.error.lower()

        cleanup_transfer_runs(db_session, workspace_id)

    @given(
        stale_threshold_ms=stale_threshold_strategy,
    )
    @PBT_SETTINGS
    def test_zombie_run_allows_new_execution(
        self, db_session, workspace_id, pipeline_id, stale_threshold_ms
    ):
        """After zombie cleanup, new execution for the same pipeline is allowed."""
        cleanup_transfer_runs(db_session, workspace_id)

        controller = ConcurrencyController(
            max_concurrent_per_workspace=10,
            stale_threshold_ms=stale_threshold_ms,
        )

        # Create a zombie run
        zombie_start = datetime.now(timezone.utc) - timedelta(
            milliseconds=stale_threshold_ms + 60_000
        )
        create_transfer_run(
            db_session,
            workspace_id=workspace_id,
            pipeline_id=pipeline_id,
            status="running",
            started_at=zombie_start,
        )

        # Should not raise — zombie is cleaned up and execution is allowed
        controller.check_can_execute(
            db_session, pipeline_id, workspace_id, force=False
        )

        cleanup_transfer_runs(db_session, workspace_id)

    @given(
        stale_threshold_ms=stale_threshold_strategy,
    )
    @PBT_SETTINGS
    def test_zombie_does_not_count_toward_workspace_limit(
        self, db_session, workspace_id, pipeline_id, stale_threshold_ms
    ):
        """Zombie runs do not count toward the workspace execution limit."""
        cleanup_transfer_runs(db_session, workspace_id)

        max_concurrent = 1
        controller = ConcurrencyController(
            max_concurrent_per_workspace=max_concurrent,
            stale_threshold_ms=stale_threshold_ms,
        )

        # Create a zombie run (only run in workspace)
        zombie_start = datetime.now(timezone.utc) - timedelta(
            milliseconds=stale_threshold_ms + 60_000
        )
        create_transfer_run(
            db_session,
            workspace_id=workspace_id,
            pipeline_id=uuid.uuid4(),  # different pipeline
            status="running",
            started_at=zombie_start,
        )

        # Even though there's a "running" record, it's a zombie so it shouldn't
        # count toward the limit. New execution should be allowed.
        controller.check_can_execute(
            db_session, pipeline_id, workspace_id, force=False
        )

        cleanup_transfer_runs(db_session, workspace_id)
