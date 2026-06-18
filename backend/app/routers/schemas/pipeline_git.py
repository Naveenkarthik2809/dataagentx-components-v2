"""
Pydantic request/response schemas for the Pipeline Git router.
"""

import re
from typing import Optional

from pydantic import BaseModel, Field, field_validator


# ─── Validators ───────────────────────────────────────────────────────────────

PIPELINE_NAME_PATTERN = re.compile(r"^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$")
GIT_REF_PATTERN = re.compile(r"^[a-zA-Z0-9._/-]+$")


# ─── Request Schemas ──────────────────────────────────────────────────────────


class CreateRepoRequest(BaseModel):
    """Request to create a new pipeline with a Git repository."""
    name: str = Field(min_length=1, max_length=100)
    provider: str  # "github" or "gitlab"
    template_id: Optional[str] = None
    runtime_id: Optional[str] = None
    project_id: Optional[str] = None

    @field_validator("name")
    @classmethod
    def validate_pipeline_name(cls, v: str) -> str:
        v = v.strip().lower()
        if not PIPELINE_NAME_PATTERN.match(v):
            raise ValueError(
                "Pipeline name must be lowercase alphanumeric with hyphens, "
                "cannot start or end with a hyphen"
            )
        return v


class PushRequest(BaseModel):
    """Request to commit and push pipeline changes."""
    branch: str = Field(max_length=255)
    commit_message: str = Field(min_length=1, max_length=72)


class PullRequest(BaseModel):
    """Request to pull remote changes."""
    branch: str = Field(max_length=255)


class CreateBranchRequest(BaseModel):
    """Request to create a new branch."""
    source_branch: str = Field(max_length=255)
    new_branch_name: str = Field(min_length=1, max_length=255)

    @field_validator("new_branch_name")
    @classmethod
    def validate_branch_name(cls, v: str) -> str:
        if not GIT_REF_PATTERN.match(v):
            raise ValueError("Branch name contains invalid characters")
        if ".." in v:
            raise ValueError("Branch name cannot contain '..'")
        if v.startswith("/") or v.endswith("/"):
            raise ValueError("Branch name cannot start or end with '/'")
        return v


class SwitchBranchRequest(BaseModel):
    """Request to switch to a different branch."""
    target_branch: str = Field(max_length=255)


class ImportRepoRequest(BaseModel):
    """Request to import a pipeline from an existing repository."""
    provider: str
    repo_owner: str = Field(min_length=1, max_length=100)
    repo_name: str = Field(min_length=1, max_length=100)


class ConflictResolutionItem(BaseModel):
    """A single conflict resolution choice."""
    conflict_id: str
    resolution: str = Field(pattern=r"^(ours|theirs|manual)$")
    manual_content: Optional[str] = None

    @field_validator("manual_content")
    @classmethod
    def validate_manual_content(cls, v, info):
        if info.data.get("resolution") == "manual" and not v:
            raise ValueError("manual_content is required when resolution is 'manual'")
        return v


class ResolveConflictsRequest(BaseModel):
    """Request to resolve conflicts after a pull."""
    resolutions: list[ConflictResolutionItem] = Field(min_length=1)


class CheckRepoNameRequest(BaseModel):
    """Request to check if a repository name is available."""
    provider: str
    name: str = Field(min_length=1, max_length=100)
