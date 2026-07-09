"""
Unit tests for execution metrics endpoint.

Tests cover:
- GET /{id}/runs/{run_id}/metrics — return cached metrics
- GET /{id}/runs/{run_id}/metrics?refresh=true — fetch fresh metrics from runtime
- Return cached metrics with stale_warning if runtime unavailable during refresh
- 404 when transfer run not found
- Helper functions: _compute_aggregate_metrics, _build_metrics_response
"""

import uuid
from unittest.mock import MagicMock, patch

import pytest

from app.models.data import TransferRun
from app.models.pipelines import Pipeline
from app.models.system_runtimes import SystemRuntime
from app.routers.pipelines import (
    _build_metrics_response,
    _compute_aggregate_metrics,
    get_execution_metrics,
)
from app.schemas.execution import ExecutionMetricsResponse


@pytest.fixture
def workspace_id():
    return uuid.uuid4()


@pytest.fixture
def pipeline_id():
    return uuid.uuid4()


@pytest.fixture
def run_id():
    return uuid.uuid4()


@pytest.fixture
def actor_id():
    return uuid.uuid4()


@pytest.fixture
def mock_ctx(workspace_id, actor_id):
    """Create a mock WorkspaceContext."""
    ctx = MagicMock()
    ctx.workspace_id = workspace_id
    ctx.user = MagicMock()
    ctx.user.user_id = actor_id
    return ctx


@pytest.fixture
def mock_runtime(workspace_id):
    """Create a mock SystemRuntime."""
    runtime = MagicMock(spec=SystemRuntime)
    runtime.id = uuid.uuid4()
    runtime.workspace_id = workspace_id
    runtime.runtime_type = "snowflake"
    runtime.config = {"account": "test", "user": "test_user"}
    runtime.status = "active"
    runtime.deleted_at = None
    return runtime


@pytest.fixture
def mock_transfer_run_with_metrics(workspace_id, pipeline_id, run_id):
    """Create a mock TransferRun with cached execution metrics."""
    run = MagicMock(spec=TransferRun)
    run.id = run_id
    run.workspace_id = workspace_id
    run.runner_type = "pipeline"
    run.runner_id = pipeline_id
    run.status = "success"
    run.metrics = {
        "query_ids": {
            "node_a": "query_id_a",
            "node_b": "query_id_b",
        },
        "execution_metrics": {
            "nodes": [
                {
                    "node_id": "node_a",
                    "query_id": "query_id_a",
                    "rows_produced": 100,
                    "bytes_scanned": 5000,
                    "duration_ms": 1200,
                    "credits_consumed": 0.5,
                    "state": "SUCCESS",
                },
                {
                    "node_id": "node_b",
                    "query_id": "query_id_b",
                    "rows_produced": 50,
                    "bytes_scanned": 3000,
                    "duration_ms": 800,
                    "credits_consumed": 0.3,
                    "state": "SUCCESS",
                },
            ],
            "aggregate": {
                "total_rows_produced": 150,
                "total_bytes_scanned": 8000,
                "total_duration_ms": 2000,
                "total_credits_consumed": 0.8,
                "node_count": 2,
                "nodes_succeeded": 2,
                "nodes_failed": 0,
            },
        },
    }
    run.deleted_at = None
    return run


@pytest.fixture
def mock_transfer_run_no_metrics(workspace_id, pipeline_id, run_id):
    """Create a mock TransferRun with query_ids but no cached execution_metrics."""
    run = MagicMock(spec=TransferRun)
    run.id = run_id
    run.workspace_id = workspace_id
    run.runner_type = "pipeline"
    run.runner_id = pipeline_id
    run.status = "success"
    run.metrics = {
        "query_ids": {
            "node_a": "query_id_a",
            "node_b": "query_id_b",
        }
    }
    run.deleted_at = None
    return run


