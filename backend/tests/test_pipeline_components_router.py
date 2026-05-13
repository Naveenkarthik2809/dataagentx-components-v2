"""
Unit tests for pipeline component endpoints.

Tests cover:
- GET /{id}/components — list all components for a pipeline
- GET /{id}/components/{node_id} — get single component
- PATCH /{id}/components/{node_id} — upsert component (create or update)
"""

import uuid
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from app.models.pipeline_components import PipelineComponent
from app.schemas.pipeline_components import PipelineComponentUpdate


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
def mock_component(workspace_id, pipeline_id):
    """Create a mock PipelineComponent."""
    component = MagicMock(spec=PipelineComponent)
    component.id = uuid.uuid4()
    component.workspace_id = workspace_id
    component.pipeline_id = pipeline_id
    component.node_id = "transform_orders"
    component.code = "SELECT * FROM orders"
    component.language = "sql"
    component.config = {}
    component.node_timeout_ms = None
    component.created_at = datetime.now(timezone.utc)
    component.updated_at = datetime.now(timezone.utc)
    component.created_by = uuid.uuid4()
    component.updated_by = uuid.uuid4()
    component.deleted_at = None
    return component


class TestListPipelineComponents:
    """Tests for GET /{id}/components."""

    @pytest.mark.asyncio
    async def test_list_returns_all_components(self, mock_ctx, pipeline_id, mock_component):
        """Should return all non-deleted components for the pipeline."""
        from app.routers.pipelines import list_pipeline_components

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.all.return_value = [mock_component]
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await list_pipeline_components(
            id=str(pipeline_id),
            ctx=mock_ctx,
            db=mock_db,
        )

        assert len(result) == 1
        assert result[0] == mock_component
        mock_db.query.assert_called_once_with(PipelineComponent)

    @pytest.mark.asyncio
    async def test_list_returns_empty_when_no_components(self, mock_ctx, pipeline_id):
        """Should return empty list when pipeline has no components."""
        from app.routers.pipelines import list_pipeline_components

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.all.return_value = []
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await list_pipeline_components(
            id=str(pipeline_id),
            ctx=mock_ctx,
            db=mock_db,
        )

        assert result == []


class TestGetPipelineComponent:
    """Tests for GET /{id}/components/{node_id}."""

    @pytest.mark.asyncio
    async def test_get_returns_component(self, mock_ctx, pipeline_id, mock_component):
        """Should return the component matching pipeline_id and node_id."""
        from app.routers.pipelines import get_pipeline_component

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_component
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await get_pipeline_component(
            id=str(pipeline_id),
            node_id="transform_orders",
            ctx=mock_ctx,
            db=mock_db,
        )

        assert result == mock_component

    @pytest.mark.asyncio
    async def test_get_raises_404_when_not_found(self, mock_ctx, pipeline_id):
        """Should raise 404 when component does not exist."""
        from app.routers.pipelines import get_pipeline_component

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = None
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        with pytest.raises(HTTPException) as exc_info:
            await get_pipeline_component(
                id=str(pipeline_id),
                node_id="nonexistent_node",
                ctx=mock_ctx,
                db=mock_db,
            )

        assert exc_info.value.status_code == 404
        assert "PipelineComponent not found" in exc_info.value.detail


class TestUpsertPipelineComponent:
    """Tests for PATCH /{id}/components/{node_id}."""

    @pytest.mark.asyncio
    async def test_upsert_updates_existing_component(
        self, mock_ctx, pipeline_id, mock_component, actor_id
    ):
        """Should update only provided fields when component exists."""
        from app.routers.pipelines import upsert_pipeline_component

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_component
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        body = PipelineComponentUpdate(code="SELECT id, name FROM orders WHERE active = true")

        result = await upsert_pipeline_component(
            id=str(pipeline_id),
            node_id="transform_orders",
            body=body,
            ctx=mock_ctx,
            db=mock_db,
        )

        # Should update the code field
        assert mock_component.code == "SELECT id, name FROM orders WHERE active = true"
        # Should update audit fields
        assert mock_component.updated_by == actor_id
        # Should commit
        mock_db.commit.assert_called_once()
        mock_db.refresh.assert_called_once_with(mock_component)

    @pytest.mark.asyncio
    async def test_upsert_creates_new_component_when_not_exists(
        self, mock_ctx, pipeline_id, workspace_id, actor_id
    ):
        """Should create a new component when none exists for the pipeline+node_id."""
        from app.routers.pipelines import upsert_pipeline_component

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = None  # No existing component
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        body = PipelineComponentUpdate(
            code="SELECT * FROM new_table",
            language="sql",
        )

        result = await upsert_pipeline_component(
            id=str(pipeline_id),
            node_id="new_node",
            body=body,
            ctx=mock_ctx,
            db=mock_db,
        )

        # Should add a new component to the session
        mock_db.add.assert_called_once()
        mock_db.commit.assert_called_once()

        # Verify the created component has correct attributes
        created_component = mock_db.add.call_args[0][0]
        assert created_component.pipeline_id == pipeline_id
        assert created_component.node_id == "new_node"
        assert created_component.workspace_id == workspace_id
        assert created_component.code == "SELECT * FROM new_table"
        assert created_component.language == "sql"
        assert created_component.created_by == actor_id
        assert created_component.updated_by == actor_id

    @pytest.mark.asyncio
    async def test_upsert_partial_update_preserves_unpatched_fields(
        self, mock_ctx, pipeline_id, mock_component
    ):
        """Should not overwrite fields not included in the request body."""
        from app.routers.pipelines import upsert_pipeline_component

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_component
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        # Only update language, leave code unchanged
        body = PipelineComponentUpdate(language="python")

        original_code = mock_component.code

        await upsert_pipeline_component(
            id=str(pipeline_id),
            node_id="transform_orders",
            body=body,
            ctx=mock_ctx,
            db=mock_db,
        )

        # Language should be updated
        assert mock_component.language == "python"
        # Code should remain unchanged
        assert mock_component.code == original_code

    @pytest.mark.asyncio
    async def test_upsert_with_empty_body_creates_minimal_component(
        self, mock_ctx, pipeline_id, workspace_id, actor_id
    ):
        """Should create component with defaults when body has no fields set."""
        from app.routers.pipelines import upsert_pipeline_component

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = None
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        # Empty body — no fields set
        body = PipelineComponentUpdate()

        await upsert_pipeline_component(
            id=str(pipeline_id),
            node_id="empty_node",
            body=body,
            ctx=mock_ctx,
            db=mock_db,
        )

        mock_db.add.assert_called_once()
        created_component = mock_db.add.call_args[0][0]
        assert created_component.pipeline_id == pipeline_id
        assert created_component.node_id == "empty_node"
        assert created_component.workspace_id == workspace_id
