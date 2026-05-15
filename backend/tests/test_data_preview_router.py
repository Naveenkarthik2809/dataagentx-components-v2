"""
Unit tests for data preview endpoints.

Tests cover:
- GET /{id}/runs/{run_id}/preview — final pipeline output preview (last node in topological order)
- GET /{id}/runs/{run_id}/nodes/{node_id}/preview — per-node preview
- String truncation for values > 1000 chars
- 404 when node has no stored query_id
- 404 when transfer run not found
"""

import uuid
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch

import pytest

from app.models.data import TransferRun
from app.models.pipelines import Pipeline
from app.models.system_runtimes import SystemRuntime
from app.routers.pipelines import (
    _truncate_string_values,
    get_node_preview,
    get_pipeline_run_preview,
)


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
def mock_pipeline(workspace_id, pipeline_id):
    """Create a mock Pipeline with a draft containing nodes and connections."""
    pipeline = MagicMock(spec=Pipeline)
    pipeline.id = pipeline_id
    pipeline.workspace_id = workspace_id
    pipeline.drafts = [
        {
            "nodes": [
                {"id": "node_a"},
                {"id": "node_b"},
                {"id": "node_c"},
            ],
            "connections": [
                {"source": "node_a", "target": "node_b"},
                {"source": "node_b", "target": "node_c"},
            ],
            "config": {},
        }
    ]
    pipeline.deleted_at = None
    return pipeline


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
def mock_transfer_run(workspace_id, pipeline_id, run_id):
    """Create a mock TransferRun with query_ids in metrics."""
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
            "node_c": "query_id_c",
        }
    }
    run.deleted_at = None
    return run


class TestTruncateStringValues:
    """Tests for the _truncate_string_values helper function."""

    def test_short_strings_unchanged(self):
        """Strings <= 1000 chars should remain unchanged."""
        rows = [["hello", "world", "test"]]
        result = _truncate_string_values(rows)
        assert result == [["hello", "world", "test"]]

    def test_long_strings_truncated(self):
        """Strings > 1000 chars should be truncated with ellipsis."""
        long_string = "a" * 1500
        rows = [[long_string]]
        result = _truncate_string_values(rows)
        assert len(result[0][0]) == 1001  # 1000 chars + 1 char ellipsis
        assert result[0][0] == "a" * 1000 + "…"

    def test_exactly_1000_chars_unchanged(self):
        """Strings of exactly 1000 chars should remain unchanged."""
        exact_string = "b" * 1000
        rows = [[exact_string]]
        result = _truncate_string_values(rows)
        assert result[0][0] == exact_string

    def test_non_string_values_unchanged(self):
        """Non-string values (int, float, None) should remain unchanged."""
        rows = [[42, 3.14, None, True]]
        result = _truncate_string_values(rows)
        assert result == [[42, 3.14, None, True]]

    def test_mixed_values(self):
        """Mix of short strings, long strings, and non-strings."""
        long_string = "x" * 2000
        rows = [["short", long_string, 123, None]]
        result = _truncate_string_values(rows)
        assert result[0][0] == "short"
        assert result[0][1] == "x" * 1000 + "…"
        assert result[0][2] == 123
        assert result[0][3] is None

    def test_empty_rows(self):
        """Empty rows list should return empty list."""
        result = _truncate_string_values([])
        assert result == []

    def test_multiple_rows(self):
        """Should handle multiple rows correctly."""
        long_string = "z" * 1500
        rows = [["row1_val"], [long_string], ["short"]]
        result = _truncate_string_values(rows)
        assert result[0][0] == "row1_val"
        assert result[1][0] == "z" * 1000 + "…"
        assert result[2][0] == "short"


