"""
Unit tests for live logs streaming and persisted logs endpoints.

Tests cover:
- GET /{id}/runs/{run_id}/logs/stream — SSE streaming endpoint
  - Returns 404 when transfer run not found
  - Returns 404 when no query_ids in metrics
  - Streams log events from runtime provider
  - Emits 'complete' event when all queries finish
  - Emits 'error' event when runtime provider raises
  - Persists log entries to TransferRun.tasks
  - Handles client disconnect gracefully
- GET /{id}/runs/{run_id}/logs — persisted logs endpoint
  - Returns 404 when transfer run not found
  - Returns empty list when no tasks
  - Returns log entries from tasks array
"""

import json
import uuid
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.models.data import TransferRun
from app.models.system_runtimes import SystemRuntime
from app.routers.pipelines import (
    _log_event_generator,
    get_pipeline_run_logs,
    stream_pipeline_run_logs,
)
from app.schemas.execution import LogEntry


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
def mock_transfer_run_with_query_ids(workspace_id, pipeline_id, run_id):
    """Create a mock TransferRun with query_ids in metrics."""
    run = MagicMock(spec=TransferRun)
    run.id = run_id
    run.workspace_id = workspace_id
    run.runner_type = "pipeline"
    run.runner_id = pipeline_id
    run.status = "running"
    run.metrics = {
        "query_ids": {
            "node_a": "query_id_a",
            "node_b": "query_id_b",
        }
    }
    run.tasks = []
    run.deleted_at = None
    return run


@pytest.fixture
def mock_transfer_run_no_query_ids(workspace_id, pipeline_id, run_id):
    """Create a mock TransferRun without query_ids."""
    run = MagicMock(spec=TransferRun)
    run.id = run_id
    run.workspace_id = workspace_id
    run.runner_type = "pipeline"
    run.runner_id = pipeline_id
    run.status = "running"
    run.metrics = {}
    run.tasks = []
    run.deleted_at = None
    return run


@pytest.fixture
def mock_transfer_run_with_tasks(workspace_id, pipeline_id, run_id):
    """Create a mock TransferRun with persisted log entries in tasks."""
    run = MagicMock(spec=TransferRun)
    run.id = run_id
    run.workspace_id = workspace_id
    run.runner_type = "pipeline"
    run.runner_id = pipeline_id
    run.status = "success"
    run.metrics = {"query_ids": {"node_a": "query_id_a"}}
    run.tasks = [
        {
            "query_id": "query_id_a",
            "node_id": "node_a",
            "timestamp": "2024-01-15T10:00:00+00:00",
            "state": "RUNNING",
            "message": None,
        },
        {
            "query_id": "query_id_a",
            "node_id": "node_a",
            "timestamp": "2024-01-15T10:01:00+00:00",
            "state": "SUCCESS",
            "message": "Query completed successfully",
        },
    ]
    run.deleted_at = None
    return run


class TestGetPipelineRunLogs:
    """Tests for GET /{id}/runs/{run_id}/logs endpoint."""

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
            await get_pipeline_run_logs(
                id=str(pipeline_id),
                run_id=str(run_id),
                ctx=mock_ctx,
                db=mock_db,
            )

        assert exc_info.value.status_code == 404
        assert "Transfer run not found" in exc_info.value.detail

    @pytest.mark.asyncio
    async def test_returns_empty_list_when_no_tasks(
        self, mock_ctx, pipeline_id, run_id, mock_transfer_run_no_query_ids
    ):
        """Should return empty list when tasks array is empty."""
        mock_transfer_run_no_query_ids.tasks = []

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_transfer_run_no_query_ids
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await get_pipeline_run_logs(
            id=str(pipeline_id),
            run_id=str(run_id),
            ctx=mock_ctx,
            db=mock_db,
        )

        assert result == []

    @pytest.mark.asyncio
    async def test_returns_log_entries_from_tasks(
        self, mock_ctx, pipeline_id, run_id, mock_transfer_run_with_tasks
    ):
        """Should return log entries from the tasks array."""
        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_transfer_run_with_tasks
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        result = await get_pipeline_run_logs(
            id=str(pipeline_id),
            run_id=str(run_id),
            ctx=mock_ctx,
            db=mock_db,
        )

        assert len(result) == 2
        assert isinstance(result[0], LogEntry)
        assert result[0].query_id == "query_id_a"
        assert result[0].node_id == "node_a"
        assert result[0].state == "RUNNING"
        assert result[1].state == "SUCCESS"
        assert result[1].message == "Query completed successfully"


