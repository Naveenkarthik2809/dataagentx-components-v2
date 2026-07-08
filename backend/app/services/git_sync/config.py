"""
GitSyncConfigData — Pydantic model for Git Sync configuration stored
in the workspace_service_configs.config JSONB column.

Validates all fields per Requirement 1.2:
- repo_owner: max 39 chars (GitHub limit)
- repo_name: max 100 chars
- branch: max 255 chars
- path_prefix: max 255 chars
- sync_mode: platform_to_git | git_to_platform | bidirectional
- commit_prefix: max 50 chars
"""

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class ErrorSummary(BaseModel):
    """Error details when sync_status is 'error'."""

    failed_operation: str
    failure_timestamp: datetime
    error_message: str


class GitSyncConfigData(BaseModel):
    """Shape of the config JSONB stored in workspace_service_configs for git-sync."""

    provider: Literal["github", "gitlab"] = "github"
    repo_owner: str = Field(max_length=39)
    repo_name: str = Field(max_length=100)
    branch: str = Field(max_length=255)
    path_prefix: str = Field(max_length=255, default="")
    sync_mode: Literal["platform_to_git", "git_to_platform", "bidirectional"]
    commit_prefix: str = Field(max_length=50, default="[dataagentx]")
    auto_sync: bool = Field(default=False)
    environment_binding: Optional[Literal["DEV", "STAGING", "PROD"]] = None
    api_base_url: Optional[str] = Field(None, max_length=255)  # For self-hosted GitLab/GitHub Enterprise
    last_sync_at: Optional[datetime] = None
    last_commit_sha: Optional[str] = Field(None, max_length=40)
    sync_status: Literal["idle", "syncing", "error"] = "idle"
    error_summary: Optional[ErrorSummary] = None
