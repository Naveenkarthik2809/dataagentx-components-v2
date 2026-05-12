"""
Unit tests for pipeline execution history endpoint.

Tests cover:
- GET /{id}/runs — list TransferRun records for a pipeline
- Filtering by status, triggered_by, mode, date range
- Sorting by started_at (asc/desc)
- Pagination support
"""

import uuid
from datetime import datetime, timezone, timedelta
from unittest.mock import MagicMock, patch

import pytest

from app.core.pagination import PaginationParams
from app.models.data import TransferRun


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
def mock_transfer_run(workspace_id, pipeline_id):
    """Create a mock TransferRun."""
    run = MagicMock(spec=TransferRun)
    run.id = uuid.uuid4()
    run.workspace_id = workspace_id
    run.runner_type = "pipeline"
    run.runner_id = pipeline_id
    run.status = "success"
    run.mode = "run"
    run.phase = "completed"
    run.started_at = datetime.now(timezone.utc)
    run.completed_at = datetime.now(timezone.utc)
    run.duration_ms = 5000
    run.triggered_by = "manual"
    run.metrics = {}
    run.tasks = []
    run.error = None
    run.created_at = datetime.now(timezone.utc)
    run.updated_at = datetime.now(timezone.utc)
    run.created_by = uuid.uuid4()
    run.updated_by = uuid.uuid4()
    run.deleted_at = None
    return run


@pytest.fixture
def pagination():
    return PaginationParams(page=1, page_size=20, mode="offset")