class TestComputeAggregateMetrics:
    """Tests for the _compute_aggregate_metrics helper function."""

    def test_computes_aggregates_from_node_metrics(self):
        """Should sum up metrics across all nodes."""
        node_metrics = [
            {"rows_produced": 100, "bytes_scanned": 5000, "duration_ms": 1200, "credits_consumed": 0.5, "state": "SUCCESS"},
            {"rows_produced": 50, "bytes_scanned": 3000, "duration_ms": 800, "credits_consumed": 0.3, "state": "SUCCESS"},
        ]
        result = _compute_aggregate_metrics(node_metrics)
        assert result["total_rows_produced"] == 150
        assert result["total_bytes_scanned"] == 8000
        assert result["total_duration_ms"] == 2000
        assert result["total_credits_consumed"] == 0.8
        assert result["node_count"] == 2
        assert result["nodes_succeeded"] == 2
        assert result["nodes_failed"] == 0

    def test_handles_partial_metrics(self):
        """Should handle nodes with missing metric fields."""
        node_metrics = [
            {"node_id": "node_a", "query_id": "q1", "rows_produced": 100, "state": "SUCCESS"},
            {"node_id": "node_b", "query_id": "q2"},  # No metrics available
        ]
        result = _compute_aggregate_metrics(node_metrics)
        assert result["total_rows_produced"] == 100
        assert result["node_count"] == 2
        assert result["nodes_succeeded"] == 1
        assert result["nodes_failed"] == 0

    def test_handles_empty_list(self):
        """Should return zeroed aggregates for empty list."""
        result = _compute_aggregate_metrics([])
        assert result["node_count"] == 0
        assert result["nodes_succeeded"] == 0
        assert result["nodes_failed"] == 0

    def test_counts_failed_nodes(self):
        """Should count failed nodes correctly."""
        node_metrics = [
            {"state": "SUCCESS", "rows_produced": 10},
            {"state": "FAILED"},
            {"state": "FAILED"},
        ]
        result = _compute_aggregate_metrics(node_metrics)
        assert result["nodes_succeeded"] == 1
        assert result["nodes_failed"] == 2
        assert result["node_count"] == 3


class TestBuildMetricsResponse:
    """Tests for the _build_metrics_response helper function."""

    def test_builds_response_with_cached_metrics(self, pipeline_id, run_id):
        """Should build a proper ExecutionMetricsResponse from cached data."""
        execution_metrics = {
            "nodes": [
                {"node_id": "node_a", "query_id": "q1", "rows_produced": 100, "duration_ms": 500, "state": "SUCCESS"},
            ],
            "aggregate": {
                "total_rows_produced": 100,
                "total_duration_ms": 500,
                "node_count": 1,
                "nodes_succeeded": 1,
                "nodes_failed": 0,
            },
        }
        result = _build_metrics_response(
            run_id=run_id,
            pipeline_id=pipeline_id,
            execution_metrics=execution_metrics,
            cached=True,
            stale_warning=None,
        )
        assert isinstance(result, ExecutionMetricsResponse)
        assert result.run_id == run_id
        assert result.pipeline_id == pipeline_id
        assert result.cached is True
        assert result.stale_warning is None
        assert len(result.nodes) == 1
        assert result.nodes[0].node_id == "node_a"
        assert result.nodes[0].rows_produced == 100
        assert result.aggregate is not None
        assert result.aggregate.total_rows_produced == 100

    def test_builds_response_with_stale_warning(self, pipeline_id, run_id):
        """Should include stale_warning when provided."""
        result = _build_metrics_response(
            run_id=run_id,
            pipeline_id=pipeline_id,
            execution_metrics={},
            cached=True,
            stale_warning="Runtime unavailable. Returning cached metrics which may be stale.",
        )
        assert result.cached is True
        assert result.stale_warning is not None
        assert "stale" in result.stale_warning

    def test_builds_response_with_empty_metrics(self, pipeline_id, run_id):
        """Should handle empty execution_metrics gracefully."""
        result = _build_metrics_response(
            run_id=run_id,
            pipeline_id=pipeline_id,
            execution_metrics={},
            cached=True,
            stale_warning=None,
        )
        assert result.nodes == []
        assert result.aggregate is None


