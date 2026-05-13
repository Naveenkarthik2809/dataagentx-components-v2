"""
Unit tests for single-node execution endpoint.

Tests cover:
- POST /{id}/nodes/{node_id}/execute — execute a single node in isolation
- 404 when pipeline not found
- 404 when node_id not in pipeline drafts
- 422 when node has no component code
- Successful execution with preview data
- Failed execution returns error details
"""

import uuid
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from app.models.pipeline_components import PipelineComponent
from app.models.pipelines import Pipeline
from app.schemas.execution import SingleNodeExecutionResponse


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
def mock_ctx(workspace_id, actor_id):
    """Create a mock WorkspaceContext."""
    ctx = MagicMock()
    ctx.workspace_id = workspace_id
    ctx.user = MagicMock()
    ctx.user.user_id = actor_id
    return ctx


@pytest.fixture
def mock_pipeline(workspace_id, pipeline_id):
    """Create a mock Pipeline with drafts containing nodes."""
    pipeline = MagicMock(spec=Pipeline)
    pipeline.id = pipeline_id
    pipeline.workspace_id = workspace_id
    pipeline.deleted_at = None
    pipeline.drafts = [
        {
            "nodes": [
                {"id": "node_1", "type": "source", "label": "Source Node"},
                {"id": "node_2", "type": "transform", "label": "Transform Node"},
                {"id": "node_3", "type": "destination", "label": "Dest Node"},
            ],
            "connections": [
                {"source": "node_1", "target": "node_2"},
                {"source": "node_2", "target": "node_3"},
            ],
        }
    ]
    return pipeline


@pytest.fixture
def mock_component(workspace_id, pipeline_id):
    """Create a mock PipelineComponent."""
    component = MagicMock(spec=PipelineComponent)
    component.id = uuid.uuid4()
    component.workspace_id = workspace_id
    component.pipeline_id = pipeline_id
    component.node_id = "node_2"
    component.code = "SELECT * FROM orders WHERE status = 'active'"
    component.language = "sql"
    component.config = {}
    component.node_timeout_ms = None
    component.created_at = datetime.now(timezone.utc)
    component.updated_at = datetime.now(timezone.utc)
    component.deleted_at = None
    return component


def _setup_mock_db_for_pipeline(mock_db, pipeline_result, component_result=None):
    """Helper to set up mock DB query chains for pipeline and component lookups."""
    # We need to handle multiple query() calls with different models
    call_count = [0]

    def query_side_effect(model):
        mock_query = MagicMock()
        mock_filter = MagicMock()

        if model == Pipeline:
            mock_filter.first.return_value = pipeline_result
        elif model == PipelineComponent:
            mock_filter.first.return_value = component_result
        else:
            mock_filter.first.return_value = None

        mock_query.filter.return_value = mock_filter
        return mock_query

    mock_db.query.side_effect = query_side_effect