class TestGetNodePreview:
    """Tests for GET /{id}/runs/{run_id}/nodes/{node_id}/preview."""

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.get_runtime_provider")
    async def test_returns_preview_for_valid_node(
        self, mock_get_provider, mock_ctx, pipeline_id, run_id, mock_transfer_run, mock_runtime
    ):
        """Should return preview data for a node with a stored query_id."""
        # Setup mock provider
        mock_provider = MagicMock()
        mock_provider.preview_results.return_value = {
            "columns": ["id", "name"],
            "column_types": ["INTEGER", "VARCHAR"],
            "rows": [[1, "Alice"], [2, "Bob"]],
        }
        mock_get_provider.return_value = mock_provider

        # Create a mock pipeline for runtime resolution
        mock_pipeline = MagicMock(spec=Pipeline)
        mock_pipeline.drafts = [{"config": {}, "nodes": [], "connections": []}]
        mock_pipeline.deleted_at = None

        # For the runtime resolution, we need to handle multiple query() calls
        def query_side_effect(model):
            q = MagicMock()
            f = MagicMock()
            if model == TransferRun:
                f.first.return_value = mock_transfer_run
            elif model == Pipeline:
                f.first.return_value = mock_pipeline
            elif model == SystemRuntime:
                f.first.return_value = mock_runtime
            f.filter.return_value = f
            q.filter.return_value = f
            return q

        mock_db = MagicMock()
        mock_db.query.side_effect = query_side_effect

        result = await get_node_preview(
            id=str(pipeline_id),
            run_id=str(run_id),
            node_id="node_a",
            limit=100,
            ctx=mock_ctx,
            db=mock_db,
        )

        assert result.columns == ["id", "name"]
        assert result.column_types == ["INTEGER", "VARCHAR"]
        assert result.rows == [[1, "Alice"], [2, "Bob"]]
        assert result.row_count == 2
        assert result.node_id == "node_a"
        mock_provider.preview_results.assert_called_once_with(
            query_id="query_id_a", node_id="node_a", limit=100
        )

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
            await get_node_preview(
                id=str(pipeline_id),
                run_id=str(run_id),
                node_id="node_a",
                limit=100,
                ctx=mock_ctx,
                db=mock_db,
            )

        assert exc_info.value.status_code == 404
        assert "Transfer run not found" in exc_info.value.detail

    @pytest.mark.asyncio
    async def test_returns_404_when_node_has_no_query_id(
        self, mock_ctx, pipeline_id, run_id
    ):
        """Should return 404 when the node has no stored query_id."""
        mock_run = MagicMock(spec=TransferRun)
        mock_run.id = run_id
        mock_run.workspace_id = mock_ctx.workspace_id
        mock_run.runner_type = "pipeline"
        mock_run.runner_id = pipeline_id
        mock_run.metrics = {"query_ids": {"node_a": "query_id_a"}}
        mock_run.deleted_at = None

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_run
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with pytest.raises(Exception) as exc_info:
            await get_node_preview(
                id=str(pipeline_id),
                run_id=str(run_id),
                node_id="nonexistent_node",
                limit=100,
                ctx=mock_ctx,
                db=mock_db,
            )

        assert exc_info.value.status_code == 404
        assert "No execution data available for node" in exc_info.value.detail

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.get_runtime_provider")
    async def test_truncates_long_string_values(
        self, mock_get_provider, mock_ctx, pipeline_id, run_id, mock_transfer_run, mock_runtime
    ):
        """Should truncate string values > 1000 chars with ellipsis."""
        long_value = "x" * 2000
        mock_provider = MagicMock()
        mock_provider.preview_results.return_value = {
            "columns": ["data"],
            "column_types": ["VARCHAR"],
            "rows": [[long_value]],
        }
        mock_get_provider.return_value = mock_provider

        # Create a mock pipeline for runtime resolution
        mock_pipeline = MagicMock(spec=Pipeline)
        mock_pipeline.drafts = [{"config": {}, "nodes": [], "connections": []}]
        mock_pipeline.deleted_at = None

        def query_side_effect(model):
            q = MagicMock()
            f = MagicMock()
            if model == TransferRun:
                f.first.return_value = mock_transfer_run
            elif model == Pipeline:
                f.first.return_value = mock_pipeline
            elif model == SystemRuntime:
                f.first.return_value = mock_runtime
            else:
                f.first.return_value = None
            f.filter.return_value = f
            q.filter.return_value = f
            return q

        mock_db = MagicMock()
        mock_db.query.side_effect = query_side_effect

        result = await get_node_preview(
            id=str(pipeline_id),
            run_id=str(run_id),
            node_id="node_a",
            limit=100,
            ctx=mock_ctx,
            db=mock_db,
        )

        assert result.rows[0][0] == "x" * 1000 + "\u2026"
        assert result.truncated is True