class TestStreamPipelineRunLogs:
    """Tests for GET /{id}/runs/{run_id}/logs/stream endpoint."""

    @pytest.mark.asyncio
    async def test_returns_404_when_run_not_found(self, mock_ctx, pipeline_id, run_id):
        """Should return 404 when the transfer run doesn't exist."""
        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = None
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        mock_request = MagicMock()

        with pytest.raises(Exception) as exc_info:
            await stream_pipeline_run_logs(
                id=str(pipeline_id),
                run_id=str(run_id),
                request=mock_request,
                ctx=mock_ctx,
                db=mock_db,
            )

        assert exc_info.value.status_code == 404
        assert "Transfer run not found" in exc_info.value.detail

    @pytest.mark.asyncio
    async def test_returns_404_when_no_query_ids(
        self, mock_ctx, pipeline_id, run_id, mock_transfer_run_no_query_ids
    ):
        """Should return 404 when no query_ids in metrics."""
        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_transfer_run_no_query_ids
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        mock_request = MagicMock()

        with pytest.raises(Exception) as exc_info:
            await stream_pipeline_run_logs(
                id=str(pipeline_id),
                run_id=str(run_id),
                request=mock_request,
                ctx=mock_ctx,
                db=mock_db,
            )

        assert exc_info.value.status_code == 404
        assert "No query IDs found" in exc_info.value.detail

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.EventSourceResponse")
    @patch("app.routers.pipelines._resolve_runtime_for_run")
    async def test_returns_sse_response_when_valid(
        self,
        mock_resolve_runtime,
        mock_event_source,
        mock_ctx,
        pipeline_id,
        run_id,
        mock_transfer_run_with_query_ids,
        mock_runtime,
    ):
        """Should return an EventSourceResponse when run has query_ids."""
        mock_resolve_runtime.return_value = mock_runtime
        mock_event_source.return_value = MagicMock()

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_filter = MagicMock()
        mock_filter.first.return_value = mock_transfer_run_with_query_ids
        mock_query.filter.return_value = mock_filter
        mock_db.query.return_value = mock_query

        mock_request = MagicMock()

        result = await stream_pipeline_run_logs(
            id=str(pipeline_id),
            run_id=str(run_id),
            request=mock_request,
            ctx=mock_ctx,
            db=mock_db,
        )

        # Verify EventSourceResponse was called
        mock_event_source.assert_called_once()
        mock_resolve_runtime.assert_called_once_with(
            mock_db, mock_transfer_run_with_query_ids, mock_ctx.workspace_id
        )


