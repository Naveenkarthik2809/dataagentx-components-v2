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
    template_id: Optional[str] = Field(default=None, alias="templateId")
    runtime_id: Optional[str] = Field(default=None, alias="runtimeId")
    project_id: Optional[str] = Field(default=None, alias="projectId")

    model_config = {"populate_by_name": True}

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
    commit_message: str = Field(min_length=1, max_length=72, alias="commitMessage")

    model_config = {"populate_by_name": True}


class PullRequest(BaseModel):
    """Request to pull remote changes."""
    branch: str = Field(max_length=255)


class CreateBranchRequest(BaseModel):
    """Request to create a new branch."""
    source_branch: str = Field(max_length=255, alias="sourceBranch")
    new_branch_name: str = Field(min_length=1, max_length=255, alias="newBranchName")

    model_config = {"populate_by_name": True}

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
    target_branch: str = Field(max_length=255, alias="targetBranch")

    model_config = {"populate_by_name": True}


class ImportRepoRequest(BaseModel):
    """Request to import a pipeline from an existing repository."""
    provider: str
    repo_owner: str = Field(min_length=1, max_length=100, alias="repoOwner")
    repo_name: str = Field(min_length=1, max_length=100, alias="repoName")

    model_config = {"populate_by_name": True}


class ConflictResolutionItem(BaseModel):
    """A single conflict resolution choice."""
    conflict_id: str = Field(alias="conflictId")
    resolution: str = Field(pattern=r"^(ours|theirs|manual)$")
    manual_content: Optional[str] = Field(default=None, alias="manualContent")

    model_config = {"populate_by_name": True}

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


class SaveBranchDraftRequest(BaseModel):
    """Request to save the current canvas state as a draft for a specific branch.

    Supports per-user isolation: each user's draft is stored independently
    under branch_drafts[branch][userId], preventing overwrites between
    collaborators working on the same branch.
    """
    branch: str = Field(min_length=1, max_length=255)
    nodes: list = Field(default_factory=list)
    connections: list = Field(default_factory=list)
    edges: list = Field(default_factory=list)  # Legacy alias for connections
