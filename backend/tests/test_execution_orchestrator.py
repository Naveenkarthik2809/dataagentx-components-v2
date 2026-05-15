"""
Unit tests for ExecutionOrchestrator.

Tests cover:
- Full execution flow (happy path)
- Dry-run execution (validate only, skip runtime dispatch)
- Concurrency check enforcement
- Error classification and retry logic
- Cancel running execution
- Retry failed execution
- Runtime resolution
- Metrics collection
"""

import uuid
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch, PropertyMock

import pytest

from app.services.pipelines.execution_orchestrator import (
    ExecutionOptions,
    ExecutionOrchestrator,
)


@pytest.fixture
def mock_code_merger():
    """Create a mock CodeMergerService."""
    merger = MagicMock()
    merger.merge.return_value = "SELECT * FROM table_a;\nSELECT * FROM table_b"
    return merger


@pytest.fixture
def mock_session_pool():
    """Create a mock SessionPoolManager."""
    pool = MagicMock()
    pool.get_session.return_value = MagicMock(name="mock_session")
    return pool


@pytest.fixture
def mock_concurrency_controller():
    """Create a mock ConcurrencyController."""
    controller = MagicMock()
    controller.check_can_execute.return_value = None
    return controller


@pytest.fixture
def orchestrator(mock_code_merger, mock_session_pool, mock_concurrency_controller):
    """Create an ExecutionOrchestrator with mocked dependencies."""
    return ExecutionOrchestrator(
        code_merger=mock_code_merger,
        session_pool=mock_session_pool,
        concurrency_controller=mock_concurrency_controller,
    )


@pytest.fixture
def workspace_id():
    return uuid.uuid4()


@pytest.fixture
def pipeline_id():
    return uuid.uuid4()


@pytest.fixture
def actor_id():
    return uuid.uuid4()


@pytest.fixture
def mock_db():
    """Create a mock database session."""
    db = MagicMock()
    db.add = MagicMock()
    db.flush = MagicMock()
    return db


@pytest.fixture
def mock_pipeline(pipeline_id, workspace_id):
    """Create a mock Pipeline object."""
    pipeline = MagicMock()
    pipeline.id = pipeline_id
    pipeline.workspace_id = workspace_id
    pipeline.drafts = [
        {
            "nodes": [{"id": "node_a"}, {"id": "node_b"}],
            "connections": [{"source": "node_a", "target": "node_b"}],
            "config": {"system_runtime_id": str(uuid.uuid4())},
        }
    ]
    return pipeline


@pytest.fixture
def mock_runtime(workspace_id):
    """Create a mock SystemRuntime object."""
    runtime = MagicMock()
    runtime.id = uuid.uuid4()
    runtime.workspace_id = workspace_id
    runtime.runtime_type = "snowflake"
    runtime.config = {"account": "test_account", "user": "test_user"}
    runtime.status = "active"
    return runtime