class TestExecuteSingleNode:
    """Tests for POST /{id}/nodes/{node_id}/execute."""

    @pytest.mark.asyncio
    async def test_returns_404_when_pipeline_not_found(self, mock_ctx, pipeline_id):
        """Should return 404 when pipeline does not exist or doesn't belong to workspace."""
        from app.routers.pipelines import execute_single_node

        mock_db = MagicMock()
        _setup_mock_db_for_pipeline(mock_db, pipeline_result=None)

        with pytest.raises(HTTPException) as exc_info:
            await execute_single_node(
                id=str(pipeline_id),
                node_id="node_1",
                ctx=mock_ctx,
                db=mock_db,
            )

        assert exc_info.value.status_code == 404
        assert "Pipeline not found" in exc_info.value.detail

    @pytest.mark.asyncio
    async def test_returns_404_when_pipeline_has_no_drafts(self, mock_ctx, pipeline_id, workspace_id):
        """Should return 404 when pipeline has empty drafts."""
        from app.routers.pipelines import execute_single_node

        pipeline = MagicMock(spec=Pipeline)
        pipeline.id = pipeline_id
        pipeline.workspace_id = workspace_id
        pipeline.deleted_at = None
        pipeline.drafts = []

        mock_db = MagicMock()
        _setup_mock_db_for_pipeline(mock_db, pipeline_result=pipeline)

        with pytest.raises(HTTPException) as exc_info:
            await execute_single_node(
                id=str(pipeline_id),
                node_id="node_1",
                ctx=mock_ctx,
                db=mock_db,
            )

        assert exc_info.value.status_code == 404
        assert "not found in pipeline drafts" in exc_info.value.detail

    @pytest.mark.asyncio
    async def test_returns_404_when_node_not_in_drafts(self, mock_ctx, pipeline_id, mock_pipeline):
        """Should return 404 when node_id does not exist in the pipeline's active draft."""
        from app.routers.pipelines import execute_single_node

        mock_db = MagicMock()
        _setup_mock_db_for_pipeline(mock_db, pipeline_result=mock_pipeline)

        with pytest.raises(HTTPException) as exc_info:
            await execute_single_node(
                id=str(pipeline_id),
                node_id="nonexistent_node",
                ctx=mock_ctx,
                db=mock_db,
            )

        assert exc_info.value.status_code == 404
        assert "nonexistent_node" in exc_info.value.detail
        assert "not found in pipeline drafts" in exc_info.value.detail

    @pytest.mark.asyncio
    async def test_returns_422_when_node_has_no_code(self, mock_ctx, pipeline_id, mock_pipeline):
        """Should return 422 when node exists but has no component code."""
        from app.routers.pipelines import execute_single_node

        mock_db = MagicMock()
        _setup_mock_db_for_pipeline(
            mock_db, pipeline_result=mock_pipeline, component_result=None
        )

        with pytest.raises(HTTPException) as exc_info:
            await execute_single_node(
                id=str(pipeline_id),
                node_id="node_2",
                ctx=mock_ctx,
                db=mock_db,
            )

        assert exc_info.value.status_code == 422
        assert "no component code" in exc_info.value.detail

    @pytest.mark.asyncio
    @patch("app.routers.pipelines._build_execution_orchestrator")
    @patch("app.routers.pipelines.get_runtime_provider")
    async def test_successful_execution_returns_result(
        self, mock_get_provider, mock_build_orchestrator,
        mock_ctx, pipeline_id, mock_pipeline, mock_component
    ):
        """Should execute the node and return success with preview data."""
        from app.routers.pipelines import execute_single_node

        # Setup mock orchestrator and runtime
        mock_orchestrator = MagicMock()
        mock_runtime = MagicMock()
        mock_runtime.runtime_type = "snowflake"
        mock_runtime.config = {}
        mock_orchestrator._resolve_runtime.return_value = mock_runtime
        mock_build_orchestrator.return_value = mock_orchestrator

        # Setup mock provider
        mock_provider = MagicMock()
        mock_provider.execute_query.return_value = {
            "query_ids": {"node_2": "query-abc-123"}
        }
        mock_provider.preview_results.return_value = {
            "columns": ["id", "name", "status"],
            "column_types": ["INTEGER", "VARCHAR", "VARCHAR"],
            "rows": [[1, "Order A", "active"], [2, "Order B", "active"]],
        }
        mock_get_provider.return_value = mock_provider

        mock_db = MagicMock()
        _setup_mock_db_for_pipeline(
            mock_db, pipeline_result=mock_pipeline, component_result=mock_component
        )

        result = await execute_single_node(
            id=str(pipeline_id),
            node_id="node_2",
            ctx=mock_ctx,
            db=mock_db,
        )

        assert result.status == "success"
        assert result.node_id == "node_2"
        assert result.output_ref == "query-abc-123"
        assert result.columns == ["id", "name", "status"]
        assert result.column_types == ["INTEGER", "VARCHAR", "VARCHAR"]
        assert result.rows == [[1, "Order A", "active"], [2, "Order B", "active"]]
        assert result.row_count == 2
        assert result.duration_ms >= 0
        assert result.error is None

    @pytest.mark.asyncio
    @patch("app.routers.pipelines._build_execution_orchestrator")
    @patch("app.routers.pipelines.get_runtime_provider")
    async def test_failed_execution_returns_error(
        self, mock_get_provider, mock_build_orchestrator,
        mock_ctx, pipeline_id, mock_pipeline, mock_component
    ):
        """Should return failed status with error message when execution fails."""
        from app.routers.pipelines import execute_single_node

        # Setup mock orchestrator and runtime
        mock_orchestrator = MagicMock()
        mock_runtime = MagicMock()
        mock_runtime.runtime_type = "snowflake"
        mock_runtime.config = {}
        mock_orchestrator._resolve_runtime.return_value = mock_runtime
        mock_build_orchestrator.return_value = mock_orchestrator

        # Setup mock provider that raises an error
        mock_provider = MagicMock()
        mock_provider.execute_query.side_effect = Exception("SQL compilation error: invalid identifier")
        mock_get_provider.return_value = mock_provider

        mock_db = MagicMock()
        _setup_mock_db_for_pipeline(
            mock_db, pipeline_result=mock_pipeline, component_result=mock_component
        )

        result = await execute_single_node(
            id=str(pipeline_id),
            node_id="node_2",
            ctx=mock_ctx,
            db=mock_db,
        )

        assert result.status == "failed"
        assert result.node_id == "node_2"
        assert result.duration_ms >= 0
        assert "SQL compilation error" in result.error

    @pytest.mark.asyncio
    @patch("app.routers.pipelines._build_execution_orchestrator")
    @patch("app.routers.pipelines.get_runtime_provider")
    async def test_execution_success_without_preview(
        self, mock_get_provider, mock_build_orchestrator,
        mock_ctx, pipeline_id, mock_pipeline, mock_component
    ):
        """Should return success even when preview data is unavailable."""
        from app.routers.pipelines import execute_single_node

        # Setup mock orchestrator and runtime
        mock_orchestrator = MagicMock()
        mock_runtime = MagicMock()
        mock_runtime.runtime_type = "snowflake"
        mock_runtime.config = {}
        mock_orchestrator._resolve_runtime.return_value = mock_runtime
        mock_build_orchestrator.return_value = mock_orchestrator

        # Setup mock provider — execution succeeds but preview fails
        mock_provider = MagicMock()
        mock_provider.execute_query.return_value = {
            "query_ids": {"node_2": "query-xyz-789"}
        }
        mock_provider.preview_results.side_effect = Exception("Preview unavailable")
        mock_get_provider.return_value = mock_provider

        mock_db = MagicMock()
        _setup_mock_db_for_pipeline(
            mock_db, pipeline_result=mock_pipeline, component_result=mock_component
        )

        result = await execute_single_node(
            id=str(pipeline_id),
            node_id="node_2",
            ctx=mock_ctx,
            db=mock_db,
        )

        assert result.status == "success"
        assert result.node_id == "node_2"
        assert result.output_ref == "query-xyz-789"
        assert result.columns == []
        assert result.rows == []
        assert result.error is None
