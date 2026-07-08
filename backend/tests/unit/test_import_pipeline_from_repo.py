"""
Unit tests for GitSyncService.import_pipeline_from_repo method.

Tests the import-from-repository flow: get file tree → deserialize → resolve
identity → create pipeline entity → return ImportFromRepoResult.
"""

import uuid
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.services.git_sync.models import (
    BranchInfo,
    ChangeAction,
    DeserializationError,
    DeserializationResult,
    ImportFromRepoResult,
)
from app.services.git_sync.service import GitSyncService, GitSyncServiceError


@pytest.fixture
def mock_db():
    """Create a mock database session."""
    db = MagicMock()
    db.add = MagicMock()
    db.flush = MagicMock()
    db.commit = MagicMock()
    return db


@pytest.fixture
def mock_workspace_config():
    """Create a mock WorkspaceServiceConfig record."""
    record = MagicMock()
    record.credentials = {"access_token": "test-token-123"}
    record.config = {
        "provider": "github",
        "repo_owner": "test-org",
        "repo_name": "existing-repo",
        "api_base_url": None,
    }
    return record


@pytest.fixture
def mock_git_client():
    """Create a mock Git client with standard responses."""
    client = AsyncMock()
    client.list_branches.return_value = [
        BranchInfo(name="main", last_commit_sha="abc123", ahead=0, behind=0),
    ]
    client.get_file_tree.return_value = [
        {"path": "pipelines/etl-daily/metadata.yaml", "type": "file", "sha": "sha1", "size": 200},
        {"path": "pipelines/etl-daily/nodes.yaml", "type": "file", "sha": "sha2", "size": 500},
    ]
    client.get_file_content.return_value = "name: etl-daily\ndescription: Daily ETL pipeline"
    return client


@pytest.fixture
def service(mock_db):
    """Create a GitSyncService instance with mocked DB."""
    return GitSyncService(mock_db)