class TestExecuteFullRun:
    """Tests for the execute method — full execution flow."""

    @pytest.mark.asyncio
    async def test_full_execution_success(
        self, orchestrator, mock_db, pipeline_id, workspace_id, actor_id,
        mock_pipeline, mock_runtime,
    ):
        """Should execute pipeline end-to-end and return a successful TransferRun."""
        options = ExecutionOptions(dry_run=False)

        # Mock DB queries
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.side_effect = [mock_pipeline, mock_runtime]
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        # Mock runtime provider
        with patch(
            "app.services.pipelines.execution_orchestrator.get_runtime_provider"
        ) as mock_factory:
            mock_provider = MagicMock()
            mock_provider.execute_query.return_value = {
                "query_ids": {"node_a": "qid_001", "node_b": "qid_002"}
            }
            mock_provider.get_execution_metrics.return_value = {
                "rows_produced": 100,
                "bytes_scanned": 1024,
            }
            mock_provider.config = mock_runtime.config
            mock_factory.return_value = mock_provider

            result = await orchestrator.execute(
                db=mock_db,
                pipeline_id=pipeline_id,
                workspace_id=workspace_id,
                actor_id=actor_id,
                options=options,
            )

        # Verify concurrency check was called
        orchestrator.concurrency_controller.check_can_execute.assert_called_once_with(
            db=mock_db,
            pipeline_id=pipeline_id,
            workspace_id=workspace_id,
            force=False,
        )

        # Verify code merger was called
        orchestrator.code_merger.merge.assert_called_once_with(
            mock_db, pipeline_id, workspace_id
        )

        # Verify TransferRun was created and updated
        mock_db.add.assert_called_once()
        assert result.status == "success"
        assert result.mode == "run"
        assert result.completed_at is not None
        assert result.duration_ms is not None
        assert "query_ids" in result.metrics

    @pytest.mark.asyncio
    async def test_full_execution_calls_session_pool(
        self, orchestrator, mock_db, pipeline_id, workspace_id, actor_id,
        mock_pipeline, mock_runtime,
    ):
        """Should get/create session via session pool."""
        options = ExecutionOptions(dry_run=False)

        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.side_effect = [mock_pipeline, mock_runtime]
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with patch(
            "app.services.pipelines.execution_orchestrator.get_runtime_provider"
        ) as mock_factory:
            mock_provider = MagicMock()
            mock_provider.execute_query.return_value = {"query_ids": {}}
            mock_provider.config = mock_runtime.config
            mock_factory.return_value = mock_provider

            await orchestrator.execute(
                db=mock_db,
                pipeline_id=pipeline_id,
                workspace_id=workspace_id,
                actor_id=actor_id,
                options=options,
            )

        # Verify session pool was called
        orchestrator.session_pool.get_session.assert_called_once_with(
            workspace_id=workspace_id,
            runtime_id=mock_runtime.id,
            provider=mock_provider,
            config=mock_runtime.config,
        )

    @pytest.mark.asyncio
    async def test_force_flag_passed_to_concurrency_controller(
        self, orchestrator, mock_db, pipeline_id, workspace_id, actor_id,
        mock_pipeline, mock_runtime,
    ):
        """Should pass force flag to concurrency controller."""
        options = ExecutionOptions(dry_run=False, force=True)

        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.side_effect = [mock_pipeline, mock_runtime]
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with patch(
            "app.services.pipelines.execution_orchestrator.get_runtime_provider"
        ) as mock_factory:
            mock_provider = MagicMock()
            mock_provider.execute_query.return_value = {"query_ids": {}}
            mock_provider.config = mock_runtime.config
            mock_factory.return_value = mock_provider

            await orchestrator.execute(
                db=mock_db,
                pipeline_id=pipeline_id,
                workspace_id=workspace_id,
                actor_id=actor_id,
                options=options,
            )

        orchestrator.concurrency_controller.check_can_execute.assert_called_once_with(
            db=mock_db,
            pipeline_id=pipeline_id,
            workspace_id=workspace_id,
            force=True,
        )


