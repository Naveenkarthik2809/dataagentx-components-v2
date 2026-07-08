"""
Unit tests for GitSyncService.pipeline_pull method.

Tests cover:
- Successful pull with no conflicts (applies changes)
- Pull with conflicts detected (returns ConflictSection list)
- Pipeline not found
- Pipeline project has no git config
- No provider config for workspace
- Remote read failure
"""

import uuid
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.services.git_sync.models import (
    BranchInfo,
    ConflictSection,
    DeserializationResult,
    PullResult,
)
from app.services.git_sync.service import GitSyncService, GitSyncServiceError


# ─── Helpers ─────────────────────────────────────────────────────────────────


def _make_config_record(provider="github", repo_owner="test-org"):
    """Create a mock WorkspaceServiceConfig record."""
    record = MagicMock()
    record.config = {
        "provider": provider,
        "repo_owner": repo_owner,
        "repo_name": "my-pipeline",
        "api_base_url": None,
    }
    record.credentials = {"access_token": "fake-token-for-testing"}
    record.status = "active"
    record.deleted_at = None
    return record


def _make_pipeline(pipeline_id=None, project_id=None):
    """Create a mock Pipeline entity."""
    pipeline = MagicMock()
    pipeline.id = pipeline_id or uuid.uuid4()
    pipeline.pipeline_project_id = project_id or uuid.uuid4()
    pipeline.workspace_id = uuid.uuid4()
    pipeline.name = "my-pipeline"
    pipeline.deleted_at = None
    return pipeline


def _make_pipeline_project(project_id=None, workspace_id=None):
    """Create a mock PipelineProject entity."""
    project = MagicMock()
    project.id = project_id or uuid.uuid4()
    project.workspace_id = workspace_id or uuid.uuid4()
    project.repository_url = "https://github.com/test-org/my-pipeline"
    project.git_provider = "github"
    project.deleted_at = None
    return project


def _make_service(db_session=None) -> GitSyncService:
    """Create a GitSyncService with a mocked DB session."""
    db = db_session or MagicMock()
    service = GitSyncService(db)
    return service


def _setup_db_queries(service, pipeline, pipeline_project):
    """Configure DB mock to return pipeline and project from queries."""
    # Chain .query().filter().first() for Pipeline
    pipeline_query = MagicMock()
    pipeline_query.filter.return_value.first.return_value = pipeline

    # Chain .query().filter().first() for PipelineProject
    project_query = MagicMock()
    project_query.filter.return_value.first.return_value = pipeline_project

    def query_side_effect(model):
        model_name = model.__name__ if hasattr(model, "__name__") else str(model)
        if "Pipeline" == model_name:
            return pipeline_query
        elif "PipelineProject" == model_name:
            return project_query
        return MagicMock()

    service.db.query.side_effect = query_side_effect


# ─── Tests ────────────────────────────────────────────────────────────────────


class TestPipelinePullValidation:
    """Tests for validation in pipeline_pull."""

    @pytest.mark.asyncio
    async def test_pipeline_not_found_raises_error(self):
        """Should raise error if pipeline_id doesn't exist."""
        service = _make_service()

        # Pipeline query returns None
        service.db.query.return_value.filter.return_value.first.return_value = None

        with pytest.raises(GitSyncServiceError, match="not found"):
            await service.pipeline_pull(
                pipeline_id=uuid.uuid4(),
                branch="main",
            )

    @pytest.mark.asyncio
    async def test_pipeline_without_project_raises_error(self):
        """Should raise error if pipeline has no project association."""
        service = _make_service()

        pipeline = _make_pipeline()
        pipeline.pipeline_project_id = None
        service.db.query.return_value.filter.return_value.first.return_value = pipeline

        with pytest.raises(GitSyncServiceError, match="no associated project"):
            await service.pipeline_pull(
                pipeline_id=pipeline.id,
                branch="main",
            )

    @pytest.mark.asyncio
    async def test_project_without_repo_url_raises_error(self):
        """Should raise error if project has no repository_url."""
        service = _make_service()

        pipeline = _make_pipeline()
        pipeline_project = _make_pipeline_project(
            project_id=pipeline.pipeline_project_id,
            workspace_id=pipeline.workspace_id,
        )
        pipeline_project.repository_url = None
        pipeline_project.git_provider = None

        _setup_db_queries(service, pipeline, pipeline_project)

        with pytest.raises(GitSyncServiceError, match="no Git repository configured"):
            await service.pipeline_pull(
                pipeline_id=pipeline.id,
                branch="main",
            )

    @pytest.mark.asyncio
    async def test_no_provider_config_raises_error(self):
        """Should raise error if no workspace service config found."""
        service = _make_service()

        pipeline = _make_pipeline()
        pipeline_project = _make_pipeline_project(
            project_id=pipeline.pipeline_project_id,
            workspace_id=pipeline.workspace_id,
        )

        _setup_db_queries(service, pipeline, pipeline_project)
        service._get_config_record_for_provider = MagicMock(return_value=None)

        with pytest.raises(GitSyncServiceError, match="No active github configuration"):
            await service.pipeline_pull(
                pipeline_id=pipeline.id,
                branch="main",
            )