class TestGetPipelineRunPreview:
    """Tests for GET /{id}/runs/{run_id}/preview."""

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.get_runtime_provider")
    async def test_returns_preview_for_last_node(
        self, mock_get_provider, mock_ctx, pipeline_id, run_id, mock_transfer_run, mock_pipeline, mock_runtime
    ):
        """Should return preview for the last node in topological order."""
        mock_provider = MagicMock()
        mock_provider.preview_results.return_value = {
            "columns": ["result"],
            "column_types": ["VARCHAR"],
            "rows": [["final_output"]],
        }
        mock_get_provider.return_value = mock_provider

        def query_side_effect(model):
            q = MagicMock()
            f = MagicMock()
            if model == TransferRun:
                f.first.return_value = mock_transfer_run
            elif model == Pipeline:
                f.first.return_value = mock_pipeline
            elif model == SystemRuntime:
                f.first.return_value = mock_runtime
            else:
                f.first.return_value = None
            f.filter.return_value = f
            q.filter.return_value = f
            return q

        mock_db = MagicMock()
        mock_db.query.side_effect = query_side_effect

        result = await get_pipeline_run_preview(
            id=str(pipeline_id),
            run_id=str(run_id),
            limit=100,
            ctx=mock_ctx,
            db=mock_db,
        )

        assert result.columns == ["result"]
        assert result.column_types == ["VARCHAR"]
        assert result.rows == [["final_output"]]
        assert result.node_id == "node_c"  # Last node in topological order
        # preview_results should be called with the last node's query_id
        mock_provider.preview_results.assert_called_once_with(
            query_id="query_id_c", node_id="node_c", limit=100
        )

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
            await get_pipeline_run_preview(
                id=str(pipeline_id),
                run_id=str(run_id),
                limit=100,
                ctx=mock_ctx,
                db=mock_db,
            )

        assert exc_info.value.status_code == 404
        assert "Transfer run not found" in exc_info.value.detail

    @pytest.mark.asyncio
    async def test_returns_404_when_last_node_has_no_query_id(
        self, mock_ctx, pipeline_id, run_id, mock_pipeline
    ):
        """Should return 404 when the last node has no stored query_id."""
        mock_run = MagicMock(spec=TransferRun)
        mock_run.id = run_id
        mock_run.workspace_id = mock_ctx.workspace_id
        mock_run.runner_type = "pipeline"
        mock_run.runner_id = pipeline_id
        # node_c (last in topo order) has no query_id
        mock_run.metrics = {"query_ids": {"node_a": "query_id_a", "node_b": "query_id_b"}}
        mock_run.deleted_at = None

        def query_side_effect(model):
            q = MagicMock()
            f = MagicMock()
            if model == TransferRun:
                f.first.return_value = mock_run
            elif model == Pipeline:
                f.first.return_value = mock_pipeline
            else:
                f.first.return_value = None
            f.filter.return_value = f
            q.filter.return_value = f
            return q

        mock_db = MagicMock()
        mock_db.query.side_effect = query_side_effect

        with pytest.raises(Exception) as exc_info:
            await get_pipeline_run_preview(
                id=str(pipeline_id),
                run_id=str(run_id),
                limit=100,
                ctx=mock_ctx,
                db=mock_db,
            )

        assert exc_info.value.status_code == 404
        assert "No execution data available for node" in exc_info.value.detail

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.get_runtime_provider")
    async def test_respects_limit_parameter(
        self, mock_get_provider, mock_ctx, pipeline_id, run_id, mock_transfer_run, mock_pipeline, mock_runtime
    ):
        """Should pass the limit parameter to the runtime provider."""
        mock_provider = MagicMock()
        mock_provider.preview_results.return_value = {
            "columns": ["id"],
            "column_types": ["INTEGER"],
            "rows": [[1], [2], [3]],
        }
        mock_get_provider.return_value = mock_provider

        def query_side_effect(model):
            q = MagicMock()
            f = MagicMock()
            if model == TransferRun:
                f.first.return_value = mock_transfer_run
            elif model == Pipeline:
                f.first.return_value = mock_pipeline
            elif model == SystemRuntime:
                f.first.return_value = mock_runtime
            else:
                f.first.return_value = None
            f.filter.return_value = f
            q.filter.return_value = f
            return q

        mock_db = MagicMock()
        mock_db.query.side_effect = query_side_effect

        result = await get_pipeline_run_preview(
            id=str(pipeline_id),
            run_id=str(run_id),
            limit=50,
            ctx=mock_ctx,
            db=mock_db,
        )

        mock_provider.preview_results.assert_called_once_with(
            query_id="query_id_c", node_id="node_c", limit=50
        )