class TestExecuteDryRun:
    """Tests for the execute method — dry_run mode."""

    @pytest.mark.asyncio
    async def test_dry_run_validates_without_executing(
        self, orchestrator, mock_db, pipeline_id, workspace_id, actor_id,
        mock_pipeline, mock_runtime,
    ):
        """Dry run should validate query without calling execute_query."""
        options = ExecutionOptions(dry_run=True)

        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.side_effect = [mock_pipeline, mock_runtime]
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with patch(
            "app.services.pipelines.execution_orchestrator.get_runtime_provider"
        ) as mock_factory:
            mock_provider = MagicMock()
            mock_provider.validate_query.return_value = {"valid": True}
            mock_factory.return_value = mock_provider

            result = await orchestrator.execute(
                db=mock_db,
                pipeline_id=pipeline_id,
                workspace_id=workspace_id,
                actor_id=actor_id,
                options=options,
            )

        # Should NOT call execute_query
        mock_provider.execute_query.assert_not_called()
        # Should call validate_query
        mock_provider.validate_query.assert_called_once()

        assert result.status == "success"
        assert result.mode == "dry_run"
        assert result.completed_at is not None
        assert "validation" in result.metrics

    @pytest.mark.asyncio
    async def test_dry_run_creates_transfer_run_with_dry_run_mode(
        self, orchestrator, mock_db, pipeline_id, workspace_id, actor_id,
        mock_pipeline, mock_runtime,
    ):
        """Dry run should create TransferRun with mode='dry_run'."""
        options = ExecutionOptions(dry_run=True)

        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.side_effect = [mock_pipeline, mock_runtime]
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with patch(
            "app.services.pipelines.execution_orchestrator.get_runtime_provider"
        ) as mock_factory:
            mock_provider = MagicMock()
            mock_provider.validate_query.return_value = {"valid": True}
            mock_factory.return_value = mock_provider

            result = await orchestrator.execute(
                db=mock_db,
                pipeline_id=pipeline_id,
                workspace_id=workspace_id,
                actor_id=actor_id,
                options=options,
            )

        assert result.mode == "dry_run"


class TestExecuteErrorHandling:
    """Tests for error handling during execution."""

    @pytest.mark.asyncio
    async def test_concurrency_conflict_raises_409(
        self, orchestrator, mock_db, pipeline_id, workspace_id, actor_id,
    ):
        """Should propagate 409 from concurrency controller."""
        from fastapi import HTTPException

        orchestrator.concurrency_controller.check_can_execute.side_effect = (
            HTTPException(status_code=409, detail="Pipeline already running")
        )
        options = ExecutionOptions(dry_run=False)

        with pytest.raises(HTTPException) as exc_info:
            await orchestrator.execute(
                db=mock_db,
                pipeline_id=pipeline_id,
                workspace_id=workspace_id,
                actor_id=actor_id,
                options=options,
            )

        assert exc_info.value.status_code == 409

    @pytest.mark.asyncio
    async def test_permanent_error_fails_immediately(
        self, orchestrator, mock_db, pipeline_id, workspace_id, actor_id,
        mock_pipeline, mock_runtime,
    ):
        """Permanent errors should fail immediately without retry."""
        from fastapi import HTTPException

        options = ExecutionOptions(dry_run=False, retry_count=3)

        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.side_effect = [mock_pipeline, mock_runtime, mock_pipeline, mock_runtime]
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with patch(
            "app.services.pipelines.execution_orchestrator.get_runtime_provider"
        ) as mock_factory:
            mock_provider = MagicMock()
            # Simulate a permanent error (SQL syntax error)
            error = Exception("002003: SQL compilation error")
            error.errno = 2003
            mock_provider.execute_query.side_effect = error
            mock_provider.config = mock_runtime.config
            mock_factory.return_value = mock_provider

            with pytest.raises(HTTPException) as exc_info:
                await orchestrator.execute(
                    db=mock_db,
                    pipeline_id=pipeline_id,
                    workspace_id=workspace_id,
                    actor_id=actor_id,
                    options=options,
                )

        assert exc_info.value.status_code == 500
        # Should only be called once (no retries for permanent errors)
        assert mock_provider.execute_query.call_count == 1

    @pytest.mark.asyncio
    async def test_transient_error_retries(
        self, orchestrator, mock_db, pipeline_id, workspace_id, actor_id,
        mock_pipeline, mock_runtime,
    ):
        """Transient errors should be retried up to retry_count."""
        options = ExecutionOptions(dry_run=False, retry_count=2)

        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.side_effect = [mock_pipeline, mock_runtime]
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with patch(
            "app.services.pipelines.execution_orchestrator.get_runtime_provider"
        ) as mock_factory:
            mock_provider = MagicMock()
            # Fail twice with transient error, succeed on third attempt
            transient_error = Exception("000625: Warehouse suspended")
            transient_error.errno = 625
            mock_provider.execute_query.side_effect = [
                transient_error,
                transient_error,
                {"query_ids": {"node_a": "qid_001"}},
            ]
            mock_provider.get_execution_metrics.return_value = {"rows_produced": 50}
            mock_provider.config = mock_runtime.config
            mock_factory.return_value = mock_provider

            result = await orchestrator.execute(
                db=mock_db,
                pipeline_id=pipeline_id,
                workspace_id=workspace_id,
                actor_id=actor_id,
                options=options,
            )

        # Should be called 3 times (initial + 2 retries)
        assert mock_provider.execute_query.call_count == 3
        assert result.status == "success"

    @pytest.mark.asyncio
    async def test_transient_error_exhausts_retries(
        self, orchestrator, mock_db, pipeline_id, workspace_id, actor_id,
        mock_pipeline, mock_runtime,
    ):
        """Should fail after exhausting all retry attempts."""
        from fastapi import HTTPException

        options = ExecutionOptions(dry_run=False, retry_count=1)

        mock_query = MagicMock()
        mock_filter = MagicMock()
        # Need extra calls for the error handling path that resolves runtime again
        mock_filter.first.side_effect = [mock_pipeline, mock_runtime, mock_pipeline, mock_runtime]
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with patch(
            "app.services.pipelines.execution_orchestrator.get_runtime_provider"
        ) as mock_factory:
            mock_provider = MagicMock()
            transient_error = Exception("000625: Warehouse suspended")
            transient_error.errno = 625
            mock_provider.execute_query.side_effect = transient_error
            mock_provider.config = mock_runtime.config
            mock_factory.return_value = mock_provider

            with pytest.raises(HTTPException) as exc_info:
                await orchestrator.execute(
                    db=mock_db,
                    pipeline_id=pipeline_id,
                    workspace_id=workspace_id,
                    actor_id=actor_id,
                    options=options,
                )

        assert exc_info.value.status_code == 500
        # Should be called 2 times (initial + 1 retry)
        assert mock_provider.execute_query.call_count == 2