class TestPipelinePullNoConflicts:
    """Tests for successful pull without conflicts."""

    @pytest.mark.asyncio
    async def test_pull_no_conflicts_returns_import_result(self):
        """Pull with no conflicts should return PullResult with import_result."""
        from app.services.git_sync.clients.github_client import GitHubAPIError

        service = _make_service()

        pipeline = _make_pipeline()
        pipeline_project = _make_pipeline_project(
            project_id=pipeline.pipeline_project_id,
            workspace_id=pipeline.workspace_id,
        )

        _setup_db_queries(service, pipeline, pipeline_project)

        record = _make_config_record()
        service._get_config_record_for_provider = MagicMock(return_value=record)

        mock_client = AsyncMock()
        mock_client.get_file_tree = AsyncMock(return_value=[
            {"path": "pipelines/my-pipeline/metadata.yaml", "type": "file", "sha": "abc", "size": 100},
            {"path": "pipelines/my-pipeline/nodes.yaml", "type": "file", "sha": "def", "size": 50},
        ])

        # Lock file read raises GitHubAPIError (file not found), entity files return content
        async def get_file_content_side_effect(branch, path):
            from app.services.git_sync.utils.lock_file import LockFileManager
            if path == LockFileManager.LOCK_FILE_PATH:
                raise GitHubAPIError("Not found", status_code=404)
            if "metadata" in path:
                return "kind: pipeline\nname: my-pipeline\nversion: '1.0'"
            if "nodes" in path:
                return "nodes: []"
            return ""

        mock_client.get_file_content = AsyncMock(side_effect=get_file_content_side_effect)
        mock_client.list_branches = AsyncMock(return_value=[
            BranchInfo(name="main", last_commit_sha="sha123"),
        ])
        mock_client.detect_conflicts = AsyncMock(return_value=[])

        with patch("app.services.git_sync.service.build_git_client", return_value=mock_client):
            result = await service.pipeline_pull(
                pipeline_id=pipeline.id,
                branch="main",
            )

        assert isinstance(result, PullResult)
        assert result.has_conflicts is False
        assert result.conflicts == []
        assert result.import_result is not None

    @pytest.mark.asyncio
    async def test_pull_no_conflicts_calls_detect_conflicts(self):
        """Pull should call detect_conflicts on the client."""
        from app.services.git_sync.clients.github_client import GitHubAPIError

        service = _make_service()

        pipeline = _make_pipeline()
        pipeline_project = _make_pipeline_project(
            project_id=pipeline.pipeline_project_id,
            workspace_id=pipeline.workspace_id,
        )

        _setup_db_queries(service, pipeline, pipeline_project)

        record = _make_config_record()
        service._get_config_record_for_provider = MagicMock(return_value=record)

        mock_client = AsyncMock()
        mock_client.get_file_tree = AsyncMock(return_value=[])
        mock_client.get_file_content = AsyncMock(
            side_effect=GitHubAPIError("Not found", status_code=404)
        )
        mock_client.list_branches = AsyncMock(return_value=[
            BranchInfo(name="main", last_commit_sha="sha123"),
        ])
        mock_client.detect_conflicts = AsyncMock(return_value=[])

        with patch("app.services.git_sync.service.build_git_client", return_value=mock_client):
            result = await service.pipeline_pull(
                pipeline_id=pipeline.id,
                branch="feature-branch",
            )

        # detect_conflicts should be called with (branch, base_branch, path_prefix)
        mock_client.detect_conflicts.assert_called_once_with("feature-branch", "main", "")
        assert result.has_conflicts is False