class TestLogEventGenerator:
    """Tests for the _log_event_generator async generator."""

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.get_runtime_provider")
    async def test_yields_log_events(
        self, mock_get_provider, mock_transfer_run_with_query_ids, mock_runtime
    ):
        """Should yield log events from the runtime provider."""
        # Create an async generator that yields log entries
        async def mock_stream(query_ids):
            yield {
                "query_id": "query_id_a",
                "node_id": "node_a",
                "timestamp": "2024-01-15T10:00:00+00:00",
                "state": "RUNNING",
                "message": None,
            }
            yield {
                "query_id": "query_id_a",
                "node_id": "node_a",
                "timestamp": "2024-01-15T10:01:00+00:00",
                "state": "SUCCESS",
                "message": "Done",
            }

        mock_provider = MagicMock()
        mock_provider.stream_execution_logs = mock_stream
        mock_get_provider.return_value = mock_provider

        mock_request = MagicMock()
        mock_request.is_disconnected = AsyncMock(return_value=False)

        mock_db = MagicMock()

        events = []
        async for event in _log_event_generator(
            mock_request, mock_transfer_run_with_query_ids, mock_runtime, mock_db
        ):
            events.append(event)

        # Should have 2 log events + 1 complete event
        assert len(events) == 3
        assert events[0]["event"] == "log"
        assert events[1]["event"] == "log"
        assert events[2]["event"] == "complete"

        # Verify log content
        log_data_0 = json.loads(events[0]["data"])
        assert log_data_0["node_id"] == "node_a"
        assert log_data_0["state"] == "RUNNING"

        log_data_1 = json.loads(events[1]["data"])
        assert log_data_1["state"] == "SUCCESS"
        assert log_data_1["message"] == "Done"

        # Verify complete event
        complete_data = json.loads(events[2]["data"])
        assert complete_data["message"] == "All queries completed"

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.get_runtime_provider")
    async def test_emits_error_event_on_exception(
        self, mock_get_provider, mock_transfer_run_with_query_ids, mock_runtime
    ):
        """Should emit an error event when the runtime provider raises."""
        async def mock_stream_error(query_ids):
            yield {
                "query_id": "query_id_a",
                "node_id": "node_a",
                "timestamp": "2024-01-15T10:00:00+00:00",
                "state": "RUNNING",
                "message": None,
            }
            raise RuntimeError("Connection lost to Snowflake")

        mock_provider = MagicMock()
        mock_provider.stream_execution_logs = mock_stream_error
        mock_get_provider.return_value = mock_provider

        mock_request = MagicMock()
        mock_request.is_disconnected = AsyncMock(return_value=False)

        mock_db = MagicMock()

        events = []
        async for event in _log_event_generator(
            mock_request, mock_transfer_run_with_query_ids, mock_runtime, mock_db
        ):
            events.append(event)

        # Should have 1 log event + 1 error event
        assert len(events) == 2
        assert events[0]["event"] == "log"
        assert events[1]["event"] == "error"

        error_data = json.loads(events[1]["data"])
        assert "Connection lost to Snowflake" in error_data["message"]

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.get_runtime_provider")
    async def test_persists_log_entries_to_tasks(
        self, mock_get_provider, mock_transfer_run_with_query_ids, mock_runtime
    ):
        """Should persist each log entry to TransferRun.tasks."""
        async def mock_stream(query_ids):
            yield {
                "query_id": "query_id_a",
                "node_id": "node_a",
                "timestamp": "2024-01-15T10:00:00+00:00",
                "state": "RUNNING",
                "message": None,
            }

        mock_provider = MagicMock()
        mock_provider.stream_execution_logs = mock_stream
        mock_get_provider.return_value = mock_provider

        mock_request = MagicMock()
        mock_request.is_disconnected = AsyncMock(return_value=False)

        mock_db = MagicMock()

        events = []
        async for event in _log_event_generator(
            mock_request, mock_transfer_run_with_query_ids, mock_runtime, mock_db
        ):
            events.append(event)

        # Verify db.commit was called to persist the log entry
        mock_db.commit.assert_called()

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.get_runtime_provider")
    async def test_handles_client_disconnect_gracefully(
        self, mock_get_provider, mock_transfer_run_with_query_ids, mock_runtime
    ):
        """Should continue persisting logs but stop yielding events on disconnect."""
        call_count = 0

        async def mock_stream(query_ids):
            yield {
                "query_id": "query_id_a",
                "node_id": "node_a",
                "timestamp": "2024-01-15T10:00:00+00:00",
                "state": "RUNNING",
                "message": None,
            }
            yield {
                "query_id": "query_id_a",
                "node_id": "node_a",
                "timestamp": "2024-01-15T10:01:00+00:00",
                "state": "SUCCESS",
                "message": "Done",
            }

        mock_provider = MagicMock()
        mock_provider.stream_execution_logs = mock_stream
        mock_get_provider.return_value = mock_provider

        # Client disconnects after first event
        mock_request = MagicMock()
        disconnect_responses = [False, True, True]
        mock_request.is_disconnected = AsyncMock(side_effect=disconnect_responses)

        mock_db = MagicMock()

        events = []
        async for event in _log_event_generator(
            mock_request, mock_transfer_run_with_query_ids, mock_runtime, mock_db
        ):
            events.append(event)

        # Should only yield the first log event (before disconnect)
        # The second log entry is still persisted but not yielded
        # No complete/error event since client is disconnected
        assert len(events) == 1
        assert events[0]["event"] == "log"

        # But db.commit should have been called for both entries (persistence continues)
        assert mock_db.commit.call_count >= 2

    @pytest.mark.asyncio
    @patch("app.routers.pipelines.get_runtime_provider")
    async def test_persists_error_entry_on_exception(
        self, mock_get_provider, mock_transfer_run_with_query_ids, mock_runtime
    ):
        """Should persist an error entry to tasks when an exception occurs."""
        async def mock_stream_error(query_ids):
            raise RuntimeError("Snowflake connection timeout")
            yield  # Make it an async generator  # noqa: E501

        mock_provider = MagicMock()
        mock_provider.stream_execution_logs = mock_stream_error
        mock_get_provider.return_value = mock_provider

        mock_request = MagicMock()
        mock_request.is_disconnected = AsyncMock(return_value=False)

        mock_db = MagicMock()

        events = []
        async for event in _log_event_generator(
            mock_request, mock_transfer_run_with_query_ids, mock_runtime, mock_db
        ):
            events.append(event)

        # Should emit an error event
        assert len(events) == 1
        assert events[0]["event"] == "error"

        # Verify error was persisted
        mock_db.commit.assert_called()