class TestImportPipelineFromRepo:
    """Tests for import_pipeline_from_repo method."""

    @pytest.mark.asyncio
    async def test_successful_import_returns_result(
        self, service, mock_db, mock_workspace_config, mock_git_client
    ):
        """A successful import creates a pipeline and returns ImportFromRepoResult."""
        workspace_id = uuid.uuid4()
        user_id = uuid.uuid4()

        with patch.object(
            service, "_get_config_record_for_provider", return_value=mock_workspace_config
        ), patch(
            "app.services.git_sync.service.build_git_client", return_value=mock_git_client
        ):
            # Mock deserializer to return pipeline data
            mock_deserializer = MagicMock()
            mock_deserializer.deserialize.return_value = DeserializationResult(
                entity_type="pipeline",
                entity_data={"name": "etl-daily", "description": "Daily ETL", "drafts": []},
                errors=[],
                source_path="pipelines/etl-daily",
            )
            service.deserializer_registry = MagicMock()
            service.deserializer_registry.get.return_value = mock_deserializer

            result = await service.import_pipeline_from_repo(
                workspace_id=workspace_id,
                user_id=user_id,
                provider="github",
                repo_owner="test-org",
                repo_name="etl-daily",
            )

        assert isinstance(result, ImportFromRepoResult)
        assert result.repo_url == "https://github.com/test-org/etl-daily"
        assert result.branch == "main"
        assert result.import_result.created >= 0
        # Verify DB operations were called
        assert mock_db.add.called
        assert mock_db.commit.called

    @pytest.mark.asyncio
    async def test_no_provider_config_raises_error(self, service):
        """Raises GitSyncServiceError when no provider config exists."""
        workspace_id = uuid.uuid4()
        user_id = uuid.uuid4()

        with patch.object(service, "_get_config_record_for_provider", return_value=None):
            with pytest.raises(GitSyncServiceError, match="No active github configuration"):
                await service.import_pipeline_from_repo(
                    workspace_id=workspace_id,
                    user_id=user_id,
                    provider="github",
                    repo_owner="test-org",
                    repo_name="my-pipeline",
                )

    @pytest.mark.asyncio
    async def test_no_token_raises_error(self, service, mock_workspace_config):
        """Raises GitSyncServiceError when no token is available."""
        workspace_id = uuid.uuid4()
        user_id = uuid.uuid4()
        mock_workspace_config.credentials = {}

        with patch.object(
            service, "_get_config_record_for_provider", return_value=mock_workspace_config
        ):
            with pytest.raises(GitSyncServiceError, match="No Git provider token configured"):
                await service.import_pipeline_from_repo(
                    workspace_id=workspace_id,
                    user_id=user_id,
                    provider="github",
                    repo_owner="test-org",
                    repo_name="my-pipeline",
                )

    @pytest.mark.asyncio
    async def test_deserialization_errors_returned_in_result(
        self, service, mock_db, mock_workspace_config, mock_git_client
    ):
        """Deserialization errors are gracefully returned in the import result."""
        workspace_id = uuid.uuid4()
        user_id = uuid.uuid4()

        with patch.object(
            service, "_get_config_record_for_provider", return_value=mock_workspace_config
        ), patch(
            "app.services.git_sync.service.build_git_client", return_value=mock_git_client
        ):
            # Mock deserializer to return errors alongside data
            mock_deserializer = MagicMock()
            mock_deserializer.deserialize.return_value = DeserializationResult(
                entity_type="pipeline",
                entity_data={"name": "etl-daily", "drafts": []},
                errors=[
                    DeserializationError(
                        file_path="pipelines/etl-daily/nodes.yaml",
                        field_name="schedule",
                        error_type="invalid_value",
                        message="Invalid cron expression",
                    )
                ],
                source_path="pipelines/etl-daily",
            )
            service.deserializer_registry = MagicMock()
            service.deserializer_registry.get.return_value = mock_deserializer

            result = await service.import_pipeline_from_repo(
                workspace_id=workspace_id,
                user_id=user_id,
                provider="github",
                repo_owner="test-org",
                repo_name="etl-daily",
            )

        assert result.import_result.skipped_validation == 1
        assert len(result.import_result.errors) == 1
        assert result.import_result.errors[0].message == "Invalid cron expression"

    @pytest.mark.asyncio
    async def test_uses_repo_name_when_no_pipeline_deserialized(
        self, service, mock_db, mock_workspace_config, mock_git_client
    ):
        """Falls back to repo_name as pipeline name when no pipeline entity is found."""
        workspace_id = uuid.uuid4()
        user_id = uuid.uuid4()

        # Return empty file tree so no entities are deserialized
        mock_git_client.get_file_tree.return_value = []

        with patch.object(
            service, "_get_config_record_for_provider", return_value=mock_workspace_config
        ), patch(
            "app.services.git_sync.service.build_git_client", return_value=mock_git_client
        ):
            result = await service.import_pipeline_from_repo(
                workspace_id=workspace_id,
                user_id=user_id,
                provider="github",
                repo_owner="test-org",
                repo_name="my-pipeline",
            )

        # Pipeline was still created using repo_name as the name
        assert result.repo_url == "https://github.com/test-org/my-pipeline"
        assert result.branch == "main"
        assert mock_db.add.called

    @pytest.mark.asyncio
    async def test_gitlab_repo_url_construction(
        self, service, mock_db, mock_workspace_config, mock_git_client
    ):
        """Constructs correct GitLab repository URL."""
        workspace_id = uuid.uuid4()
        user_id = uuid.uuid4()
        mock_workspace_config.config["api_base_url"] = "https://gitlab.example.com/api/v4"

        mock_git_client.get_file_tree.return_value = []

        with patch.object(
            service, "_get_config_record_for_provider", return_value=mock_workspace_config
        ), patch(
            "app.services.git_sync.service.build_git_client", return_value=mock_git_client
        ):
            result = await service.import_pipeline_from_repo(
                workspace_id=workspace_id,
                user_id=user_id,
                provider="gitlab",
                repo_owner="my-group",
                repo_name="my-pipeline",
            )

        assert result.repo_url == "https://gitlab.example.com/my-group/my-pipeline"

    @pytest.mark.asyncio
    async def test_failed_file_tree_read_raises_error(
        self, service, mock_db, mock_workspace_config, mock_git_client
    ):
        """Raises GitSyncServiceError when file tree cannot be read."""
        from app.services.git_sync.clients.github_client import GitHubAPIError

        workspace_id = uuid.uuid4()
        user_id = uuid.uuid4()

        mock_git_client.get_file_tree.side_effect = GitHubAPIError("Not found")

        with patch.object(
            service, "_get_config_record_for_provider", return_value=mock_workspace_config
        ), patch(
            "app.services.git_sync.service.build_git_client", return_value=mock_git_client
        ):
            with pytest.raises(
                GitSyncServiceError, match="Failed to read repository"
            ):
                await service.import_pipeline_from_repo(
                    workspace_id=workspace_id,
                    user_id=user_id,
                    provider="github",
                    repo_owner="test-org",
                    repo_name="nonexistent-repo",
                )