class TestPipelinePullWithConflicts:
    """Tests for pull with conflicts detected."""

    @pytest.mark.asyncio
    async def test_pull_with_conflicts_returns_conflict_sections(self):
        """Pull with conflicts should return PullResult with conflict sections."""
        service = _make_service()

        pipeline = _make_pipeline()
        pipeline_project = _make_pipeline_project(
            project_id=pipeline.pipeline_project_id,
            workspace_id=pipeline.workspace_id,
        )

        _setup_db_queries(service, pipeline, pipeline_project)

        record = _make_config_record()
        service._get_config_record_for_provider = MagicMock(return_value=record)

        mock_client = AsyncMock()
        mock_client.get_file_tree = AsyncMock(return_value=[
            {"path": "pipelines/my-pipeline/metadata.yaml", "type": "file", "sha": "abc", "size": 100},
        ])
        mock_client.get_file_content = AsyncMock(return_value="remote: content\nversion: 2.0")
        mock_client.list_branches = AsyncMock(return_value=[
            BranchInfo(name="main", last_commit_sha="sha123"),
        ])
        mock_client.detect_conflicts = AsyncMock(return_value=[
            {
                "path": "pipelines/my-pipeline/metadata.yaml",
                "conflict_type": "both_modified",
                "base_sha": "abc123",
                "head_sha": "def456",
            },
        ])

        # Mock the serializer to provide "ours" content
        mock_serializer = MagicMock()
        mock_serialized_file = MagicMock()
        mock_serialized_file.relative_path = "pipelines/my-pipeline/metadata.yaml"
        mock_serialized_file.content = "local: content\nversion: 1.0"
        mock_serialized_file.extension = ".yaml"

        mock_serialization_result = MagicMock()
        mock_serialization_result.files = [mock_serialized_file]
        mock_serializer.serialize.return_value = mock_serialization_result
        service.serializer_registry.get = MagicMock(return_value=mock_serializer)

        with patch("app.services.git_sync.service.build_git_client", return_value=mock_client):
            result = await service.pipeline_pull(
                pipeline_id=pipeline.id,
                branch="feature-branch",
            )

        assert isinstance(result, PullResult)
        assert result.has_conflicts is True
        assert result.import_result is None
        assert len(result.conflicts) == 1

        conflict = result.conflicts[0]
        assert isinstance(conflict, ConflictSection)
        assert conflict.file_path == "pipelines/my-pipeline/metadata.yaml"
        assert conflict.ours == "local: content\nversion: 1.0"
        assert conflict.theirs == "remote: content\nversion: 2.0"
        assert conflict.section_name == "metadata.yaml"

    @pytest.mark.asyncio
    async def test_pull_with_multiple_conflicts(self):
        """Pull with multiple conflicts should return all conflict sections."""
        service = _make_service()

        pipeline = _make_pipeline()
        pipeline_project = _make_pipeline_project(
            project_id=pipeline.pipeline_project_id,
            workspace_id=pipeline.workspace_id,
        )

        _setup_db_queries(service, pipeline, pipeline_project)

        record = _make_config_record()
        service._get_config_record_for_provider = MagicMock(return_value=record)

        mock_client = AsyncMock()
        mock_client.get_file_tree = AsyncMock(return_value=[
            {"path": "pipelines/my-pipeline/metadata.yaml", "type": "file", "sha": "a", "size": 100},
            {"path": "pipelines/my-pipeline/nodes.yaml", "type": "file", "sha": "b", "size": 50},
        ])

        # Return different content for each file
        async def get_file_content_side_effect(branch, path):
            from app.services.git_sync.clients.github_client import GitHubAPIError
            from app.services.git_sync.utils.lock_file import LockFileManager
            if path == LockFileManager.LOCK_FILE_PATH:
                raise GitHubAPIError("Not found", status_code=404)
            if "metadata" in path:
                return "remote metadata content"
            elif "nodes" in path:
                return "remote nodes content"
            return ""

        mock_client.get_file_content = AsyncMock(side_effect=get_file_content_side_effect)
        mock_client.list_branches = AsyncMock(return_value=[
            BranchInfo(name="main", last_commit_sha="sha123"),
        ])
        mock_client.detect_conflicts = AsyncMock(return_value=[
            {"path": "pipelines/my-pipeline/metadata.yaml", "conflict_type": "both_modified"},
            {"path": "pipelines/my-pipeline/nodes.yaml", "conflict_type": "both_modified"},
        ])

        # Mock serializer
        mock_serializer = MagicMock()
        mock_metadata_file = MagicMock()
        mock_metadata_file.relative_path = "pipelines/my-pipeline/metadata.yaml"
        mock_metadata_file.content = "local metadata"
        mock_metadata_file.extension = ".yaml"

        mock_nodes_file = MagicMock()
        mock_nodes_file.relative_path = "pipelines/my-pipeline/nodes.yaml"
        mock_nodes_file.content = "local nodes"
        mock_nodes_file.extension = ".yaml"

        mock_serialization_result = MagicMock()
        mock_serialization_result.files = [mock_metadata_file, mock_nodes_file]
        mock_serializer.serialize.return_value = mock_serialization_result
        service.serializer_registry.get = MagicMock(return_value=mock_serializer)

        with patch("app.services.git_sync.service.build_git_client", return_value=mock_client):
            result = await service.pipeline_pull(
                pipeline_id=pipeline.id,
                branch="feature-branch",
            )

        assert result.has_conflicts is True
        assert len(result.conflicts) == 2
        assert result.conflicts[0].file_path == "pipelines/my-pipeline/metadata.yaml"
        assert result.conflicts[1].file_path == "pipelines/my-pipeline/nodes.yaml"

    @pytest.mark.asyncio
    async def test_pull_conflicts_does_not_apply_changes(self):
        """Pull with conflicts should NOT apply changes (import_result is None)."""
        from app.services.git_sync.clients.github_client import GitHubAPIError

        service = _make_service()

        pipeline = _make_pipeline()
        pipeline_project = _make_pipeline_project(
            project_id=pipeline.pipeline_project_id,
            workspace_id=pipeline.workspace_id,
        )

        _setup_db_queries(service, pipeline, pipeline_project)

        record = _make_config_record()
        service._get_config_record_for_provider = MagicMock(return_value=record)

        mock_client = AsyncMock()
        mock_client.get_file_tree = AsyncMock(return_value=[])

        async def get_file_content_side_effect(branch, path):
            from app.services.git_sync.utils.lock_file import LockFileManager
            if path == LockFileManager.LOCK_FILE_PATH:
                raise GitHubAPIError("Not found", status_code=404)
            return "remote content"

        mock_client.get_file_content = AsyncMock(side_effect=get_file_content_side_effect)
        mock_client.list_branches = AsyncMock(return_value=[
            BranchInfo(name="main", last_commit_sha="sha123"),
        ])
        mock_client.detect_conflicts = AsyncMock(return_value=[
            {"path": "pipelines/my-pipeline/metadata.yaml", "conflict_type": "both_modified"},
        ])

        # Mock serializer
        mock_serializer = MagicMock()
        mock_file = MagicMock()
        mock_file.relative_path = "pipelines/my-pipeline/metadata.yaml"
        mock_file.content = "local content"
        mock_file.extension = ".yaml"
        mock_serialization_result = MagicMock()
        mock_serialization_result.files = [mock_file]
        mock_serializer.serialize.return_value = mock_serialization_result
        service.serializer_registry.get = MagicMock(return_value=mock_serializer)

        with patch("app.services.git_sync.service.build_git_client", return_value=mock_client):
            result = await service.pipeline_pull(
                pipeline_id=pipeline.id,
                branch="dev",
            )

        assert result.has_conflicts is True
        assert result.import_result is None


class TestPipelinePullRemoteErrors:
    """Tests for handling remote read failures during pull."""

    @pytest.mark.asyncio
    async def test_pull_remote_read_failure_raises_error(self):
        """Should raise error if get_file_tree fails."""
        from app.services.git_sync.clients.github_client import GitHubAPIError

        service = _make_service()

        pipeline = _make_pipeline()
        pipeline_project = _make_pipeline_project(
            project_id=pipeline.pipeline_project_id,
            workspace_id=pipeline.workspace_id,
        )

        _setup_db_queries(service, pipeline, pipeline_project)

        record = _make_config_record()
        service._get_config_record_for_provider = MagicMock(return_value=record)

        mock_client = AsyncMock()
        mock_client.get_file_tree = AsyncMock(
            side_effect=GitHubAPIError("Not found", status_code=404)
        )

        with patch("app.services.git_sync.service.build_git_client", return_value=mock_client):
            with pytest.raises(GitSyncServiceError, match="Failed to read repository"):
                await service.pipeline_pull(
                    pipeline_id=pipeline.id,
                    branch="main",
                )