class TestCancel:
    """Tests for the cancel method."""

    @pytest.mark.asyncio
    async def test_cancel_running_execution(
        self, orchestrator, mock_db, workspace_id,
    ):
        """Should cancel all running queries and update status."""
        run_id = uuid.uuid4()
        pipeline_id = uuid.uuid4()
        runtime_id = uuid.uuid4()

        # Mock TransferRun
        mock_run = MagicMock()
        mock_run.id = run_id
        mock_run.workspace_id = workspace_id
        mock_run.runner_id = pipeline_id
        mock_run.status = "running"
        mock_run.started_at = datetime.now(timezone.utc)
        mock_run.metrics = {"query_ids": {"node_a": "qid_001", "node_b": "qid_002"}}

        # Mock Pipeline and Runtime
        mock_pipeline = MagicMock()
        mock_pipeline.id = pipeline_id
        mock_pipeline.workspace_id = workspace_id
        mock_pipeline.drafts = [{"config": {"system_runtime_id": str(runtime_id)}}]

        mock_runtime = MagicMock()
        mock_runtime.id = runtime_id
        mock_runtime.runtime_type = "snowflake"
        mock_runtime.config = {"account": "test"}

        # Setup DB query mock
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.side_effect = [mock_run, mock_pipeline, mock_runtime]
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with patch(
            "app.services.pipelines.execution_orchestrator.get_runtime_provider"
        ) as mock_factory:
            mock_provider = MagicMock()
            mock_provider.cancel_query.return_value = True
            mock_factory.return_value = mock_provider

            result = await orchestrator.cancel(
                db=mock_db, run_id=run_id, workspace_id=workspace_id
            )

        assert result.status == "cancelled"
        assert result.completed_at is not None
        assert mock_provider.cancel_query.call_count == 2

    @pytest.mark.asyncio
    async def test_cancel_non_running_raises_409(
        self, orchestrator, mock_db, workspace_id,
    ):
        """Should raise 409 if run is not in running status."""
        from fastapi import HTTPException

        run_id = uuid.uuid4()

        mock_run = MagicMock()
        mock_run.id = run_id
        mock_run.workspace_id = workspace_id
        mock_run.status = "success"

        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_run
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with pytest.raises(HTTPException) as exc_info:
            await orchestrator.cancel(
                db=mock_db, run_id=run_id, workspace_id=workspace_id
            )

        assert exc_info.value.status_code == 409

    @pytest.mark.asyncio
    async def test_cancel_not_found_raises_404(
        self, orchestrator, mock_db, workspace_id,
    ):
        """Should raise 404 if run not found."""
        from fastapi import HTTPException

        run_id = uuid.uuid4()

        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = None
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with pytest.raises(HTTPException) as exc_info:
            await orchestrator.cancel(
                db=mock_db, run_id=run_id, workspace_id=workspace_id
            )

        assert exc_info.value.status_code == 404


