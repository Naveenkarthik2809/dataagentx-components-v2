"""
Unit tests for GitSyncService.import_pipeline_from_zip method.

Tests cover:
- Successful zip import with valid pipeline files
- Invalid zip file handling
- Empty zip file handling
- Deserialization error propagation
- Pipeline name validation
- Security scan (secrets detection)
- Common prefix stripping
"""

import io
import uuid
import zipfile
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.services.git_sync.models import (
    DeserializationError,
    DeserializationResult,
    ImportFromZipResult,
)
from app.services.git_sync.service import GitSyncService, GitSyncServiceError


# ─── Helpers ─────────────────────────────────────────────────────────────────


def _make_zip(files: dict[str, str]) -> bytes:
    """Create a zip file in memory from a dict of path -> content."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for path, content in files.items():
            zf.writestr(path, content)
    return buf.getvalue()


def _make_config_record(provider="github", repo_owner="test-org"):
    """Create a mock WorkspaceServiceConfig record."""
    record = MagicMock()
    record.config = {
        "provider": provider,
        "repo_owner": repo_owner,
        "repo_name": "existing-repo",
        "api_base_url": None,
    }
    record.credentials = {"access_token": "fake-token-for-testing"}
    record.status = "active"
    record.deleted_at = None
    return record


def _make_service(db_session=None) -> GitSyncService:
    """Create a GitSyncService with a mocked DB session."""
    db = db_session or MagicMock()
    service = GitSyncService(db)
    return service


# ─── Tests ────────────────────────────────────────────────────────────────────


class TestImportPipelineFromZipValidation:
    """Tests for input validation in import_pipeline_from_zip."""

    @pytest.mark.asyncio
    async def test_invalid_pipeline_name_empty(self):
        """Empty pipeline name should raise an error."""
        service = _make_service()
        with pytest.raises(GitSyncServiceError, match="between 1 and 100"):
            await service.import_pipeline_from_zip(
                workspace_id=uuid.uuid4(),
                user_id=uuid.uuid4(),
                provider="github",
                zip_contents=_make_zip({"test.txt": "hello"}),
                pipeline_name="",
            )

    @pytest.mark.asyncio
    async def test_invalid_pipeline_name_too_long(self):
        """Pipeline name over 100 chars should raise an error."""
        service = _make_service()
        with pytest.raises(GitSyncServiceError, match="between 1 and 100"):
            await service.import_pipeline_from_zip(
                workspace_id=uuid.uuid4(),
                user_id=uuid.uuid4(),
                provider="github",
                zip_contents=_make_zip({"test.txt": "hello"}),
                pipeline_name="a" * 101,
            )

    @pytest.mark.asyncio
    async def test_invalid_pipeline_name_leading_hyphen(self):
        """Pipeline name starting with hyphen should raise an error."""
        service = _make_service()
        with pytest.raises(GitSyncServiceError, match="must not start or end with a hyphen"):
            await service.import_pipeline_from_zip(
                workspace_id=uuid.uuid4(),
                user_id=uuid.uuid4(),
                provider="github",
                zip_contents=_make_zip({"test.txt": "hello"}),
                pipeline_name="-my-pipeline",
            )

    @pytest.mark.asyncio
    async def test_invalid_pipeline_name_trailing_hyphen(self):
        """Pipeline name ending with hyphen should raise an error."""
        service = _make_service()
        with pytest.raises(GitSyncServiceError, match="must not start or end with a hyphen"):
            await service.import_pipeline_from_zip(
                workspace_id=uuid.uuid4(),
                user_id=uuid.uuid4(),
                provider="github",
                zip_contents=_make_zip({"test.txt": "hello"}),
                pipeline_name="my-pipeline-",
            )

    @pytest.mark.asyncio
    async def test_invalid_zip_contents(self):
        """Non-zip bytes should raise an error."""
        service = _make_service()
        service._get_config_record_for_provider = MagicMock(return_value=_make_config_record())
        with pytest.raises(GitSyncServiceError, match="not a valid zip"):
            await service.import_pipeline_from_zip(
                workspace_id=uuid.uuid4(),
                user_id=uuid.uuid4(),
                provider="github",
                zip_contents=b"this is not a zip file",
                pipeline_name="my-pipeline",
            )

    @pytest.mark.asyncio
    async def test_empty_zip_raises_error(self):
        """Zip with no readable files should raise an error."""
        service = _make_service()
        service._get_config_record_for_provider = MagicMock(return_value=_make_config_record())

        # Create zip with only directories
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as zf:
            zf.mkdir("empty_dir/")
        zip_bytes = buf.getvalue()

        with pytest.raises(GitSyncServiceError, match="no readable files"):
            await service.import_pipeline_from_zip(
                workspace_id=uuid.uuid4(),
                user_id=uuid.uuid4(),
                provider="github",
                zip_contents=zip_bytes,
                pipeline_name="my-pipeline",
            )

    @pytest.mark.asyncio
    async def test_no_provider_config_raises_error(self):
        """Missing provider configuration should raise an error."""
        service = _make_service()
        service._get_config_record_for_provider = MagicMock(return_value=None)

        with pytest.raises(GitSyncServiceError, match="No active github configuration"):
            await service.import_pipeline_from_zip(
                workspace_id=uuid.uuid4(),
                user_id=uuid.uuid4(),
                provider="github",
                zip_contents=_make_zip({"pipelines/test/metadata.yaml": "kind: pipeline\nname: test"}),
                pipeline_name="my-pipeline",
            )


class TestImportPipelineFromZipSuccess:
    """Tests for successful import_pipeline_from_zip operations."""

    @pytest.mark.asyncio
    async def test_successful_import_creates_pipeline_and_repo(self):
        """Successful import should create repo, push commit, and create pipeline entity."""
        service = _make_service()

        # Setup mocks
        record = _make_config_record()
        service._get_config_record_for_provider = MagicMock(return_value=record)

        mock_client = AsyncMock()
        mock_client.create_repository = AsyncMock(return_value={
            "url": "https://github.com/test-org/my-pipeline",
            "default_branch": "main",
            "full_name": "test-org/my-pipeline",
        })
        mock_client.create_commit = AsyncMock(return_value="abc123sha")

        zip_contents = _make_zip({
            "pipelines/my-pipeline/metadata.yaml": "kind: pipeline\nname: my-pipeline\nversion: '1.0'",
            "pipelines/my-pipeline/nodes.yaml": "nodes: []",
        })

        with patch("app.services.git_sync.service.build_git_client", return_value=mock_client):
            result = await service.import_pipeline_from_zip(
                workspace_id=uuid.uuid4(),
                user_id=uuid.uuid4(),
                provider="github",
                zip_contents=zip_contents,
                pipeline_name="my-pipeline",
            )

        assert isinstance(result, ImportFromZipResult)
        assert result.repo_url == "https://github.com/test-org/my-pipeline"
        assert result.branch == "main"
        assert result.initial_commit_sha == "abc123sha"

        # Verify repo was created
        mock_client.create_repository.assert_called_once_with(
            name="my-pipeline",
            description="Pipeline: my-pipeline",
            private=True,
        )

        # Verify commit was pushed
        mock_client.create_commit.assert_called_once()
        call_args = mock_client.create_commit.call_args
        assert call_args.kwargs["branch"] == "main"
        assert "import pipeline" in call_args.kwargs["message"]

    @pytest.mark.asyncio
    async def test_import_strips_common_prefix(self):
        """Import should strip common directory prefix from zip paths."""
        service = _make_service()

        record = _make_config_record()
        service._get_config_record_for_provider = MagicMock(return_value=record)

        mock_client = AsyncMock()
        mock_client.create_repository = AsyncMock(return_value={
            "url": "https://github.com/test-org/my-pipeline",
            "default_branch": "main",
            "full_name": "test-org/my-pipeline",
        })
        mock_client.create_commit = AsyncMock(return_value="sha456")

        # Zip with a root folder wrapping the content
        zip_contents = _make_zip({
            "my-pipeline-export/pipelines/etl/metadata.yaml": "kind: pipeline\nname: etl",
            "my-pipeline-export/pipelines/etl/nodes.yaml": "nodes: []",
        })

        with patch("app.services.git_sync.service.build_git_client", return_value=mock_client):
            result = await service.import_pipeline_from_zip(
                workspace_id=uuid.uuid4(),
                user_id=uuid.uuid4(),
                provider="github",
                zip_contents=zip_contents,
                pipeline_name="my-pipeline",
            )

        # Verify the committed files have the prefix stripped
        call_args = mock_client.create_commit.call_args
        committed_files = call_args.kwargs["files"]
        file_paths = [f.path for f in committed_files]
        assert "pipelines/etl/metadata.yaml" in file_paths
        assert "pipelines/etl/nodes.yaml" in file_paths
        # Should NOT have the root prefix
        assert not any("my-pipeline-export/" in p for p in file_paths)

    @pytest.mark.asyncio
    async def test_import_with_deserialization_errors_still_succeeds(self):
        """Import should succeed with partial errors (returns errors in result)."""
        service = _make_service()

        record = _make_config_record()
        service._get_config_record_for_provider = MagicMock(return_value=record)

        mock_client = AsyncMock()
        mock_client.create_repository = AsyncMock(return_value={
            "url": "https://github.com/test-org/test-pipe",
            "default_branch": "main",
            "full_name": "test-org/test-pipe",
        })
        mock_client.create_commit = AsyncMock(return_value="commitsha789")

        # Include a valid pipeline dir and a malformed one
        zip_contents = _make_zip({
            "pipelines/good-pipe/metadata.yaml": "kind: pipeline\nname: good-pipe",
            "pipelines/bad-pipe/metadata.yaml": "this: is: not: valid: yaml: [[[",
        })

        with patch("app.services.git_sync.service.build_git_client", return_value=mock_client):
            result = await service.import_pipeline_from_zip(
                workspace_id=uuid.uuid4(),
                user_id=uuid.uuid4(),
                provider="github",
                zip_contents=zip_contents,
                pipeline_name="test-pipe",
            )

        assert isinstance(result, ImportFromZipResult)
        # Should still push all files and create the pipeline
        assert result.initial_commit_sha == "commitsha789"
        # Import result should reflect the deserialization errors
        assert result.import_result.skipped_validation > 0


class TestImportPipelineFromZipSecurity:
    """Tests for security validations in import_pipeline_from_zip."""

    @pytest.mark.asyncio
    async def test_secrets_in_zip_are_rejected(self):
        """Zip files containing secrets should be rejected before push."""
        service = _make_service()

        record = _make_config_record()
        service._get_config_record_for_provider = MagicMock(return_value=record)

        mock_client = AsyncMock()
        mock_client.create_repository = AsyncMock(return_value={
            "url": "https://github.com/test-org/my-pipeline",
            "default_branch": "main",
            "full_name": "test-org/my-pipeline",
        })

        # Zip containing a file with a GitHub token
        zip_contents = _make_zip({
            "pipelines/secret-pipe/metadata.yaml": "kind: pipeline\nname: secret-pipe",
            "pipelines/secret-pipe/config.yaml": "token: ghp_ABC123secrettoken",
        })

        with patch("app.services.git_sync.service.build_git_client", return_value=mock_client):
            with pytest.raises(GitSyncServiceError, match="Security scan failed"):
                await service.import_pipeline_from_zip(
                    workspace_id=uuid.uuid4(),
                    user_id=uuid.uuid4(),
                    provider="github",
                    zip_contents=zip_contents,
                    pipeline_name="my-pipeline",
                )


class TestHelperMethods:
    """Tests for private helper methods used by import_pipeline_from_zip."""

    def test_strip_common_prefix_single_root(self):
        """Files with a single common root dir should be stripped."""
        service = _make_service()
        files = {
            "root-dir/pipelines/test/metadata.yaml": "content1",
            "root-dir/pipelines/test/nodes.yaml": "content2",
        }
        result = service._strip_common_prefix(files)
        assert "pipelines/test/metadata.yaml" in result
        assert "pipelines/test/nodes.yaml" in result

    def test_strip_common_prefix_no_common(self):
        """Files without common prefix should remain unchanged."""
        service = _make_service()
        files = {
            "pipelines/test/metadata.yaml": "content1",
            "agents/bot/metadata.yaml": "content2",
        }
        result = service._strip_common_prefix(files)
        assert result == files

    def test_strip_common_prefix_empty(self):
        """Empty dict should return empty."""
        service = _make_service()
        assert service._strip_common_prefix({}) == {}

    def test_group_zip_files_by_entity(self):
        """Files should be grouped by first two path components."""
        service = _make_service()
        files = {
            "pipelines/etl/metadata.yaml": "...",
            "pipelines/etl/nodes.yaml": "...",
            "agents/bot/metadata.yaml": "...",
        }
        result = service._group_zip_files_by_entity(files)
        assert "pipelines/etl" in result
        assert len(result["pipelines/etl"]) == 2
        assert "agents/bot" in result
        assert len(result["agents/bot"]) == 1

    def test_infer_entity_type_from_path(self):
        """Should correctly map directory prefixes to entity types."""
        service = _make_service()
        assert service._infer_entity_type_from_path("pipelines/my-pipe") == "pipeline"
        assert service._infer_entity_type_from_path("agents/my-agent") == "agent"
        assert service._infer_entity_type_from_path("semantic_models/test") == "semantic_model"
        assert service._infer_entity_type_from_path("unknown/thing") is None

    def test_validate_pipeline_name_valid(self):
        """Valid names should pass without error."""
        service = _make_service()
        service._validate_pipeline_name("my-pipeline")
        service._validate_pipeline_name("test123")
        service._validate_pipeline_name("a")
        service._validate_pipeline_name("a-b-c")

    def test_validate_pipeline_name_invalid(self):
        """Invalid names should raise GitSyncServiceError."""
        service = _make_service()
        with pytest.raises(GitSyncServiceError):
            service._validate_pipeline_name("")
        with pytest.raises(GitSyncServiceError):
            service._validate_pipeline_name("-starts-with-hyphen")
        with pytest.raises(GitSyncServiceError):
            service._validate_pipeline_name("ends-with-hyphen-")
        with pytest.raises(GitSyncServiceError):
            service._validate_pipeline_name("a" * 101)