class TestGetExecutionMetrics:
    """Tests for GET /{id}/runs/{run_id}/metrics endpoint."""

    @pytest.mark.asyncio
    async def test_returns_cached_metrics_by_default(
        self, mock_ctx, pipeline_id, run_id, mock_transfer_run_with_metrics
    ):
        """Should return cached metrics when refresh=false (default)."""
        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_transfer_run_with_metrics
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await get_execution_metrics(
            id=str(pipeline_id),
            run_id=str(run_id),
            refresh=False,
            ctx=mock_ctx,
            db=mock_db,
        )

        assert isinstance(result, ExecutionMetricsResponse)
        assert result.cached is True
        assert result.stale_warning is None
        assert result.run_id == run_id
        assert result.pipeline_id == pipeline_id
        assert len(result.nodes) == 2
        assert result.nodes[0].node_id == "node_a"
        assert result.nodes[0].rows_produced == 100
        assert result.nodes[1].node_id == "node_b"
        assert result.nodes[1].rows_produced == 50
        assert result.aggregate is not None
        assert result.aggregate.total_rows_produced == 150

    @pytest.mark.asyncio
    async def test_returns_404_when_run_not_found(self, mock_ctx, pipeline_id, run_id):
        """Should return 404 when the transfer run doesn't exist."""
        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = None
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with pytest.raises(Exception) as exc_info:
            await get_execution_metrics(
                id=str(pipeline_id),
                run_id=str(run_id),
                refresh=False,
                ctx=mock_ctx,
                db=mock_db,
            )

        assert exc_info.value.status_code == 404
        assert "Transfer run not found" in exc_info.value.detail

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.get_runtime_provider")
    @patch("app.routers.pipelines._resolve_runtime_for_run")
    async def test_refresh_fetches_fresh_metrics(
        self, mock_resolve_runtime, mock_get_provider, mock_ctx, pipeline_id, run_id, mock_transfer_run_no_metrics, mock_runtime
    ):
        """Should fetch fresh metrics from runtime when refresh=true."""
        mock_resolve_runtime.return_value = mock_runtime

        mock_provider = MagicMock()
        mock_provider.get_execution_metrics.side_effect = [
            {"rows_produced": 200, "bytes_scanned": 10000, "duration_ms": 2000, "credits_consumed": 1.0, "state": "SUCCESS"},
            {"rows_produced": 100, "bytes_scanned": 5000, "duration_ms": 1000, "credits_consumed": 0.5, "state": "SUCCESS"},
        ]
        mock_get_provider.return_value = mock_provider

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_transfer_run_no_metrics
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await get_execution_metrics(
            id=str(pipeline_id),
            run_id=str(run_id),
            refresh=True,
            ctx=mock_ctx,
            db=mock_db,
        )

        assert isinstance(result, ExecutionMetricsResponse)
        assert result.cached is False
        assert result.stale_warning is None
        assert len(result.nodes) == 2
        assert result.nodes[0].rows_produced == 200
        assert result.nodes[1].rows_produced == 100
        # Verify the TransferRun was updated
        mock_db.commit.assert_called_once()
        mock_db.refresh.assert_called_once_with(mock_transfer_run_no_metrics)

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.get_runtime_provider")
    @patch("app.routers.pipelines._resolve_runtime_for_run")
    async def test_refresh_returns_cached_with_warning_on_runtime_error(
        self, mock_resolve_runtime, mock_get_provider, mock_ctx, pipeline_id, run_id, mock_transfer_run_with_metrics
    ):
        """Should return cached metrics with stale_warning when runtime is unavailable."""
        mock_resolve_runtime.side_effect = Exception("Connection refused")

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_transfer_run_with_metrics
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await get_execution_metrics(
            id=str(pipeline_id),
            run_id=str(run_id),
            refresh=True,
            ctx=mock_ctx,
            db=mock_db,
        )

        assert isinstance(result, ExecutionMetricsResponse)
        assert result.cached is True
        assert result.stale_warning is not None
        assert "stale" in result.stale_warning
        # Should still return the cached metrics
        assert len(result.nodes) == 2
        assert result.nodes[0].rows_produced == 100

    @pytest.mark.asyncio
    async def test_returns_empty_metrics_when_no_cached_data(
        self, mock_ctx, pipeline_id, run_id
    ):
        """Should return empty metrics response when no execution_metrics cached."""
        mock_run = MagicMock(spec=TransferRun)
        mock_run.id = run_id
        mock_run.workspace_id = mock_ctx.workspace_id
        mock_run.runner_type = "pipeline"
        mock_run.runner_id = pipeline_id
        mock_run.metrics = {}  # No metrics at all
        mock_run.deleted_at = None

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_run
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await get_execution_metrics(
            id=str(pipeline_id),
            run_id=str(run_id),
            refresh=False,
            ctx=mock_ctx,
            db=mock_db,
        )

        assert result.cached is True
        assert result.nodes == []
        assert result.aggregate is None

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.get_runtime_provider")
    @patch("app.routers.pipelines._resolve_runtime_for_run")
    async def test_refresh_handles_partial_node_failures(
        self, mock_resolve_runtime, mock_get_provider, mock_ctx, pipeline_id, run_id, mock_transfer_run_no_metrics, mock_runtime
    ):
        """Should include partial data when some nodes fail to return metrics."""
        mock_resolve_runtime.return_value = mock_runtime

        mock_provider = MagicMock()
        # First node succeeds, second node raises an exception
        mock_provider.get_execution_metrics.side_effect = [
            {"rows_produced": 200, "bytes_scanned": 10000, "duration_ms": 2000, "state": "SUCCESS"},
            Exception("Query not found"),
        ]
        mock_get_provider.return_value = mock_provider

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_transfer_run_no_metrics
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await get_execution_metrics(
            id=str(pipeline_id),
            run_id=str(run_id),
            refresh=True,
            ctx=mock_ctx,
            db=mock_db,
        )

        assert result.cached is False
        assert len(result.nodes) == 2
        # First node has full metrics
        assert result.nodes[0].rows_produced == 200
        # Second node has only node_id and query_id (partial data)
        assert result.nodes[1].node_id == "node_b"
        assert result.nodes[1].query_id == "query_id_b"
        assert result.nodes[1].rows_produced is None
