# core/auth/provider.py
from abc import abstractmethod
from dataclasses import dataclass
from core.providers.base import BaseProvider


@dataclass
class UserContext:
    user_id: str
    workspace_id: str
    roles: list[str]
    permissions: list[str]


class AuthProvider(BaseProvider):
    """Abstract interface for authentication/authorization backends."""

    @abstractmethod
    def validate_token(self, token: str) -> UserContext:
        """Validate token and extract user context."""
        ...

    @abstractmethod
    def check_permission(self, user_ctx: UserContext, resource: str, action: str) -> bool:
        """Check if user has permission for resource+action."""
        ...

    @abstractmethod
    def get_workspace_roles(self, user_id: str, workspace_id: str) -> list[str]:
        """Fetch roles for user within a specific workspace."""
        ...

    @abstractmethod
    def refresh_token(self, refresh_token: str) -> str:
        """Refresh an expired access token."""
        ...

    @abstractmethod
    def revoke_token(self, token: str) -> None:
        """Revoke a token (logout)."""
        ...