class TestListPipelineRuns:
    """Tests for GET /{id}/runs."""

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.paginate_query")
    async def test_list_returns_runs_for_pipeline(
        self, mock_paginate, mock_ctx, pipeline_id, mock_transfer_run, pagination
    ):
        """Should return TransferRun records for the specified pipeline."""
        from app.routers.pipelines import list_pipeline_runs

        mock_paginate.return_value = ([mock_transfer_run], MagicMock())

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_order = MagicMock()
        mock_filter.filter.return_value = mock_filter
        mock_filter.order_by.return_value = mock_order
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await list_pipeline_runs(
            id=str(pipeline_id),
            ctx=mock_ctx,
            pagination=pagination,
            db=mock_db,
        )

        assert len(result) == 1
        assert result[0] == mock_transfer_run
        mock_db.query.assert_called_once_with(TransferRun)

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.paginate_query")
    async def test_list_returns_empty_when_no_runs(
        self, mock_paginate, mock_ctx, pipeline_id, pagination
    ):
        """Should return empty list when pipeline has no runs."""
        from app.routers.pipelines import list_pipeline_runs

        mock_paginate.return_value = ([], MagicMock())

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_order = MagicMock()
        mock_filter.filter.return_value = mock_filter
        mock_filter.order_by.return_value = mock_order
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await list_pipeline_runs(
            id=str(pipeline_id),
            ctx=mock_ctx,
            pagination=pagination,
            db=mock_db,
        )

        assert result == []

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.paginate_query")
    async def test_list_filters_by_status(
        self, mock_paginate, mock_ctx, pipeline_id, mock_transfer_run, pagination
    ):
        """Should apply status filter when provided."""
        from app.routers.pipelines import list_pipeline_runs

        mock_paginate.return_value = ([mock_transfer_run], MagicMock())

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_order = MagicMock()
        # Each .filter() call returns the same mock to allow chaining
        mock_filter.filter.return_value = mock_filter
        mock_filter.order_by.return_value = mock_order
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await list_pipeline_runs(
            id=str(pipeline_id),
            ctx=mock_ctx,
            pagination=pagination,
            db=mock_db,
            status="success",
        )

        # Verify filter was called (status filter adds an additional .filter() call)
        assert mock_filter.filter.called
        assert len(result) == 1

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.paginate_query")
    async def test_list_filters_by_triggered_by(
        self, mock_paginate, mock_ctx, pipeline_id, mock_transfer_run, pagination
    ):
        """Should apply triggered_by filter when provided."""
        from app.routers.pipelines import list_pipeline_runs

        mock_paginate.return_value = ([mock_transfer_run], MagicMock())

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_order = MagicMock()
        mock_filter.filter.return_value = mock_filter
        mock_filter.order_by.return_value = mock_order
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await list_pipeline_runs(
            id=str(pipeline_id),
            ctx=mock_ctx,
            pagination=pagination,
            db=mock_db,
            triggered_by="schedule",
        )

        assert mock_filter.filter.called

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.paginate_query")
    async def test_list_filters_by_mode(
        self, mock_paginate, mock_ctx, pipeline_id, mock_transfer_run, pagination
    ):
        """Should apply mode filter when provided."""
        from app.routers.pipelines import list_pipeline_runs

        mock_paginate.return_value = ([mock_transfer_run], MagicMock())

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_order = MagicMock()
        mock_filter.filter.return_value = mock_filter
        mock_filter.order_by.return_value = mock_order
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await list_pipeline_runs(
            id=str(pipeline_id),
            ctx=mock_ctx,
            pagination=pagination,
            db=mock_db,
            mode="dry_run",
        )

        assert mock_filter.filter.called

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.paginate_query")
    async def test_list_filters_by_date_range(
        self, mock_paginate, mock_ctx, pipeline_id, mock_transfer_run, pagination
    ):
        """Should apply date range filters when provided."""
        from app.routers.pipelines import list_pipeline_runs

        mock_paginate.return_value = ([mock_transfer_run], MagicMock())

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_order = MagicMock()
        mock_filter.filter.return_value = mock_filter
        mock_filter.order_by.return_value = mock_order
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        started_after = datetime.now(timezone.utc) - timedelta(days=7)
        started_before = datetime.now(timezone.utc)

        result = await list_pipeline_runs(
            id=str(pipeline_id),
            ctx=mock_ctx,
            pagination=pagination,
            db=mock_db,
            started_after=started_after,
            started_before=started_before,
        )

        # Two additional filter calls for date range
        assert mock_filter.filter.call_count >= 2

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.paginate_query")
    async def test_list_sorts_descending_by_default(
        self, mock_paginate, mock_ctx, pipeline_id, mock_transfer_run, pagination
    ):
        """Should order by started_at descending when no sort param provided."""
        from app.routers.pipelines import list_pipeline_runs

        mock_paginate.return_value = ([mock_transfer_run], MagicMock())

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_order = MagicMock()
        mock_filter.filter.return_value = mock_filter
        mock_filter.order_by.return_value = mock_order
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        await list_pipeline_runs(
            id=str(pipeline_id),
            ctx=mock_ctx,
            pagination=pagination,
            db=mock_db,
            sort=None,
        )

        # order_by should be called (descending by default)
        mock_filter.order_by.assert_called_once()

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.paginate_query")
    async def test_list_sorts_ascending_when_specified(
        self, mock_paginate, mock_ctx, pipeline_id, mock_transfer_run, pagination
    ):
        """Should order by started_at ascending when sort='asc'."""
        from app.routers.pipelines import list_pipeline_runs

        mock_paginate.return_value = ([mock_transfer_run], MagicMock())

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_order = MagicMock()
        mock_filter.filter.return_value = mock_filter
        mock_filter.order_by.return_value = mock_order
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        await list_pipeline_runs(
            id=str(pipeline_id),
            ctx=mock_ctx,
            pagination=pagination,
            db=mock_db,
            sort="asc",
        )

        # order_by should be called (ascending)
        mock_filter.order_by.assert_called_once()

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.paginate_query")
    async def test_list_applies_all_filters_together(
        self, mock_paginate, mock_ctx, pipeline_id, mock_transfer_run, pagination
    ):
        """Should apply all filters simultaneously when all are provided."""
        from app.routers.pipelines import list_pipeline_runs

        mock_paginate.return_value = ([mock_transfer_run], MagicMock())

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_order = MagicMock()
        mock_filter.filter.return_value = mock_filter
        mock_filter.order_by.return_value = mock_order
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        started_after = datetime.now(timezone.utc) - timedelta(days=7)
        started_before = datetime.now(timezone.utc)

        result = await list_pipeline_runs(
            id=str(pipeline_id),
            ctx=mock_ctx,
            pagination=pagination,
            db=mock_db,
            status="failed",
            triggered_by="manual",
            mode="run",
            started_after=started_after,
            started_before=started_before,
            sort="desc",
        )

        # All 5 filters should be applied (status, triggered_by, mode, started_after, started_before)
        assert mock_filter.filter.call_count == 5
        assert mock_paginate.called
