"""
Git client factory — registry-based provider dispatch.

Usage:
    client = build_git_client("github", token, owner, name)
    client = build_git_client("gitlab", token, owner, name)
    client = build_git_client("gitlab", token, owner, name, base_url="https://gitlab.mycompany.com/api/v4")

Adding a new provider:
    1. Create a new client class (e.g. BitbucketClient)
    2. Register it: git_client_registry.register("bitbucket", BitbucketClient)
"""

from typing import Any, Callable, Optional, Union

from app.services.git_sync.clients.github_client import GitHubClient
from app.services.git_sync.clients.gitlab_client import GitLabClient


# Type alias for client constructor functions
ClientConstructor = Callable[..., Any]


class GitClientRegistry:
    """Registry for Git provider client constructors."""

    def __init__(self):
        self._providers: dict[str, ClientConstructor] = {}

    def register(self, provider: str, constructor: ClientConstructor) -> None:
        """Register a client constructor for a provider name."""
        self._providers[provider] = constructor

    def get(self, provider: str) -> Optional[ClientConstructor]:
        """Get the constructor for a provider, or None if not registered."""
        return self._providers.get(provider)

    @property
    def supported_providers(self) -> list[str]:
        """Return all registered provider names."""
        return list(self._providers.keys())


# ─── Default Registry ─────────────────────────────────────────────────────────

git_client_registry = GitClientRegistry()
git_client_registry.register("github", GitHubClient)
git_client_registry.register("gitlab", GitLabClient)


# ─── Factory Function ─────────────────────────────────────────────────────────


def get_all_provider_fields() -> list[dict]:
    """Return connection field definitions for all registered providers.

    Used by the API to serve dynamic form schemas to the frontend.
    """
    fields = []
    for provider in git_client_registry.supported_providers:
        constructor = git_client_registry.get(provider)
        if constructor and hasattr(constructor, "get_connection_fields"):
            fields.append(constructor.get_connection_fields())
    return fields


def get_provider_fields(provider: str) -> Optional[dict]:
    """Return connection field definitions for a specific provider."""
    constructor = git_client_registry.get(provider)
    if constructor and hasattr(constructor, "get_connection_fields"):
        return constructor.get_connection_fields()
    return None


def build_git_client(
    provider: str,
    token: str,
    repo_owner: str,
    repo_name: str,
    base_url: Optional[str] = None,
) -> Union[GitHubClient, GitLabClient]:
    """Build the appropriate Git client based on provider.

    Args:
        provider: Registered provider name (e.g. "github", "gitlab")
        token: Authentication token (PAT or OAuth)
        repo_owner: Repository owner / namespace
        repo_name: Repository name
        base_url: Optional custom API base URL (for self-hosted instances)

    Returns:
        An instantiated Git client.

    Raises:
        ValueError if provider is not registered.
    """
    constructor = git_client_registry.get(provider)
    if constructor is None:
        supported = ", ".join(f"'{p}'" for p in git_client_registry.supported_providers)
        raise ValueError(
            f"Unsupported git provider: '{provider}'. Supported: {supported}"
        )

    if base_url:
        return constructor(token, repo_owner, repo_name, base_url=base_url)
    return constructor(token, repo_owner, repo_name)