class TestRetry:
    """Tests for the retry method."""

    @pytest.mark.asyncio
    async def test_retry_failed_execution(
        self, orchestrator, mock_db, workspace_id, actor_id,
    ):
        """Should create new TransferRun and retry failed nodes."""
        run_id = uuid.uuid4()
        pipeline_id = uuid.uuid4()
        runtime_id = uuid.uuid4()

        # Mock original TransferRun
        mock_original_run = MagicMock()
        mock_original_run.id = run_id
        mock_original_run.workspace_id = workspace_id
        mock_original_run.runner_id = pipeline_id
        mock_original_run.status = "failed"
        mock_original_run.mode = "run"
        mock_original_run.metrics = {
            "query_ids": {"node_a": "qid_001", "node_b": "qid_002"},
            "execution_metrics": {
                "node_a": {"rows_produced": 100},
                "node_b": {"error": "SQL compilation error"},
            },
        }

        # Mock Pipeline and Runtime
        mock_pipeline = MagicMock()
        mock_pipeline.id = pipeline_id
        mock_pipeline.workspace_id = workspace_id
        mock_pipeline.drafts = [{"config": {"system_runtime_id": str(runtime_id)}}]

        mock_runtime = MagicMock()
        mock_runtime.id = runtime_id
        mock_runtime.runtime_type = "snowflake"
        mock_runtime.config = {"account": "test"}

        # Setup DB query mock
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.side_effect = [mock_original_run, mock_pipeline, mock_runtime]
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with patch(
            "app.services.pipelines.execution_orchestrator.get_runtime_provider"
        ) as mock_factory:
            mock_provider = MagicMock()
            mock_provider.retry_query.return_value = {
                "query_id": "qid_003",
                "status": "success",
            }
            mock_provider.get_execution_metrics.return_value = {
                "rows_produced": 50,
            }
            mock_factory.return_value = mock_provider

            result = await orchestrator.retry(
                db=mock_db,
                run_id=run_id,
                workspace_id=workspace_id,
                actor_id=actor_id,
            )

        assert result.status == "success"
        assert result.completed_at is not None
        assert result.metrics["retry_of"] == str(run_id)
        # Should only retry the failed node (node_b)
        mock_provider.retry_query.assert_called_once_with("qid_002", "node_b")

    @pytest.mark.asyncio
    async def test_retry_non_failed_raises_409(
        self, orchestrator, mock_db, workspace_id, actor_id,
    ):
        """Should raise 409 if run is not in failed status."""
        from fastapi import HTTPException

        run_id = uuid.uuid4()

        mock_run = MagicMock()
        mock_run.id = run_id
        mock_run.workspace_id = workspace_id
        mock_run.status = "running"

        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_run
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with pytest.raises(HTTPException) as exc_info:
            await orchestrator.retry(
                db=mock_db,
                run_id=run_id,
                workspace_id=workspace_id,
                actor_id=actor_id,
            )

        assert exc_info.value.status_code == 409

    @pytest.mark.asyncio
    async def test_retry_not_found_raises_404(
        self, orchestrator, mock_db, workspace_id, actor_id,
    ):
        """Should raise 404 if run not found."""
        from fastapi import HTTPException

        run_id = uuid.uuid4()

        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = None
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with pytest.raises(HTTPException) as exc_info:
            await orchestrator.retry(
                db=mock_db,
                run_id=run_id,
                workspace_id=workspace_id,
                actor_id=actor_id,
            )

        assert exc_info.value.status_code == 404


