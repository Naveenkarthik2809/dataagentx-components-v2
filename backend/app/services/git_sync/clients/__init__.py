"""
Git provider clients — GitHub and GitLab API wrappers.
"""

from app.services.git_sync.clients.factory import (
    build_git_client,
    get_all_provider_fields,
    get_provider_fields,
    git_client_registry,
)
from app.services.git_sync.clients.github_client import (
    FileChange,
    GitHubAPIError,
    GitHubClient,
    GitHubRateLimitError,
)
from app.services.git_sync.clients.gitlab_client import (
    GitLabAPIError,
    GitLabClient,
    GitLabRateLimitError,
)
from app.services.git_sync.clients.base_git_client import BaseGitClient

__all__ = [
    "build_git_client",
    "get_all_provider_fields",
    "get_provider_fields",
    "git_client_registry",
    "FileChange",
    "BaseGitClient",
    "GitHubAPIError",
    "GitHubClient",
    "GitHubRateLimitError",
    "GitLabAPIError",
    "GitLabClient",
    "GitLabRateLimitError",
]
