"""
Git client factory — registry, decorator, and builder in one file.

Usage:
    client = build_git_client("github", token, owner, name)
    client = build_git_client("gitlab", token, owner, name)
    client = build_git_client("gitlab", token, owner, name, base_url="https://gitlab.mycompany.com/api/v4")

Adding a new provider:
    1. Create a new client class (e.g. bitbucket_client.py)
    2. Decorate it: @register_git_client("bitbucket")
    3. Add one import at the bottom of this file
"""

from typing import Any, Callable, Optional


# ─── Registry + Decorator ─────────────────────────────────────────────────────

ClientConstructor = Callable[..., Any]


class GitClientRegistry:
    """Registry for Git provider client constructors."""

    def __init__(self):
        self._providers: dict[str, ClientConstructor] = {}

    def register(self, provider: str, constructor: ClientConstructor) -> None:
        self._providers[provider] = constructor

    def get(self, provider: str) -> Optional[ClientConstructor]:
        return self._providers.get(provider)

    @property
    def supported_providers(self) -> list[str]:
        return list(self._providers.keys())


git_client_registry = GitClientRegistry()


def register_git_client(provider: str):
    """Decorator for auto-registration of git client classes.

    Usage:
        @register_git_client("github")
        class GitHubClient(BaseGitClient):
            ...
    """
    def wrapper(cls):
        git_client_registry.register(provider, cls)
        return cls
    return wrapper


# ─── Factory Functions ────────────────────────────────────────────────────────


def get_all_provider_fields() -> list[dict]:
    """Return connection field definitions for all registered providers."""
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
) -> Any:
    """Build the appropriate Git client based on provider.

    Raises ValueError if provider is not registered.
    """
    constructor = git_client_registry.get(provider)
    if constructor is None:
        supported = ", ".join(f"'{p}'" for p in git_client_registry.supported_providers)
        raise ValueError(f"Unsupported git provider: '{provider}'. Supported: {supported}")

    if base_url:
        return constructor(token, repo_owner, repo_name, base_url=base_url)
    return constructor(token, repo_owner, repo_name)


# ─── Trigger client registration (must be AFTER decorator definition) ─────────
from app.services.git_sync.clients import github_client  # noqa: F401, E402
from app.services.git_sync.clients import gitlab_client  # noqa: F401, E402
from app.services.git_sync.clients import azure_devops_client  # noqa: F401, E402