class TestResolveRuntime:
    """Tests for the _resolve_runtime method."""

    def test_resolve_runtime_from_draft_config(
        self, orchestrator, mock_db, pipeline_id, workspace_id,
    ):
        """Should resolve runtime from pipeline's active draft config."""
        runtime_id = uuid.uuid4()

        mock_pipeline = MagicMock()
        mock_pipeline.id = pipeline_id
        mock_pipeline.workspace_id = workspace_id
        mock_pipeline.drafts = [
            {"config": {"system_runtime_id": str(runtime_id)}}
        ]

        mock_runtime = MagicMock()
        mock_runtime.id = runtime_id

        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.side_effect = [mock_pipeline, mock_runtime]
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = orchestrator._resolve_runtime(mock_db, pipeline_id, workspace_id)

        assert result is mock_runtime

    def test_resolve_runtime_fallback_to_workspace_runtime(
        self, orchestrator, mock_db, pipeline_id, workspace_id,
    ):
        """Should fall back to first active workspace runtime if no draft config."""
        mock_pipeline = MagicMock()
        mock_pipeline.id = pipeline_id
        mock_pipeline.workspace_id = workspace_id
        mock_pipeline.drafts = [{"nodes": [], "connections": []}]

        mock_runtime = MagicMock()
        mock_runtime.id = uuid.uuid4()

        mock_query = MagicMock()
        mock_filter = MagicMock()
        # First call: pipeline, second call: runtime by ID (None), third: fallback
        mock_filter.first.side_effect = [mock_pipeline, mock_runtime]
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = orchestrator._resolve_runtime(mock_db, pipeline_id, workspace_id)

        assert result is mock_runtime

    def test_resolve_runtime_pipeline_not_found_raises_404(
        self, orchestrator, mock_db, pipeline_id, workspace_id,
    ):
        """Should raise 404 if pipeline not found."""
        from fastapi import HTTPException

        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = None
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with pytest.raises(HTTPException) as exc_info:
            orchestrator._resolve_runtime(mock_db, pipeline_id, workspace_id)

        assert exc_info.value.status_code == 404

    def test_resolve_runtime_no_runtime_raises_404(
        self, orchestrator, mock_db, pipeline_id, workspace_id,
    ):
        """Should raise 404 if no active runtime found."""
        from fastapi import HTTPException

        mock_pipeline = MagicMock()
        mock_pipeline.id = pipeline_id
        mock_pipeline.workspace_id = workspace_id
        mock_pipeline.drafts = [{"nodes": []}]

        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.side_effect = [mock_pipeline, None]
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with pytest.raises(HTTPException) as exc_info:
            orchestrator._resolve_runtime(mock_db, pipeline_id, workspace_id)

        assert exc_info.value.status_code == 404


class TestExecutionOptions:
    """Tests for ExecutionOptions dataclass."""

    def test_default_options(self):
        """Should have sensible defaults."""
        options = ExecutionOptions()
        assert options.dry_run is False
        assert options.retry_count == 0
        assert options.pipeline_timeout_ms is None
        assert options.force is False

    def test_custom_options(self):
        """Should accept custom values."""
        options = ExecutionOptions(
            dry_run=True,
            retry_count=3,
            pipeline_timeout_ms=60000,
            force=True,
        )
        assert options.dry_run is True
        assert options.retry_count == 3
        assert options.pipeline_timeout_ms == 60000
        assert options.force is True
