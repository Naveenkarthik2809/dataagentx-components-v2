# core/auth/manager.py
from core.auth.provider import AuthProvider, UserContext
from core.providers.base import ProviderRegistry


class AuthManager:
    """Facade that delegates to the active AuthProvider."""

    def __init__(self, provider: AuthProvider):
        self._provider = provider

    @classmethod
    def from_config(cls, config: dict) -> "AuthManager":
        provider = ProviderRegistry.resolve("auth", config)
        return cls(provider)

    def validate_token(self, token: str) -> UserContext:
        return self._provider.validate_token(token)

    def check_permission(self, user_ctx: UserContext, resource: str, action: str) -> bool:
        return self._provider.check_permission(user_ctx, resource, action)

    def get_workspace_roles(self, user_id: str, workspace_id: str) -> list[str]:
        return self._provider.get_workspace_roles(user_id, workspace_id)

    def refresh_token(self, refresh_token: str) -> str:
        return self._provider.refresh_token(refresh_token)

    def revoke_token(self, token: str) -> None:
        self._provider.revoke_token(token)

    def health_check(self) -> bool:
        return self._provider.health_check()
